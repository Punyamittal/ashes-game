"""Builds per-character face textures from the CC0 MakeHuman pack: skin + pore normal map, recoloured hair, brows, eyes."""
import os,sys,numpy as np
from PIL import Image,ImageFilter
R=os.path.dirname(os.path.abspath(__file__));A=os.path.join(R,'makehuman','assets');O=os.path.join(R,'..','public','tex','chars');os.makedirs(O,exist_ok=True)
a=lambda *p:os.path.join(A,*p)
C={ # skin, hair style, hair dark->light, brow, eye
'hero':('young_caucasian_male/young_lightskinned_male_diffuse.png','short02',((22,13,9),(118,78,50)),'eyebrow001','grey',(1,.985,.96)),
'oswin':('old_caucasian_male/old_lightskinned_male_diffuse.png','long01',((64,64,70),(236,234,228)),'eyebrow009','lightblue',(1,.97,.93)),
'mira':('young_caucasian_female/young_lightskinned_female_diffuse.png','ponytail01',((42,19,12),(150,82,50)),'eyebrow010','green',(1,.985,.97)),
'father':('middleage_caucasian_male/middleage_lightskinned_male_diffuse.png','short04',((18,12,9),(96,68,48)),'eyebrow012','brown',(.96,.92,.88)),
'mother':('middleage_caucasian_female/middleage_lightskinned_female_diffuse.png','braid01',((20,12,9),(112,72,48)),'eyebrow006','brown',(.98,.95,.92))}
_png=lambda d:d+'/'+[f for f in os.listdir(a('skins',d)) if f.endswith('.png') and 'diffuse' in f.lower()][0]
C.update({'cassian':(_png('young_caucasian_male2'),'short01',((34,21,12),(158,112,66)),'eyebrow003','brown',(1,.985,.96)),
'vessa':(_png('middleage_asian_female'),'long01',((16,12,11),(104,84,74)),'eyebrow008','brown',(.94,.88,.83)),
'senna':(_png('old_caucasian_female'),'ponytail01',((70,68,70),(214,210,204)),'eyebrow007','grey',(1,.98,.96)),
'soldier':(_png('middleage_caucasian_male'),'short04',((22,15,10),(92,66,48)),'eyebrow012','brown',(.95,.91,.87))})
if len(sys.argv)>1:C={k:v for k,v in C.items() if k in sys.argv[1:]}
def ramp(im,lo,hi,sz=1024):
    im=im.convert('RGBA').resize((sz,sz),Image.LANCZOS);x=np.asarray(im).astype(np.float32);l=x[...,:3].mean(-1);m=x[...,3]>90;p,q=np.percentile(l[m],[3,97]);t=np.clip((l-p)/max(q-p,1),0,1)[...,None]**.9
    c=np.array(lo)*(1-t)+np.array(hi)*t;c[~(x[...,3]>8)]=(np.array(lo)+np.array(hi))/2.6;return Image.fromarray(np.dstack([c,x[...,3]]).astype(np.uint8),'RGBA')
