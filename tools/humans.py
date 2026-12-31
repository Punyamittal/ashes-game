import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from sculpt import *
import mhhead
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','public','models')
ARM=math.radians(38)
SH=(.185,1.445,-.01);EL=(.185,1.155,-.02);WR=(.185,.90,.0)
def skeleton(hd=None):
    b={'hips':(None,(0,.96,0)),'spine':('hips',(0,1.08,0)),'chest':('spine',(0,1.24,-.01)),'neck':('chest',(0,1.49,-.015)),'head':('neck',(0,1.58,0)),'jaw':('head',(0,1.655,.015)),'lids':('head',(0,1.6965,.0745))}
    for s,q in((1,'L'),(-1,'R')):
        m=lambda p:(p[0]*s,p[1],p[2]);r=lambda p:m(rotz(p,ARM,SH))
        b.update({'upperArm'+q:('chest',m(SH)),'lowerArm'+q:('upperArm'+q,r(EL)),'hand'+q:('lowerArm'+q,r(WR)),
          'upperLeg'+q:('hips',m((.095,.93,0))),'lowerLeg'+q:('upperLeg'+q,m((.105,.50,.01))),'foot'+q:('lowerLeg'+q,m((.11,.09,-.015)))})
    if hd is not None:b.update({'eyeL':('head',tuple(hd.eyeL)),'eyeR':('head',tuple(hd.eyeR))})
    return b
def folds(amp,f=60):
    return lambda P: amp*(np.sin(P[...,1]*f+3*np.sin(P[...,0]*17)+2*np.sin(P[...,2]*21))*.6+np.sin(P[...,1]*f*.43+P[...,0]*31-P[...,2]*23)*.6)
def armframe(P):
    """per point: distance along the nearer arm from the shoulder, angle around it"""
    x=np.abs(P[...,0]);o=np.array(SH);d=np.array(rotz((SH[0],SH[1]-1,SH[2]),ARM,SH))-o;e=np.array([-d[1],d[0],0.]);rx,ry,rz=x-o[0],P[...,1]-o[1],P[...,2]-o[2]
    t=rx*d[0]+ry*d[1];return t,np.arctan2(rx*e[0]+ry*e[1],rz)
def tailored(P):
    """cloth tension: armhole seam, sleeve drag folds, folds pulled from the armpit, gathers above the belt"""
    x,y,z=np.abs(P[...,0]),P[...,1],P[...,2];t,ph=armframe(P);ss=lambda a,b,v:np.clip((v-a)/(b-a),0,1)**2*(3-2*np.clip((v-a)/(b-a),0,1));sg=np.sign(P[...,0]);arm=ss(.0,.05,t)*ss(.10,.15,x)
    k=1+.9*np.exp(-((t-.27)/.05)**2);o=.0036*k*np.sin(t*88+1.9*np.sin(ph+.6)+ph*.8+sg*1.3)*(.55+.45*np.sin(ph*2+t*19+sg))*arm
    ax,ay=x-.135,y-1.335;r=np.hypot(ax,ay);th=np.arctan2(ay,-ax);o=o+.0042*np.sin(th*8.5+1.2*np.sin(r*38+sg)+(z>0)*1.4)*np.exp(-((r-.085)/.055)**2)*(1-arm)
    a=np.arctan2(P[...,0],z);o=o+.0036*np.sin(a*19+1.6*np.sin(a*5+1)+y*9)*(1-ss(1.07,1.20,y))+.0016*np.sin(y*41+3*np.sin(P[...,0]*13)+2*np.sin(z*17))*(1-arm)
    seam=np.exp(-((t-.012)/.0065)**2)*ss(.09,.12,x);return o+.0042*seam-.0022*np.exp(-((t-.030)/.010)**2)*ss(.09,.12,x)
def seamed(c):
    f=var(c)
    def g(v):
        t,_=armframe(v);x=np.abs(v[:,0]);m=np.exp(-((t-.012)/.007)**2)*(x>.10)+.7*np.exp(-(v[:,0]/.004)**2)*(v[:,2]<0);return f(v)*(1-.45*np.clip(m,0,1))[:,None]
    return g
def var(c,a=.12,f=9):
    c=np.array(c)
    return lambda v: np.clip(c*(1+a*(np.sin(v[:,0:1]*f*3.1+v[:,1:2]*f*2.3)+np.sin(v[:,1:2]*f*5+v[:,2:3]*f*4))*.5),0,1)
def beardline(P,my,old):
    """0..1 beard density on the face: soft cheek line, sideburns up to the ear, bare lips and lip corners, thinning down the throat"""
    x=np.abs(P[:,0]);dy=P[:,1]-my;z=P[:,2];top=np.interp(x,[0,.020,.034,.046,.058,.070],[-.007,-.006,.004,.015,.029,.058]);jag=.0035*np.sin(P[:,0]*410+2*np.sin(P[:,1]*330))
    cheek=1-smooth(-.010,.007,dy-top-jag);lip=smooth(.92,1.28,np.sqrt((x/.0285)**2+((dy+.001)/.0118)**2));back=smooth(0,.014,z-np.interp(dy,[-.06,-.03,-.005,.02],[-.012,-.006,.006,.012]));low=smooth(-.088,-.056,dy+np.clip(.05-z,0,.05)*-.35)
    chin=cheek*lip*back*low
    mou=smooth(.0035,.0070,dy-.02*x)*(1-smooth(.0150,.0195,dy+.10*x))*(1-smooth(.030,.041,x))*smooth(.03,.045,z)
    side=smooth(.026,.036,x)*(1-smooth(.036,.046,x))*(1-smooth(.002,.008,dy))*smooth(-.012,-.004,dy)*smooth(.03,.045,z)   # joins moustache and beard beside the mouth
    return np.clip(np.maximum(np.maximum(chin,mou),side),0,1),mou>chin
