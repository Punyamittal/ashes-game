"""Animals: wolf, stag (hind = same model without antlers), ibex, raven, eagle. Same pipeline as creatures.py.
usage: blender -b --factory-startup -noaudio --python-exit-code 3 -P tools/creatures2.py -- wolf stag ibex raven eagle
Game coords: x = left, y = up, z = front, metres. Vertex colour alpha = fur length / 0.10 m (read by creatures2.js)."""
import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from sculpt import *;import bmesh
OUT=os.environ.get('AOH_MODELS') or os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','public','models')
MINE={'wolf','stag','ibex','raven','eagle'}      # only these names may ever be written
A=np.array
def out(n):assert n in MINE;return os.path.join(OUT,n+'.glb')
def mir(p,s):return (p[0]*s,p[1],p[2])
def hat(v,pts,names,soft=.5):
    """Smooth weights along a joint chain: vertex -> arc length on the polyline -> blend of neighbouring bones."""
    P=A(pts,float);seg=P[1:]-P[:-1];L=np.linalg.norm(seg,axis=1);cum=np.concatenate([[0],np.cumsum(L)])
    best=np.full(len(v),1e9);t=np.zeros(len(v))
    for i in range(len(seg)):
        k=((v-P[i])@seg[i])/L[i]**2;lo=-9 if i==0 else 0;hi=9 if i==len(seg)-1 else 1;k=np.clip(k,lo,hi)
        d=np.linalg.norm(v-(P[i]+k[:,None]*seg[i]),axis=1);m=d<best;best[m]=d[m];t[m]=cum[i]+k[m]*L[i]
    W={n:np.zeros(len(v)) for n in names}
    # bone i owns [cum[i],cum[i+1]]; around each joint blend over soft * the shorter neighbour
    own=np.ones((len(v),len(names)))
    for i in range(1,len(names)):
        r=soft*min(L[i-1],L[i] if i<len(L) else L[i-1]);k=smooth(cum[i]-r,cum[i]+r,t);own[:,i]*=k
        for j in range(i):own[:,j]*=1-k
    for i,n in enumerate(names):W[n]=own[:,i]
    return W
def rechain(v,W,chain):
    """Hand all weight that belongs to the bones of a chain back out along that chain, smoothly."""
    names=[n for n,_ in chain];tot=sum(W.get(n,0) for n in names)
    pts=[p for _,p in chain];pts.append(tuple(2*A(pts[-1])-A(pts[-2])))
    H=hat(v,pts,names)
    for n in names:W[n]=tot*H[n]
    return W
def furlen(ob,f):
    me=ob.data;n=len(me.vertices);co=np.empty(n*3,np.float32);me.vertices.foreach_get('co',co);co=co.reshape(-1,3);v=np.stack([co[:,0],co[:,2],-co[:,1]],1)
    ca=me.color_attributes['Col'];c=np.empty(n*4,np.float32);ca.data.foreach_get('color',c);c=c.reshape(-1,4);c[:,3]=np.clip(f(v)/.10,0,1);ca.data.foreach_set('color',c.ravel())
def near(v,c,r):return np.exp(-(((v-A(c))/A(r))**2).sum(1))
def nz(v,f,seed=0.):return A([noise.fractal(Vector((x[0]*f+seed,x[1]*f,x[2]*f)),1.,2.,4) for x in v])
def lerp(a,b,t):t=np.asarray(t)[:,None];return a*(1-t)+b*t
def ball(M,mat,c,r,bone,col,n=3):
    bm=bmesh.new();bmesh.ops.create_icosphere(bm,subdivisions=n,radius=1);v=A([x.co[:] for x in bm.verts]);f=[[y.index for y in x.verts] for x in bm.faces];bm.free()
    return M.add('b',mat,v*A(r)+A(c),f,bone,(lambda p:col((p-A(c))/A(r))) if callable(col) else col)
def eyes(M,c,r,d,iris,slit=False,bone='head'):
    for s in(1,-1):
        q=A(mir(d,s));q=q/np.linalg.norm(q);cc=mir(c,s)
        def col(u):
            a=u@q;y=u[:,1]-q[1]*a;k=np.linalg.norm(u-a[:,None]*q,axis=1);ir=smooth(.80,.72,k)*(a>0);pu=smooth(.40,.32,np.sqrt(((u-a[:,None]*q)[:,1]*(1.9 if slit else 1))**2+(k**2-y**2).clip(0)*(.5 if slit else 1)))*(a>0)
            return lerp(lerp(np.tile([.05,.04,.035],(len(u),1)),np.tile(iris,(len(u),1)),ir),np.tile([.01,.01,.012],(len(u),1)),pu)
        ball(M,'gloss',cc,(r,r,r),bone,col,4)

# ------------------------------------------------------------------ quadrupeds
def quad_bones(J):
    b={'hips':(None,J['hips']),'spine1':('hips',J['spine1']),'spine2':('spine1',J['spine2']),'chest':('spine2',J['chest']),'neck0':('chest',J['neck0']),'neck1':('neck0',J['neck1']),'head':('neck1',J['head']),'jaw':('head',J['jaw'])}
    pr='hips'
    for i,p in enumerate(J['tail'][:-1]):b['tail%d'%i]=(pr,p);pr='tail%d'%i
    for s,q in((1,'L'),(-1,'R')):
        m=lambda k:mir(J[k],s)
        b.update({'ear'+q:('head',m('ear')),'scap'+q:('chest',m('scap')),'hum'+q:('scap'+q,m('shoulder')),'rad'+q:('hum'+q,m('elbow')),'car'+q:('rad'+q,m('wrist')),'paw'+q:('car'+q,m('fknuckle')),
            'fem'+q:('hips',m('hip')),'tib'+q:('fem'+q,m('knee')),'met'+q:('tib'+q,m('hock')),'toe'+q:('met'+q,m('hknuckle'))})
    return b
