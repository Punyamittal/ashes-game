"""Clothing and boot detail for tools/humans.py. Everything is laid onto the finished body shapes by casting rays at them, so it fits every build.
human() calls dress(M,name,c) just before the export. c: the shapes T (top), PA (boots and bracers), A (shoulder plates) and the outfit options.
Parts use the materials leather, metal, cloth, hair and trim (woven border, pattern in materials.js); parts of one material become one draw call."""
import math,random
import numpy as np
from sculpt import V,rotz
ARM=math.radians(38);SH=(.185,1.445,-.01)
unit=lambda v:v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-9)
def cast(S,o,d,far,near=0.,n=110):
    """outermost surface point along each ray o+d*r, coming in from r=far; None-safe: misses return r=near"""
    o,d=np.broadcast_arrays(np.asarray(o,np.float32),np.asarray(d,np.float32));R=np.linspace(far,near,n,dtype=np.float32);P=o[:,None]+d[:,None]*R[None,:,None];D=S.eval(P);inn=D<0;k=np.argmax(inn,1);ok=inn.any(1)&(k>0);k=np.where(ok,k,n-1)
    i=np.arange(len(k));a,b=D[i,k-1],D[i,k];f=np.where(ok,a/np.maximum(a-b,1e-9),1);r=R[k-1]+(R[k]-R[k-1])*np.clip(f,0,1);return o+d*r[:,None],ok
def normal(S,P,e=.003):
    E=np.eye(3,dtype=np.float32)*e;return unit(np.stack([S.eval(P+E[i])-S.eval(P-E[i]) for i in range(3)],-1))