def grow(M,hd,hc,old,seed):
    """Beard as overlapping cards of several hairs each, combed along the skin and gathered in locks. The long one rests on the chest."""
    P,K,f,uv,_=hd.base();K={n:K[n] for n in('open','smile','pucker','frown','part') if n in K};lw=np.linalg.norm(K['pucker'],axis=1)**2;my=float((P[:,1]*lw).sum()/lw.sum());rg=np.random.default_rng(seed)
    T=np.array([t for q in f for t in((q[0],q[1],q[2]),(q[0],q[2],q[3]))[:len(q)-2]]);N_=np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]]);ar=np.linalg.norm(N_,axis=1);vn=np.zeros_like(P);[np.add.at(vn,T[:,i],N_) for i in range(3)];vn/=np.maximum(np.linalg.norm(vn,axis=1,keepdims=True),1e-12)
    D,_m=beardline(P,my,old);w=ar*D[T].mean(1);n=30000;ch=rg.choice(len(T),n,p=w/w.sum());W=rg.dirichlet((1,1,1),n);p=(P[T[ch]]*W[...,None]).sum(1);nn=(vn[T[ch]]*W[...,None]).sum(1);nn/=np.linalg.norm(nn,axis=1,keepdims=True);d,mu=beardline(p,my,old)
    keep=np.nonzero(rg.uniform(0,1,n)<d*1.05)[0][:4300 if old else 8200];src=np.array([(K[k][T[ch]]*W[...,None]).sum(1) for k in K]).transpose(1,0,2)
    if nn[np.argmax(p[:,2])][2]<0:nn=-nn
    it=[];ks=[];ce=p[keep][rg.choice(len(keep),240 if old else 520,replace=False)]
    chinz=float(P[(np.abs(P[:,0])<.012)&(np.abs(P[:,1]-(my-.030))<.006)][:,2].max())
    for i in keep:
        q,no,dn,m=p[i],nn[i],d[i],mu[i];x=q[0];sd=1 if x>0 else -1;dy=q[1]-my;cen=math.exp(-(x/.034)**2)*(0 if m else 1);lk=ce[np.argmin(((ce-q)**2).sum(1))]
        fl=np.array([sd*(.95 if old else .85),-.62,.05]) if m else np.array([-x*1.5,-1,.10+.25*cen]);fl=fl+rg.normal(0,.07 if old else .11,3);fl/=np.linalg.norm(fl);r=rg.uniform(.78,1.18)
        front=smooth(.0,.055,q[2])
        if old:L=(.034 if m else .020+.030*front+.125*cen*smooth(.004,-.030,dy))*r;ns=6
        else:L=(.0140 if m else .0095+.0050*front+.0130*cen*smooth(-.006,-.032,dy))*r;ns=4
        L*=.40+.60*dn;pts=[q-no*.0012];v=no*(.42 if old else .50)+fl;wv=rg.uniform(0,6.28)
        for j in range(ns-1):
            v/=np.linalg.norm(v);h=(j+1)/(ns-1);c=pts[-1]+v*L/(ns-1)
            if old and not m:
                ax=np.array([lk[0]*(1-.62*h),c[1],min(chinz+.012,lk[2]+.016)-.020*h*h]);g=.30*h*min(1,L/.07);c=c*(1-g)+ax*g;c[0]+=.0022*h*math.sin(h*7+lk[0]*190+wv*.3)*min(1,L/.06)
            else:g=.24*h;c=c+(lk+(c-q)-c)*g*.55
            # never back into the face
            pts.append(c);v=v*1.0+(np.array([0,-.55,-.05]) if old else fl*.30-no*.10)
        wd=(.0027 if old and not m else .0019 if old else .00118)*rg.uniform(.8,1.25)*(.55+.45*dn);wd_=[wd*z for z in np.interp(np.linspace(0,1,ns),[0,.3,.7,1],[.8,1,.75,.12])]
        # the end of a long beard hangs with the chest when the head lifts or turns
        hang=[float(.60*smooth(.03,.12,q[1]-z[1])) if old else 0. for z in pts];out=[no*(1-.35*j/(ns-1))+np.array([0,0,.35*j/(ns-1)]) for j in range(ns)]
        it.append((pts,wd_,out,{'head':[1-z for z in hang],'chest':hang} if old else 'head',float(np.clip(rg.normal(.80,.13)+.10*math.sin(lk[0]*310+lk[1]*170),.42,1.12)*(.80+.20*front)*(1.12 if m else 1)) if old else float( rg.uniform(1.07,1.95)*(1 if rg.uniform()<.95 else 1.5))));ks.append(src[i])
    ks=np.array(ks);M.ribbons('beard','hair',it,hc,{k:ks[:,i] for i,k in enumerate(K)},across=(-1,1),soft=True);print('beard cards',len(it))
