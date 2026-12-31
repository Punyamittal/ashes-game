"""Fixes how the neck is attached. The bottom of the neck used to follow only the neck joint, so its cut edge swung out of the
collar when a head bowed or turned. Now the base stays with the chest and the turn builds up along the neck; collar, scarf and
fur near the neck use the same rule, so skin and cloth move together. The skin above the collar also becomes a column that fits it. Works on finished GLBs (no Blender run).
usage: python tools/neckfix.py <out folder> name...   reads public/models. Refuses a model that is already done.
Run it last, after the model builders, prep_faces.py and atlas.py."""
import json,os,struct,sys
import numpy as np
def ss(a,b,v):
    t=np.clip((v-a)/(b-a),0,1);return t*t*(3-2*t)
def share(P,N,H):
    """neck part of the neck+chest weight. N,H = rest position of the neck and head joints"""
    k=(H[1]-N[1])/.09;z=(P[:,2]-N[2])/k;y=(P[:,1]-N[1])/k;lo=np.interp(z,[-.065,.065],[-.012,-.040]);return ss(0,1,(y-lo)/.085)
def column(P,F,pn,ph):
    """The skin used to swell to 9 cm just above a 6.5 to 7.8 cm collar. Lead the back and sides down as a column that fits inside it."""
    k=(ph[1]-pn[1])/.09;x,y,z=(P[:,0]-pn[0])/k,(P[:,1]-pn[1])/k+1.49,(P[:,2]-pn[2])/k-.003+.006;r=np.hypot(x,z);a=np.abs(np.degrees(np.arctan2(x,z)))
    A=np.arange(75,181,7.5);R=np.array([np.median(r[(np.abs(y-1.606)<.009)&(np.abs(a-c)<11)]) for c in A]);R=np.convolve(np.pad(R,1,'edge'),[.25,.5,.25],'valid')
    r0=np.where(a<75,.062,np.interp(a,A,R));f=ss(0,1,(a-60)/30);L=r0+(.0625-r0)*ss(0,1,(1.602-y)/.062);L=np.minimum(L,.0625)*f+.0625*(1-f)
    # soft minimum, so no crease where the limit starts
    h=.004;d=np.clip(.5+.5*(r-L)/h,0,1);n=r*(1-d)+L*d-h*d*(1-d);on=(y<1.602)&((a>62)|(y<1.53));n=np.where(on,np.minimum(n,r),r);g=n/np.maximum(r,1e-6);Q=P.copy();Q[:,0]=pn[0]+x*g*k;Q[:,2]=pn[2]+(z*g-.003)*k
    ch=np.abs(Q-P).max(1)>1e-5;_,w=np.unique(P.round(6),axis=0,return_inverse=True);w=w.ravel();N=np.zeros((w.max()+1,3));T=F.reshape(-1,3);c=np.cross(Q[T[:,1]]-Q[T[:,0]],Q[T[:,2]]-Q[T[:,0]]);[np.add.at(N,w[T[:,i]],c) for i in range(3)];N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12)
    near=np.zeros(len(P),bool);t=ch[T].any(1);near[T[t]]=True;return Q,N[w],near,float((r-n).max())
def model(src,dst):
    b=bytearray(open(src,'rb').read());n=struct.unpack('<I',b[12:16])[0];J=json.loads(b[20:20+n]);o0=20+n+8
    if J['asset'].get('extras',{}).get('neckFix'):raise SystemExit(src+' is already done')
    def view(i):
        a=J['accessors'][i];v=J['bufferViews'][a['bufferView']];w={'SCALAR':1,'VEC3':3,'VEC4':4,'MAT4':16}[a['type']];dt={5121:np.uint8,5123:np.uint16,5125:np.uint32,5126:np.float32}[a['componentType']];s=np.dtype(dt).itemsize*w;assert v.get('byteStride',s)==s
        return np.frombuffer(b,dt,a['count']*w,o0+v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,w)
    S=J['skins'][0];nm=[J['nodes'][q]['name'] for q in S['joints']];I=view(S['inverseBindMatrices']);pos=lambda q:np.linalg.inv(I[nm.index(q)].reshape(4,4).T.astype(float))[:3,3]
    C,N,H=[nm.index(q) for q in('chest','neck','head')];pn,ph=pos('neck'),pos('head');k=(ph[1]-pn[1])/.09;out={}
    for me in J['meshes']:
        for p in me['primitives']:
            m=J['materials'][p['material']]['name'];at=p['attributes'];skin=m.startswith('mh_face')
            if not(skin or m in('cloth','hair','skin','leather')) or 'JOINTS_0' not in at:continue
            P,Jo,We=view(at['POSITION']).astype(float),view(at['JOINTS_0']),view(at['WEIGHTS_0']);W=np.zeros((len(P),len(nm)));np.add.at(W,(np.arange(len(P))[:,None],Jo),We.astype(float));W0=W.copy()
            q=share(P,pn,ph);t=W[:,C]+W[:,N]
            if not skin:
                r=np.hypot(P[:,0]-pn[0],P[:,2]-pn[2])/k;q=q*(1-ss(.095,.17,r))
                if m!='skin':q=np.minimum(q,.85)
            if skin:
                Q,Nn,near,most=column(P,view(p['indices']).astype(int),pn,ph);view(at['POSITION'])[:]=Q;view(at['NORMAL'])[near]=Nn[near];a=J['accessors'][at['POSITION']];V=view(at['POSITION']);a['min'],a['max']=V.min(0).tolist(),V.max(0).tolist();print(f'  skin drawn in by up to {most*1000:.0f} mm')
            pick=(t>1e-4)&((P[:,1]-pn[1])/k>-.10)&(W[:,H]<.999)
            W[pick,N]=(t*q)[pick];W[pick,C]=(t*(1-q))[pick]
            o=np.argsort(-W,axis=1)[:,:4];w=np.take_along_axis(W,o,1);w/=w.sum(1,keepdims=True);o[w<1e-5]=0;w[w<1e-5]=0
            Jo[pick]=o[pick];We[pick]=w[pick];out[me['name']]=(int(pick.sum()),float(np.abs(W-W0).max()))
    J['asset'].setdefault('extras',{})['neckFix']=1;j=json.dumps(J,separators=(',',':')).encode();j+=b' '*(-len(j)%4);rest=bytes(b[20+n:])
    open(dst,'wb').write(struct.pack('<4sII',b'glTF',2,20+len(j)+len(rest))+struct.pack('<I4s',len(j),b'JSON')+j+rest);print(os.path.basename(src),'neck',pn.round(3),'head',ph.round(3),out)
if __name__=='__main__':
    O=sys.argv[1];os.makedirs(O,exist_ok=True)
    if os.path.abspath(O)==os.path.abspath('public/models'):raise SystemExit('write to another folder first, check it, then copy')
    for n in sys.argv[2:]:model(f'public/models/{n}.glb',f'{O}/{n}.glb')
