"""Rime golem: broken granite slabs, each split along flat faces, with bedding lines, cracks, contact shading and settled snow."""
import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from sculpt import *
def _h(i):
    n=(i[...,0]*374761393+i[...,1]*668265263+i[...,2]*2147483647+1013)&0xffffffff;n=((n^(n>>13))*1274126177)&0xffffffff;return ((n^(n>>16))&0xffff)/65535.
def vnoise(P):
    P=np.asarray(P,np.float64);i=np.floor(P).astype(np.int64);f=P-i;f=f*f*(3-2*f);o=0
    for x in(0,1):
        for y in(0,1):
            for z in(0,1):
                w=(f[...,0] if x else 1-f[...,0])*(f[...,1] if y else 1-f[...,1])*(f[...,2] if z else 1-f[...,2]);o=o+w*_h(i+np.array([x,y,z]))
    return o*2-1
def fbm(P,n=4,g=.5):
    a=1;o=0;t=0
    for k in range(n):o=o+a*vnoise(P*2.03**k+k*17.3);t+=a;a*=g
    return o/t
def rot(ax,ay,az):
    cx,sx,cy,sy,cz,sz=math.cos(ax),math.sin(ax),math.cos(ay),math.sin(ay),math.cos(az),math.sin(az)
    return np.array([[1,0,0],[0,cx,-sx],[0,sx,cx]])@np.array([[cy,0,sy],[0,1,0],[-sy,0,cy]])@np.array([[cz,-sz,0],[sz,cz,0],[0,0,1]])
class Slab:
    """convex block: an ellipsoid cut by flat fracture planes, in its own turned frame"""
    def __init__(s,c,r,bone,rng,turn=(0,0,0),planes=13,box=.5):
        s.c=np.array(c,float);s.r=np.array(r,float);s.bone=bone;s.R=rot(*turn);s.o=rng.uniform(0,90,3);N=[];H=[]
        for a in range(3):
            for q in(1,-1):n=rng.normal(0,.16,3);n[a]+=q;N.append(n/np.linalg.norm(n));H.append(rng.uniform(.80,.95))
        for _ in range(planes):n=rng.normal(size=3);n/=np.linalg.norm(n);N.append(n);H.append(rng.uniform(.80,1.0)*(1+.18*box))
        s.N,s.H=np.array(N),np.array(H);s.bed=rot(rng.uniform(-.35,.35),0,rng.uniform(-.35,.35))[1]
    def field(s,P,band):
        # detail is only worked out in the thin band where the surface can be
        F=P.reshape(-1,3);o=s.d(F,False);k=np.nonzero(np.abs(o)<band*.6+.075)[0];o[k]=s.d(F[k]);return o.reshape(P.shape[:-1])
    def d(s,P,detail=True):
        L=(P-s.c)@s.R;q=L/s.r;v=q@s.N.T-s.H;m=float(s.r.min());k=.035
        x=v.max(-1);e=x+(k*np.log(np.exp((v-x[...,None])/k).sum(-1))*.55 if detail else 0)
        e=np.maximum(e,(np.linalg.norm(q,axis=-1)-1.22))*m
        if detail:
            W=P+s.o;e=e+.030*fbm(W*4.2,4)*min(1,m/.18)
            b=(P@s.bed)*15+1.6*vnoise(W*2.6);e=e+.0085*np.abs(np.sin(b))**6*min(1,m/.15)                       # bedding planes weathered back
            c=np.abs(vnoise(W*3.1+5)+.35*vnoise(W*7.7));e=e+.026*np.exp(-(c/.045)**2)*min(1,m/.18)               # cracks
            e=e+.0045*fbm(W*21,2)
        return e
    def grid(s,vox):
        e=np.abs(s.R)@s.r*1.25+vox*4;lo,hi=s.c-e,s.c+e;n=np.ceil((hi-lo)/vox).astype(int);ax=[lo[i]+vox*np.arange(n[i]) for i in range(3)]
        P=np.stack(np.meshgrid(*ax,indexing='ij'),-1);return lo,np.clip(s.field(P.astype(np.float32),vox*4),-vox*4,vox*4).astype(np.float32)
    @staticmethod
    def poly(vox,lo,D):
        g=openvdb.FloatGrid(background=float(vox*4));g.copyFromArray(D);v,t,q=g.convertToPolygons(0.,0.);return np.asarray(v)*vox+lo,[tuple(f) for f in t]+[tuple(f) for f in q]