def human(name,skin=(.85,.63,.52),hair=(.07,.04,.025),coat=(.16,.19,.25),pants=(.13,.11,.10),trim=(.45,.33,.17),robe=False,beard=False,longhair=False,fem=False,armor=False,seed=1,old=False,young=False,face=None,style='short02',brow='eyebrow001',scarf=True,fur=None,helmet=False,office=False,lite=False,buff=0.):
    random.seed(seed);hd=mhhead.Head(dict(face,fem=fem));M=Model(name,skeleton(hd))
    # ---- head
    def part(nm,mat,r,W=None):
        P,K,f,uv,_=r;M.add(nm,mat,P,f,W or mhhead.weights(P),(1,1,1),keys=K,luv=uv)
    hP=hd.proxy('hair',style)[0];fr=hd.base();fP=np.array(fr[0]);from mathutils.kdtree import KDTree
    kd=KDTree(len(hP));[kd.insert(q,i) for i,q in enumerate(hP)];kd.balance();dst=np.array([kd.find(q)[2] for q in fP]);hd_=(0 if helmet else 1)*np.clip(1-(dst-.004)/.013,0,1)*smooth(1.716,1.752,fP[:,1]+.45*np.clip(.055-fP[:,2],0,.08))
    tn=np.clip(np.array(hair)*.75+.05,0,1);fc=1-(hd_*(.10 if old else .62))[:,None]*(1-tn)
    if beard:   # hair shadow on the skin, so the beard has no hard edge
        lw=np.linalg.norm(fr[1]['pucker'],axis=1)**2;bd=beardline(fP,float((fP[:,1]*lw).sum()/lw.sum()),old)[0];fc=fc*(1-bd[:,None]*(.22 if old else .58)*(1-tn))
    M.add('face','mh_face_'+name,fP,fr[2],mhhead.weights(fP),lambda v:fc if len(v)==len(fc) else np.ones((len(v),3)),keys=fr[1],luv=fr[3])
    part('brows','mh_brow_'+name,hd.proxy('eyebrows',brow),'head');part('lashes','mh_lash',hd.proxy('eyelashes','eyelashes01'),'head')
    None if lite else part('teeth','mh_teeth',hd.proxy('teeth','teeth_base'),'head');None if helmet else part('hairp','mh_hair_'+name,hd.proxy('hair',style))
    for q,sg in(('L',1),('R',-1)):
        P,K,f,uv,_=hd.proxy('eyes','low-poly' if lite else 'high-poly',lambda c:c[0]*sg>0);M.add('eye'+q,'mh_eye_'+name,P,f,'eye'+q,(1,1,1),luv=uv)
    hc=np.array(hair)
    if beard:grow(M,hd,hc,old,seed)
    # ---- clothing
    wsc=.90 if fem else 1.
    T=SDF();T.cone((0,1.36,-.008),(0,1.16,0),.128*wsc,.108*wsc,'chest',.05,sq=(1.22,1,.86)).cone((0,1.16,0),(0,1.0,0),.108*wsc,.122,'spine',.05,sq=(1.18,1,.88)).cone((-.115*wsc,1.435,-.015),(.115*wsc,1.435,-.015),*((.062,.062) if armor else (.050,.050) if fem else (.054,.054)),'chest',.05).cone((0,1.45,-.015),(0,1.535,-.012),.092,.074,'chest',.02)
    if not armor:
        for q in(1,-1):T.cone((.035*q,1.50,-.022),(.135*q*wsc,1.437,-.016),.050,.046,'chest',.05)
    T.ball((0,1.66,-.012),(.2,.145,.2),'neck',.004,sub=True)
    if fem:T.ball((.052,1.335,.075),(.052,.05,.048),'chest',.04).ball((-.052,1.335,.075),(.052,.05,.048),'chest',.04)
    if buff:   # trained body: chest, upper back, traps; the waist stays narrow
        for q in(1,-1):
            T.ball((.066*q,1.388,.050),(.084,.056,.054+.008*buff),'chest',.030).ball((.112*q,1.315,-.040),(.050+.014*buff,.105,.062),'chest',.04).cone((.060*q,1.492,-.040),(.150*q,1.452,-.020),.020+.008*buff,.046+.006*buff,'chest',.03)
        T.cone((-.125,1.425,-.018),(.125,1.425,-.018),.064+.010*buff,None,'chest',.04)
    sh=1. if armor else .74 if fem else .84
    G=SDF();B=SDF();A=SDF();hs=SDF();PA=SDF()
    for s,q in((1,'L'),(-1,'R')):
        r=lambda x,y,z:(lambda p:(p[0]*s,p[1],p[2]))(rotz((x,y,z),ARM,SH))
        T.cone(r(.178,1.45,-.01),r(*EL),.066*wsc*sh,.052*(sh+1)/2,'upperArm'+q,.035 if armor else .022)
        if buff:   # shoulder cap, biceps, triceps
            T.ball(r(.192,1.425,-.010),(.066+.012*buff,.074,.068+.012*buff),'upperArm'+q,.03).ball(r(.186,1.300,.016),(.050+.012*buff,.082,.050+.012*buff),'upperArm'+q,.025).ball(r(.190,1.325,-.036),(.048+.012*buff,.090,.044+.012*buff),'upperArm'+q,.025)
        T.cone(r(*EL),r(.185,.965,-.004),.050 if not robe else .052,.031 if not robe else .078,'lowerArm'+q,.02)
        if robe:T.cone(r(.185,.95,-.002),r(.185,.90,0),.07,.075,'lowerArm'+q,.01,sub=True)
        # hand: fingers wrap a front-back grip axis at (.170,.815)
        G2=hs if robe else G
        G2.cone(r(.185,.93,0),r(.187,.90,0),.028,.030,'lowerArm'+q,.012).cone(r(.190,.89,.018),r(.196,.835,.022),.0165,.0155,'hand'+q,.014).cone(r(.190,.89,-.014),r(.196,.835,-.020),.0165,.0155,'hand'+q,.014)
        for i in range(4):
            z=.029-.0195*i;l=(.98,1.05,1.,.84)[i]
            G2.chain([r(.197,.835,z),r(.196,.835-.030*l,z*1.02),r(.172,.835-.043*l,z*1.02),r(.153,.835-.026*l,z*1.02)],[.0105,.0098,.0092,.0078],['hand'+q],.004)
        G2.chain([r(.183,.885,.022),r(.162,.855,.040),r(.150,.828,.036),r(.150,.805,.028)],[.014,.0115,.0105,.008],['hand'+q],.006)
        if buff:T.ball(r(.187,1.125,-.014),(.050+.007*buff,.055,.050+.007*buff),'lowerArm'+q,.015)
        if not robe:
            G.cone(r(.185,.995,-.003),r(.185,.925,0),.052,.040,'lowerArm'+q,.01)
            PA.cone(r(.187,1.10,-.018),r(.187,.965,-.004),.059+.012*buff,.050+.004*buff,'lowerArm'+q,.006)
        if armor: 
            for j in range(3): A.ball(r(.198+.004*j+.009*buff,1.462-.036*j+.006*buff,-.01),(.076-.002*j+.012*buff,.030+(.003*buff if j else .010+.006*buff),.080-.002*j+.013*buff),'upperArm'+q if j else {'chest':.5,'upperArm'+q:.5},.004)
        # legs
        B.cone((.092*s,.95,0),(.105*s,.52,.008),.062 if robe else .080+.002*buff,.050 if robe else .058+.007*buff,'upperLeg'+q,.03).cone((.105*s,.52,.008),(.11*s,.30,-.010),.059,.042,'lowerLeg'+q,.03)
        if buff:B.ball((.100*s,.745,.012),(.070+.010*buff,.16,.078+.010*buff),'upperLeg'+q,.03)
        bt=PA
        bt.cone((.106*s,.43,-.004),(.11*s,.10,-.014),.064+.007*buff,.045,'lowerLeg'+q,.02).cone((.106*s,.43,-.004),(.106*s,.405,-.004),.069+.007*buff,.069+.007*buff,'lowerLeg'+q,.004)
        bt.cone((.11*s,.055,-.035),(.118*s,.046,.085),.043,.037,'foot'+q,.03,sq=(1,1,1)).ball((.12*s,.040,.125),(.043,.034,.050),'foot'+q,.03).ball((.115*s,-.012,.04),(.09,.022,.2),'foot'+q,.004,sub=True)
        T.ball((.0,.0,.0),(.001,.001,.001),'hips',.001) if False else None
    B.ball((0,.96,0),(.125,.09,.10),'hips',.03)
    M.sdf('top','cloth',T,.0075 if lite else .0062,seamed(coat),9000 if lite else 20000,uv=6,disp=tailored,soft=.012)
    M.sdf('legs','cloth',B,.010,var(coat if robe else pants),5000,uv=6,disp=folds(.0032,46))
    if robe:M.sdf('hands','skin',hs,.0052,skin,9000,uv=6,soft=.006)
    else:M.sdf('gloves','leather',G,.0052,var((.27,.17,.11)),4000 if lite else 7500,uv=3,soft=.006)
    M.sdf('boots','leather',PA,.0075,var(__import__('outfit').BOOT.get(name,(.20,.13,.09))),4000 if lite else 9000,uv=3,disp=lambda P:.0009*np.sin(P[...,1]*70+2*np.sin(P[...,2]*30))*(P[...,1]<.45))
    if A.ops:M.sdf('pads','metal',A,.007,var((.30,.30,.32),.35),5000,uv=2)
    if helmet:
        H=SDF();H.ball((0,1.738,-.006),(.096,.112,.118),'head').cone((0,1.70,-.020),(0,1.735,-.016),.096,.096,'head',.012,sq=(1,1,1.14)).ball((0,1.852,-.006),(.010,.022,.012),'head',.010)
        H.ball((0,1.655,.118),(.066,.094,.112),'head',.006,sub=True).cone((0,1.775,.110),(0,1.700,.121),.0085,.0075,'head',.004)
        H.chain([(.099*math.sin(a),1.757,-.006+.121*math.cos(a)) for a in [2*math.pi*i/28 for i in range(29)]],[.0065]*29,['head'],.004);M.sdf('helm','metal',H,.0052,var((.36,.36,.38),.3),5000,uv=2)
        C=SDF();C.cone((0,1.70,-.028),(0,1.585,-.028),.094,.098,'head',.02,sq=(1,1,1.08)).cone((0,1.585,-.026),(0,1.50,-.020),.100,.142,'neck',.03,sq=(1.05,1,.92)).cone((0,1.50,-.018),(0,1.455,-.016),.142,.158,'chest',.03,sq=(1.05,1,.88)).ball((0,1.668,.10),(.064,.086,.115),'head',.008,sub=True)
        M.sdf('mail','mail',C,.0058,var((.22,.22,.235),.35),6000,uv=9,disp=lambda P:.0035*np.sin(np.arctan2(P[...,0],P[...,2]+.02)*9+P[...,1]*14)*np.clip((1.60-P[...,1])/.12,0,1))
    if office:
        c=[(math.sin(a)*(.125-.02*abs(math.cos(a/2))),1.462-.155*(.5+.5*math.cos(a))**1.5,math.cos(a)*(.128+.016*math.cos(a))+.012) for a in [2*math.pi*i/44 for i in range(45)]];K_=SDF()
        for i,q in enumerate(c[:-1]):K_.ball(q,(.0085,.0085,.0065) if i%2 else (.0055,.0055,.005),'chest',.002)
        K_.ball((0,1.285,.150),(.026,.030,.007),'chest',.003).ball((0,1.285,.157),(.012,.014,.006),'chest',.001);M.sdf('office','metal',K_,.0032,(.78,.60,.30),5000,uv=2)
    if fur:
        rg=random.Random(seed);f=lambda a,t:np.array([math.sin(a)*(.070+.143*t**.8),1.572-.202*t**1.5-.02*(math.cos(a)>0)*t,math.cos(a)*(.068+.099*t**.85)-.014]);vs=[];fs=[];na,nt=48,9
        for i in range(nt+1):
            for j in range(na):vs.append(f(2*math.pi*j/na,i/nt))
        for i in range(nt):
            for j in range(na):k=(j+1)%na;fs.append((i*na+j,(i+1)*na+j,(i+1)*na+k,i*na+k))
        M.add('furbase','cloth',vs,fs,'chest',tuple(np.array(fur)*.55));it=[]
        for _ in range(4600):
            a=rg.uniform(0,2*math.pi);t=rg.uniform(0,1)**.7;p=f(a,t);dn=f(a,min(1.1,t+.06))-f(a,t);dn/=np.linalg.norm(dn);du=f(a+.05,t)-p;n_=np.cross(dn,du);n_/=np.linalg.norm(n_);n_=n_ if n_.dot([math.sin(a),.4,math.cos(a)])>0 else -n_
            L=rg.uniform(.035,.062);v=dn+n_*rg.uniform(.35,.8)+np.array([rg.gauss(0,.2) for _ in range(3)]);v/=np.linalg.norm(v);it.append(([p,p+v*L*.5,p+v*L*.8+dn*L*.2-np.array([0,L*.12,0])],[.0024,.0023,.0008],[n_]*3,'chest',rg.uniform(.55,1.35)))
        M.ribbons('fur','hair',it,np.array(fur))
    # skirt / robe : pleated open-bottom shell
    y0,y1=1.05,(.07 if robe else .56);n=72;m=22;vs=[];fs=[];W={k:[] for k in('hips','upperLegL','upperLegR','lowerLegL','lowerLegR')};uv=[]
    for side in(0,1):
        for i in range(m+1):
            t=i/m;y=y0+(y1-y0)*t
            for j in range(n+1):
                a=2*math.pi*j/n+.0;gap=0 if robe else .16*t
                aa=a*(1-gap/math.pi)+gap        # front split
                pl=.014*t*math.sin(a*11+math.sin(a*3)*2)+.006*t*math.sin(a*23)
                rx=.152+(.17 if robe else .115)*t**.9+pl-side*.006;rz=.122+(.16 if robe else .11)*t**.9+pl-side*.006
                x=math.sin(aa)*rx;z=math.cos(aa)*rz;vs.append((x,y+.008*math.sin(a*5)*t,z));uv.append((a*.25*6,y*6))
                l=.5+.5*math.tanh(x/.05);u=min(1,t*1.5*(1 if robe else .85));lo=max(0,min(1,(.5-y)/.3))
                W['hips'].append(1-u*.85);W['upperLegL'].append(u*.85*l*(1-lo*.6));W['upperLegR'].append(u*.85*(1-l)*(1-lo*.6));W['lowerLegL'].append(u*.85*l*lo*.6);W['lowerLegR'].append(u*.85*(1-l)*lo*.6)
    o=(m+1)*(n+1)
    for i in range(m):
        for j in range(n):
            a=i*(n+1)+j;fs.append((a,a+n+1,a+n+2,a+1));b=a+o;fs.append((b,b+1,b+n+2,b+n+1))
    for j in range(n): a=m*(n+1)+j;fs.append((a,a+o,a+o+1,a+1))
    for i in range(m):
        for a in(i*(n+1),i*(n+1)+n): fs.append((a,a+o,a+o+n+1,a+n+1) if a%(n+1) else (a,a+n+1,a+o+n+1,a+o))
    def skc2(v):
        c=var(coat)(v);e=smooth(y1+.055,y1+.045,v[:,1])[:,None];return c*(1-e)+np.array(trim)*.7*e
    M.add('skirt','cloth',vs,fs,W,skc2,uvs=uv)
    # belt, straps, collar trim, buckle
    def ring(y,rx,rz,h,th,bone,mat,c,tilt=0):
        v=[];f=[];n=48
        for j in range(n):
            a=2*math.pi*j/n
            for dy,dr in((-h,0),(-h,th),(h,th),(h,0)): v.append((math.sin(a)*(rx+dr),y+dy+tilt*math.sin(a),math.cos(a)*(rz+dr)))
        for j in range(n):
            for k in range(4): f.append((j*4+k,((j+1)%n)*4+k,((j+1)%n)*4+(k+1)%4,j*4+(k+1)%4))
        M.add('ring',mat,v,f,bone,c,uv=3)
    ring(1.055,.153,.123,.024,.009,'hips','leather',(.28,.17,.10))
    if not robe:ring(1.0,.170,.138,.013,.008,'hips','leather',(.24,.14,.085),.022)
    BK=SDF().ball((0,1.055,.134),(.026,.024,.008),'hips').ball((0,1.055,.141),(.015,.013,.012),'hips',.004,sub=True);M.sdf('buckle','metal',BK,.0025,(.72,.55,.30),900)
    if not robe:  # diagonal chest strap
        it=[]
        pts=[]
        for i in range(25):
            a=2*math.pi*i/24;x=math.sin(a);z=math.cos(a);t=x
            y=1.27-.17*t;k=1.
            if buff:   # lie on the chest: walk in along the ray until the cloth is reached
                R_=np.linspace(1.5,.85,140);D=T.eval(np.stack([x*.172*R_,np.full(140,y),z*.137*R_],-1));hit=np.nonzero(D<.0045)[0];k=max(.97,float(R_[hit[0]])) if len(hit) and abs(x)<.80 else None
            pts.append((x*.172,y,z*.137,k))
        ks=[q[3] for q in pts[:-1]];n_=len(ks);good=[i for i in range(n_) if ks[i] is not None];ks=np.interp(np.arange(n_),good,[ks[i] for i in good],period=n_)   # under the arms: between front and back
        ks=np.maximum(ks,(np.roll(ks,1)+np.roll(ks,-1))/2);pts=[(q[0]*ks[i%n_],q[1],q[2]*ks[i%n_]) for i,q in enumerate(pts)]
        v=[];f=[]
        for i,p in enumerate(pts[:-1]):
            for dy,k in((-.019,1),(-.019,1.05),(.019,1.05),(.019,1)):v.append((p[0]*k,p[1]+dy,p[2]*k))
        m_=len(pts)-1
        for i in range(m_):
            for k in range(4):f.append((i*4+k,((i+1)%m_)*4+k,((i+1)%m_)*4+(k+1)%4,i*4+(k+1)%4))
        M.add('strap','leather',v,f,'chest',(.28,.17,.10),uv=3)
    # scarf / cowl
    S=SDF()
    for i in range(3):
        rr=.090-.007*i;y=1.468+.027*i
        for j in range(48):
            a=2*math.pi*j/48;b=2*math.pi*(j+1)/48;g=lambda a:(math.sin(a)*rr*1.12,y+.007*math.sin(a*2+i*2.1)+(.020-.006*i)*(-math.cos(a)),math.cos(a)*rr-.012)
            S.cone(g(a),g(b),(.021,.019,.016)[i],(.021,.019,.016)[i],{'chest':.6,'neck':.4},.006)
    S.ball((0,1.60,-.012),(.058,.10,.062),'neck',.006,sub=True)
    if scarf:M.sdf('scarf','cloth',S,.0065,var(trim,.2),6000,uv=6,disp=lambda P:.0022*np.sin(P[...,1]*150+4*np.sin(np.arctan2(P[...,0],P[...,2])*2)))
    import outfit;outfit.dress(M,name,dict(T=T,PA=PA,A=A,coat=coat,trim=trim,robe=robe,armor=armor,lite=lite,fem=fem,seed=seed,has_strap=not robe))
    M.export(os.path.join(OUT,name+'.glb'))