for n,(sk,ha,(lo,hi),br,ey,tint) in C.items():
    s=Image.open(a('skins',sk)).convert('RGB');x=np.clip(np.asarray(s).astype(np.float32)*np.array(tint),0,255);Image.fromarray(x.astype(np.uint8)).save(f'{O}/{n}_skin.jpg',quality=91)
    if n=='vessa':  # old scar: brow, over the cheek, to the jaw
        from PIL import ImageDraw
        # texture pixels on a 900 px view of the MakeHuman layout (face lies on its side: crown left, chin right)
        k_=x.shape[0]/900;pts=[(a_*k_,b_*k_) for a_,b_ in((722,421),(743,425),(772,419),(785,415),(800,409),(817,406))]
        m=Image.new('L',(x.shape[1],x.shape[0]));d_=ImageDraw.Draw(m);d_.line(pts[:2],fill=255,width=8);d_.line(pts[2:],fill=255,width=9,joint='curve');m1=np.asarray(m.filter(ImageFilter.GaussianBlur(3.5))).astype(np.float32)[...,None]/255;m2=np.asarray(m.filter(ImageFilter.GaussianBlur(12))).astype(np.float32)[...,None]/255
        x=np.clip(x*(1-m2*np.array([.06,.20,.20]))*(1-m1*.0)+m1*np.array([-4,-58,-52])-np.clip(m2*1.6-m1*2,0,1)*np.array([14,26,24]),0,255);Image.fromarray(x.astype(np.uint8)).save(f'{O}/{n}_skin.jpg',quality=91)
    if n=='soldier':x=np.asarray(Image.fromarray(x.astype(np.uint8)).resize((1024,1024),Image.LANCZOS)).astype(np.float32);Image.fromarray(x.astype(np.uint8)).save(f'{O}/{n}_skin.jpg',quality=90)
    g=x.mean(-1);b=lambda r:np.asarray(Image.fromarray(np.clip(g,0,255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32)
    h=(g-b(3))*1.0+(b(2)-b(12))*.55
    # synthetic pores
    rn=np.random.default_rng(3).normal(size=g.shape).astype(np.float32);im=Image.fromarray(np.clip(rn*40+128,0,255).astype(np.uint8));p=np.asarray(im.filter(ImageFilter.GaussianBlur(1.3))).astype(np.float32)-np.asarray(im.filter(ImageFilter.GaussianBlur(3))).astype(np.float32);h=h+p*.28
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))*.045;dy=(np.roll(h,-1,0)-np.roll(h,1,0))*.045;l=np.sqrt(dx*dx+dy*dy+1);Image.fromarray((np.dstack([-dx/l,dy/l,1/l])*127.5+127.5).astype(np.uint8)).save(f'{O}/{n}_nor.jpg',quality=88)
    d=a('hair',ha);ramp(Image.open([os.path.join(d,f) for f in os.listdir(d) if 'diffuse' in f][0]),lo,hi).save(f'{O}/{n}_hair.png',optimize=True)
    q=Image.open(f'{O}/{n}_hair.png');g2=np.asarray(q.convert('RGB')).astype(np.float32).mean(-1);bl=np.asarray(Image.fromarray(g2.astype(np.uint8)).filter(ImageFilter.GaussianBlur(5))).astype(np.float32);hh=(g2-bl)*np.asarray(q)[...,3]/255
    ux=(np.roll(hh,-1,1)-np.roll(hh,1,1))*.05;uy=(np.roll(hh,-1,0)-np.roll(hh,1,0))*.05;ul=np.sqrt(ux*ux+uy*uy+1);Image.fromarray((np.dstack([-ux/ul,uy/ul,1/ul])*127.5+127.5).astype(np.uint8)).save(f'{O}/{n}_hairn.jpg',quality=88)
    mid=tuple(int(u*.6+v*.4) for u,v in zip(lo,hi));ramp(Image.open(a('eyebrows',br,br+'.png')),lo,mid,512).save(f'{O}/{n}_brow.png');e_=np.asarray(Image.open(a('eyes','materials',ey+'_eye.png')).convert('RGBA').resize((512,512),Image.LANCZOS)).astype(np.float32).copy();sat=(e_[...,:3].max(-1)-e_[...,:3].min(-1))/np.maximum(e_[...,:3].max(-1),1);w_=np.clip((sat-.25)/.2,0,1)[...,None] if ey=='brown' else 0;gr=e_[...,:3].mean(-1,keepdims=True);e_[...,:3]=e_[...,:3]*(1-w_)+w_*(gr*np.array([.88,.62,.42]));Image.fromarray(np.clip(e_,0,255).astype(np.uint8),'RGBA').save(f'{O}/{n}_eye.png')
l=Image.open(a('eyelashes','eyelashes01','eyelashes01.png')).convert('RGBA').resize((512,512),Image.LANCZOS);l.save(f'{O}/lash.png')
t=[f for f in os.listdir(a('teeth','teeth_base')) if f.endswith('.png')];Image.open(a('teeth','teeth_base',t[0])).convert('RGB').resize((512,512)).save(f'{O}/teeth.jpg',quality=90);print('ok',os.listdir(a('teeth','teeth_base')))

# chain-mail normal map: rows of interlocked rings
k=64;im=np.zeros((512,512),np.float32);yy,xx=np.mgrid[0:512,0:512].astype(np.float32)
for j in range(-1,18):
    for i in range(-1,18):
        cx,cy=(i+(j%2)*.5)*32,j*32*.9375 if False else j*32;tilt=1 if j%2 else -1;dx=(xx-cx+256)%512-256;dy=(yy-cy+256)%512-256;d=np.hypot(dx,dy*1.08);h=np.clip(1-((d-17)/5.2)**2,0,1)**.5*(1+tilt*.35*dx/22);im=np.maximum(im,h)
im=np.asarray(Image.fromarray((im/im.max()*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1))).astype(np.float32)/255
dx=(np.roll(im,-1,1)-np.roll(im,1,1))*3.2;dy=(np.roll(im,-1,0)-np.roll(im,1,0))*3.2;l=np.sqrt(dx*dx+dy*dy+1);Image.fromarray((np.dstack([-dx/l,dy/l,1/l])*127.5+127.5).astype(np.uint8)).save(f'{O}/mail_nor.jpg',quality=92);Image.fromarray((np.clip(.12+im*.95,0,1)*255).astype(np.uint8)).save(f'{O}/mail_h.jpg',quality=92)
