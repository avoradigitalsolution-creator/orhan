# Generates assets/marble-navy.jpg and assets/marble-ivory.jpg (procedural, no external images).
import numpy as np, os
from PIL import Image, ImageFilter
from scipy.ndimage import map_coordinates
W,H=1600,1000
def smooth(rs,cx,cy,w=W,h=H):
    g=(rs.rand(cy+3,cx+3)*255).astype(np.uint8)
    return np.asarray(Image.fromarray(g).resize((w,h),Image.BICUBIC)).astype(float)/255
def fbm(rs,cx,cy,octs=4,w=W,h=H):
    n=np.zeros((h,w));a=1;t=0
    for o in range(octs): n+=a*smooth(rs,cx*2**o,cy*2**o,w,h);t+=a;a*=.5
    return n/t
def veins(rs,angle,stretch,cells,warp,px,keep):
    P=2400
    base=fbm(rs,cells,max(1,int(cells*stretch)),3,P,P)
    yy,xx=np.mgrid[0:H,0:W].astype(float)
    x=xx-W/2+(fbm(rs,3,2,3)-.5)*warp; y=yy-H/2+(fbm(rs,3,2,3)-.5)*warp
    c,s=np.cos(angle),np.sin(angle)
    n=map_coordinates(base,[-x*s+y*c+P/2,x*c+y*s+P/2],order=1,mode='reflect')
    gy,gx=np.gradient(n)
    dist=np.abs(n-.5)/(np.hypot(gx,gy)+2e-4)        # distance to the vein centre, in pixels
    width=px*(.5+1.3*fbm(rs,6,4,2))                 # veins swell and thin along their length
    mask=np.clip((fbm(rs,4,3,3)-keep)*4,0,1)        # and fade in and out
    return np.exp(-(dist/width)**2)*mask, np.exp(-(dist/(width*9))**2)*mask
def build(seed,deep,base,light,vein_main,vein_fine,out,strength):
    rs=np.random.RandomState(seed)
    cloud=fbm(rs,3,2,5); cloud2=fbm(rs,7,5,4)
    img=np.array(deep)+(np.array(base)-np.array(deep))*np.clip(cloud*1.5-.1,0,1)[...,None]
    img+=(np.array(light)-np.array(base))*np.clip(cloud2*2-.9,0,1)[...,None]*.7
    a,ga=veins(rs,-.62,.16,5,260,1.8,.50)
    b,gb=veins(rs,-.50,.14,9,200,.8,.56)
    c,gc=veins(rs,-.95,.2,6,300,.7,.62)
    halo=np.clip(ga*.8+gb*.3,0,1)[...,None]*.14*strength
    img=img*(1-halo)+np.array(vein_fine)*halo
    for layer,col,k in ((b,vein_fine,.5),(c,vein_fine,.38),(a,vein_main,.8)):
        m=(layer*k*strength)[...,None]; img=img*(1-m)+np.array(col)*m
    im=Image.fromarray(np.clip(img,0,255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.6))
    im.save(out,quality=74,optimize=True,progressive=True);print(out,os.path.getsize(out)//1024,'KB')
os.chdir(os.path.dirname(os.path.abspath(__file__)))
build(7,(11,21,30),(19,35,48),(34,55,72),(190,165,125),(128,120,116),'assets/marble-navy.jpg',.72)
build(23,(226,215,201),(243,237,228),(250,247,242),(168,152,136),(196,183,168),'assets/marble-ivory.jpg',.8)