def ghoul():
    M=Model('ghoul',skeleton());c=np.array((.56,.56,.52));S=SDF()
    S.cone((0,1.36,-.02),(0,1.22,-.01),.118,.10,'chest',.04,sq=(1.15,1,.85)).cone((0,1.2,-.01),(0,1.02,-.01),.066,.074,'spine',.06).ball((0,.97,-.01),(.115,.075,.075),'hips',.03)
    S.cone((0,1.46,-.03),(0,1.60,0),.046,.044,'neck',.04).cone((-.14,1.445,-.02),(.14,1.445,-.02),.040,.040,'chest',.03)
    for i in range(6):   # ribs, spine
        y=1.37-.031*i
        for s in(1,-1):S.chain([(0,y+.03,-.125),(.105*s,y+.012,-.06),(.115*s,y-.004,.03),(.03*s,y-.018,.092-.004*i)],[.009,.010,.010,.006],['chest'],.008)
    for i in range(11):S.ball((0,1.50-.047*i,-.118+.035*min(1,i/7)),.013,'chest' if i<5 else 'spine',.012)
    cl=[]
    for s,q in((1,'L'),(-1,'R')):
        r=lambda x,y,z:(lambda p:(p[0]*s,p[1],p[2]))(rotz((x,y,z),ARM,SH))
        S.ball(r(.18,1.44,-.01),.047,'upperArm'+q).cone(r(*SH),r(*EL),.036,.024,'upperArm'+q,.02).ball(r(*EL),.029,'lowerArm'+q,.015).cone(r(*EL),r(*WR),.030,.019,'lowerArm'+q,.015)
        S.cone(r(*WR),r(.187,.835,0),.021,.030,'hand'+q,.02,sq=(.7,1,1.1))
        for i in range(4):
            z=.036-.024*i;S.chain([r(.188,.835,z*.8),r(.194,.77,z*1.3),r(.183,.71,z*1.5)],[.0105,.0085,.0065],['hand'+q],.006)
            cl.append(([r(.184,.715,z*1.5),r(.176,.67,z*1.55),r(.155,.63,z*1.5)],[.0066,.005,.0004],'hand'+q))
        S.cone((.085*s,.93,0),(.105*s,.51,.02),.058,.036,'upperLeg'+q,.03).ball((.105*s,.50,.024),(.042,.045,.044),'lowerLeg'+q,.015).cone((.105*s,.49,.0),(.11*s,.10,-.015),.038,.024,'lowerLeg'+q,.02).cone((.11*s,.05,-.04),(.12*s,.03,.13),.030,.024,'foot'+q,.02)
        for i in range(3):cl.append(([(.10*s+.022*i*s,.03,.14),(.10*s+.024*i*s,.03,.175),(.10*s+.026*i*s,.008,.20)],[.010,.008,.0006],'foot'+q))
    H=S;H.ball((0,1.735,-.02),(.072,.088,.10),'head',.03).ball((0,1.675,.04),(.052,.05,.055),'head',.03)
    J=SDF().chain([(.052,1.665,.0),(.043,1.60,.05),(0,1.585,.088),(-.043,1.60,.05),(-.052,1.665,.0)],[.014,.013,.015,.013,.014],['jaw'],.01)
    tt=[]
    for s in(1,-1):
        H.ball((.031*s,1.70,.092),(.021,.018,.03),'head',.012,sub=True).ball((.045*s,1.675,.056),(.018,.010,.016),'head',.014).cone((.01*s,1.722,.085),(.05*s,1.718,.06),.009,.008,'head',.01).ball((.066*s,1.66,.03),(.02,.03,.03),'head',.02,sub=True).ball((.008*s,1.672,.10),(.006,.011,.012),'head',.006,sub=True)
    H.ball((0,1.625,.06),(.034,.02,.05),'head',.012,sub=True)
    for i in range(12):
        x=-.036+.0065*i;z=.088-14*x*x
        tt.append(([(x,1.648,z),(x,1.632,z+.003),(x*.97,1.616-(i%3)*.004,z)],[.0036,.003,.0003],'head'));tt.append(([(x,1.596,z-.008),(x,1.612,z-.004),(x,1.626+(i%2)*.004,z-.007)],[.0036,.003,.0003],'jaw'))
    def gc(v):
        k=np.sin(v[:,0:1]*47+np.sin(v[:,1:2]*31)*3)*np.sin(v[:,1:2]*39+v[:,2:3]*50);o=c*(1+.28*k)
        dark=np.exp(-((v[:,1]-1.70)/.017)**2-((np.abs(v[:,0])-.031)/.017)**2)*(v[:,2]>.03);dark=np.maximum(dark,smooth(.9,.72,v[:,1])*(np.abs(v[:,0])>.25)*.7);dark=np.maximum(dark,np.exp(-((v[:,1]-1.625)/.02)**2-(v[:,0]/.03)**2)*(v[:,2]>.05))
        return np.clip(o*(1-.85*dark[:,None]),0,1)
    M.sdf('body','hide',S,.0062,gc,24000,uv=3,soft=.014,disp=lambda P:.0014*np.sin(P[...,0]*120+3*np.sin(P[...,1]*70))*np.sin(P[...,1]*140+P[...,2]*90));M.sdf('jaw','hide',J,.005,gc,2500,uv=3)
    M.spike('claws','bone',cl+tt,(.55,.49,.38))
    E=SDF().ball((.031,1.699,.066),.0095,'head',.001).ball((-.031,1.699,.066),.0095,'head',.001);M.sdf('eyes','glow',E,.0025,(1,1,1),900)
    R=[];random.seed(4)
    vs=[];fs=[];W={k:[] for k in('hips','upperLegL','upperLegR')}
    for j in range(26):
        a=2*math.pi*j/26;L=random.uniform(.18,.42);b=len(vs)
        for i in range(6):
            t=i/5
            for e in(-1,1):
                aa=a+e*.14*(1-t*.75);rad=.125+.05*t+random.uniform(0,.008);x=math.sin(aa)*rad*1.02;vs.append((x,1.03-L*t+e*.01*t,math.cos(aa)*rad*.82));l=.5+.5*math.tanh(x/.05);W['hips'].append(1-.8*t);W['upperLegL'].append(.8*t*l);W['upperLegR'].append(.8*t*(1-l))
            if i:fs.append((b+2*i-2,b+2*i-1,b+2*i+1,b+2*i))
    M.add('rags','cloth',vs,fs,W,var((.25,.19,.16),.3),uv=3)
    M.export(os.path.join(OUT,'ghoul.glb'))