def spinechain(J):return [('hips',J['hips']),('spine1',J['spine1']),('spine2',J['spine2']),('chest',J['chest']),('neck0',J['neck0']),('neck1',J['neck1']),('head',J['head'])]
def body(M,S,J,vox,col,fl,tris,disp=None,soft=.022):
    v,f,W=S.mesh(vox,disp,soft);v=v.astype(float)
    rechain(v,W,spinechain(J));rechain(v,W,[('tail%d'%i,p) for i,p in enumerate(J['tail'][:-1])])
    # laplacian smoothing of weights removes hard seams at shoulder and hip
    n=len(v);e=np.array([(a,b) for q in f for a,b in zip(q,q[1:]+q[:1])]);names=list(W);X=np.stack([np.broadcast_to(np.asarray(W[k],float),(n,)) for k in names],1);X/=X.sum(1,keepdims=True)
    deg=np.bincount(e.ravel(),minlength=n)[:,None].clip(1)
    for _ in range(int(.018/vox*7)):
        Y=np.zeros_like(X);np.add.at(Y,e[:,0],X[e[:,1]]);np.add.at(Y,e[:,1],X[e[:,0]]);X=.4*X+.6*Y/deg
    ob=M.add('body','fur',v,f,{k:X[:,i] for i,k in enumerate(names)},col,tris,1.);furlen(ob,fl);return ob

def wolf():
    J=dict(hips=(0,.755,-.385),spine1=(0,.775,-.21),spine2=(0,.755,-.02),chest=(0,.745,.17),neck0=(0,.775,.37),neck1=(0,.865,.53),head=(0,.965,.665),jaw=(0,.935,.725),
        tail=[(0,.780,-.525),(0,.715,-.635),(0,.61,-.71),(0,.49,-.75),(0,.375,-.76),(0,.27,-.745)],ear=(.052,1.045,.665),
        scap=(.060,.835,.27),shoulder=(.088,.625,.405),elbow=(.092,.475,.255),wrist=(.088,.215,.285),fknuckle=(.088,.055,.315),
        hip=(.078,.725,-.400),knee=(.100,.485,-.270),hock=(.092,.250,-.500),hknuckle=(.092,.052,-.440))
    M=Model('wolf',quad_bones(J));random.seed(4);S=SDF()
    # trunk: deep narrow chest, tucked loin
    S.cone((0,.655,.27),(0,.670,.02),.170,.158,'chest',.05,sq=(.76,1.12,1)).cone((0,.695,.02),(0,.742,-.33),.140,.108,'spine1',.08,sq=(.84,1.05,1)).ball((0,.740,-.405),(.105,.112,.145),'hips',.06)
    S.ball((0,.805,.24),(.055,.062,.15),'chest',.06).ball((0,.605,.385),(.080,.120,.095),'chest',.06)
    S.cone((0,.735,.33),J['neck1'],.146,.118,'neck0',.07,sq=(.84,1.1,1)).cone(J['neck1'],(0,.960,.65),.114,.090,'neck1',.05,sq=(.86,1.05,1))
    # head: broad cheeks, low stop, long muzzle
    S.ball((0,.987,.695),(.072,.062,.085),'head',.035).ball((0,.955,.685),(.092,.068,.062),'head',.04).cone((0,.972,.755),(0,.951,.892),.050,.0315,'head',.03,sq=(.90,.90,1)).ball((0,.956,.900),(.028,.024,.022),'head',.015)
    for s,q in((1,'L'),(-1,'R')):
        m=lambda *p:mir(p,s)
        S.ball(m(.034,1.009,.752),(.022,.0125,.027),'head',.012).ball(m(.037,.994,.768),(.013,.010,.014),'head',.008,sub=True)
        S.ball(m(.070,.735,.315),(.042,.125,.085),'scap'+q,.05).ball(m(.080,.640,.385),(.045,.065,.065),'hum'+q,.04).cone(m(*J['shoulder']),m(*J['elbow']),.072,.054,'hum'+q,.035).ball(m(.094,.490,.235),(.024,.030,.032),'hum'+q,.03)
        S.cone(m(*J['elbow']),m(.089,.33,.272),.048,.036,'rad'+q,.03).cone(m(.089,.33,.272),m(*J['wrist']),.036,.0275,'rad'+q,.02).ball(m(.088,.215,.288),(.025,.026,.026),'car'+q,.015)
        S.cone(m(*J['wrist']),m(*J['fknuckle']),.0275,.0270,'car'+q,.015)
        S.ball(m(.070,.635,-.365),(.060,.155,.150),'fem'+q,.07).cone(m(*J['hip']),m(*J['knee']),.100,.066,'fem'+q,.05).ball(m(.098,.490,-.268),(.044,.050,.044),'tib'+q,.04)
        S.cone(m(*J['knee']),m(.097,.365,-.385),.062,.043,'tib'+q,.04).cone(m(.097,.365,-.385),m(*J['hock']),.043,.0255,'tib'+q,.02).cone(m(.092,.264,-.530),m(.094,.36,-.425),.016,.018,'tib'+q,.02).ball(m(.092,.258,-.520),(.021,.027,.024),'met'+q,.018)
        S.cone(m(*J['hock']),m(*J['hknuckle']),.0265,.0255,'met'+q,.015)
        for k,z,bn in((.088,.345,'paw'),(.092,-.413,'toe')):
            S.ball(m(k,.032,z-.018),(.037,.030,.044),bn+q,.014)
            for i,x in enumerate((-.024,-.009,.009,.024)):S.ball(m(k+x,.024,z+(.018 if i in(0,3) else .034)),(.0135,.022,.027),bn+q,.006)
    S.chain(J['tail'],[.030,.036,.040,.038,.028,.010],['tail%d'%i for i in range(5)],.03)
    back=A((.175,.180,.195));fl=A((.40,.405,.415));lt=A((.70,.705,.70));dk=A((.085,.088,.10))
    def col(v):
        n=nz(v,9)*.5+nz(v,34,5.)*.5;y=v[:,1]+n*.045;z=v[:,2];top=np.interp(z,[-.6,-.4,0,.3,.5,.7],[.76,.80,.80,.82,.90,1.03]);legs=smooth(.52,.40,y)
        c=lerp(np.tile(lt,(len(v),1)),np.tile(fl,(len(v),1)),smooth(top-.26,top-.14,y));c=lerp(c,np.tile(back,(len(v),1)),smooth(top-.12,top-.035,y));c=lerp(c,np.tile(lerp(lt[None],fl[None],[.62])[0],(len(v),1)),legs*(z>-.62))
        c=lerp(c,np.tile(fl*.95,(len(v),1)),smooth(.055,.082,np.abs(v[:,0]))*smooth(.24,.42,y)*smooth(.72,.62,y)*.8*(z<.56)*(z>-.6))
        tl=(z<-.56)*1.;c=lerp(c,np.tile(fl*.85,(len(v),1)),tl*smooth(.75,.6,v[:,1])*.7);c=lerp(c,np.tile(dk,(len(v),1)),tl*smooth(.37,.29,y))
        # mask: pale cheeks and muzzle sides, dark bridge, dark eye rims
        h=smooth(.60,.68,z);br=np.exp(-(v[:,0]/.022)**2)*smooth(.955,.975,v[:,1]);c=lerp(c,np.tile(lt,(len(v),1)),h*smooth(.995,.965,v[:,1])*.85);c=lerp(c,np.tile(back*1.25,(len(v),1)),h*br*.7*(z>.72))
        for s in(1,-1):c=lerp(c,np.tile(lt,(len(v),1)),near(v,(.040*s,1.020,.748),(.016,.010,.020))*.7);c=lerp(c,np.tile(dk*.5,(len(v),1)),near(v,(.040*s,.994,.772),(.014,.010,.018)))
        return c*(1+.30*n[:,None])
    def fur(v):
        z=v[:,2];y=v[:,1];L=np.full(len(v),.046);L+=.034*smooth(.05,.30,z)*smooth(.62,.52,z)*smooth(.52,.68,y);L+=.030*near(v,(0,.80,.42),(.12,.10,.16));L+=.018*near(v,(0,.60,-.45),(.2,.12,.10));L+=.034*smooth(-.55,-.64,z)*smooth(.24,.32,y)
        L*=1-.72*smooth(.52,.32,y)*(z>-.60);hd=smooth(.63,.74,z)*(y>.8);L*=1-.72*hd;L*=1-.93*smooth(.76,.83,z)*(y>.8);L+=.038*(near(v,(.09,.93,.640),(.05,.07,.05))+near(v,(-.09,.93,.640),(.05,.07,.05)));L*=1-.95*smooth(.10,.05,y);
        for s in(1,-1):L*=1-.97*near(v,(.040*s,.994,.772),(.022,.018,.026))
        return L
    body(M,S,J,.0105,col,fur,15000)
    # jaw, ears
    Jw=SDF().cone((0,.930,.745),(0,.928,.885),.030,.017,'jaw',.02,sq=(.95,.62,1)).ball((.030,.938,.735),(.014,.018,.030),'jaw',.015).ball((-.030,.938,.735),(.014,.018,.030),'jaw',.015)
    o=M.sdf('jaw','fur',Jw,.006,lambda v:lerp(np.tile(lt*.95,(len(v),1)),np.tile([.16,.07,.07],(len(v),1)),smooth(.934,.940,v[:,1])*(np.abs(v[:,0])<.022)),700);furlen(o,lambda v:.010*smooth(.936,.925,v[:,1]))
    for s,q in((1,'L'),(-1,'R')):
        m=lambda *p:mir(p,s);E=SDF().cone(m(.054,1.022,.668),m(.076,1.104,.650),.042,.011,'ear'+q,.02,sq=(.94,1,.46)).ball(m(.064,1.056,.688),(.024,.040,.016),'ear'+q,.008,sub=True)
        o=M.sdf('ear','fur',E,.0055,lambda v:lerp(np.tile(fl*.62,(len(v),1)),np.tile([.62,.52,.47],(len(v),1)),smooth(.668,.684,v[:,2])*.9),900);furlen(o,lambda v:np.full(len(v),.010))
    eyes(M,(.0350,.9930,.7625),.0112,(.62,.06,.85),(.52,.33,.10))
    N=SDF().ball((0,.963,0.915),(.0195,.0145,.0125),'head',.004).ball((.008,.961,0.928),(.0035,.0035,.006),'head',.003,sub=True).ball((-.008,.961,0.928),(.0035,.0035,.006),'head',.003,sub=True);M.sdf('nose','gloss',N,.0028,(.035,.033,.036),700)
    it=[]
    for s,q in((1,'L'),(-1,'R')):
        for k,z,bn in((.088,.345,'paw'),(.092,-.413,'toe')):
            for i,x in enumerate((-.024,-.009,.009,.024)):zz=z+(.018 if i in(0,3) else .034)+.018;it.append(([mir((k+x,.026,zz),s),mir((k+x,.020,zz+.013),s),mir((k+x,.008,zz+.020),s)],[.0048,.0038,.0008],bn+q))
    M.spike('claw','gloss',it,(.07,.065,.06),seg=6);te=[]
    for s in(1,-1):
        te.append(([(.014*s,.940,.893),(.0145*s,.926,.895),(.014*s,.914,.890)],[.0046,.0036,.0006],'head'));te.append(([(.0125*s,.932,.876),(.013*s,.944,.878),(.0125*s,.952,.875)],[.0040,.0032,.0006],'jaw'))
        for i in range(5):z=.872-.024*i;te.append(([((.016+.0022*i)*s,.940,z),((.016+.0022*i)*s,.930,z)],[.0045,.001],'head'))
    M.spike('teeth','gloss',te,(.86,.82,.72),seg=6);M.export(out('wolf'))