PROF=((-1,0),(-.93,.8),(-.72,1),(.72,1),(.93,.8),(1,0))
BOOT=dict(hero=(.24,.155,.10),cassian=(.13,.075,.05),vessa=(.27,.19,.13),father=(.25,.17,.11),mira=(.29,.185,.12),soldier=(.15,.11,.085))
class Kit:
    def __init__(s,M,trim='trim'):s.M=M;s.t={};s.trim=trim
    # small round parts are collected and added once per material and colour
    def tube(s,mat,col,pts,r,bone,seg=5):s.t.setdefault((mat,tuple(col),seg),[]).append(([tuple(p) for p in pts],[r]*len(pts) if np.isscalar(r) else list(r),bone))
    def flush(s):
        """parts that follow two bones carry their weights as a sorted tuple; add() gets them spread over the real bones"""
        add=s.M.add
        def add2(name,mat,v,f,W,*a,**k):
            R={}
            for b,w in W.items():
                for c,x in (b if isinstance(b,tuple) else ((b,1.),)):R[c]=R.get(c,0)+np.asarray(w)*x
            return add(name,mat,v,f,R,*a,**k)
        s.M.add=add2
        for (mat,col,seg),it in s.t.items():s.M.spike('bits',mat,[(p,r,tuple(sorted(b.items())) if isinstance(b,dict) else b) for p,r,b in it],col,seg=seg,uv=3)
        s.M.add=add
    def grid(s,mat,col,P,W,uvs=None,closed=False,uv=3):
        """P: rows x columns x 3"""
        mat=s.trim if mat=='trim' else mat;m,n=P.shape[:2];f=[];nn=n if closed else n-1
        for i in range(m-1):
            for j in range(nn):k=(j+1)%n;f.append((i*n+j,i*n+k,(i+1)*n+k,(i+1)*n+j))
        W=W(P.reshape(-1,3)) if callable(W) else W;return s.M.add('part',mat,P.reshape(-1,3),f,W,col,uv=uv,uvs=uvs)
    def band(s,S,mat,col,c,axis,ref,h,th,W,a0=0,a1=360,n=40,far=.11,lift=.0012,tile=None,prof=PROF,wave=None,taut=False):
        """a strap or border round a shape. Returns a function: angle in degrees -> (point on the strap, outward normal, direction along it)"""
        ax=unit(V(*axis));u=V(*ref);u=unit(u-ax*(u@ax));w=np.cross(ax,u);cl=a1-a0>=360;A=np.radians(np.linspace(a0,a1,n,endpoint=not cl));d=np.cos(A)[:,None]*u+np.sin(A)[:,None]*w;c=V(*c);rows=[]
        for q,k in prof:
            off=h*q if wave is None else h*q+(wave(A) if q<0 else 0);o=c+ax*np.asarray(off).reshape(-1,1)*np.ones((n,1));p,ok=cast(S,o,d,far);r=((p-o)*d).sum(1)
            if not ok.all() and ok.any():r=np.interp(np.arange(n),np.nonzero(ok)[0],r[ok])
            if taut:# a strap under tension spans the hollows
                for _ in range(3):
                    for k_ in range(1,10):
                        a_,b_=np.roll(r,k_),np.roll(r,-k_);t_=2*math.pi/n*k_;r=np.maximum(r,2*a_*b_*math.cos(t_)/np.maximum(a_+b_,1e-6))
            r=np.convolve(np.pad(r,2,'wrap' if cl else 'edge'),[.1,.2,.4,.2,.1],'valid');rows.append(o+d*(r+lift+th*k)[:,None])
        P=np.array(rows);uvs=None
        if tile:
            L=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(P[2],axis=0),axis=1))])
            if cl:tot=L[-1]+np.linalg.norm(P[2][0]-P[2][-1]);L=L*round(max(1,tot/tile))/tot;P=np.concatenate([P,P[:,:1]],1);L=np.append(L,round(max(1,tot/tile)))
            else:L=L/tile
            uvs=np.stack([np.tile(L,len(prof)),np.repeat([(q+1)/2 for q,_ in prof],len(L))],1);cl=False
        s.grid(mat,col,P,W,uvs,cl)
        m=(P[2]+P[3])/2
        def at(deg):
            i=np.interp(math.radians(deg),A,np.arange(n));j=int(min(max(round(i),1),n-2));p=m[j];t=unit(m[j+1]-m[j-1]);return p,unit(np.cross(t,ax)*np.sign(np.cross(t,ax)@d[j])),t
        at.rows=P;at.ax=ax;return at
    def stitch(s,P,bone,col=(.62,.52,.36),step=.0085,L=.0042,r=.00075,out=None):
        """thread along a line of points"""
        P=np.asarray(P);l=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]);step*=1.18;n=int(l[-1]/step)
        g=lambda x:np.array([np.interp(x,l,P[:,i]) for i in range(3)])
        for i in range(n):
            a=step*(i+.3);s.tube('cloth',col,[g(a),g(min(l[-1],a+L))],r,bone,3)
    def buckle(s,at,deg,h,bone,col=(.70,.54,.30),w=.010,r=.0016,tail=True,leather=(.24,.14,.085)):
        p,n,t=at(deg);b=at.ax;p=p+n*.0016;c=[p+t*w*x+b*h*y for x,y in((-1,-1),(1,-1),(1,1),(-1,1),(-1,-1),(0,-1))];s.tube('metal',col,c,r,bone,6);s.tube('metal',col,[p-t*w,p+t*w*1.1+n*.0012],r*.75,bone,5)
        if tail:# the free end of the strap with its keeper loop
            q=[at(deg+x)[0]+at(deg+x)[1]*(.0030) for x in(6,16,26)];s.tube('leather',leather,[at(deg+15)[0]+at(deg+15)[1]*.003+b*h*1.15*y for y in(-1,1)],.0022,bone,5)
            P=np.array([[v+b*h*.80*y+(0 if abs(y)>.99 else at(deg+x)[1]*.0016) for v,x in zip(q,(6,16,26))] for y in(-1,-.8,.8,1)]);s.grid('leather',leather,P,bone)
    def rivet_on(s,S,p,n,off,bone,r=.0032,col=(.66,.52,.32)):
        q,ok=cast(S,[p+off-n*.07],[n],.10)
        if ok[0] and abs(float((q[0]-p-off)@n))<.02:s.rivet(q[0],n,bone,r,col)
    def rivet(s,p,n,bone,r=.0032,col=(.66,.52,.32)):s.tube('metal',col,[p-n*r*.3,p+n*r*.35,p+n*r*.75],[r,r*.86,r*.30],bone,7)