CAST={'hero':dict(coat=(.20,.27,.36),pants=(.22,.19,.17),trim=(.55,.14,.10),hair=(.30,.19,.13),armor=True,young=True,seed=3,buff=1.,style='short02',brow='eyebrow001',
  face=dict(age={'young':.86,'child':.14},build='maxmuscle-averageweight',eth={'caucasian':.7,'asian':.15,'african':.15},shape={'chin/chin-jaw-drop-decr':.2,'nose/nose-scale-horiz-decr':.3,'eyes/*-eye-scale-incr':.15,'cheek/*-cheek-volume-decr':.25})),
 'oswin':dict(coat=(.25,.20,.31),hair=(.80,.79,.76),trim=(.62,.48,.24),robe=True,beard=True,old=True,seed=5,style='long01',brow='eyebrow009',
  face=dict(age={'old':.85,'young':.15},build='averagemuscle-minweight',shape={'nose/nose-hump-incr':.5,'nose/nose-scale-vert-incr':.35,'cheek/*-cheek-bones-incr':.5,'cheek/*-cheek-volume-decr':.5,'eyes/*-eye-bag-incr':.4})),
 'mira':dict(coat=(.19,.32,.27),pants=(.22,.19,.17),hair=(.50,.24,.14),trim=(.66,.52,.30),fem=True,young=True,seed=7,style='ponytail01',brow='eyebrow010',
  face=dict(age={'young':.82,'child':.18},eth={'caucasian':.8,'asian':.2},shape={'eyes/*-eye-scale-incr':.25,'nose/nose-scale-horiz-decr':.35,'mouth/mouth-lowerlip-volume-incr':.3,'head/head-oval':.4})),
 'father':dict(coat=(.30,.285,.19),pants=(.24,.20,.17),hair=(.24,.17,.125),trim=(.35,.29,.23),beard=True,seed=9,style='short04',brow='eyebrow012',
  face=dict(age={'young':.6,'old':.4},build='maxmuscle-averageweight',shape={'chin/chin-width-incr':.4,'nose/nose-scale-horiz-incr':.25,'cheek/*-cheek-bones-incr':.3})),
 'mother':dict(coat=(.48,.33,.28),hair=(.30,.19,.13),trim=(.70,.62,.50),robe=True,fem=True,seed=11,style='braid01',brow='eyebrow006',
  face=dict(age={'young':.68,'old':.32},shape={'cheek/*-cheek-bones-incr':.3,'mouth/mouth-lowerlip-volume-incr':.2,'eyes/*-eye-scale-incr':.1}))}