def hoofs(M,J,fz,hz,w,h):
    H=SDF()
    for s,q in((1,'L'),(-1,'R')):
        for (x,z,bn) in((J['fknuckle'][0],fz,'paw'),(J['hknuckle'][0],hz,'toe')):
            for k in(-1,1):H.cone(mir((x+k*w*.46,h,z-.012),s),mir((x+k*w*.40,.012,z+.016),s),w*.40,w*.50,bn+q,.004,sq=(.86,1,1.35))
    v,f,W=H.mesh(.006,None,.01);v[:,1]=np.maximum(v[:,1],0);M.add('hoof','gloss',v,f,W,lambda v:np.tile([.075,.062,.052],(len(v),1))*(1+.3*np.sin(v[:,1:2]*400)),1600)

def stag():
    J=dict(hips=(0,1.115,-.56),spine1=(0,1.150,-.30),spine2=(0,1.135,-.02),chest=(0,1.110,.25),neck0=(0,1.165,.50),neck1=(0,1.375,.69),head=(0,1.615,.815),jaw=(0,1.575,.875),
        tail=[(0,1.135,-.765),(0,1.075,-.825),(0,1.000,-.845)],ear=(.070,1.670,.795),
        scap=(.080,1.235,.375),shoulder=(.120,.925,.555),elbow=(.122,.755,.375),wrist=(.112,.420,.415),fknuckle=(.110,.128,.420),
        hip=(.105,1.065,-.575),knee=(.140,.770,-.370),hock=(.118,.485,-.715),hknuckle=(.115,.128,-.655))
    M=Model('stag',quad_bones(J));random.seed(5);S=SDF()
    S.cone((0,.975,.36),(0,.985,.05),.238,.232,'chest',.07,sq=(.74,1.12,1)).cone((0,1.010,.02),(0,1.070,-.44),.214,.150,'spine1',.10,sq=(.84,1.05,1)).ball((0,1.055,-.58),(.150,.155,.205),'hips',.08)
    S.ball((0,1.185,.30),(.065,.075,.20),'chest',.08).ball((0,.900,.545),(.095,.145,.100),'chest',.08)
    S.cone((0,1.060,.47),(0,1.35,.670),.200,.136,'neck0',.09,sq=(.74,1.12,1)).cone((0,1.35,.670),(0,1.600,.790),.130,.084,'neck1',.06,sq=(.82,1.05,1))
    S.ball((0,1.640,.850),(.070,.068,.100),'head',.04).ball((0,1.598,.860),(.074,.062,.075),'head',.04).cone((0,1.620,.915),(0,1.532,1.092),.057,.041,'head',.035,sq=(.82,1,1)).ball((0,1.522,1.106),(.039,.036,.033),'head',.02)
    for s,q in((1,'L'),(-1,'R')):
        m=lambda *p:mir(p,s)
        S.ball(m(.050,1.660,.905),(.024,.018,.034),'head',.018).ball(m(.058,1.640,.918),(.017,.015,.020),'head',.010,sub=True).cone(m(.038,1.680,.845),m(.050,1.722,.832),.024,.022,'head',.012)
        S.ball(m(.100,1.075,.430),(.060,.175,.115),'scap'+q,.06).ball(m(.110,.930,.535),(.060,.085,.085),'hum'+q,.05).cone(m(*J['shoulder']),m(*J['elbow']),.082,.060,'hum'+q,.05).ball(m(.122,.780,.345),(.034,.045,.045),'hum'+q,.04)
        S.cone(m(*J['elbow']),m(.116,.58,.398),.054,.033,'rad'+q,.035).cone(m(.116,.58,.398),m(*J['wrist']),.033,.026,'rad'+q,.02).ball(m(.112,.420,.418),(.030,.038,.031),'car'+q,.018)
        S.cone(m(*J['wrist']),m(*J['fknuckle']),.0225,.0205,'car'+q,.015).ball(m(.110,.132,.418),(.0245,.028,.027),'car'+q,.012).cone(m(*J['fknuckle']),m(.110,.052,.452),.0215,.0235,'paw'+q,.010).ball(m(.110,.120,.394),(.010,.012,.010),'car'+q,.008)
        S.ball(m(.098,.985,-.560),(.076,.190,.180),'fem'+q,.08).cone(m(*J['hip']),m(*J['knee']),.125,.078,'fem'+q,.06).ball(m(.138,.775,-.365),(.052,.062,.056),'tib'+q,.04)
        S.cone(m(*J['knee']),m(.128,.625,-.545),.070,.041,'tib'+q,.04).cone(m(.128,.625,-.545),m(*J['hock']),.041,.026,'tib'+q,.025).cone(m(.118,.505,-.752),m(.126,.640,-.600),.0145,.017,'tib'+q,.022).ball(m(.118,.492,-.738),(.0235,.034,.029),'met'+q,.022)
        S.cone(m(*J['hock']),m(*J['hknuckle']),.0265,.0205,'met'+q,.015).ball(m(.115,.132,-.657),(.0245,.028,.027),'met'+q,.012).cone(m(*J['hknuckle']),m(.115,.052,-.622),.0215,.0235,'toe'+q,.010).ball(m(.115,.120,-.680),(.010,.012,.010),'met'+q,.008)
    S.chain(J['tail'],[.034,.032,.014],['tail0','tail1'],.03)
    br=A((.265,.205,.155));dk=A((.125,.098,.080));lt=A((.43,.365,.295));cr=A((.70,.60,.46))
    def col(v):
        n=nz(v,5)*.7+nz(v,22,5.)*.6;y=v[:,1]+n*.06;z=v[:,2];c=np.tile(br,(len(v),1));c=lerp(c,np.tile(dk*1.15,(len(v),1)),smooth(1.17,1.25,y)*(z<.45)*.8);c=lerp(c,np.tile(lt,(len(v),1)),smooth(.90,.79,y)*smooth(.62,.70,y)*(np.abs(v[:,0])<.10)*(np.abs(z)<.5)*.8)
        c=lerp(c,np.tile(dk,(len(v),1)),smooth(.72,.50,y)*.55);mane=smooth(.34,.52,z)*smooth(.92,1.02,y)*smooth(1.62,1.50,y);c=lerp(c,np.tile(dk,(len(v),1)),mane*.80)
        c=lerp(c,np.tile(cr,(len(v),1)),smooth(-.70,-.765,z)*smooth(.86,.95,y)*smooth(1.20,1.12,y)*.95);h=smooth(.80,.90,z)*(v[:,1]>1.4);c=lerp(c,np.tile(br*.95,(len(v),1)),h*.8);c=lerp(c,np.tile(cr,(len(v),1)),h*smooth(1.565,1.535,v[:,1]-(z-.9)*-.42)*.55);c=lerp(c,np.tile(dk*.7,(len(v),1)),smooth(1.07,1.11,z))
        for s in(1,-1):c=lerp(c,np.tile(dk*.35,(len(v),1)),near(v,(.060*s,1.640,.922),(.020,.014,.026)))
        return c*(1+.26*n[:,None])
    def fur(v):
        z=v[:,2];y=v[:,1];L=np.full(len(v),.034);mane=smooth(.30,.50,z)*smooth(.90,1.02,y)*smooth(1.62,1.48,y);L+=.062*mane*(.55+.45*smooth(.10,.0,np.abs(v[:,0])));L+=.020*smooth(-.70,-.78,z)*(y>.9);L*=1-.80*smooth(.72,.52,y);hd=smooth(.80,.90,z)*(y>1.4);L*=1-.66*hd;L*=1-.95*smooth(1.03,1.09,z)*(y>1.4);L*=1-.9*smooth(.10,.05,y)
        for s in(1,-1):L*=1-.97*near(v,(.060*s,1.640,.922),(.030,.022,.034))
        return L
    body(M,S,J,.0145,col,fur,16000,soft=.030)
    Jw=SDF().cone((0,1.560,.880),(0,1.494,1.080),.042,.027,'jaw',.02,sq=(.82,.70,1));o=M.sdf('jaw','fur',Jw,.008,lambda v:np.tile(lt*.55,(len(v),1)),600);furlen(o,lambda v:np.full(len(v),.008))
    for s,q in((1,'L'),(-1,'R')):
        m=lambda *p:mir(p,s);E=SDF().cone(m(.075,1.668,.795),m(.150,1.725,.765),.026,.034,'ear'+q,.02,sq=(1,1,.45)).cone(m(.150,1.725,.765),m(.225,1.765,.745),.034,.006,'ear'+q,.02,sq=(1,1,.45)).ball(m(.158,1.730,.785),(.060,.026,.014),'ear'+q,.008,sub=True)
        o=M.sdf('ear','fur',E,.0065,lambda v:lerp(np.tile(br*.8,(len(v),1)),np.tile([.70,.60,.50],(len(v),1)),smooth(.768,.784,v[:,2])*.9),900);furlen(o,lambda v:np.full(len(v),.010))
    eyes(M,(.0545,1.640,.9135),.0170,(.80,.10,.58),(.16,.085,.045),True)
    N=SDF().ball((0,1.526,1.131),(.032,.022,.018),'head',.006).ball((.015,1.526,1.149),(.007,.0055,.010),'head',.004,sub=True).ball((-.015,1.526,1.149),(.007,.0055,.010),'head',.004,sub=True);M.sdf('nose','gloss',N,.004,(.045,.040,.040),700)
    hoofs(M,J,.462,-.612,.046,.062)
    # antlers: main beam curves out, back, then in; brow, bez, trez tines and a crown
    it=[]
    def curve(P,n):
        P=A(P,float);t=np.linspace(0,len(P)-1.001,n);r=[]
        for x in t:
            i=int(x);f=x-i;p0,p1,p2,p3=P[max(i-1,0)],P[i],P[min(i+1,len(P)-1)],P[min(i+2,len(P)-1)];r.append(p1+.5*f*(p2-p0+f*(2*p0-5*p1+4*p2-p3+f*(3*(p1-p2)+p3-p0))))
        return r
    for s in(1,-1):
        k=1+.03*s;B=[(.048,1.715,.835),(.105,1.830,.775),(.215,1.990,.690),(.320,2.170,.690),(.365,2.350,.760),(.345,2.500,.840)];beam=curve(B,16);it.append(([mir(p,s) for p in beam],list(np.linspace(.0235,.0110,15))+[.002],'head'))
        it.append(([mir((.045,1.705,.837),s),mir((.050,1.725,.833),s)],[.031,.028],'head'))
        for i,(d,L,r) in {1:((.10,.18,1.0),.30,.0145),3:((.25,.30,.95),.21,.0120),8:((.40,.38,.85),.23,.0120),13:((.95,.55,-.10),.19,.0095),14:((.15,.75,-.70),.16,.0085)}.items():
            p=beam[i];d=A(d)/np.linalg.norm(d);u=A((0,1,0));it.append(([mir(p+d*L*k*t+u*L*.42*t*t,s) for t in(-.04,.25,.5,.75,.92,1)],[r*1.25,r*.9,r*.74,r*.52,r*.26,.0012],'head'))
    M.spike('antler','antler',it,lambda v:lerp(np.tile([.25,.175,.115],(len(v),1)),np.tile([.74,.66,.52],(len(v),1)),smooth(.05,.5,(v[:,1]-2.05)*1.1+(v[:,2]-.95)*1.2))*(1+.25*np.sin(np.arctan2(v[:,0],v[:,2])[:,None]*90+v[:,1:2]*25)),seg=9);M.export(out('stag'))