def golem(out):
    b={'hips':(None,(0,1.15,0)),'spine':('hips',(0,1.35,0)),'chest':('spine',(0,1.62,0)),'neck':('chest',(0,2.12,.08)),'head':('neck',(0,2.2,.12))}
    for s,q in((1,'L'),(-1,'R')):b.update({'upperArm'+q:('chest',(.62*s,2.0,0)),'lowerArm'+q:('upperArm'+q,(.70*s,1.38,0)),'hand'+q:('lowerArm'+q,(.72*s,.78,.04)),'upperLeg'+q:('hips',(.27*s,1.08,0)),'lowerLeg'+q:('upperLeg'+q,(.31*s,.60,.02)),'foot'+q:('lowerLeg'+q,(.32*s,.16,0))})
    M=Model('golem',b);rng=np.random.default_rng(11);random.seed(11);S=[]
    def R(c,r,bone,turn=(0,0,0),tris=1500,vox=None,**k):S.append((Slab(c,r,bone,rng,turn,**k),tris,vox or max(.011,min(r)/12)))
    # torso: a wedge of big slabs leaning over the hips
    R((0,1.80,-.06),(.54,.40,.36),'chest',(.12,0,.03),5200);R((.25,1.86,.23),(.27,.25,.17),'chest',(-.15,.30,-.12),2300);R((-.26,1.84,.24),(.28,.26,.16),'chest',(-.12,-.32,.10),2300)
    R((.42,2.12,-.13),(.33,.26,.33),'chest',(.1,.1,-.38),2800);R((-.44,2.14,-.12),(.36,.29,.33),'chest',(.1,-.2,.34),2800)
    R((.05,2.17,-.33),(.36,.33,.21),'chest',(-.35,.1,.12),2600);R((-.16,1.86,-.38),(.33,.27,.15),'chest',(.2,-.15,-.2),1700);R((.24,1.72,-.33),(.27,.24,.15),'chest',(.25,.2,.1),1500)
    R((.02,1.52,.15),(.28,.13,.19),'spine',(.1,.05,.06),1400);R((0,1.40,-.04),(.33,.20,.27),'spine',(0,.2,-.05),1900);R((-.03,1.36,.19),(.23,.11,.14),'spine',(-.05,-.1,-.08),1000)
    R((0,1.12,-.02),(.39,.20,.28),'hips',(0,0,.04),2200);R((.02,1.03,.22),(.21,.17,.10),'hips',(-.2,.1,-.05),1000);R((0,1.05,-.27),(.25,.19,.11),'hips',(.2,0,.1),900)
    # head: heavy brow over deep sockets, broken nose, jaw slab
    H=.0115;R((0,2.33,.155),(.185,.185,.185),'head',(.1,0,.04),2600,H);R((.012,2.405,.315),(.215,.058,.105),'head',(.22,.03,-.05),1500,H);R((.125,2.255,.315),(.075,.080,.085),'head',(0,.35,.1),800,H);R((-.128,2.258,.31),(.078,.084,.085),'head',(0,-.3,-.16),800,H)
    R((.004,2.300,.365),(.040,.085,.060),'head',(-.22,0,.06),600,H);R((0,2.145,.285),(.165,.070,.150),'head',(.12,.02,-.04),1500,H);R((0,2.215,.33),(.105,.028,.075),'head',(.05,0,.05),500,H)
    for s in(1,-1):
        q='L' if s>0 else 'R';j=lambda a=.18:float(rng.uniform(-a,a));k=1.05 if s<0 else 1.
        R((.68*s,2.01,-.01),(.29*k,.27*k,.29*k),'upperArm'+q,(j(),j(),-.25*s),2600);R((.70*s,1.66,.0),(.175,.25,.18),'upperArm'+q,(j(),j(),j(.1)),1500);R((.755*s,1.74,.12),(.12,.17,.10),'upperArm'+q,(j(),.3*s,j()),700)
        R((.70*s,1.385,-.04),(.165,.145,.175),'lowerArm'+q,(j(),j(),j()),1000);R((.715*s,1.11,.02),(.235*k,.30*k,.245*k),'lowerArm'+q,(j(.1),j(),j(.1)),2600);R((.875*s,1.17,.0),(.085,.27,.19),'lowerArm'+q,(j(.1),j(.1),.10*s),1200);R((.71*s,1.02,.215),(.17,.22,.075),'lowerArm'+q,(-.1,j(),j()),1000)
        R((.72*s,.69,.05),(.195*k,.155*k,.215*k),'hand'+q,(j(),j(),j()),1500)
        for i in range(4):
            z=.215-.125*i;R(((.755+.012*(i%2))*s,.535,.05+z*.88),(.078,.105,.062),'hand'+q,(j(.1),j(.2),.16*s),420,.0105);R((.690*s,.440,.05+z*.86),(.080,.066,.058),'hand'+q,(j(.1),j(.2),-.35*s),340,.0105)
        R((.565*s,.615,.215),(.065,.115,.070),'hand'+q,(-.35,0,.42*s),420,.0105)
        R((.28*s,.88,.0),(.215,.26,.235),'upperLeg'+q,(j(.1),j(),.04*s),2000);R((.30*s,.92,.20),(.15,.19,.075),'upperLeg'+q,(-.12,j(),j()),800)
        R((.305*s,.615,.135),(.135,.12,.105),'lowerLeg'+q,(.1,j(),j()),800);R((.32*s,.41,-.01),(.205,.245,.215),'lowerLeg'+q,(j(.1),j(),j(.06)),1800);R((.335*s,.37,.17),(.13,.19,.07),'lowerLeg'+q,(-.1,j(),j()),700)
        R((.33*s,.125,.03),(.215,.125,.245),'foot'+q,(0,.08*s,0),1300)
        for i in range(3):R(((.215+.115*i)*s,.082,.30-.02*abs(i-1)),(.066,.080,.115),'foot'+q,(.12,(.18*(i-1))*s,j(.1)),420,.0105)
    # rubble wedged into the joints hides the gaps when limbs move
    for c,bone,n,sp in(((0,2.12,.06),'neck',7,(.20,.06,.13)),((0,1.62,0),'spine',9,(.34,.07,.24)),((0,1.25,0),'hips',7,(.28,.06,.22)),*[((.70*s,1.50,0),'upperArm'+q,4,(.10,.05,.10)) for s,q in((1,'L'),(-1,'R'))],*[((.31*s,.66,-.03),'upperLeg'+q,4,(.12,.05,.12)) for s,q in((1,'L'),(-1,'R'))],*[((.72*s,.84,.04),'hand'+q,4,(.12,.04,.12)) for s,q in((1,'L'),(-1,'R'))]):
        for _ in range(n):p=np.array(c)+rng.uniform(-1,1,3)*sp;r=rng.uniform(.055,.105);R(p,(r*1.2,r*.85,r),bone,tuple(rng.uniform(-1,1,3)),170,.013)
    A=[x[0] for x in S]
    def col(sl):
        def f(v):
            # outward direction from the rounded block, then how much open air is 5 and 14 cm away from the whole body
            e=.012;n=np.stack([sl.d(v+np.eye(3)[i]*e,False)-sl.d(v-np.eye(3)[i]*e,False) for i in range(3)],-1);n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-6)
            near=[x for x in A if x.r.min()>.05 and np.linalg.norm(x.c-sl.c)<x.r.max()+sl.r.max()+.12]
            def air(h):p=v+n*h;return np.clip(np.min([x.d(p,False) for x in near],0)/h,0,1)
            ao=.30+.70*(.45*air(.05)+.55*air(.14));W=v+sl.o;c=np.abs(vnoise(W*3.1+5)+.35*vnoise(W*7.7));ao=ao*(1-.55*np.exp(-(c/.06)**2))
            t=fbm(v*2.3+sl.o,3);base=np.array([.46,.47,.50])*(1+.30*t[:,None]);warm=smooth(.10,.45,fbm(v*3.7+31,3))[:,None];base=base*(1-warm*.45)+np.array([.44,.36,.29])*warm*.45
            up=smooth(.52,.86,n[:,1]+.22*fbm(v*7+9,3))*smooth(.35,.75,air(.14));frost=.30*smooth(-.1,.5,fbm(v*13+3,2))*smooth(.0,.6,n[:,1]);sn=np.maximum(up,frost)[:,None]
            return np.clip(base*ao[:,None]*(1-sn)+np.array([.93,.95,.98])*(.55+.45*ao[:,None])*sn,0,1)
        return f
    import time;t0=time.time()
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(6) as X:
        D=list(X.map(lambda q:q[0].grid(q[2]),S));print('stone fields',round(time.time()-t0,1),flush=True);Y=[Slab.poly(q[2],*d) for q,d in zip(S,D)];C=list(X.map(lambda q:col(q[0])(q[1][0]),[(a[0],y) for a,y in zip(S,Y)]));print('stone colours',sum(len(y[0]) for y in Y),round(time.time()-t0,1),flush=True)
    for (sl,tris,vox),(v,f),c in zip(S,Y,C):M.add('r','golemrock',v,f,sl.bone,lambda _:c,int(tris*.72),uv=1.)
    print('stones',len(S),round(time.time()-t0,1),'s')
    ic=[]
    def shard(p,d,L,w,bone):p,d=np.array(p,float),np.array(d,float);d/=np.linalg.norm(d);ic.append(([p-d*.06,p+d*L*.62,p+d*L],[w,w*.8,.003],bone))
    for x,y,z,L,w in((.10,2.38,-.38,.46,.062),(-.10,2.36,-.44,.36,.050),(.26,2.30,-.36,.33,.048),(-.28,2.32,-.34,.42,.058),(.02,2.24,-.52,.30,.042),(.40,2.30,-.22,.24,.040),(-.46,2.36,-.20,.28,.044),(.20,2.14,-.48,.22,.034),(-.24,2.12,-.50,.25,.036)):
        shard((x,y-.06,z+.05),(x*1.1+random.uniform(-.15,.15),1,-.55+random.uniform(-.2,.15)),L,w,'chest')
        for _ in range(2):shard((x+random.uniform(-.06,.06),y-.08,z+.05+random.uniform(-.04,.04)),(x*1.6+random.uniform(-.5,.5),1,-.7+random.uniform(-.4,.3)),L*random.uniform(.3,.55),w*.55,'chest')
    for s in(1,-1):
        q='L' if s>0 else 'R'
        for i in range(4):shard((.93*s,1.33-.10*i,-.06+.03*i),(.9*s,.55,-.25),.15+.05*(i%2),.030,'lowerArm'+q)
        for i in range(5):shard(((.62+.06*i)*s,.90+random.uniform(-.02,.03),-.12+.02*i),(0,-1,0),random.uniform(.07,.16),.013,'lowerArm'+q)
    for i in range(6):shard((-.13+.052*i,2.105,.33-.03*abs(i-2.5)),(0,-1,.05),random.uniform(.05,.12),.010,'head')
    M.spike('ic','ice',ic,seg=6)
    for p in M.obs[-1].data.polygons:p.use_smooth=False
    G=SDF();G.cone((.052,2.316,.330),(.100,2.330,.318),.0085,.0100,'head',.001).cone((-.052,2.316,.330),(-.100,2.330,.318),.0085,.0100,'head',.001);M.sdf('g','frostglow',G,.005)
    # cold light inside the chest shows only through the gaps between slabs
    K=SDF();K.ball((0,1.80,.13),(.11,.15,.10),'chest',.02).ball((0,1.62,.03),(.13,.05,.11),'chest',.03);M.sdf('k','frostglow',K,.018)
    M.export(out)
if __name__=='__main__':a=sys.argv[-1];golem(a if a.endswith('.glb') else os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','public','models','golem.glb'))
