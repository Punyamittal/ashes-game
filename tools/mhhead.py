"""Head builder on the CC0 MakeHuman base mesh: age/gender/feature morphs, fitted proxies, expression shape keys."""
import os,gzip,math,random,json,numpy as np
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'makehuman');T=os.path.join(R,'mpfb','data','targets');A=os.path.join(R,'assets')
def obj(p):
    v=[];vt=[];f=[];g='';G=[]
    for l in open(p,encoding='utf8'):
        s=l.split()
        if not s:continue
        if s[0]=='v':v.append([float(x) for x in s[1:4]])
        elif s[0]=='vt':vt.append([float(x) for x in s[1:3]])
        elif s[0]=='g':g=' '.join(s[1:])
        elif s[0]=='f':f.append([(int(x.split('/')[0])-1,int(x.split('/')[1])-1 if '/' in x and x.split('/')[1] else 0) for x in s[1:]]);G.append(g)
    return np.array(v,np.float64),np.array(vt or [[0,0]]),f,G
def target(n):
    d={}
    for l in gzip.open(os.path.join(T,n+'.target.gz'),'rt'):
        s=l.split()
        if len(s)==4 and s[0]!='#':d[int(s[0])]=[float(x) for x in s[1:]]
    return np.array(list(d)),np.array(list(d.values()))
BV,BT,BF,BG=obj(os.path.join(R,'mpfb','data','3dobjs','base.obj'))
def apply(v,n,w):
    i,d=target(n)
    if len(i):v[i]+=d*w
class Proxy:
    def __init__(s,kind,name):
        d=os.path.join(A,kind,name);p=os.path.join(d,[f for f in os.listdir(d) if f.endswith('.mhclo')][0]);s.sc=[(0,1,1.)]*3;on=False;I=[];W=[];D=[];o=None
        for l in open(p,encoding='utf8'):
            q=l.split()
            if not q or q[0]=='#':continue
            if q[0] in('x_scale','y_scale','z_scale'):s.sc['xyz'.index(q[0][0])]=(int(q[1]),int(q[2]),float(q[3]))
            elif q[0]=='obj_file':o=q[1]
            elif q[0]=='verts':on=True
            elif on:
                if q[0].lstrip('-').isdigit() and len(q) in(1,9):
                    if len(q)==1:I.append([int(q[0])]*3);W.append([1,0,0]);D.append([0,0,0])
                    else:I.append([int(x) for x in q[:3]]);W.append([float(x) for x in q[3:6]]);D.append([float(x) for x in q[6:]])
                elif q[0] in('weights','delete_verts'):on=False
        s.I,s.W,s.D=np.array(I),np.array(W),np.array(D);v,s.vt,s.f,_=obj(os.path.join(d,o));assert len(v)==len(I),(name,len(v),len(I))
    def fit(s,v):
        k=np.array([abs(v[a][i]-v[b][i])/d for i,(a,b,d) in enumerate(s.sc)]);return (v[s.I]*s.W[...,None]).sum(1)+s.D*k
E_='expression/units/caucasian/'
KEYS={'blink':[(E_+'eye-left-closure',1),(E_+'eye-right-closure',1)],'open':[(E_+'mouth-open',1)],'smile':[(E_+'mouth-corner-puller',1)],'pucker':[(E_+'mouth-pursing',.6),(E_+'mouth-protusion',.4)],'frown':[(E_+'mouth-depression',1)],'part':[(E_+'mouth-parling',1)],
 'browUp':[(E_+'eyebrows-left-up',1),(E_+'eyebrows-right-up',1)],'browDown':[(E_+'eyebrows-left-down',1),(E_+'eyebrows-right-down',1)],'browIn':[(E_+'eyebrows-left-inner-up',1),(E_+'eyebrows-right-inner-up',1)],'squint':[(E_+'eye-left-slit',1),(E_+'eye-right-slit',1)]}
class Head:
    def __init__(s,c):
        v=BV.copy();g='female' if c.get('fem') else 'male'
        for age,w in c['age'].items():
            for eth,e in c.get('eth',{'caucasian':1}).items():apply(v,f'macrodetails/{eth}-{g}-{age}',w*e)
            apply(v,f'macrodetails/universal-{g}-{age}-{c.get("build","averagemuscle-averageweight")}',w)
        for n,w in c.get('shape',{}).items():
            for m in ([n.replace('*','l',1),n.replace('*','r',1)] if '*' in n else [n]):apply(v,m,w)
        gr=json.load(open(os.path.join(R,'mpfb','data','mesh_metadata','basemesh_vertex_groups.json')));J=lambda n,v:np.mean([v[i] for a,b in gr[n] for i in range(a,b+1)],0)
        s.v=v;le,re=J('joint-l-eye',v),J('joint-r-eye',v);s.sg=1 if le[0]>0 else -1;mid=(le+re)/2;s.k=c.get('scale',.1)
        body=v[:13380];top=body[:,1].max();k=s.k*(.232/((top-(J('joint-mouth',v)[1]-.45))*s.k)) if False else s.k
        s.off=np.array([0,1.6965,.071])-mid*k;s.k=k;s.map=lambda x:np.asarray(x)*k+s.off
        s.eyeL,s.eyeR=s.map(le),s.map(re);s.mouth=s.map(J('joint-mouth',v));s.neck=s.map(J('joint-neck',v))
        s.kv={}
        for n,l in KEYS.items():
            u=v.copy()
            for t,w in l:apply(u,t,w)
            s.kv[n]=u
    def base(s):
        P=s.map(s.v);keep=[]
        ax=-.018;r=np.hypot(P[:,0],P[:,2]-ax);t=np.clip((1.555-P[:,1])/.05,0,1);lim=np.where(P[:,1]<1.56,.062+.034*(1-t),9);q=np.minimum(1,lim/np.maximum(r,1e-6));P[:,0]*=q;P[:,2]=ax+(P[:,2]-ax)*q
        P0=s.map(s.v)
        for f,g in zip(BF,BG):
            if g!='body':continue
            q=P[[i for i,_ in f]];c=q.mean(0)
            if P0[[i for i,_ in f]].mean(0)[1]<1.455:continue
            keep.append(f)
        return s.pack(P,{n:s.map(u)-P0 for n,u in s.kv.items()},keep,BT)
    @staticmethod
    def pack(P,K,faces,vt):
        used=sorted({i for f in faces for i,_ in f});r={o:n for n,o in enumerate(used)};return P[used],{n:d[used] for n,d in K.items()},[[r[i] for i,_ in f] for f in faces],[vt[t] for f in faces for _,t in f],used
    def proxy(s,kind,name,filt=None):
        p=Proxy(kind,name);P=s.map(p.fit(s.v));K={n:s.map(p.fit(u))-P for n,u in s.kv.items()};f=[q for q in p.f if filt is None or filt(P[[i for i,_ in q]].mean(0))];return s.pack(P,K,f,p.vt)
def weights(v):
    t=np.clip((v[:,1]-np.interp(v[:,2],[-.08,.05],[1.555,1.505]))/.075,0,1);t=t*t*(3-2*t);return {'neck':1-t,'head':t}