def ibex():
    J=dict(hips=(0,.790,-.40),spine1=(0,.815,-.21),spine2=(0,.800,-.01),chest=(0,.785,.18),neck0=(0,.830,.36),neck1=(0,.940,.475),head=(0,1.055,.555),jaw=(0,1.022,.595),
        tail=[(0,.815,-.560),(0,.800,-.625),(0,.770,-.665)],ear=(.052,1.082,.540),
        scap=(.066,.880,.265),shoulder=(.100,.640,.395),elbow=(.104,.515,.260),wrist=(.096,.285,.290),fknuckle=(.095,.090,.292),
        hip=(.088,.750,-.410),knee=(.118,.535,-.275),hock=(.102,.335,-.510),hknuckle=(.100,.090,-.470))
    M=Model('ibex',quad_bones(J));random.seed(6);S=SDF()
    S.cone((0,.685,.27),(0,.680,.0),.172,.180,'chest',.06,sq=(.82,1.08,1)).cone((0,.690,.0),(0,.735,-.32),.174,.140,'spine1',.08,sq=(.86,1.02,1)).ball((0,.735,-.41),(.120,.125,.150),'hips',.06)
    S.ball((0,.835,.21),(.055,.060,.15),'chest',.06).ball((0,.630,.385),(.078,.110,.075),'chest',.06)
    S.cone((0,.765,.33),(0,.935,.470),.128,.096,'neck0',.07,sq=(.80,1.08,1)).cone((0,.935,.470),(0,1.045,.545),.094,.072,'neck1',.05,sq=(.86,1,1))
    S.ball((0,1.068,.580),(.058,.054,.072),'head',.03).cone((0,1.052,.615),(0,.965,.745),.048,.032,'head',.03,sq=(.84,1,1)).ball((0,.958,.752),(.031,.028,.026),'head',.018)
    for s,q in((1,'L'),(-1,'R')):
        m=lambda *p:mir(p,s)
        S.ball(m(.042,1.078,.612),(.020,.014,.026),'head',.014).ball(m(.048,1.062,.622),(.014,.012,.016),'head',.008,sub=True)
        S.ball(m(.080,.750,.305),(.050,.130,.090),'scap'+q,.05).cone(m(*J['shoulder']),m(*J['elbow']),.066,.050,'hum'+q,.04).cone(m(*J['elbow']),m(.099,.39,.278),.046,.032,'rad'+q,.03).cone(m(.099,.39,.278),m(*J['wrist']),.032,.028,'rad'+q,.02).ball(m(.096,.285,.294),(.030,.033,.030),'car'+q,.018)
        S.cone(m(*J['wrist']),m(*J['fknuckle']),.0235,.0225,'car'+q,.015).ball(m(.095,.092,.290),(.026,.026,.028),'car'+q,.012).cone(m(*J['fknuckle']),m(.095,.042,.314),.0225,.0245,'paw'+q,.010)
        S.ball(m(.080,.690,-.400),(.062,.140,.125),'fem'+q,.06).cone(m(*J['hip']),m(*J['knee']),.096,.062,'fem'+q,.05).cone(m(*J['knee']),m(.108,.43,-.395),.055,.037,'tib'+q,.03).cone(m(.108,.43,-.395),m(*J['hock']),.037,.025,'tib'+q,.02).ball(m(.102,.340,-.525),(.022,.028,.026),'met'+q,.018)
        S.cone(m(*J['hock']),m(*J['hknuckle']),.0255,.0225,'met'+q,.015).ball(m(.100,.092,-.472),(.026,.026,.028),'met'+q,.012).cone(m(*J['hknuckle']),m(.100,.042,-.446),.0225,.0245,'toe'+q,.010)
    S.cone((0,.945,.665),(0,.850,.665),.022,.006,'jaw',.02)
    S.chain(J['tail'],[.026,.024,.010],['tail0','tail1'],.025)
    gb=A((.305,.262,.222));dk=A((.125,.10,.088));lt=A((.60,.54,.46))
    def col(v):
        n=nz(v,7)*.5+nz(v,28,5.)*.5;y=v[:,1]+n*.04;z=v[:,2];c=np.tile(gb,(len(v),1));c=lerp(c,np.tile(lt,(len(v),1)),smooth(.64,.55,y)*smooth(.46,.52,y)*(np.abs(z)<.36)*.9);c=lerp(c,np.tile(dk,(len(v),1)),smooth(.50,.38,y)*.75);c=lerp(c,np.tile(dk*1.3,(len(v),1)),smooth(.045,.015,np.abs(v[:,0]))*smooth(.80,.85,y)*(z<.35)*.7);c=lerp(c,np.tile(dk,(len(v),1)),(z>.62)*(v[:,1]<.93)*1.)
        for s in(1,-1):c=lerp(c,np.tile(dk*.4,(len(v),1)),near(v,(.050*s,1.062,.625),(.016,.012,.020)))
        return c*(1+.26*n[:,None])
    def fur(v):
        z=v[:,2];y=v[:,1];L=np.full(len(v),.034);L+=.016*smooth(.20,.38,z)*smooth(.6,.7,y);L*=1-.75*smooth(.50,.36,y);L*=1-.72*smooth(.53,.60,z)*(y>.93);L*=1-.9*smooth(.68,.74,z)*(y>.93);L+=.05*(z>.62)*(y<.94);L*=1-.9*smooth(.08,.04,y)
        for s in(1,-1):L*=1-.97*near(v,(.050*s,1.062,.625),(.022,.018,.026))
        return L
    body(M,S,J,.0115,col,fur,12000)
    for s,q in((1,'L'),(-1,'R')):
        m=lambda *p:mir(p,s);E=SDF().cone(m(.055,1.080,.540),m(.140,1.092,.520),.019,.005,'ear'+q,.02,sq=(1,1,.5)).ball(m(.095,1.090,.543),(.036,.015,.010),'ear'+q,.006,sub=True);o=M.sdf('ear','fur',E,.005,lambda v:np.tile(gb*.9,(len(v),1)),500);furlen(o,lambda v:np.full(len(v),.008))
    eyes(M,(.0455,1.0625,.6185),.0125,(.85,.08,.45),(.62,.42,.16),True)
    M.sdf('nose','gloss',SDF().ball((0,.962,.772),(.021,.014,.011),'head',.004),.003,(.05,.045,.045),400);hoofs(M,J,.318,-.440,.044,.046)
    it=[]
    for s in(1,-1):
        pts=[];rs=[]
        for i in range(34):
            t=i/33;a=-.25+t*2.75;R=.30;p=(.030+.10*t**1.4,1.10+R*math.sin(a+.25)*1.02,.585-R*(1-math.cos(a+.25))*1.05);pts.append(mir(p,s));k=(1-t*.80)*(1.20 if i%3==0 else .93);rs.append((.0215*k,.029*k) if i<33 else .003)
        it.append((pts,rs,'head'))
    M.spike('horn','antler',it,lambda v:np.tile([.21,.170,.135],(len(v),1))*(1+.40*np.sin(np.arctan2(v[:,1]-1.1,-(v[:,2]-.285))[:,None]*38)),seg=10);M.export(out('ibex'))