def dress(M,name,c):
    K=Kit(M,'trimb' if name in('mira','mother','father','vessa') else 'trim');T,PA,A=c['T'],c['PA'],c['A'];robe,armor,lite,fem=c['robe'],c['armor'],c['lite'],c['fem'];coat,trim=np.array(c['coat']),np.array(c['trim']);rg=random.Random(c.get('seed',1)+100)
    boot=np.array(BOOT.get(name,(.20,.13,.09)));dark=boot*.62;sole=(.085,.065,.05);brass=(.70,.54,.30);iron=(.42,.41,.40);gold=(.80,.62,.32)
    mt=dict(hero=brass,cassian=gold,senna=gold,oswin=(.62,.58,.52),vessa=iron,father=iron,soldier=iron).get(name,brass)
    # the boots keep the colour they are built with; straps are cut from the darker piece
    for sg,q in((1,'L'),(-1,'R')):
        foot,leg='foot'+q,'lowerLeg'+q
        # ---- sole: welt, edge and heel, following the real outline of the foot
        n=30 if lite else 44;a=np.linspace(0,2*math.pi,n,endpoint=False);d=np.stack([np.sin(a),0*a,np.cos(a)],1);o=np.tile(V(.114*sg,.030,.045),(n,1));p,_=cast(PA,o,d,.18);r=((p-o)*d).sum(1);r=np.convolve(np.pad(r,2,'wrap'),[.1,.2,.4,.2,.1],'valid')
        rows=[]
        for y,k in((.021,-.004),(.0205,.0030),(.0165,.0042),(.0150,.0034),(.0135,.0044),(.0040,.0040),(.0005,.0010)):
            w=r+k;z=np.cos(a)*w;x=np.sin(a)*w;waist=np.exp(-((z+.012)/.022)**2)*(y<.014)*.0060;rows.append(np.stack([.114*sg+x,np.full(n,y)+waist,.045+z],1))
        P=np.array(rows);m=len(rows);f=[(i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j) for i in range(m-1) for j in range(n)]+[tuple((m-1)*n+j for j in range(n))]
        M.add('sole','leather',P.reshape(-1,3),f,foot,sole,uv=5)
        if not lite:K.stitch(np.concatenate([P[1],P[1][:1]])*[1,1,1]+[0,.0010,0],foot,step=.0095)
        # ---- toe cap, side seam, heel counter
        F=lambda zc,a0,a1,h,th,co,mat='leather':K.band(PA,mat,co,(.117*sg,.036,zc),(0,.16,1),(0,1,0),h,th,foot,a0,a1,26,.09)
        cap=F(.108,-104,104,.0055,.0016,dark)
        if not lite:
            for e in(1,4):K.stitch(cap.rows[e]*1+0,foot,step=.0075,L=.0036)
            h=K.band(PA,'leather',dark,(.111*sg,.066,-.028),(0,1,.10),(0,0,-1),.020,.0016,foot,-78,78,26,.09);K.stitch(h.rows[4],foot,step=.0075,L=.0036)
        st=dict(hero='straps',soldier='straps',cassian='riding',vessa='wraps',father='laces',mira='laces').get(name,'short');Y=(0,1,0);Zf=(0,0,1);cx=lambda y:(.110*sg-.004*sg*(y-.10)/.33,y,-.014+.010*(y-.10)/.33)
        # instep strap from sole to sole
        if st in('straps','riding','wraps'):
            i=K.band(PA,'leather',dark,(.114*sg,.050,.028),(0,-.55,.84),(0,1,0),.0095,.0030,foot,-116,116,30,.11)
            if st!='wraps':K.buckle(i,58*sg,.0105,foot,mt,tail=False)
        if st in('straps','riding'):
            K.band(PA,'leather',dark,cx(.128),Y,Zf,.0095,.0032,{leg:.75,foot:.25},n=36)
        if st=='straps':
            for y,g in((.205,96),(.275,100),(.345,104))[:2 if lite else 3]:
                b=K.band(PA,'leather',dark,cx(y),(0,1,.05),Zf,.0105,.0032,leg,n=36);K.buckle(b,g*sg-(18 if sg<0 else 0),.0115,leg,mt,leather=tuple(dark))
                if not lite:
                    for e in(1,4):K.stitch(np.concatenate([b.rows[e],b.rows[e][:1]]),leg,step=.0095)
        if st in('laces','short'):
            top=.33 if st=='laces' else .20
            # tongue, two facings with eyelets, crossed lace and a bow
            for e in(1,-1):
                ys=np.linspace(.105,top,12);x0=e*(.0125+.004*(ys-.1)/.25);o=np.stack([.110*sg-.004*sg*(ys-.10)/.33+x0,ys,np.full(12,-.012)],1);rows=[]
                for dx,k in((-.0055,0),(-.0045,.0022),(.0045,.0022),(.0060,0)):
                    q_=o+V(1,0,0)*dx*1.4*e;p,_=cast(PA,q_,np.tile(V(0,0,1),(12,1)),.12);p=p+V(0,0,1)*(.001+k);rows.append(p)
                K.grid('leather',dark,np.array(rows),leg);K.stitch((rows[1]+rows[2])/2+V(e*.0045,0,.0004),leg,step=.008,L=.0036)
            ey=np.linspace(.112,top-.008,int((top-.10)/.026)+1)
            def eye(e,y):
                p,_=cast(PA,[V(.110*sg-.004*sg*(y-.10)/.33+e*(.0125+.004*(y-.1)/.25),y,-.012)],[V(0,0,1)],.12);return p[0]+V(0,0,.0036)
            L=[(eye(1,y),eye(-1,y)) for y in ey]
            for l,r_ in L:
                for z in(l,r_):K.rivet(z-V(0,0,.0006),V(0,0,1),leg,.0030,mt)
            for (l0,r0),(l1,r1) in zip(L,L[1:]):
                for x,y in((l0,r1),(r0,l1)):K.tube('cloth',(.50,.42,.30),[x,(x+y)/2+V(0,0,.0045),y],.0015,leg,5)
            l,r_=L[-1];mid=(l+r_)/2+V(0,0,.005);K.tube('cloth',(.50,.42,.30),[l,mid,r_],.0016,leg,5)
            for e in(1,-1):K.tube('cloth',(.50,.42,.30),[mid,mid+V(e*.014,.007,.004),mid+V(e*.022,-.004,.004),mid+V(e*.012,-.007,.004),mid],.0014,leg,5);K.tube('cloth',(.50,.42,.30),[mid,mid+V(e*.007,-.018,.003),mid+V(e*.010,-.034,.001)],.0013,leg,5)
        if st=='wraps':# rawhide thong crossed up the shaft
            for ph in(0,math.pi):
                aa=np.linspace(0,2*math.pi*2.5,60);ys=np.linspace(.12,.375,60);cc=np.array([cx(y) for y in ys]);dd=np.stack([np.sin(aa+ph),0*aa,np.cos(aa+ph)],1);p,_=cast(PA,cc,dd,.11);K.tube('leather',(.42,.30,.19),p+dd*.0022,.0030,leg,4)
                dd[:,0]*=-1;p,_=cast(PA,cc,dd,.11);K.tube('leather',(.40,.28,.18),p+dd*.0032,.0030,leg,4)
        # ---- top edge of the boot
        yt=.408
        if st=='riding':
            K.band(PA,'leather',(.30,.17,.095),cx(.375),Y,Zf,.034,.0030,leg,n=44,wave=lambda a:-.012*np.cos(a));K.tube('metal',mt,[*[V(.110*sg+.047*math.sin(t),.060,-.020-.052*math.cos(t)) for t in np.linspace(-1.3,1.3,9)]],.0022,foot,6);K.tube('metal',mt,[V(.110*sg,.060,-.071),V(.110*sg,.064,-.098)],[.003,.0018],foot,6);K.tube('metal',mt,[V(.110*sg,.064+.010*math.sin(t),-.100+.010*math.cos(t)) for t in np.linspace(0,2*math.pi,9)],.0013,foot,5)
        elif st=='wraps':
            it=[]
            for _ in range(400):
                t=rg.uniform(0,2*math.pi);y=rg.uniform(.385,.425);dd=np.array([math.sin(t),0,math.cos(t)]);p,_o=cast(PA,[V(*cx(min(y,.42)))],[dd],.11);p=p[0]+dd*.001;v=unit(np.array([dd[0]*.55+rg.gauss(0,.2),-1+rg.gauss(0,.25),dd[2]*.55+rg.gauss(0,.2)]));Lh=rg.uniform(.022,.040);it.append(([p,p+v*Lh*.5+dd*.004,p+v*Lh],[.0022,.0021,.0007],[dd]*3,leg,rg.uniform(.6,1.3)))
            M.ribbons('cuff','hair',it,np.array((.42,.33,.25)),across=(-1,1))
        elif st!='short':
            b=K.band(PA,'leather',dark*1.15,cx(.392),Y,Zf,.022,.0038,leg,n=44,wave=lambda a:-.006*np.cos(a*1))
            if not lite:K.stitch(np.concatenate([b.rows[1],b.rows[1][:1]])+0,leg,step=.0095)
        # ---- bracers (arm frame: the arm hangs 38 degrees out)
        if not robe:
            r3=lambda p:V(*(lambda p:(p[0]*sg,p[1],p[2]))(rotz(p,ARM,SH)));ax=unit(r3((.187,1.10,-.018))-r3((.187,.965,-.004)));out=unit(r3((.30,1.03,-.01))-r3((.187,1.03,-.01)));low='lowerArm'+q
            for i,y in enumerate((1.080,1.030,.982)[::2] if lite else(1.080,1.030,.982)):
                b=K.band(PA,'leather',dark,r3((.187,y,-.018+.014*(1.10-y)/.135)),ax,out,.0080,.0026,low,n=34,far=.10);K.buckle(b,150,.0088,low,mt,w=.008,r=.0013,tail=False)
                if not lite:K.stitch(np.concatenate([b.rows[1],b.rows[1][:1]]),low,step=.0085,L=.0036)
            if armor and not lite:# a plate on the outside of the forearm
                e=K.band(PA,'metal',(.34,.34,.36),r3((.187,1.031,-.011)),ax,out,.030,.0040,low,-50,50,18,.10)
                for g in(-40,40):
                    for y in(-.022,.022):p,n_,_t=e(g);K.rivet(p+ax*y,n_,low,.0028,mt)
        # sleeve border
        elif True:
            r3=lambda p:V(*(lambda p:(p[0]*sg,p[1],p[2]))(rotz(p,ARM,SH)));ax=unit(r3((.185,1.0,-.01))-r3((.185,.95,-.004)));out=unit(r3((.30,1.0,-.01))-r3((.185,1.0,-.01)));K.band(T,'trim',trim,r3((.185,.968,-.004)),ax,out,.016,.0024,'lowerArm'+q,n=40,far=.13,tile=.036)
        if A.ops:# rim and rivets on every shoulder plate
            r3=lambda p:V(*(lambda p:(p[0]*sg,p[1],p[2]))(rotz(p,ARM,SH)))
            for j in range(3):
                cc=r3((.198+.004*j,1.440-.036*j,-.01));ax=unit(r3((.198,1.45,-.01))-r3((.198,1.40,-.01)));out=unit(r3((.30,1.44,-.01))-r3((.198,1.44,-.01)));w={'chest':.5,'upperArm'+q:.5} if j==0 else 'upperArm'+q
                b=K.band(A,'metal',mt,cc,ax,out,.0042,.0026,w,-104,104,34,.13)
                if not lite:
                    for g in(-70,-35,0,35,70):p,n_,_t=b(g);K.rivet_on(A,p,n_,ax*.0115,'upperArm'+q if j else w,.0030,mt)
    # ---- skirt: the same surface as in human()
    y0,y1=1.05,(.07 if robe else .56)
    def sk(a,t,off=0.):
        a,t=np.broadcast_arrays(np.asarray(a,float),np.asarray(t,float));gap=0 if robe else .16*t;aa=a*(1-gap/math.pi)+gap;pl=.014*t*np.sin(a*11+np.sin(a*3)*2)+.006*t*np.sin(a*23);rx=.152+(.17 if robe else .115)*t**.9+pl+off;rz=.122+(.16 if robe else .11)*t**.9+pl+off
        return np.stack([np.sin(aa)*rx,y0+(y1-y0)*t+.008*np.sin(a*5)*t,np.cos(aa)*rz],-1)
    def skW(a,t,x):
        l=.5+.5*np.tanh(x/.05);u=np.minimum(1,t*1.5*(1 if robe else .85));lo=np.clip((.5-(y0+(y1-y0)*t))/.3,0,1);g=u*.85;return {'hips':1-g,'upperLegL':g*l*(1-lo*.6),'upperLegR':g*(1-l)*(1-lo*.6),'lowerLegL':g*l*lo*.6,'lowerLegR':g*(1-l)*lo*.6}
    def panel(mat,col,a0,a1,t0,t1,off=.004,n=30,m=20,tile=None,along=False,taper=1.):
        """a piece of cloth lying on the skirt"""
        a=np.linspace(a0,a1,n);t=np.linspace(t0,t1,m);mid=(a0+a1)/2;Q=[];Aa=[];Tt=[]
        for i,x in enumerate(t):
            w=1-(1-taper)*i/(m-1);aa=mid+(a-mid)*w;e=np.minimum(1,np.minimum(np.arange(n),n-1-np.arange(n))/1.)*min(1,min(i,m-1-i)/1.) if m>2 else 1;Q.append(sk(aa%(2*math.pi) if robe else aa,x,off*np.maximum(.25,e)));Aa.append(aa);Tt.append(np.full(n,x))
        P=np.array(Q);uvs=None
        if tile:
            Lc=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(P[m//2],axis=0),axis=1))])/tile;Lr=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(P[:,n//2],axis=0),axis=1))])/tile
            uvs=np.stack([np.tile(np.linspace(0,1,n),m) if along else np.tile(Lc,m),np.repeat(Lr,n) if along else np.repeat(np.linspace(0,1,m),n)],1);uvs=uvs[:,::-1] if along else uvs
        K.grid(mat,col,P,lambda v:skW(np.array(Aa).ravel(),np.array(Tt).ravel(),v[:,0]),uvs,uv=6);return P
    H=abs(y1-y0);hw=.054/H
    panel('trim',trim,0,2*math.pi,1-hw,1.014,.0046,145 if not lite else 73,5,tile=.040)
    if not robe:# the border climbs the two edges of the front split
        for a0,a1 in((.02,.16),(2*math.pi-.16,2*math.pi-.02)):panel('trim',trim,a0,a1,.30,1-hw*.9,.0040,5,18,tile=.036,along=True)
    # ---- things laid on the chest
    def front(x,y,lift=.0,back=False):
        p,_=cast(T,np.stack([np.asarray(x,float),np.asarray(y,float),np.zeros(len(x))],1),np.tile(V(0,0,-1 if back else 1),(len(x),1)),.30);p[:,2]+=lift*(-1 if back else 1);return p
    body=lambda v:(lambda y:{'chest':np.clip((y-1.12)/.12,0,1),'spine':np.clip(1-np.abs(y-1.12)/.12,0,1),'hips':np.clip((1.12-y)/.12,0,1)})(v[:,1])
    def strip(mat,col,xs,y0_,y1_,w,lift=.0038,tile=None,back=False,m=26):
        """a vertical band on the chest; xs(y) is its middle"""
        ys=np.linspace(y0_,y1_,m);R=[front(xs(ys)+w*q,ys,.0012+lift*k,back) for q,k in((-1,0),(-.92,.85),(0,1),(.92,.85),(1,0))];P=np.array(R);uvs=None
        for r in R:r[:,2]=np.convolve(np.pad(r[:,2],2,'edge'),[.1,.2,.4,.2,.1],'valid')
        P=np.array(R)
        if tile:Lr=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(P[2],axis=0),axis=1))])/tile;uvs=np.stack([np.tile(Lr,5),np.repeat([0,.04,.5,.96,1],m)],1)
        K.grid(mat,col,P,body,uvs,uv=6);return P
    bone=lambda y:'chest' if y>1.18 else 'spine' if y>1.085 else 'hips'
    leath=(.24,.14,.085)
    def cross(ys,w,col=(.50,.42,.30)):
        L=[(front([w,-w],[y,y],.0046)) for y in ys]
        for (l0,r0),(l1,r1),y in zip(L,L[1:],ys):
            for p,q in((l0,r1),(r0,l1)):K.tube('cloth',col,[p,front([(p[0]+q[0])/2],[(p[1]+q[1])/2],.0075)[0],q],.0017,bone(y),5)
        for (l,r),y in zip(L,ys):
            for p in(l,r):K.rivet(p-V(0,0,.001),V(0,0,1),bone(y),.0032,mt)
    if name=='hero':
        strip('trim',trim*.9,lambda y:0*y,1.425,1.085,.017,tile=.032)
        for e in(1,-1):# cloak clasps with a chain between them
            p=front([.098*e],[1.418],.004)[0];K.tube('metal',brass,[p-V(0,0,.004),p+V(0,0,.004),p+V(0,0,.007)],[.0185,.0175,.010],'chest',14);K.tube('metal',(.35,.05,.04),[p+V(0,0,.006),p+V(0,0,.011)],[.008,.003],'chest',9)
        for k in(0,1):
            ch=[front([x],[1.414-(.030+.018*k)*(1-(x/.098)**2)],.006)[0] for x in np.linspace(-.092,.092,33)]
            for i in range(0,32):p,q=ch[i],ch[i+1];K.tube('metal',brass,[p,(p+q)/2+V(0,.0012*(-1)**i,.0014),q],.0014,'chest',4)
    if name=='cassian':# officer's coat: border, five rows of braid with buttons
        strip('trim',trim,lambda y:0*y,1.43,1.085,.014,tile=.028)
        for i,y in enumerate(np.linspace(1.395,1.125,5)):
            for e in(1,-1):
                w=.074-.006*i;x=np.linspace(.014,w,9)*e;l=front(x,np.full(9,y),.0040);m_=front(x[::-1],np.full(9,y-.012),.0040);K.tube('cloth',(.80,.62,.32),[*l,(l[-1]+m_[0])/2+V(.006*e,0,0),*m_],.0024,bone(y),6);p=front([w*e],[y-.006],.004)[0];K.rivet(p,V(0,0,1),bone(y),.0062,gold)
    if name=='father':# leather jerkin with a laced front and a patched elbow
        for e in(1,-1):strip('leather',(.30,.20,.13),lambda y,e=e:.036*e+0*y,1.42,1.085,.020,.0042)
        cross(np.linspace(1.37,1.11,8),.026)
    if name=='mira':
        for i,y in enumerate(np.linspace(1.375,1.115,5)):# horn toggles in cord loops
            p=front([-.020,.020,0],[y,y,y],.0050);K.tube('cloth',(.62,.50,.30),[p[0],p[0]*.5+p[2]*.5+V(0,.0045,.002),p[1],p[0]*.5+p[2]*.5+V(0,-.0045,.002),p[0]],.0015,bone(y),5);K.tube('leather',(.72,.62,.46),[p[2]+V(-.017,0,.004),p[2]+V(0,.001,.0065),p[2]+V(.017,0,.004)],[.0022,.0046,.0022],bone(y),8)
        for e in(1,-1):strip('trim',trim,lambda y,e=e:.034*e+0*y,1.40,1.085,.0085,.0026,tile=.018)
    if name=='vessa':# hide harness, bone beads
        for e in(1,-1):
            P=strip('leather',(.21,.13,.085),lambda y,e=e:e*(.030+.17*(y-1.09)),1.36,1.085,.012,.0040);K.stitch(P[1],'chest',step=.010)
        x=np.linspace(-.085,.085,17);nk=front(x,1.300-.060*(1-(x/.085)**2),.0075)
        for i,p in enumerate(nk):K.tube('leather',(.80,.74,.62) if i%4 else (.30,.10,.07),[p-V(0,.007,0),p,p+V(0,.007,0)],[.0022,.0040,.0022],'chest',7)
    if name=='mother':# laced bodice and a linen apron
        for e in(1,-1):strip('cloth',coat*.62,lambda y,e=e:e*(.022+.10*np.clip(y-1.12,0,1)),1.36,1.085,.012,.0036)
        ys=np.linspace(1.335,1.105,8);L=[front([w,-w],[y,y],.0058) for y,w in zip(ys,.022+.10*np.clip(ys-1.12,0,1))]
        for (l0,r0),(l1,r1),y in zip(L,L[1:],ys):
            for p,q in((l0,r1),(r0,l1)):K.tube('cloth',(.78,.72,.60),[p,(p+q)/2+V(0,0,.004),q],.0019,bone(y),5)
        panel('cloth',(.70,.65,.55),-.62,.62,.015,.74,.0125,40,26,taper=.92);panel('trim',(.58,.30,.24),-.585,.585,.665,.715,.0155,40,4,tile=.05)
        for a in(-.30,.30):panel('cloth',(.64,.59,.49),a-.13,a+.13,.20,.36,.0160,12,8)
    if name in('oswin','senna'):# stole: over the shoulders, down the chest and over the skirt
        cs=(.38,.31,.20) if name=='oswin' else (.12,.04,.05)
        for e in(1,-1):
            f_=lambda y,e=e:e*(.047+.05*np.clip((y-1.30)/.15,0,1)**2);strip('cloth',cs,f_,1.455,1.07,.026,.0050);strip('trim',trim,f_,1.45,1.07,.0125,.0066,tile=.026)
            strip('cloth',cs,f_,1.455,1.07,.026,.0050,back=True)
            a=e*.40;panel('cloth',cs,a-.20,a+.20,.01,.86,.0070,12,26,taper=.74);panel('trim',trim,a-.150,a+.150,.80,.852,.0105,12,4,tile=.05);panel('trim',trim,a-.085,a+.085,.03,.79,.0100,5,30,tile=.04,along=True,taper=.74)
            for i in range(9):# fringe
                x=a+(-.14+.035*i);p=sk(np.array([x%(2*math.pi)]),np.array([.862]),.008)[0];K.tube('cloth',tuple(trim),[p,p+V(0,-.018,.001),p+V(.001*(i%3-1),-.036,.0)],[.0022,.0018,.0010],{1:'lowerLegL',-1:'lowerLegR'}[e],4)
    if name=='soldier':
        panel('cloth',trim*.55,.02,.30,.02,.93,.0050,6,14);panel('cloth',trim*.55,2*math.pi-.30,2*math.pi-.02,.02,.93,.0050,6,14)
        for e in(1,-1):strip('leather',leath,lambda y,e=e:.060*e+0*y,1.40,1.085,.013,.0040,m=14)
    # ---- belt: stitching, holes, hanging end, what the person carries
    bl=lambda a,y=0,k=0:V(math.sin(a)*(.162+k),1.055+y,math.cos(a)*(.132+k))
    ring=[bl(t) for t in np.linspace(.17,2*math.pi-.17,90)]
    if not lite:
        for y in(-.0185,.0185):K.stitch([p+V(0,y,0)+unit(V(p[0],0,p[2]))*.0008 for p in ring],'hips',step=.0100)
    for t in(.42,.50,.58):p=bl(-t);K.rivet(p,unit(V(p[0],0,p[2])),'hips',.0026,mt)
    # end of the belt, tucked behind the buckle and hanging down
    pt=[bl(-.16,.0,.004),bl(-.21,-.020,.012),bl(-.235,-.060,.016),bl(-.24,-.110,.022),bl(-.24,-.150,.026)];K.grid('leather',(.28,.17,.10),np.array([[p+V(x,0,z) for p in pt] for x,z in((-.013,-.001),(-.012,.0025),(.012,.0025),(.013,-.001))]),'hips');p=pt[-1];K.tube('metal',mt,[p+V(-.012,.004,.002),p+V(0,-.010,.002),p+V(.012,.004,.002)],.0024,'hips',5)
    def pouch(a,w,h,d,co):
        c_=bl(a,-.062,.016);n_=unit(V(math.sin(a)/.132,0,math.cos(a)/.162)*1.);t_=V(n_[2],0,-n_[0]);u=V(0,1,0);g=[]
        for z in np.linspace(-1,1,7):
            g.append([c_+t_*w*math.copysign(abs(math.cos(x))**.45,math.cos(x))*(1-.10*z*z)*(1-.12*max(z,0))+u*h*math.copysign(abs(math.sin(x))**.45,math.sin(x))+n_*d*z*(1-.12*math.sin(x)) for x in np.linspace(0,2*math.pi,24,endpoint=False)])
        g=np.array(g);g=np.concatenate([np.repeat(g[:1].mean(1,keepdims=True),24,1),g,np.repeat(g[-1:].mean(1,keepdims=True),24,1)]);K.grid('leather',co,g,'hips',closed=True)
        fl=np.array([[c_+t_*w*1.06*x*(1-.18*max(0,s-1.2))+u*(h*1.05-h*max(0,s-.55)*1.35)+n_*(d*(-1.05+min(s,.55)*4.05)+.0025) for x in np.linspace(-1,1,13)] for s in(0,.18,.36,.55,.8,1.1,1.4,1.55)]);K.grid('leather',tuple(np.array(co)*.74),fl,'hips')
        for i in(0,12):K.stitch(fl[:,i]*.96+c_*.04+n_*.0014,'hips',step=.008)
        K.stitch(fl[-2]+n_*.0014,'hips',step=.008);K.rivet(fl[-2][6]+n_*.001,n_,'hips',.0052,mt)
        for e in(1,-1):K.tube('leather',tuple(np.array(co)*.7),[c_+t_*w*.55*e+u*h*.9-n_*d*.2,c_+t_*w*.55*e+u*(h+.030)+n_*.004,c_+t_*w*.55*e+u*(h+.052)-n_*.010],.0052,'hips',6)
    if name in('hero','mira','father','vessa','cassian'):pouch(-1.95,.034,.036,.017,(.30,.19,.115))
    if name in('father','vessa'):pouch(1.9,.026,.030,.014,(.26,.17,.11))
    if name in('vessa','father','soldier'):# knife on the hip
        a=-1.25;p=bl(a,-.01,.014);n_=unit(V(p[0],0,p[2]));K.tube('leather',(.17,.11,.075),[p+V(0,.004,0),p+V(-.004,-.07,0)+n_*.010,p+V(-.008,-.165,0)+n_*.020],[.0135,.0125,.004],'hips',8);K.tube('leather',(.34,.22,.13),[p+V(0,.008,0),p+V(.003,.050,0)+n_*.002,p+V(.004,.092,0)+n_*.002],[.0085,.0100,.0090],'hips',8);K.tube('metal',mt,[p+V(.004,.090,0)+n_*.002,p+V(.004,.103,0)+n_*.002],[.0112,.0075],'hips',8);K.tube('metal',mt,[p+V(0,.002,0),p+V(0,.011,0)],.0150,'hips',10)
    if name=='oswin':# a ring of keys and a small bound book
        p=bl(-1.35,-.03,.010);n_=unit(V(p[0],0,p[2]));t_=V(n_[2],0,-n_[0]);K.tube('metal',iron,[p+n_*.006+t_*.024*math.sin(x)+V(0,-.024+.024*math.cos(x),0) for x in np.linspace(0,2*math.pi,17)],.0020,'hips',6)
        for i,x in enumerate((-.55,-.2,.15,.5)):
            q=p+n_*(.007+.003*(i%2))+t_*.024*math.sin(x)+V(0,-.046,0);e_=q+t_*.020*x+V(0,-.052-.006*(i%3),0);K.tube('metal',(.50,.44,.34) if i%2 else iron,[q,e_],.0021,'hips',6)
            for k in(0,.009):K.tube('metal',iron,[e_+V(0,k,0),e_+V(0,k,0)+t_*.010],.0019,'hips',4)
        pouch(1.45,.040,.052,.014,(.20,.09,.07))
    if name=='senna':# chain of office on the belt
        for k in range(26):
            t=-.9+k*.07;p=bl(t,-.030-.022*math.sin((t+.9)/1.75*math.pi),.012);q=bl(t+.07,-.030-.022*math.sin((t+.97)/1.75*math.pi),.012);K.tube('metal',gold,[p,(p+q)/2+V(0,.003*(-1)**k,.002),q],.0020,'hips',5)
    if not robe:# chest strap: over the right shoulder and down to the left hip, lying on the cloth
        import bpy
        for o in [o for o in M.obs if o.name.split('.')[0]=='strap']:M.obs.remove(o);bpy.data.objects.remove(o)
        b=K.band(T,'leather',(.28,.17,.10),(.02,1.285,-.004),(1.71,1,0),(0,0,1),.0175,.0048,body,n=56 if lite else 72,far=.30,lift=.0058,taut=True);K.buckle(b,14,.0195,'chest',mt,w=.014,r=.0021,leather=leath)
        if not lite:
            for e in(1,4):K.stitch(np.concatenate([b.rows[e],b.rows[e][:1]]),'chest',step=.011)
    K.flush()
