"""Packs the parts of the MakeHuman body skin that a head really uses into a 1024x2048 picture (was 2048x2048).
Rewrites the face UVs inside the finished GLB, so no Blender run is needed. The head keeps full sharpness, the neck 94%.
usage: python tools/atlas.py <out folder> name...     reads public/, writes <out>/models/*.glb and <out>/tex/chars/*_{skin,nor}.jpg
Refuses a model that is already packed. Run it after build-models.sh and prep_faces.py."""
import json,os,struct,sys
import numpy as np
from PIL import Image
W,H,PAD=1024,2048,10
# source box in a 2048 px picture (x0,y0,x1,y1) -> target corner and scale
PARTS={'head':((1313,373,2035,1744),(14,14),1.),'neck':((245,52,1301,676),(14,1408),.94),'mouth':((1550,1767,1892,2024),(766,14),.70),'eyeA':((23,750,158,927),(766,214),1.),'eyeB':((175,750,310,927),(766,411),1.)}
T=6 # points this far outside a box still land on copied padding
def remap(U):
    P=U*2048;out=np.full(U.shape,np.nan)
    for (x0,y0,x1,y1),(tx,ty),s in PARTS.values():
        k=(P[:,0]>=x0-T)&(P[:,0]<=x1+T)&(P[:,1]>=y0-T)&(P[:,1]<=y1+T);out[k]=(P[k]-[x0,y0])*s+[tx,ty]
    if np.isnan(out).any():raise SystemExit(f'{int(np.isnan(out[:,0]).sum())} UV points fall outside the known parts')
    return out/[W,H]
def pack(im):
    k=im.size[0]/2048;out=Image.new('RGB',(round(W*k),round(H*k)),tuple(int(c) for c in np.asarray(im).reshape(-1,3).mean(0)))
    for (x0,y0,x1,y1),(tx,ty),s in PARTS.values():
        p=PAD;box=(max(0,x0-p),max(0,y0-p),min(2048,x1+p),min(2048,y1+p));q=[(tx+(box[0]-x0)*s),(ty+(box[1]-y0)*s),(tx+(box[2]-x0)*s),(ty+(box[3]-y0)*s)];d=[round(v*k) for v in q]
        # exact source area for the rounded target, so nothing shifts by part of a pixel
        src=[(x0+(d[0]/k-tx)/s)*k,(y0+(d[1]/k-ty)/s)*k,(x0+(d[2]/k-tx)/s)*k,(y0+(d[3]/k-ty)/s)*k];src=[max(0,src[0]),max(0,src[1]),min(im.size[0],src[2]),min(im.size[1],src[3])]
        out.paste(im.resize((d[2]-d[0],d[3]-d[1]),Image.LANCZOS,box=src),(d[0],d[1]))
    return out
def model(src,dst):
    b=bytearray(open(src,'rb').read());n=struct.unpack('<I',b[12:16])[0];J=json.loads(b[20:20+n]);bin0=20+n+8
    if J['asset'].get('extras',{}).get('skinAtlas'):raise SystemExit(src+' is already packed')
    M=[m['name'] for m in J['materials']];use={}
    for me in J['meshes']:
        for p in me['primitives']:use.setdefault(p['attributes'].get('TEXCOORD_0'),[]).append(M[p['material']])
    done=[]
    for i,ms in use.items():
        if not any(m.startswith('mh_face') for m in ms):continue
        assert all(m.startswith('mh_face') for m in ms),'UVs shared with another part'
        a=J['accessors'][i];v=J['bufferViews'][a['bufferView']];assert a['componentType']==5126;st=v.get('byteStride') or 8;o=bin0+v.get('byteOffset',0)+a.get('byteOffset',0)
        U=np.array([struct.unpack_from('<2f',b,o+k*st) for k in range(a['count'])]);N=remap(U)
        for k,(x,y) in enumerate(N):struct.pack_into('<2f',b,o+k*st,x,y)
        if 'min' in a:a['min'],a['max']=np.float32(N).min(0).tolist(),np.float32(N).max(0).tolist()
        done.append((U,N))
    J['asset'].setdefault('extras',{})['skinAtlas']=[W,H];j=json.dumps(J,separators=(',',':')).encode();j+=b' '*(-len(j)%4);rest=bytes(b[20+n:]);out=struct.pack('<4sII',b'glTF',2,12+8+len(j)+len(rest))+struct.pack('<I4s',len(j),b'JSON')+j+rest
    open(dst,'wb').write(out);return done
if __name__=='__main__':
    O=sys.argv[1];os.makedirs(O+'/models',exist_ok=True);os.makedirs(O+'/tex/chars',exist_ok=True)
    if os.path.abspath(O)==os.path.abspath('public'):raise SystemExit('write to another folder first, check it, then copy')
    for n in sys.argv[2:]:
        uv=model(f'public/models/{n}.glb',f'{O}/models/{n}.glb')
        for k,q in(('skin',92),('nor',90)):
            A=Image.open(f'public/tex/chars/{n}_{k}.jpg').convert('RGB')
            if A.size[0]!=A.size[1]:raise SystemExit(n+' picture is already packed')
            f=f'{O}/tex/chars/{n}_{k}.jpg';pack(A).save(f,quality=q,subsampling=0);B=Image.open(f).convert('RGB');a_,b_=np.asarray(A,float),np.asarray(B,float);D=[]
            def g(I,c):
                x=np.clip(c[:,0]*I.shape[1]-.5,0,I.shape[1]-1.001);y=np.clip(c[:,1]*I.shape[0]-.5,0,I.shape[0]-1.001);i,j=x.astype(int),y.astype(int);u,v=(x-i)[:,None],(y-j)[:,None]
                return (I[j,i]*(1-u)+I[j,i+1]*u)*(1-v)+(I[j+1,i]*(1-u)+I[j+1,i+1]*u)*v
            for U,N in uv:D.append(np.abs(g(a_,U)-g(b_,N)).mean(1))
            D=np.concatenate(D);print(f'{n:8} {k:4} {A.size[0]}x{A.size[1]} -> {B.size[0]}x{B.size[1]}  colour difference at {len(D)} face points: mean {D.mean():.2f}, 99% under {np.percentile(D,99):.1f}, worst {D.max():.1f} of 255')
