"""SDF sculpting + skinning helpers. Game coords: x=character left, y=up, z=front. All bones export with identity rest rotation."""
import bpy, numpy as np, math, random, openvdb
from mathutils import Vector, noise
V=lambda *a: np.array(a,dtype=np.float32)
def rotz(p,a,o=(0,0,0)):
    c,s=math.cos(a),math.sin(a);x,y=p[0]-o[0],p[1]-o[1]
    return (o[0]+c*x-s*y,o[1]+s*x+c*y,p[2])
def smooth(a,b,x): t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
class SDF:
    def __init__(s): s.ops=[]
    def cone(s,a,b,r1,r2=None,bone='hips',k=.03,sq=(1,1,1),sub=False):
        s.ops.append(('c',V(*a),V(*b),r1,r1 if r2 is None else r2,bone,k,V(*sq),sub));return s
    def ball(s,c,r,bone='hips',k=.03,sub=False):   # ellipsoid
        r=(r,r,r) if np.isscalar(r) else r
        s.ops.append(('e',V(*c),V(*r),0,0,bone,k,None,sub));return s
    def chain(s,pts,rs,bones,k=.03,sq=(1,1,1)):
        for i in range(len(pts)-1): s.cone(pts[i],pts[i+1],rs[i],rs[i+1],bones[min(i,len(bones)-1)],k,sq)
        return s
    @staticmethod
    def prim(o,P):
        if o[0]=='e':
            q=P-o[1];k0=np.linalg.norm(q/o[2],axis=-1);k1=np.linalg.norm(q/(o[2]**2),axis=-1)
            return k0*(k0-1)/np.maximum(k1,1e-6)
        sq=o[7];a=o[1];p=(P-a)/sq;ab=(o[2]-a)/sq
        t=np.clip((p@ab)/max(float(ab@ab),1e-9),0,1)
        return (np.linalg.norm(p-t[...,None]*ab,axis=-1)-(o[3]+(o[4]-o[3])*t))*float(sq.min())
    def eval(s,P):
        d=np.full(P.shape[:-1],1e3,np.float32)
        for o in s.ops:
            e=s.prim(o,P);k=o[6]
            if o[8]:
                h=np.clip(.5-.5*(d+e)/k,0,1);d=d*(1-h)-e*h+k*h*(1-h)
            else:
                h=np.clip(.5+.5*(e-d)/k,0,1);d=e*(1-h)+d*h-k*h*(1-h)
        return d
    def bounds(s,pad):
        lo=np.full(3,1e9);hi=-lo
        for o in s.ops:
            if o[8]: continue
            if o[0]=='e': lo=np.minimum(lo,o[1]-o[2]);hi=np.maximum(hi,o[1]+o[2])
            else:
                for c,r in((o[1],o[3]),(o[2],o[4])): lo=np.minimum(lo,c-r*o[7]);hi=np.maximum(hi,c+r*o[7])
        return lo-pad,hi+pad
    def mesh(s,vox,disp=None,soft=.02):
        lo,hi=s.bounds(vox*5);n=np.ceil((hi-lo)/vox).astype(int)
        ax=[lo[i]+vox*np.arange(n[i]) for i in range(3)]
        P=np.stack(np.meshgrid(*ax,indexing='ij'),-1).astype(np.float32)
        d=s.eval(P)
        if disp is not None: d=d+disp(P)
        g=openvdb.FloatGrid(background=float(vox*4));g.copyFromArray(np.clip(d,-vox*4,vox*4).astype(np.float32))
        v,t,q=g.convertToPolygons(0.0,0.0) if True else None
        v=np.asarray(v)*vox+lo
        return v.astype(np.float32),[tuple(f) for f in t]+[tuple(f) for f in q],s.weights(v.astype(np.float32),soft)
    def weights(s,v,soft):
        W={}
        ops=[o for o in s.ops if not o[8]]
        D=[s.prim(o,v) for o in ops];m=np.min(D,axis=0)
        for o,d in zip(ops,D):
            w=np.exp(-(d-m)/soft);bs=o[5] if isinstance(o[5],dict) else {o[5]:1.}
            for b,f in bs.items(): W[b]=np.maximum(W.get(b,0),w*f)
        return W
