import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from sculpt import *;import bmesh
from humans import OUT
def golem():
    b={'hips':(None,(0,1.15,0)),'spine':('hips',(0,1.35,0)),'chest':('spine',(0,1.62,0)),'neck':('chest',(0,2.12,.08)),'head':('neck',(0,2.2,.12))}
    for s,q in((1,'L'),(-1,'R')):b.update({'upperArm'+q:('chest',(.62*s,2.0,0)),'lowerArm'+q:('upperArm'+q,(.70*s,1.38,0)),'hand'+q:('lowerArm'+q,(.72*s,.78,.04)),'upperLeg'+q:('hips',(.27*s,1.08,0)),'lowerLeg'+q:('upperLeg'+q,(.31*s,.60,.02)),'foot'+q:('lowerLeg'+q,(.32*s,.16,0))})
    M=Model('golem',b);random.seed(2)
    def rock(c,r,bone,mat='rock',sub=4,cuts=11,col=(.62,.64,.68)):
        bm=bmesh.new();bmesh.ops.create_icosphere(bm,subdivisions=sub,radius=1);v=np.array([x.co[:] for x in bm.verts],np.float32);f=[[y.index for y in x.verts] for x in bm.faces];bm.free()
        for _ in range(cuts):
            n=np.array([random.gauss(0,1) for _ in range(3)]);n/=np.linalg.norm(n);h=random.uniform(.62,.85);d=v@n;v=v-np.maximum(d-h,0)[:,None]*n*.93
        o=[random.uniform(0,50) for _ in range(3)]
        k=np.array([noise.fractal(Vector((x[0]*1.6+o[0],x[1]*1.6+o[1],x[2]*1.6+o[2])),1.,2.1,5) for x in v]);v=v*(1+.10*k[:,None]);v=v*np.array(r)*1.22+np.array(c)
        def cf(p):
            sn=smooth(.25,.75,(p[:,1]-c[1])/max(r[1],.01)/1.1+k*.6)[:,None];cc=np.array(col)*(1+.35*k[:,None])*(.75+.35*smooth(-1,.6,(p[:,1]-c[1])/r[1]))[:,None]
            return np.clip(cc*(1-sn)+np.array([.97,.98,1.])*sn,0,1)
        M.add('r',mat,v,f,bone,cf if mat=='rock' else (1,1,1),uv=1.)
    R=rock
    R((0,1.75,-.02),(.60,.46,.42),'chest',sub=5);R((.40,2.08,-.10),(.36,.27,.33),'chest');R((-.40,2.10,-.10),(.38,.29,.34),'chest');R((0,1.98,-.30),(.42,.34,.24),'chest');R((0,1.32,0),(.36,.24,.29),'spine');R((0,1.12,0),(.40,.20,.30),'hips')
    R((0,2.30,.20),(.20,.21,.22),'head');R((0,2.39,.31),(.20,.07,.12),'head',sub=3);R((0,2.17,.31),(.15,.08,.10),'head',sub=3)
    for s in(1,-1):
        q='L' if s>0 else 'R'
        R((.68*s,1.98,0),(.27,.27,.27),'upperArm'+q);R((.70*s,1.65,0),(.19,.27,.19),'upperArm'+q);R((.71*s,1.12,.02),(.26,.36,.27),'lowerArm'+q);R((.72*s,.60,.06),(.24,.22,.25),'hand'+q)
        for i in range(3):R(((.60+.10*i)*s,.42,.20),(.075,.14,.09),'hand'+q,sub=2,cuts=6)
        R((.28*s,.90,0),(.23,.28,.24),'upperLeg'+q);R((.32*s,.42,0),(.22,.28,.23),'lowerLeg'+q);R((.33*s,.13,.10),(.25,.14,.34),'foot'+q)
    ic=[]
    for i in range(20):
        a=random.uniform(-1.3,1.3);s_=random.uniform(.18,.48);p=np.array([math.sin(a)*.42,2.0+random.uniform(-.05,.32),-.30-random.uniform(0,.12)]);d=np.array([math.sin(a)*.7,1.0,-.6+random.uniform(-.3,.2)]);d/=np.linalg.norm(d);w=random.uniform(.03,.075);ic.append(([p,p+d*s_*.7,p+d*s_],[w,w*.75,.004],'chest'))
    for s in(1,-1):
        for i in range(5):p=np.array([(.80+.03*i)*s,1.30-.09*i,-.05+.03*i]);d=np.array([.8*s,.55,-.2]);ic.append(([p,p+d*.16,p+d*.27],[.045,.032,.003],'lowerArm'+('L' if s>0 else 'R')))
    M.spike('ic','ice',ic,seg=6)
    for o in M.obs:
        if o.name.startswith('ic'):
            for p in o.data.polygons:p.use_smooth=False
    G=SDF();G.ball((.075,2.315,.385),(.030,.017,.03),'head',.001).ball((-.075,2.315,.385),(.030,.017,.03),'head',.001).ball((0,1.76,.40),(.09,.13,.12),'chest',.001)
    M.sdf('g','ice',G,.008);M.export(os.path.join(OUT,'golem.glb'))
