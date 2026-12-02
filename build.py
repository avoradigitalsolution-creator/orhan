# Builds two files from src/:
#   index.html          - loads photos/videos from images/, products/, scenes/ (use when hosting the folder)
#   orhan-share.html    - same site with every photo (and small videos) packed inside; send this one file
import base64, io, pathlib
from PIL import Image
root=pathlib.Path(__file__).parent
parts=["1-head.html","2-erp.css","3-body.html","4-site.js","5-erp.js"]
html="".join((root/"src"/p).read_text(encoding="utf-8") for p in parts)
html=html.replace("__DROP__",(root/"assets/drop.b64").read_text().strip()).replace("__WORD__",(root/"assets/word.b64").read_text().strip())
for tag,f in (("__MNAVY__","marble-navy.jpg"),("__MIVORY__","marble-ivory.jpg")):
    html=html.replace(tag,base64.b64encode((root/"assets"/f).read_bytes()).decode())
(root/"index.html").write_text(html.replace("<!--EMBED-->",""),encoding="utf-8")
print("index.html",len(html)//1024,"KB")

# ---- share build ----
PREF=["jpg","jpeg","png","webp"]; slots={}
for d in ("images","products","scenes"):
    for f in sorted((root/d).glob("*")):
        if " " in f.stem or f.suffix.lower().lstrip(".") not in PREF: continue
        key=f"{d}/{f.stem}"
        if key not in slots or PREF.index(f.suffix.lower()[1:])<PREF.index(slots[key].suffix.lower()[1:]): slots[key]=f
emb={}
for key,f in slots.items():
    if key.endswith("-cut"):
        im=Image.open(f).convert("RGBA"); im.thumbnail((600,600*3)); buf=io.BytesIO(); im.save(buf,"WEBP",quality=82,method=6)
        emb[key]=["image/webp",base64.b64encode(buf.getvalue()).decode()]; continue
    im=Image.open(f).convert("RGB"); maxw=1600 if key.startswith("images/hero") or "banner" in key or "tile" in key else 900
    if im.width>maxw: im=im.resize((maxw,round(im.height*maxw/im.width)),Image.LANCZOS)
    buf=io.BytesIO(); im.save(buf,"JPEG",quality=80,optimize=True,progressive=True)
    emb[key]=["image/jpeg",base64.b64encode(buf.getvalue()).decode()]
vids=sorted((root/"images").glob("*.mp4")); budget=30*1024*1024
for v in vids:
    if " " in v.stem: continue
    if v.stat().st_size>budget: print("  skipped (too big to pack):",v.name); continue
    budget-=v.stat().st_size; emb["video:images/"+v.stem]=["video/mp4",base64.b64encode(v.read_bytes()).decode()]
import json
share=html.replace("<!--EMBED-->","<script>window.__EMBED__="+json.dumps(emb,separators=(",",":"))+"</script>")
(root/"orhan-share.html").write_text(share,encoding="utf-8")
print("orhan-share.html",len(share)//1024,"KB  packed:",", ".join(sorted(emb)))