# ------------------------------------------------------------------ birds. Bind pose = level flight, wings open, body at origin
def bird(name,k,sp):
    """k = scale to metres (raven body length units); sp = species numbers"""
    c=sp;R=lambda *p:tuple(A(p)*k)
    b={'body':(None,(0,0,0)),'neck':('body',R(0,.035,.110)),'head':('neck',R(0,.065,.175)),'jaw':('head',R(0,.056,.205)),'tail':('body',R(0,.005,-.130))}
    SH,EL,WR,TP=c['wing']
    fp=[];nP,nS=10,12
    for i in range(nP):  # primaries fan from the hand: outermost points out, innermost points back
        t=i/(nP-1);root=A(WR)+(A(TP)-A(WR))*(1-t)**1.1;ang=math.radians(c['fan0']+(c['fan1']-c['fan0'])*t**.85);L=c['prim']*(1-.10*t)*(1 if i>1 else (.80 if i==0 else .94));fp.append((root,ang,L,c['pw']*(1-.1*t),'p%d'%(i//2)))
    for i in range(nS):
        t=i/(nS-1);root=A(WR)+(A(EL)-A(WR))*min(1,t*1.25) if t<.8 else A(EL)+(A(SH)-A(EL))*(t-.8)*3.0;ang=math.radians(c['fan1']+(97-c['fan1'])*min(1,t*1.6));fp.append((root,ang,c['sec']*(1-.12*t),c['pw']*1.12,'s%d'%(i//4)))
    for s,q in((1,'L'),(-1,'R')):
        m=lambda p:mir(R(*p),s)
        b.update({'wing1'+q:('body',m(SH)),'wing2'+q:('wing1'+q,m(EL)),'wing3'+q:('wing2'+q,m(WR)),'thigh'+q:('body',m((.030,-.045,-.015))),'shank'+q:('thigh'+q,m((.036,-.085,.012))),'foot'+q:('shank'+q,m((.036,-.085-c['leg'],-.006)))})
        for j in range(5):b['p%d'%j+q]=('wing3'+q,m(tuple((fp[j*2][0]+fp[j*2+1][0])/2)))
        for j in range(3):b['s%d'%j+q]=('wing2'+q if j<2 else 'wing1'+q,m(tuple(np.mean([fp[10+j*4+n][0] for n in range(4)],0))))
    M=Model(name,b);random.seed(3);S=SDF()
    S.cone(R(0,.0,.070),R(0,.004,-.030),.057*k,.054*k,'body',.03*k,sq=(.95,1,1)).cone(R(0,.004,-.03),R(0,.004,-.150),.050*k,.018*k,'body',.03*k,sq=(1.05,.85,1)).cone(R(0,.012,.090),R(0,.056,.168),.050*k,c['hd']*1.06*k,'neck',.03*k)
    S.ball(R(0,.068,.188),(c['hd']*.92*k,c['hd']*.92*k,c['hd']*1.12*k),'head',.018*k)
    for s,q in((1,'L'),(-1,'R')):
        m=lambda *p:mir(R(*p),s);S.ball(m(.0215*c['hd']/.030,.0865,.206),(.008*k,.0045*k,.015*k),'head',.004*k);S.ball(m(.030,-.052,-.012),(.020*k,.030*k,.024*k),'thigh'+q,.015*k).cone(m(.033,-.065,-.002),m(.036,-.085-c['leg']*c['boot'],.010-.016*c['boot']),.015*k,.008*k,'shank'+q,.01*k)
    dk=A(c['dark']);
    def bc(v):
        n=nz(v/k,22)*.6+nz(v/k,70,3.)*.4;q=v/k;z=q[:,2];base=np.tile(A(c['body']),(len(v),1));base=lerp(base,np.tile(A(c['nape']),(len(v),1)),smooth(.10,.17,z+.35*(q[:,1]-.05))*c['napek']);base=lerp(base,np.tile(A(c['belly']),(len(v),1)),smooth(.0,-.04,q[:,1])*.6)
        for s in(1,-1):base=lerp(base,np.tile(dk*.4,(len(v),1)),near(q,(.026*s*c['hd']/.030,.075,.206),(.010,.007,.010)))
        return base*(1+.35*n[:,None])
    v,f,W=S.mesh(.0052*k,None,.012*k);W=rechain(v.astype(float),W,[('body',R(0,0,-.05)),('neck',R(0,.035,.110)),('head',R(0,.065,.170))]);o=M.add('body','plume',v,f,W,bc,7000,5.5/k);furlen(o,lambda v:np.full(len(v),.05))
    # beak
    bl=c['beak'];hk=c['hook'];H=SDF().chain([R(0,.071,.205),R(0,.069,.205+bl*.45),R(0,.060,.205+bl*.85),R(0,.060-hk,.205+bl)],[.0145*c['bd']*k,.0115*c['bd']*k,.0070*c['bd']*k,.0018*k],['head'],.004*k,sq=(.72,1,1))
    M.sdf('beak','gloss',H,.0020*k,lambda v:lerp(np.tile(A(c['cere']),(len(v),1)),np.tile(A(c['bill']),(len(v),1)),smooth(.205+bl*.18,.205+bl*.42,v[:,2]/k)),900);M.sdf('beak2','gloss',SDF().cone(R(0,.057,.205),R(0,.054,.205+bl*.80),.0085*c['bd']*k,.003*k,'jaw',.003*k,sq=(.8,.7,1)),.0020*k,A(c['bill'])*.9,500)
    eyes(M,(.0238*c['hd']/.030*k,.0765*k,.2065*k),.0050*c['ey']*k,(.80,.12,.55),c['iris'])
    # feet: three toes forward, one back
    it=[];sk=[]
    for s,q in((1,'L'),(-1,'R')):
        y0=-.085-c['leg'];m=lambda *p:mir(R(*p),s);sk.append(([m(.036,-.080-c['leg']*c['boot']*.8,.008),m(.036,y0*.6-.085*.4,.002),m(.036,y0+.004,-.006)],[.0052*c['ft']*k,.0045*c['ft']*k,.0052*c['ft']*k],'shank'+q))
        for a,L in((-.42,.036),(0,.044),(.42,.036),(math.pi,.030)):
            L*=c['ft'];d=(math.sin(a),math.cos(a));P=lambda t,y:m(.036+d[0]*L*t,y0+y*c['ft'],-.004+d[1]*L*t);sk.append(([P(0,.004),P(.35,.0075),P(.70,.003),P(1,.002)],[.0048*c['ft']*k,.0045*c['ft']*k,.0040*c['ft']*k,.0032*c['ft']*k],'foot'+q));it.append(([P(.96,.003),P(1.18,.007),P(1.40,-.002)],[.0032*c['ft']*k,.0024*c['ft']*k,.0004*k],'foot'+q))
    M.spike('leg','gloss',sk,c['legc'],seg=7);M.spike('talon','gloss',it,(.05,.045,.045),seg=6)
    # flight feathers: cambered vanes with a raised shaft, layered from the leading edge back
    vs=[];fs=[];uv=[];cs=[];W={}
    def feather(root,d,n,L,w,bone,c0,c1,tipk=1.,rows=7,barb=0.):
        base=len(vs);sd=np.cross(n,d);sd/=np.linalg.norm(sd)
        for i in range(rows):
            t=i/(rows-1);ww=w*min(1,.35+t*3)*(1-max(0,(t-.72)/.28)**2.2*.93*tipk);cv=-.055*L*t*t
            for j,x in enumerate((-1,-.12,1)):
                asym=(.62 if x<0 else 1.) if barb else 1.;vs.append(root+d*L*t+sd*x*ww*asym+n*(cv+(0 if j!=1 else .05*w)-abs(x)*.10*w));uv.append((.5+.5*x,t));cs.append(c0*(1-t)+c1*t if c.get('bar',0)==0 else (c0*(1-t)+c1*t)*(1+c['bar']*math.sin(t*26+root[0]*30)*(t<.75)))
            if i:
                for j in(0,1):a=base+(i-1)*3+j;fs.append((a,a+1,a+4,a+3))
        W.setdefault(bone,[]).append((base,len(vs)))
    for s,q in((1,'L'),(-1,'R')):
        up=A((0,1.,0))
        for i,(root,ang,L,w,bn) in enumerate(fp):
            d=A((math.cos(ang)*s,0,-math.sin(ang)));feather(A(R(*mir(tuple(root),s)))+up*(-.0012*i+.004)*k,d,up,L*k,w*k,bn+q,A(c['wing0'])*random.uniform(.9,1.1),A(c['wing1']),1.,7,1)
        # coverts, upper and under, on the arm bones
        for row,(ln,off,dy) in enumerate(((.46,.010,.0070),(.32,.004,.0105),(.20,-.004,.0135))):
            for side in(1,-1):
                nn=26-row*2
                for i in range(nn):
                    t=i/(nn-1)
                    if t<.34:p=A(TP)+(A(WR)-A(TP))*(t/.34);bn='p%d'%min(4,int(t/.34*5));L=c['prim']*ln*(.62+.38*t/.34)
                    elif t<.80:p=A(WR)+(A(EL)-A(WR))*((t-.34)/.46);bn='s0' if t<.53 else 's1';L=c['sec']*ln*1.12
                    else:p=A(EL)+(A(SH)-A(EL))*((t-.80)/.20);bn='s2';L=c['sec']*ln*1.15
                    ang=math.radians(np.interp(t,[0,.34,.6,1],[c['fan0']+14,c['fan1']-6,88,97])+random.uniform(-3,3));d=A((math.cos(ang)*s,0,-math.sin(ang)));u=up*side
                    feather(A(R(*mir((p[0],p[1],p[2]-off),s)))+u*dy*k,d,u,L*k,c['pw']*(1.0-.12*row)*k,bn+q,A(c['cov'])*random.uniform(.8,1.2)*(1 if side>0 else 1.12),A(c['cov1'])*random.uniform(.9,1.1),.9,5)
    for i in range(12):
        t=(i-5.5)/5.5;a=t*math.radians(c['tfan']);d=A((math.sin(a),-.03,-math.cos(a)));feather(A(R(t*.012,.006-.0012*abs(i-5.5),-.125)),d/np.linalg.norm(d),A((0,1.,0)),c['tail']*(1-c['wedge']*abs(t)**1.5)*k,c['tw']*k,'tail',A(c['wing0']),A(c['wing1']),.8,7)
    for i in range(9):
        t=(i-4)/4;a=t*.25;d=A((math.sin(a),-.05,-math.cos(a)));feather(A(R(t*.020,.020-.006*abs(t),-.100)),d/np.linalg.norm(d),A((0,1.,0)),c['tail']*.42*k,c['tw']*.95*k,'tail',A(c['cov']),A(c['cov1']),.8,5)
    for row in range(5):  # mantle and scapulars
        z=.085-.034*row;n=9
        for i in range(n):
            t=(i-(n-1)/2)/((n-1)/2);a=t*1.02;r0=.0545*(1-.05*row);u=A((math.sin(a),math.cos(a),0));d=A((math.sin(a)*.10,-.10,-1.));d/=np.linalg.norm(d);feather(A(R(*(u*r0*A((.97,1,1))+A((0,.002,z))))),d,u,(.070+.010*row)*k,.0165*k,'body',A(c['cov'])*random.uniform(.85,1.1),A(c['cov1'])*random.uniform(.9,1.1),.85,5)
    a0=A((0,.024,.105));a1=A((0,.060,.166))
    for row in range(7):  # hackles down the neck and over the breast
        t=row/6;ce=a1+(a0-a1)*t;rr=(.0325+(.0485-.0325)*t)*(c['hd']/.033*(1-t)+t);n=15
        ax=(a0-a1)/np.linalg.norm(a0-a1);e1=A((1,0,0));e2=np.cross(ax,e1)
        for i in range(n):
            a=(i+.5*(row%2))/n*2*math.pi+random.uniform(-.06,.06);u=e1*math.cos(a)+e2*math.sin(a);d=ax+u*.10+A((0,-.10,-.25));d/=np.linalg.norm(d);u2=u-d*(u@d);u2/=np.linalg.norm(u2)
            cb=A(c['nape'])*(1-t*.55)*c['napek']+A(c['body'])*(1-(1-t*.55)*c['napek']);feather(A(R(*(ce+u*rr*.93))),d,u2,.040*k*(1+.35*t),.0105*k*(1+.3*t),'neck' if row<4 else 'body',cb*random.uniform(.72,1.0),cb*random.uniform(1.0,1.3),1.,5)
    w={}
    for bn,l in W.items():
        a=np.zeros(len(vs))
        for x,y in l:a[x:y]=1
        w[bn]=a
    csA=np.clip(A(cs),0,1);M.add('feather','feather',A(vs),fs,w,lambda v:csA,uvs=uv)
    # arm inside the wing
    G=SDF()
    for s,q in((1,'L'),(-1,'R')):
        m=lambda p:mir(R(*p),s);G.cone(m(SH),m(EL),.016*k,.012*k,'wing1'+q,.01*k,sq=(1,.8,1)).cone(m(EL),m(WR),.0125*k,.0095*k,'wing2'+q,.006*k,sq=(1,.8,1)).cone(m(WR),m(TP),.0095*k,.004*k,'wing3'+q,.005*k,sq=(1,.8,1))
    o=M.sdf('arm','plume',G,.0042*k,lambda v:np.tile(A(c['cov']),(len(v),1)),2400,5.5/k);furlen(o,lambda v:np.full(len(v),.03));M.export(out(name))
def raven():
    b=(.070,.070,.084);bird('raven',1.,dict(wing=((.034,.030,.062),(.140,.040,.020),(.268,.040,.085),(.345,.038,.055)),fan0=16,fan1=80,prim=.285,sec=.175,pw=.0165,hd=.033,leg=.060,boot=.35,beak=.070,hook=.011,bd=1.28,ey=1.,ft=1.,tail=.225,tfan=17,wedge=.22,tw=.0185,
        dark=(.03,.03,.035),body=b,nape=(.085,.086,.108),napek=.5,belly=(.075,.072,.080),wing0=(.050,.050,.064),wing1=(.080,.078,.098),cov=(.066,.066,.084),cov1=(.112,.116,.150),bill=(.045,.045,.050),cere=(.05,.05,.055),iris=(.10,.06,.035),legc=(.05,.05,.055)))
def eagle():
    bird('eagle',1.45,dict(wing=((.036,.030,.062),(.170,.044,.020),(.345,.044,.092),(.440,.041,.066)),fan0=12,fan1=80,prim=.330,sec=.245,pw=.0205,hd=.031,leg=.055,boot=.92,beak=.046,hook=.017,bd=1.18,ey=1.15,ft=1.5,tail=.200,tfan=21,wedge=.10,tw=.0215,bar=.16,
        dark=(.09,.06,.045),body=(.225,.150,.100),nape=(.62,.42,.22),napek=.95,belly=(.20,.135,.090),wing0=(.30,.235,.18),wing1=(.105,.078,.060),cov=(.235,.160,.110),cov1=(.40,.30,.205),bill=(.075,.075,.085),cere=(.80,.62,.14),iris=(.78,.48,.12),legc=(.78,.60,.16)))
if __name__=='__main__':
    for w in sys.argv[sys.argv.index('--')+1:]:globals()[w]()