def dragon():
    P=dict(neck=[(0,3.05,2.1),(0,3.75,2.95),(0,4.45,3.6),(0,5.0,4.35),(0,5.2,5.1)])
    tail=[(0,2.55,-2.2),(0,2.35,-3.5),(0,1.95,-4.8),(0,1.5,-6.1),(0,1.15,-7.4),(0,.95,-8.7),(0,.9,-10.0)]
    b={'hips':(None,(0,2.6,-1.6)),'spine':('hips',(0,2.65,-.4)),'chest':('spine',(0,2.7,.9))};pr='chest'
    for i in range(4):b['neck%d'%i]=(pr,P['neck'][i]);pr='neck%d'%i
    b['head']=(pr,P['neck'][4]);b['jaw']=('head',(0,5.06,5.18));pr='hips'
    for i in range(6):b['tail%d'%i]=(pr,tail[i]);pr='tail%d'%i
    RT,EB,WR=(.62,3.45,1.0),(2.5,4.6,.1),(4.5,5.25,1.5);T=[(11.0,5.6,.9),(9.9,5.3,-2.6),(7.6,5.0,-4.7),(4.9,4.7,-5.2)]
    for s,q in((1,'L'),(-1,'R')):
        m=lambda p:(p[0]*s,p[1],p[2])
        b.update({'fArm'+q:('chest',m((.85,2.5,1.4))),'fLow'+q:('fArm'+q,m((1.18,1.45,.95))),'fHand'+q:('fLow'+q,m((1.2,.38,1.35))),'hLeg'+q:('hips',m((.72,2.45,-1.7))),'hLow'+q:('hLeg'+q,m((1.12,1.5,-1.0))),'hHock'+q:('hLow'+q,m((1.15,.85,-2.05))),'hFoot'+q:('hHock'+q,m((1.18,.25,-1.8))),'wing1'+q:('chest',m(RT)),'wing2'+q:('wing1'+q,m(EB)),'wing3'+q:('wing2'+q,m(WR))})
        for i in range(4):b['fin%d'%i+q]=('wing3'+q,m(WR));b['tip%d'%i+q]=('fin%d'%i+q,m(tuple(np.array(WR)*.48+np.array(T[i])*.52+np.array([0,.28,0]))))
    M=Model('dragon',b);random.seed(8)
    dk=np.array((.25,.20,.20));be=np.array((.60,.40,.28));rd=np.array((.46,.15,.11))
    def dc(v):
        k=np.sin(v[:,0]*2.1+np.sin(v[:,2]*1.7)*2)*np.sin(v[:,2]*2.7+v[:,1]*1.9)
        cen=np.interp(v[:,2],[-10,-6,-3,-1,1.5,2.4,3.3,4.1,5,6.6],[.9,1.5,2.4,2.35,2.45,3.15,4.0,4.75,4.95,4.95]);r=np.interp(v[:,2],[-10,-6,-2,1,2.5,4,6],[.08,.3,.9,1.05,.6,.4,.3])
        h=(v[:,1]-cen)/r;bl=smooth(-.35,-.85,h)*(np.abs(v[:,0])<r*.8);tp=smooth(.3,.95,h)
        c=dk*(1+.35*k[:,None]);c=c*(1-bl[:,None])+be*bl[:,None];c=c*(1-.55*tp[:,None]);m=smooth(.35,.8,k)[:,None]*(1-bl[:,None])*(1-tp[:,None]);return c*(1-m*.7)+rd*m*.7
    S=SDF();S.cone((0,2.55,1.5),(0,2.45,.1),1.02,.92,'chest',.35,sq=(.88,1.06,1)).cone((0,2.45,.1),(0,2.55,-1.9),.92,.70,{'spine':1.},.4,sq=(.88,1,1)).ball((0,2.55,-1.9),(.68,.68,.7),'hips',.3)
    S.cone((0,2.7,1.5),P['neck'][0],.86,.64,'chest',.4).chain(P['neck'],[.62,.50,.42,.36,.33],['neck0','neck1','neck2','neck3'],.22)
    S.chain(tail,[.64,.50,.38,.28,.20,.13,.05],['tail%d'%i for i in range(6)],.2)
    cl=[]
    for s,q in((1,'L'),(-1,'R')):
        m=lambda *p:(p[0]*s,p[1],p[2])
        S.ball(m(.72,2.65,1.4),(.42,.66,.58),'chest',.25).cone(m(.85,2.5,1.4),m(1.18,1.45,.95),.42,.25,'fArm'+q,.2).cone(m(1.18,1.45,.95),m(1.2,.40,1.35),.27,.16,'fLow'+q,.12)
        S.ball(m(.66,2.45,-1.65),(.42,.72,.72),'hips',.25).cone(m(.72,2.4,-1.65),m(1.12,1.5,-1.0),.55,.30,'hLeg'+q,.22).cone(m(1.12,1.5,-1.0),m(1.15,.85,-2.05),.31,.17,'hLow'+q,.12).cone(m(1.15,.85,-2.05),m(1.18,.25,-1.8),.18,.16,'hHock'+q,.1)
        for (x,z),bn in(((1.2,1.35),'fHand'),((1.18,-1.8),'hFoot')):
            S.ball(m(x,.24,z+.12),(.25,.17,.32),bn+q,.1)
            for i in range(-1,3):
                a=i*.42-.2;dx,dz=math.sin(a),math.cos(a);p=lambda d,y:m(x+dx*d,y,z+.15+dz*d);S.chain([p(.12,.24),p(.38,.24),p(.58,.11)],[.12,.10,.085],[bn+q],.05);cl.append(([p(.54,.16),p(.70,.17),p(.82,.09),p(.90,.0)],[.075,.06,.035,.004],bn+q))
        S.ball(m(.55,3.2,.9),(.35,.45,.6),'chest',.25)
        S.cone(m(*RT),m(*EB),.27,.16,'wing1'+q,.12).cone(m(*EB),m(*WR),.16,.12,'wing2'+q,.08)
    M.sdf('body','scale',S,.052,dc,46000,uv=.62,soft=.13,disp=lambda P:.012*np.sin(P[...,2]*13+np.sin(P[...,1]*6)*2)*np.sin(P[...,1]*15))
    H=SDF();J=SDF()
    H.ball((0,5.22,5.25),(.36,.34,.46),'head',.2).cone((0,5.20,5.45),(0,5.06,6.45),.30,.17,'head',.15,sq=(.95,.75,1)).ball((0,5.09,6.48),(.19,.13,.17),'head',.08).cone(P['neck'][4],(0,5.0,4.7),.33,.36,'neck3',.15)
    H.cone((0,5.36,5.5),(0,5.2,6.5),.07,.055,'head',.08)
    for s in(1,-1):
        H.cone((.16*s,5.44,5.70),(.30*s,5.50,5.12),.055,.11,'head',.07).ball((.25*s,5.31,5.55),(.10,.075,.13),'head',.06,sub=True).ball((.29*s,5.10,5.35),(.10,.14,.26),'head',.10).ball((.085*s,5.17,6.60),(.035,.03,.05),'head',.03,sub=True).ball((.10*s,5.18,6.50),(.06,.05,.09),'head',.05)
        J.cone((.25*s,5.02,5.12),(.10*s,4.86,6.32),.10,.075,'jaw',.05,sq=(.8,1,1)).ball((.27*s,5.03,5.18),(.09,.15,.2),'jaw',.08)
    J.cone((0,4.90,5.4),(0,4.85,6.30),.15,.085,'jaw',.08,sq=(1,.55,1));J.cone((0,4.80,6.3),(0,4.72,6.33),.05,.02,'jaw',.05);H.ball((0,4.93,5.95),(.17,.075,.62),'head',.05,sub=True)
    hd=lambda P:.006*np.sin(P[...,2]*38+np.sin(P[...,0]*19)*2)*np.sin(P[...,1]*41)
    M.sdf('head','scale',H,.021,lambda v:dc(v)*(1-.35*np.exp(-((v[:,2]-5.55)/.18)**2-((np.abs(v[:,0])-.24)/.1)**2)[:,None]),17000,uv=1.5,soft=.05,disp=hd);M.sdf('jaw','scale',J,.021,lambda v:np.where((v[:,1:2]>4.93)&(np.abs(v[:,0:1])<.17),np.array([[.42,.10,.08]]),dc(v)),7000,uv=1.5,disp=hd)
    TG=SDF().chain([(0,4.95,5.4),(0,4.98,5.8),(0,4.96,6.15)],[.09,.075,.02],['jaw'],.05,);M.sdf('tongue','hide',TG,.02,(.55,.14,.12),900)
    M.sdf('eyes','glow',SDF().ball((.225,5.325,5.56),(.055,.055,.06),'head',.001).ball((-.225,5.325,5.56),(.055,.055,.06),'head',.001),.012)
    it=[]
    for s in(1,-1):
        for i in range(13):
            t=i/12;x=(.235-.13*t)*s;z=5.55+.98*t;L=(.13+.09*(i in(10,11))+.03*(i%2))
            it.append(([(x,5.03,z),(x*1.02,5.03-L*.6,z+.01),(x*.96,5.03-L,z-.02)],[.030,.022,.002],'head'))
            if i<12:x=(.20-.10*t)*s;it.append(([(x,4.90,z-.06),(x*1.05,4.90+L*.55,z-.05),(x*1.04,4.92+L*.9,z-.08)],[.028,.02,.002],'jaw'))
        it.append(([(.20*s,5.48,5.10),(.36*s,5.66,4.75),(.46*s,5.90,4.35),(.44*s,6.15,4.02),(.36*s,6.42,3.85)],[.115,.098,.072,.042,.004],'head'))
        it.append(([(.30*s,5.32,5.0),(.48*s,5.36,4.70),(.60*s,5.45,4.42),(.62*s,5.60,4.2)],[.075,.058,.034,.003],'head'))
        for i in range(4):it.append(([(.33*s,5.14-.07*i,5.12+.03*i),(.46*s,5.13-.08*i,4.95),(.54*s,5.15-.09*i,4.74)],[.04,.028,.003],'head'))
        w=(WR[0]*s,WR[1],WR[2]);it.append(([w,(w[0]+.12*s,w[1]+.25,w[2]+.35),(w[0]+.05*s,w[1]+.2,w[2]+.7)],[.09,.06,.004],'wing3'+('L' if s>0 else 'R')))
    path=[(0,5.42,5.0)]+[]
    top=[((0,5.0,4.35),.36,'neck3'),((0,4.45,3.6),.42,'neck2'),((0,3.75,2.95),.5,'neck1'),((0,3.05,2.1),.64,'neck0'),((0,2.6,1.2),1.0,'chest'),((0,2.5,.1),.9,'spine'),((0,2.55,-1.2),.78,'hips')]+[(tail[i],[.62,.5,.38,.28,.2,.13][i],'tail%d'%i) for i in range(6)]+[(tail[6],.05,'tail5')]
    for i in range(len(top)-1):
        (a,ra,ba),(c,rc,bc)=top[i],top[i+1];a,c=np.array(a),np.array(c);n=5 if i>3 else 4
        for j in range(n):
            t=j/n;p=a+(c-a)*t;d=(c-a)/np.linalg.norm(c-a);u=np.cross(d,[1,0,0]);u=u if u[1]>0 else -u;r=ra+(rc-ra)*t;h=(.24+.22*min(r,.8))*(1 if j%2 else .75);q=p+u*r*.93
            it.append(([q,q+u*h*.6+d*h*.35,q+u*h+d*h*.95],[(.035+.05*r,.09+.10*r),(.025,.06+.04*r),.004],ba))
    M.spike('horn','bone',it+cl,lambda v:np.clip(np.array((.42,.36,.29))*(1+.25*np.sin(v[:,1:2]*60+v[:,2:3]*50)),0,1),seg=8)
    for s,q in((1,'L'),(-1,'R')):
        m=lambda p:np.array((p[0]*s,p[1],p[2]))
        W0,E0,R0=m(WR),m(EB),m(RT);mid=[W0*.48+m(T[i])*.52+np.array([0,.28,0]) for i in range(4)]
        def fing(i,t):  # quad bezier-ish through mid
            A=W0;C=m(T[i]);B=2*mid[i]-.5*(A+C);return (1-t)**2*A+2*t*(1-t)*B+t*t*C
        F=[]
        for i in range(4):F.append(([fing(i,t) for t in np.linspace(0,.5,6)],list(np.linspace(.085,.055,6)),'fin%d'%i+q));F.append(([fing(i,t) for t in np.linspace(.5,1,6)],list(np.linspace(.055,.012,6)),'tip%d'%i+q))
        M.spike('fing','scale',F,(.24,.17,.16),seg=8)
        # membranes: polar patches between fingers, scalloped trailing edge
        nu,nv=12,18
        def patch(fa,fb,wa,wb,sc):
            vs=[];W={};fs=[];uv=[]
            for i in range(nv+1):
                for j in range(nu+1):
                    v_=i/nv;u=j/nu;vv=v_*(1-sc*4*u*(1-u)*.55);p=fa(vv)*(1-u)+fb(vv)*u;p=p+np.array([0,-.22*4*u*(1-u)*v_+.03*math.sin(v_*31+u*9)*u*(1-u)*4,0]);vs.append(p);uv.append((p[0]*.5,p[2]*.5))
                    for w,f in((wa(vv),1-u),(wb(vv),u)):
                        for k,x in w.items():W.setdefault(k,np.zeros((nv+1)*(nu+1)))[i*(nu+1)+j]+=x*f
            for i in range(nv):
                for j in range(nu):a=i*(nu+1)+j;fs.append((a,a+1,a+nu+2,a+nu+1))
            def mc(v):
                a=np.array([[i/nv,j/nu] for i in range(nv+1) for j in range(nu+1)]);ve=.5+.5*np.sin(a[:,1]*40+np.sin(a[:,0]*20)*1.5);return np.array((.46,.17,.12))*(1-.45*a[:,0:1])*(1-.25*ve[:,None])
            M.add('mem','membrane',vs,fs,W,mc,uvs=uv)
        def fw(i):return lambda t:(lambda k:{'fin%d'%i+q:1-k,'tip%d'%i+q:k})(float(smooth(.4,.6,np.array(t))))
        for i in range(3):patch(lambda t,i=i:fing(i,t),lambda t,i=i:fing(i+1,t),fw(i),fw(i+1),.42)
        # inner: last finger -> body flank via arm
        hipA=np.array([.5*s,2.95,-1.9])
        arm=lambda t:(W0+(E0-W0)*t*2 if t<.5 else E0+(R0-E0)*(t*2-1))
        def aw(t):k=min(1,abs(t-.5)*8)*.5;return {'wing2'+q:.5+k,'wing1'+q:.5-k} if t<.5 else {'wing1'+q:.5+k,'wing2'+q:.5-k}
        def ed(t):p=fing(3,1)*(1-t)+hipA*t;p=p+np.array([0,0,1.35*4*t*(1-t)*.8]);return p
        def ew(t):return {'tip3'+q:max(0,1-t*2.2),'fin3'+q:.0,'wing2'+q:max(0,1-abs(t-.4)*2.5),'wing1'+q:max(0,1-abs(t-.7)*3),'hips':max(0,t*3-2)}
        vs=[];W={};fs=[];uv=[];N=20;K=14
        for i in range(K+1):
            for j in range(N+1):
                u=j/N;w=i/K
                if j==0 or True:
                    a=arm(u);e=ed(u);p=a*(1-w)+e*w
                    if u==0:p=fing(3,w)
                    p=p+np.array([0,-.35*math.sin(math.pi*w)*math.sin(math.pi*u),0]);vs.append(p);uv.append((p[0]*.5,p[2]*.5))
                    ww=fw(3)(w) if u==0 else None
                    for d,f in(((ww,1),) if ww else ((aw(u),1-w),(ew(u),w))):
                        for k,x in d.items():W.setdefault(k,np.zeros((K+1)*(N+1)))[i*(N+1)+j]+=x*f
        for i in range(K):
            for j in range(N):a=i*(N+1)+j;fs.append((a,a+1,a+N+2,a+N+1))
        M.add('mem','membrane',vs,fs,W,lambda v:np.array((.44,.17,.12))*(.75+.25*np.sin(v[:,0:1]*9+np.sin(v[:,2:3]*3)*2)),uvs=uv)
    M.export(os.path.join(OUT,'dragon.glb'))
if __name__=='__main__':
    for w in sys.argv[sys.argv.index('--')+1:]:globals()[w]()