CAST.update({
 'cassian':dict(coat=(.62,.57,.49),pants=(.20,.17,.16),hair=(.36,.25,.16),trim=(.52,.10,.11),armor=True,young=True,seed=13,style='short01',brow='eyebrow003',
  face=dict(age={'young':.96,'child':.04},shape={'cheek/*-cheek-bones-incr':.45,'chin/chin-prominent-incr':.25,'nose/nose-scale-horiz-decr':.45,'mouth/mouth-upperlip-volume-incr':.2})),
 'vessa':dict(coat=(.215,.175,.145),pants=(.20,.16,.14),hair=(.17,.13,.115),trim=(.30,.22,.16),fem=True,seed=17,style='long01',brow='eyebrow008',scarf=False,fur=(.40,.31,.23),
  face=dict(age={'young':.45,'old':.55},build='maxmuscle-averageweight',eth={'asian':.55,'caucasian':.45},shape={'cheek/*-cheek-bones-incr':.5,'chin/chin-width-incr':.25,'nose/nose-hump-incr':.25})),
 'senna':dict(coat=(.30,.09,.12),hair=(.62,.60,.58),trim=(.70,.54,.26),robe=True,fem=True,seed=19,style='ponytail01',brow='eyebrow007',office=True,
  face=dict(age={'old':.78,'young':.22},build='averagemuscle-minweight',shape={'cheek/*-cheek-bones-incr':.6,'cheek/*-cheek-volume-decr':.35,'nose/nose-scale-vert-incr':.2,'chin/chin-width-decr':.3})),
 'soldier':dict(coat=(.17,.20,.25),pants=(.17,.15,.14),hair=(.24,.17,.12),trim=(.44,.36,.24),armor=True,seed=23,style='short04',brow='eyebrow012',scarf=False,helmet=True,lite=True,
  face=dict(age={'young':.75,'old':.25},build='maxmuscle-averageweight',shape={'chin/chin-width-incr':.25}))})
if __name__=='__main__':
    for w in sys.argv[sys.argv.index('--')+1:]:
        ghoul() if w=='ghoul' else human(w,**CAST[w])