class Model:
    def __init__(s,name,bones):   # bones: {name:(parent,pos)}
        bpy.ops.wm.read_factory_settings(use_empty=True)
        s.name=name;s.bones=bones;s.obs=[]
        arm=bpy.data.armatures.new(name+'_rig');s.rig=bpy.data.objects.new(name+'_rig',arm);bpy.context.collection.objects.link(s.rig)
        bpy.context.view_layer.objects.active=s.rig;bpy.ops.object.mode_set(mode='EDIT')
        for b,(p,c) in bones.items():
            e=arm.edit_bones.new(b);h=Vector((c[0],-c[2],c[1]));e.head=h;e.tail=h+Vector((0,.08,0));e.roll=0
            if p: e.parent=arm.edit_bones[p]
        bpy.ops.object.mode_set(mode='OBJECT')
    def add(s,name,mat,v,f,W,color=(1,1,1),tris=None,uv=1.0,uvs=None,smooth_=True,ws=0,flat=False,keys=None,luv=None):
        v=np.asarray(v,np.float32);me=bpy.data.meshes.new(name)
        me.from_pydata(np.stack([v[:,0],-v[:,2],v[:,1]],-1).tolist(),[],[list(map(int,x)) for x in f]);me.validate();me.update()
        ob=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(ob)
        m=bpy.data.materials.get(mat) or bpy.data.materials.new(mat);me.materials.append(m)
        if isinstance(W,str): W={W:np.ones(len(v))}
        names=list(W);A=np.stack([np.broadcast_to(np.asarray(W[n],np.float32),(len(v),)) for n in names],1).copy()
        if A.shape[1]>4: A[A<np.sort(A,1)[:,-4][:,None]]=0
        A/=np.maximum(A.sum(1,keepdims=True),1e-8)
        for j,n in enumerate(names):
            assert n in s.bones,n
            g=ob.vertex_groups.new(name=n)
            q=np.round(A[:,j]*50).astype(int)
            for lv in np.unique(q):
                if lv>0: g.add(np.nonzero(q==lv)[0].tolist(),lv/50,'REPLACE')
        col=np.clip(color(v) if callable(color) else np.broadcast_to(np.array(color,np.float32),(len(v),3)),0,1)**1.9
        ca=me.color_attributes.new('Col','FLOAT_COLOR','POINT');ca.data.foreach_set('color',np.concatenate([col,np.ones((len(v),1))],1).astype(np.float32).ravel())
        me.color_attributes.active_color=ca
        if tris:
            me.calc_loop_triangles();n=len(me.loop_triangles)
            if n>tris:
                bpy.context.view_layer.objects.active=ob
                d=ob.modifiers.new('d','DECIMATE');d.ratio=tris/n;ob.select_set(True);bpy.ops.object.modifier_apply(modifier='d');ob.select_set(False)
        me=ob.data;ul=me.uv_layers.new(name='UV')
        if uvs is not None:
            uvs=np.asarray(uvs)
            for l in me.loops: ul.data[l.index].uv=uvs[l.vertex_index]
        else:
            for p in me.polygons:
                nn=p.normal;ax=max(range(3),key=lambda i:abs(nn[i]))
                for li in p.loop_indices:
                    c=me.vertices[me.loops[li].vertex_index].co
                    ul.data[li].uv=((c[1],c[2]),(c[0],c[2]),(c[0],c[1]))[ax][0]*uv,((c[1],c[2]),(c[0],c[2]),(c[0],c[1]))[ax][1]*uv
        if luv is not None:
            assert len(luv)==len(ul.data),name
            for i,c in enumerate(luv):ul.data[i].uv=(float(c[0]),float(c[1]))
        if keys:
            ob.shape_key_add(name='Basis',from_mix=False)
            for kn,dv in keys.items():
                if np.abs(dv).max()<2e-5:continue
                kb=ob.shape_key_add(name=kn,from_mix=False);q=v+dv;kb.data.foreach_set('co',np.stack([q[:,0],-q[:,2],q[:,1]],-1).astype(np.float32).ravel());kb.value=0
        for p in me.polygons: p.use_smooth=not flat
        ob.parent=s.rig;md=ob.modifiers.new('a','ARMATURE');md.object=s.rig;s.obs.append(ob);return ob
    def sdf(s,name,mat,S,vox,color=(1,1,1),tris=None,uv=1.,disp=None,soft=.02):
        v,f,W=S.mesh(vox,disp,soft);return s.add(name,mat,v,f,W,color,tris,uv)
    def spike(s,name,mat,items,color=(1,1,1),seg=7,uv=1.):
        """items: (points[], radii[], bone) curved tapered tubes; vertex order lets normals face out"""
        vs=[];fs=[];W={};
        for pts,rs,bone in items:
            pts=[V(*p) for p in pts];base=len(vs);up=V(.13,.97,.21)
            for i,p in enumerate(pts):
                t=pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)];t=t/max(np.linalg.norm(t),1e-6)
                a=np.cross(t,up);a/=max(np.linalg.norm(a),1e-6);b=np.cross(t,a);r=rs[i];rx,ry=(r,r) if np.isscalar(r) else r
                for j in range(seg):
                    q=2*math.pi*j/seg;vs.append(p+a*math.cos(q)*rx+b*math.sin(q)*ry)
            for i in range(len(pts)-1):
                for j in range(seg):
                    k=(j+1)%seg;fs.append((base+i*seg+j,base+i*seg+k,base+(i+1)*seg+k,base+(i+1)*seg+j))
            fs.append(tuple(base+j for j in reversed(range(seg))));fs.append(tuple(base+(len(pts)-1)*seg+j for j in range(seg)))
            W.setdefault(bone,[]).append((base,len(vs)))
        w={}
        for b,rg in W.items():
            a=np.zeros(len(vs));[a.__setitem__(slice(x,y),1) for x,y in rg];w[b]=a
        return s.add(name,mat,np.array(vs),fs,w,color,uv=uv)
    def ribbons(s,name,mat,items,color,keysrc=None,across=(-1,0,1),soft=False):
        """items: (points, widths, outward dirs, bone) flat hair cards, uv.x across, uv.y along"""
        vs=[];fs=[];uv=[];rg={};cs=[];ns=[];na=len(across)
        for pts,ws,outs,bone,tint in items:
            pts=[V(*p) for p in pts];b=len(vs);n=len(pts);u0=random.randrange(4)/4
            for i,p in enumerate(pts):
                t=pts[min(i+1,n-1)]-pts[max(i-1,0)];t=t/max(np.linalg.norm(t),1e-6);o=V(*outs[i]);a=np.cross(t,o);a/=max(np.linalg.norm(a),1e-6)
                o=np.cross(a,t)
                for j,x in enumerate(across):
                    vs.append(p+a*x*ws[i]+o*(.0 if x else ws[i]*.35));uv.append((u0+(j/(na-1))*.25,1-i/(n-1)));cs.append(tint);ns.append(outs[i])
                if i:
                    for j in range(na-1):k=b+(i-1)*na+j;fs.append((k,k+1,k+na+1,k+na))
            for bn,bw in(bone.items() if isinstance(bone,dict) else((bone,None),)):rg.setdefault(bn,[]).append((b,len(vs),bw))
        w={}
        for b,l in rg.items():
            a=np.zeros(len(vs))
            for x,y,bw in l:a[x:y]=1 if bw is None else np.repeat(bw,na)
            w[b]=a
        # orient outward
        c=np.array(color)*np.array(cs)[:,None]
        ks=None if keysrc is None else {k:np.repeat(d,[na*len(i[0]) for i in items],0) for k,d in keysrc.items()}
        ob=s.add(name,mat,np.array(vs),fs,w,lambda v:c,uvs=uv,keys=ks)
        if soft:n_=np.array(ns,float);n_/=np.maximum(np.linalg.norm(n_,axis=1,keepdims=True),1e-9);ob.data.normals_split_custom_set_from_vertices(np.stack([n_[:,0],-n_[:,2],n_[:,1]],-1).tolist())
        return ob
    def export(s,out):
        bpy.context.view_layer.update()
        # join by material => few draw calls
        by={}
        for o in s.obs: by.setdefault(o.data.materials[0].name,[]).append(o)
        for m,l in by.items():
            bpy.ops.object.select_all(action='DESELECT')
            for o in l:o.select_set(True)
            bpy.context.view_layer.objects.active=l[0]
            if len(l)>1:bpy.ops.object.join()
            l[0].name=m
            if m.startswith('mh_'):continue
            me=l[0].data;import bmesh;bm=bmesh.new();bm.from_mesh(me)
            if m not in('membrane','hair') and not m.startswith('mh_'): bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
            bm.to_mesh(me);bm.free()
        tri=0
        for o in bpy.data.objects:
            if o.type=='MESH': o.data.calc_loop_triangles();tri+=len(o.data.loop_triangles)
        bpy.ops.export_scene.gltf(filepath=out,export_format='GLB',export_vertex_color='ACTIVE',export_animations=False,export_morph=True,export_morph_normal=True,export_materials='EXPORT',export_all_influences=False,export_rest_position_armature=True)
        print('EXPORTED',s.name,tri,'tris')
