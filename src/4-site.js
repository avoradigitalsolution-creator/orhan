
/* ---------------- data: Supabase ---------------- */
/* Public settings come from config.js (Supabase URL + anon key are safe to publish).
   Secrets (service key, Cashfree keys) live only in Netlify environment variables. */
const CFG=window.ORHAN_CONFIG||{};
const CART_KEY="orhan.cart.v1",MYORD_KEY="orhan.myorders";
const SB_READY=!!(window.supabase&&CFG.supabaseUrl&&CFG.supabaseAnonKey&&!/YOUR-/.test(CFG.supabaseUrl));
const sb=SB_READY?window.supabase.createClient(CFG.supabaseUrl,CFG.supabaseAnonKey,{auth:{persistSession:true,autoRefreshToken:true,storageKey:"orhan.auth"}}):null;
const EXP_CATS=["Raw materials","Packaging","Salaries","Rent","Marketing","Logistics","Utilities","Other"];
const STATUSES=["New","Packed","Shipped","Delivered"];
/* DB is a read cache of the server data. Every change goes to the server first, then the cache reloads. */
let DB={products:[],invoices:[],orders:[],expenses:[],messages:[],staff:[]};
let ME=null; /* signed-in staff member: {user_id,name,email,role} */
const isAdmin=()=>ME&&ME.role==="admin";
async function fetchAll(table,select="*",order){
  const out=[];for(let from=0;;from+=1000){
    let q=sb.from(table).select(select).range(from,from+999);if(order)q=q.order(order,{ascending:false});
    const {data,error}=await q;if(error)throw error;out.push(...data);if(data.length<1000)break}
  return out}
async function loadStore(){
  if(!sb)return;
  const {data,error}=await sb.from("storefront_products").select("*");
  if(!error&&data)DB.products=data;
}
let ERP_LOADED=0;
async function loadERP(){
  const [products,invoices,orders,messages]=await Promise.all([fetchAll("products","*"),fetchAll("invoices","*","date"),fetchAll("orders","*","date"),fetchAll("messages","*","date")]);
  invoices.forEach(i=>i.orderId=i.order_id);
  Object.assign(DB,{products,invoices,orders,messages});
  if(isAdmin()){const [expenses,staff]=await Promise.all([fetchAll("expenses","*","date"),fetchAll("staff","*")]);Object.assign(DB,{expenses,staff})}
  else Object.assign(DB,{expenses:[],staff:[]});
  ERP_LOADED=Date.now();
}
async function loadMe(){
  if(!sb)return null;const {data:{session}}=await sb.auth.getSession();if(!session){ME=null;return null}
  const {data}=await sb.from("staff").select("*").eq("user_id",session.user.id).maybeSingle();
  ME=data&&data.active?{...data,email:session.user.email}:null;if(!ME)await sb.auth.signOut();return ME}
/* run a server call, show its error as a toast, return null on failure */
async function act(p,okMsg){try{const r=await p;if(r&&r.error)throw r.error;if(okMsg)toast(okMsg);return r&&("data" in r)?r.data??true:r??true}catch(e){toast(niceErr(e),true);return null}}
const niceErr=e=>{const m=(e&&(e.message||e.error_description||e.error))||String(e);return /JWT|token/i.test(m)?"Your session expired. Sign in again.":m.replace(/^.*?ERROR:\s*/,"")};
async function api(path,body,auth){
  const h={"content-type":"application/json"};
  if(auth&&sb){const {data:{session}}=await sb.auth.getSession();if(session)h.authorization="Bearer "+session.access_token}
  const r=await fetch(path,body?{method:"POST",headers:h,body:JSON.stringify(body)}:{headers:h});
  let d={};try{d=await r.json()}catch(e){}
  if(!r.ok)throw new Error(d.error||"Something went wrong. Try again.");return d}
const myOrders=()=>{try{return JSON.parse(localStorage.getItem(MYORD_KEY))||{}}catch(e){return {}}};
const rememberOrder=(id,phone)=>{const m=myOrders();m[id]=phone;try{localStorage.setItem(MYORD_KEY,JSON.stringify(m))}catch(e){}};
function loadCashfree(){return window.Cashfree?Promise.resolve():new Promise((ok,no)=>{const s=document.createElement("script");s.src="https://sdk.cashfree.com/js/v3/cashfree.js";s.onload=ok;s.onerror=()=>no(new Error("Could not load the payment window. Check your connection."));document.head.appendChild(s)})}
async function payOnline(sessionId,mode){await loadCashfree();const c=window.Cashfree({mode:mode==="production"?"production":"sandbox"});return c.checkout({paymentSessionId:sessionId,redirectTarget:"_self"})}
const P=id=>CATALOGUE.find(p=>p.id===id);
const prodRec=id=>DB.products.find(p=>p.id===id);
const priceOf=id=>(prodRec(id)||P(id)).price;
const stockOf=id=>(prodRec(id)||{stock:0}).stock;
const catOf=id=>(prodRec(id)&&CATEGORIES[prodRec(id).cat]?prodRec(id).cat:(P(id)||{}).cat);
const visibleProducts=()=>CATALOGUE.filter(p=>(prodRec(p.id)||{active:true}).active!==false).map(p=>({...p,price:priceOf(p.id),cat:catOf(p.id)}));

/* ---------------- cart ---------------- */
let CART=[];try{CART=JSON.parse(localStorage.getItem(CART_KEY))||[]}catch(e){}
const saveCart=()=>{localStorage.setItem(CART_KEY,JSON.stringify(CART));renderBag()};
const cartCount=()=>CART.reduce((s,x)=>s+x.qty,0);
const cartTotal=()=>CART.reduce((s,x)=>s+x.qty*priceOf(x.id),0);
function addToCart(id,qty=1,fromEl){
  const p=P(id),inCart=(CART.find(x=>x.id===id)||{qty:0}).qty;
  if(inCart+qty>stockOf(id)){toast(stockOf(id)?`Only ${stockOf(id)} ${p.name} left in stock`:`${p.name} is sold out`,true);return false}
  const line=CART.find(x=>x.id===id);line?line.qty+=qty:CART.push({id,qty});
  saveCart();fly(fromEl,p);toast(`Added ${p.name} to your bag`);return true;
}
function setQty(id,q){const line=CART.find(x=>x.id===id);if(!line)return;if(q<=0)CART=CART.filter(x=>x.id!==id);else if(q>stockOf(id)){toast(`Only ${stockOf(id)} in stock`,true);return}else line.qty=q;saveCart()}
function fly(fromEl,p){
  const bag=$("#bagBtn");if(!fromEl||!bag||RM){bump();return}
  const a=fromEl.getBoundingClientRect(),b=bag.getBoundingClientRect();
  const d=document.createElement("div");d.className="fly";d.style.background=p.tint;document.body.appendChild(d);
  const x0=a.left+a.width/2,y0=a.top+a.height/2,x1=b.left+b.width/2,y1=b.top+b.height/2;
  d.animate([{transform:`translate(${x0}px,${y0}px) scale(1.6)`,opacity:1},{transform:`translate(${(x0+x1)/2}px,${Math.min(y0,y1)-120}px) scale(1.1)`,opacity:1,offset:.5},{transform:`translate(${x1}px,${y1}px) scale(.4)`,opacity:.2}],{duration:850,easing:"cubic-bezier(.5,0,.3,1)"}).onfinish=()=>{d.remove();bump()};
}
function bump(){const c=$("#bagCount");c.classList.remove("bump");void c.offsetWidth;c.classList.add("bump")}
function toast(msg,bad){const t=document.createElement("div");t.className="toast"+(bad?" bad":"");t.textContent=msg;$("#toasts").appendChild(t);setTimeout(()=>t.remove(),3300)}

const FREE_SHIP=0; /* shipping is free across India */
function thumbSVG(p){return `<svg viewBox="0 0 100 190">${bottleSVG(p,{w:100,cls:""})}</svg>`+imgSlot("products/"+p.id)}
function renderBag(){
  $("#bagCount").textContent=cartCount();
  const tb=$("#tabBagN");if(tb){tb.textContent=cartCount();tb.hidden=!cartCount()}
  const items=$("#drawerItems"),foot=$("#drawerFoot");
  if(!CART.length){items.innerHTML=`<div class="empty"><p>Your bag is empty.</p><a class="btn ghost sm" href="#/shop" data-close>Browse the editions</a></div>`;foot.innerHTML="";return}
  items.innerHTML=CART.map(x=>{const p=P(x.id);return `<div class="cart-item">
    <a class="thumb" href="#/product/${p.id}" data-close style="background:linear-gradient(${p.bg[0]},${p.bg[1]})">${thumbSVG(p)}</a>
    <div><div class="row"><h3>${esc(p.name)}</h3><span>${money(priceOf(p.id)*x.qty)}</span></div>
    <small>${esc(p.conc)} · ${esc(p.size)}</small>
    <div class="row" style="margin-top:12px"><div class="qty sm"><button aria-label="Decrease" data-q="${p.id}" data-d="-1">−</button><output>${x.qty}</output><button aria-label="Increase" data-q="${p.id}" data-d="1">+</button></div><button class="remove" data-rm="${p.id}">Remove</button></div></div></div>`}).join("");
  foot.innerHTML=`<div class="ship-meter">Free express shipping across India is included.</div>
    <div class="sum-line total" style="border:0;margin:0;padding:0 0 18px"><span>Subtotal</span><span>${money(cartTotal())}</span></div>
    <a class="btn block" href="#/checkout" data-close>Check out</a>`;
}
function openBag(on=true){$("#drawer").classList.toggle("on",on);$("#scrim").classList.toggle("on",on);$("#drawer").setAttribute("aria-hidden",!on);if(on)$("#drawerClose").focus()}
document.addEventListener("click",e=>{
  const q=e.target.closest("[data-q]");if(q){const l=CART.find(x=>x.id===q.dataset.q);setQty(q.dataset.q,l.qty+ +q.dataset.d);return}
  const rm=e.target.closest("[data-rm]");if(rm){setQty(rm.dataset.rm,0);return}
  if(e.target.closest("[data-close]"))openBag(false);
  const add=e.target.closest("[data-add]");if(add){e.preventDefault();e.stopPropagation();addToCart(add.dataset.add,1,add)}
});
$("#bagBtn").onclick=$("#tabBag").onclick=()=>openBag(true);
$("#drawerClose").onclick=$("#scrim").onclick=()=>openBag(false);
addEventListener("keydown",e=>{if(e.key==="Escape"){openBag(false);$("#mobileNav").classList.remove("open");closeModal()}});
$("#menuBtn").onclick=()=>$("#mobileNav").classList.add("open");
$("#menuClose").onclick=()=>$("#mobileNav").classList.remove("open");
$$("#mobileNav a").forEach(a=>a.onclick=()=>$("#mobileNav").classList.remove("open"));
$("#newsForm").onsubmit=e=>{e.preventDefault();e.target.reset();toast("Subscribed. Thank you.")};
$("#yr").textContent=today().getFullYear();

/* ---------------- shared pieces ---------------- */
const ICON={
  leaf:`<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M8 32C8 16 18 8 33 7c0 15-8 25-24 25Z"/><path d="M8 32 24 16"/></svg>`,
  drop:`<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M20 4c4 8 12 14 12 22a12 12 0 0 1-24 0c0-8 8-14 12-22Z"/><path d="M14 27a6 6 0 0 0 6 6"/></svg>`,
  clock:`<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.2"><circle cx="20" cy="20" r="14"/><path d="M20 11v9l6 4"/></svg>`,
  seal:`<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.2"><circle cx="20" cy="17" r="10"/><path d="m14 26-3 10 9-4 9 4-3-10"/><path d="m16 17 3 3 5-6"/></svg>`,
  vial:`<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M15 5h10M17 5v8l-7 15a5 5 0 0 0 4.5 7h11a5 5 0 0 0 4.5-7l-7-15V5"/><path d="M12 24h16"/></svg>`
};
function editionCard(p){
  const st=stockOf(p.id);
  return `<article class="pc" data-view>
    <div class="pc-top"><a class="pc-media" href="#/product/${p.id}" aria-label="${esc(p.name)}, view details">
      <span class="lay a pc-cut"><span class="pc-bottle">${imgSlot("products/"+p.id+"-cut")}</span><span class="pc-floor"></span></span><span class="lay b">${productArt(p,0)}</span>
      ${p.id==="ruby-lure"?`<span class="pc-badge">New</span>`:st&&st<=10?`<span class="pc-badge">Few left</span>`:""}
    </a>
    <button class="pc-add" data-add="${p.id}" ${st?"":"disabled"}>${st?"Add to bag":"Sold out"}</button></div>
    <div class="pc-fam">${esc(CATEGORIES[p.cat]||"")} · ${esc(p.family)}</div>
    <h3><a href="#/product/${p.id}">${esc(p.name)}</a></h3>
    <div class="pc-price">${money(p.price)}</div>
  </article>`;
}
function pyramid(p){
  const tiers=[["Top notes","First 15 minutes",p.notes.top],["Heart notes","The next few hours",p.notes.heart],["Base notes","What stays on skin",p.notes.base]];
  /* the logo mark fills with the perfume's colour, base first, in three layers */
  return `<div class="pyramid" data-pyr style="--tint:${p.tint}">
   <div class="vial" aria-hidden="true">
     <span class="mark-drop ghost"></span>
     <div class="vfill"><i class="lvl b"></i><i class="lvl h"></i><i class="lvl t"></i><i class="shine"></i></div>
   </div>
   <div class="layers">${tiers.map(([t,w,n],i)=>`<div class="layer" data-l="${"thb"[i]}"><h4><span>${t}</span><span>${w}</span></h4><p>${n.map(esc).join(", ")}</p></div>`).join("")}</div>
  </div>`;
}
function fillPyramids(root){
  const go=el=>$$(".lvl",el).forEach((l,i)=>setTimeout(()=>l.classList.add("in"),RM?0:i*420));
  if(RM||!("IntersectionObserver" in window)){$$("[data-pyr]",root).forEach(go);return}
  const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){go(e.target);io.unobserve(e.target)}}),{threshold:.35});
  $$("[data-pyr]",root).forEach(el=>io.observe(el));CLEAN.push(()=>io.disconnect());
}
/* "View" cursor over product cards */
function cursorView(root){
  const cv=$("#cursorView");
  if(TOUCH){$$(".editions",root).forEach(e=>e.classList.add("touch"));return}
  let x=0,y=0,tx=0,ty=0,raf;
  const loop=()=>{x+=(tx-x)*.2;y+=(ty-y)*.2;cv.style.left=x+"px";cv.style.top=y+"px";raf=requestAnimationFrame(loop)};
  const move=e=>{tx=e.clientX;ty=e.clientY;const over=e.target.closest(".editions [data-view]")&&!e.target.closest("[data-add]");cv.classList.toggle("on",!!over)};
  const hide=()=>cv.classList.remove("on");
  addEventListener("pointermove",move);addEventListener("scroll",hide,{passive:true});CLEAN.push(()=>removeEventListener("scroll",hide));loop();
  CLEAN.push(()=>{removeEventListener("pointermove",move);cancelAnimationFrame(raf);cv.classList.remove("on")});
}
/* magnetic buttons */
function magnetic(root){
  if(TOUCH||RM)return;
  $$(".magnetic",root).forEach(b=>{
    b.addEventListener("pointermove",e=>{const r=b.getBoundingClientRect();b.style.transform=`translate(${(e.clientX-r.left-r.width/2)*.25}px,${(e.clientY-r.top-r.height/2)*.35}px)`});
    b.addEventListener("pointerleave",()=>b.style.transform="");
  });
}

/* ---------------- pages ---------------- */
const VIEWS={};
const HERO_COPY={marrakesh:"Bright citrus and soft musk, made for energetic days.",atash:"Clary sage, amber and warm spice, with the energy of a flame.",raaz:"Red berries, pink peony and sandalwood. A secret worth keeping.","ruby-lure":"Saffron, jasmine and amberwood with a crystal sweetness."};
const ARROW={l:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M20 12H4M10 6l-6 6 6 6"/></svg>`,r:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M4 12h16M14 6l6 6-6 6"/></svg>`};
ICON.truck=`<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M3 10h20v18H3zM23 16h8l6 6v6H23z"/><circle cx="11" cy="30" r="3"/><circle cx="30" cy="30" r="3"/></svg>`;
ICON.lock=`<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.2"><rect x="8" y="18" width="24" height="17" rx="2"/><path d="M13 18v-5a7 7 0 0 1 14 0v5M20 25v4"/></svg>`;
ICON.gift=`<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M5 15h30v7H5zM8 22v13h24V22M20 15v20M20 15c-3-8-12-7-10-2 1 2 5 2 10 2Zm0 0c3-8 12-7 10-2-1 2-5 2-10 2Z"/></svg>`;
function plinth(x,top,w,k){const h=900-top;return `<path d="M${x} ${top+8}l${w*.08} -8h${w*.84}l${w*.08} 10v${h}H${x}Z" fill="url(#${k}st)"/><rect x="${x+w*.72}" y="${top+4}" width="${w*.28}" height="${h}" fill="#000" opacity=".14"/><path d="M${x} ${top+8}l${w*.08} -8h${w*.84}l${w*.08} 10" fill="none" stroke="#fff" stroke-opacity=".4"/>`}
function collectionArt(){const k=uid("ca"),spots=[[150,540,210],[390,410,200],[1020,440,200],[1250,570,210]];
  return `<svg class="art" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs>
   <linearGradient id="${k}bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2B2622"/><stop offset="1" stop-color="#6E5F50"/></linearGradient>
   <linearGradient id="${k}st" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#DCCDB4"/><stop offset="1" stop-color="#8E7C66"/></linearGradient>
   <linearGradient id="${k}fold" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".28"/><stop offset=".5" stop-color="#fff" stop-opacity=".07"/><stop offset="1" stop-color="#000" stop-opacity=".28"/></linearGradient></defs>
   <rect width="1600" height="900" fill="url(#${k}bg)"/>
   ${Array.from({length:14},(_,i)=>`<rect x="${i*118-20}" y="0" width="118" height="900" fill="url(#${k}fold)"/>`).join("")}
   <ellipse cx="800" cy="900" rx="900" ry="140" fill="#000" opacity=".3"/>
   ${spots.map(([x,top,w],i)=>plinth(x,top,w,k)+bottleSVG(CATALOGUE[i],{x:x+w/2-62,y:top-236,w:124,cls:""})).join("")}
  </svg>`}
function duoArt(a,b,c1,c2){const k=uid("du");return `<svg class="art" viewBox="0 0 900 630" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs>
   <linearGradient id="${k}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>
   <radialGradient id="${k}g"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
   <rect width="900" height="630" fill="url(#${k})"/><circle cx="640" cy="300" r="300" fill="url(#${k}g)"/><rect x="0" y="518" width="900" height="112" fill="#000" opacity=".18"/>
   ${bottleSVG(P(a),{x:570,y:232,w:150,cls:""})}${bottleSVG(P(b),{x:742,y:290,w:120,cls:""})}</svg>`}

VIEWS.home=()=>{
  const ps=visibleProducts();
  return `<h1 class="sr">Orhan Fragrance Moment</h1>
  <section class="hs tone-dark" id="hs" aria-roledescription="carousel" aria-label="Editions">
    ${ps.map((p,i)=>`<div class="hs-slide${i===0?" on":""}" data-i="${i}" aria-hidden="${i!==0}">
      <div class="hs-bg" style="background:linear-gradient(${p.bg[0]},${p.bg[1]})"><div class="fallback">${sceneSVG(p,0).replace("xMidYMid slice","xMidYMax meet")}</div>${imgSlot("images/hero-"+p.id)}${videoSlot("images/hero-"+p.id)}</div>
      <div class="fx" data-fx="${p.id}"></div><div class="hs-glint"></div>
      <div class="hs-shade"></div>
      <div class="hs-copy">
        <span class="eyebrow">${esc(p.ord)}</span>
        <h2><a href="#/product/${p.id}">${esc(p.name)}</a></h2>
        <p>${esc(HERO_COPY[p.id]||p.line)}</p>
      </div></div>`).join("")}
    <div class="hs-ui">
      <div class="hs-count"><span id="hsNow">01</span><small>/ ${String(ps.length).padStart(2,"0")}</small></div>
      <div class="hs-bars">${ps.map((p,i)=>`<button aria-label="Show ${esc(p.name)}" data-go="${i}"><i></i></button>`).join("")}</div>
      <div class="hs-arrows"><button class="sq-btn" id="hsPrev" aria-label="Previous slide">${ARROW.l}</button><button class="sq-btn" id="hsNext" aria-label="Next slide">${ARROW.r}</button></div>
    </div>
  </section>

  <section class="sec" id="editions">
    <div class="wrap">
      <div class="center-head rv"><span class="eyebrow lines">Our signature fragrances</span><h2>The editions</h2><div class="orn"><i></i></div></div>
    </div>
    <div class="car rv"><div class="car-track" id="carTrack">${[0,1,2].flatMap(set=>ps.map((p,i)=>{const st=stockOf(p.id);return `<article class="cc" data-i="${i}"${set!==1?' aria-hidden="true"':""}>
        <div class="cc-box">${p.id==="ruby-lure"?`<span class="cc-badge">New</span>`:""}
          <a class="cc-media" href="#/product/${p.id}" aria-label="${esc(p.name)}, view details"><span class="cc-bottle">${imgSlot("products/"+p.id+"-cut")}</span><span class="cc-floor"></span></a>
          <button class="cc-add" data-add="${p.id}" ${st?"":"disabled"}>${st?"Add to bag":"Sold out"}</button>
        </div>
        <div class="cc-meta"><div class="fam">${esc(CATEGORIES[p.cat]||"")}</div><h3><a href="#/product/${p.id}">${esc(p.name)}</a></h3><div class="pr">${money(p.price)}</div></div></article>`})).join("")}</div>
      <button class="car-arrow prev" id="carPrev" aria-label="Previous product"><svg viewBox="0 0 24 48" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M20 2 4 24l16 22"/></svg></button><button class="car-arrow next" id="carNext" aria-label="Next product"><svg viewBox="0 0 24 48" fill="none" stroke="currentColor" stroke-width="1.3"><path d="m4 2 16 22L4 46"/></svg></button></div>
    <div class="wrap">
      <div class="car-info" id="carInfo" aria-live="polite"></div>
      <div style="text-align:center"><a class="btn ghost magnetic" href="#/shop">View the collection</a></div>
    </div>
  </section>

  <section class="fb tone-dark">
    <div class="fb-bg" data-par><div class="fb-strips">${ps.map(p=>`<span>${productArt(p,0)}</span>`).join("")}</div>${imgSlot("images/banner-collection")}</div><div class="fb-shade"></div><div class="fb-frame"></div>
    <div class="fb-in rv"><span class="eyebrow lines">Signature selections</span><h2>Scents that stay.<br>Memories that last.</h2>
      <p>Every edition is blended in small batches with authentic ingredients, then tested for how it wears across a full day.</p>
      <div class="fb-chips"><div>${ICON.seal}Authentic ingredients</div><div>${ICON.drop}Masterfully crafted</div><div>${ICON.clock}Made to last</div></div>
    </div>
  </section>

  <section class="sp sec">
    <div class="wrap">
      <div class="center-head rv"><span class="eyebrow lines">Inside each bottle</span><h2>Find your moment</h2><div class="orn"><i></i></div></div>
      <div class="sp-grid" id="spGrid"></div>
    </div>
  </section>

  <section class="fb left tone-dark">
    <div class="fb-bg" data-par><div class="fb-marble"><span class="mark-drop"></span></div>${imgSlot("images/banner-story")}</div><div class="fb-shade"></div><div class="fb-frame"></div>
    <div class="fb-in rv"><span class="eyebrow">The house of Orhan</span><h2>More than a scent.<br>It's a moment.</h2>
      <p>Born from a deep passion for beautiful fragrance, Orhan is founded on the belief that a perfume is the ultimate form of self-expression, a reflection of individuality and a memory waiting to be created.</p>
      <a class="btn light magnetic" href="#/story">Read our story</a>
    </div>
  </section>

  <section class="sec cs-home" id="coming-soon">
    <div class="wrap">
      <div class="center-head rv"><span class="eyebrow lines">Coming soon</span><h2>A fragrance for every age</h2><div class="orn"><i></i></div>
        <p class="cs-lede">Three new scents are on their way: one for adults, one for children and one for seniors.</p></div>
      <div class="cs-grid rv">${UPCOMING.map(u=>upcomingCard(u,true)).join("")}</div>
      <div style="text-align:center;margin-top:clamp(30px,4vw,48px)"><a class="btn ghost magnetic" href="#/coming-soon">See what's coming</a></div>
    </div>
  </section>

  <section class="sec">
    <div class="wrap">
      <div class="center-head rv"><span class="eyebrow lines">Choose by mood</span><h2>Day and night</h2><div class="orn"><i></i></div></div>
      <div class="tiles rv">
        <div class="tile"><div class="bg">${duoArt("marrakesh","raaz","#EADBC6","#C99A8E")}${imgSlot("images/tile-day","images/hero-marrakesh")}</div>
          <div class="in"><span class="eyebrow">Fresh and floral</span><h3>Bright by day</h3><p>Citrus, berries and soft musk for daylight hours.</p>
          <div class="links"><a class="btn light sm" href="#/product/marrakesh">Marrakesh</a><a class="btn ghost on-dark sm" href="#/product/raaz">Raaz</a></div></div></div>
        <div class="tile"><div class="bg">${duoArt("atash","ruby-lure","#3A1F18","#3E0F1B")}${imgSlot("images/tile-night","images/hero-ruby-lure")}</div>
          <div class="in"><span class="eyebrow">Amber and oriental</span><h3>Bold by night</h3><p>Amber, saffron and woods for evenings that linger.</p>
          <div class="links"><a class="btn light sm" href="#/product/atash">Atash</a><a class="btn ghost on-dark sm" href="#/product/ruby-lure">Ruby Lure</a></div></div></div>
      </div>
      <div class="svc rv">
        <div>${ICON.truck}<span><b>Free shipping</b><span>On every order across India</span></span></div>
        <div>${ICON.lock}<span><b>Secure payment</b><span>UPI, cards or cash on delivery</span></span></div>
        <div>${ICON.clock}<span><b>Long lasting</b><span>8 to 12 hours on skin</span></span></div>
        <div>${ICON.gift}<span><b>Gift ready</b><span>Arrives in a signature box</span></span></div>
      </div>
    </div>
  </section>`;
};
VIEWS.home.mount=root=>{
  const ps=visibleProducts();cursorView(root);magnetic(root);
  /* hero slider */
  const slides=$$(".hs-slide",root),bars=$$(".hs-bars button",root),DUR=6500;let i=0,timer;
  const go=n=>{i=(n+slides.length)%slides.length;
    slides.forEach((s,k)=>{s.classList.toggle("on",k===i);s.setAttribute("aria-hidden",k!==i)});
    bars.forEach((b,k)=>{b.classList.remove("on","done");if(k<i)b.classList.add("done");if(k===i){void b.offsetWidth;b.classList.add(RM?"done":"on")}});
    $("#hsNow").textContent=String(i+1).padStart(2,"0");
    slides.forEach((s,k)=>{const v=$("video",s);if(!v)return;if(k===i){v.muted=true;v.currentTime=0;const pr=v.play();pr&&pr.catch(()=>{})}else v.pause()});
    clearTimeout(timer);if(!RM&&slides.length>1)timer=setTimeout(()=>go(i+1),DUR)};
  /* per-slide motion: embers, petals, dust or sparkles over the photo */
  const FX={marrakesh:{k:"dust",a:"fx-float",n:26,x:[42,100],y:[10,92],s:[3,7],d:[7,12],dx:[-6,6]},
    atash:{k:"embers",a:"fx-rise",n:34,x:[48,99],y:[62,100],s:[3,7],d:[4,8],dx:[-8,8]},
    raaz:{k:"petals",a:"fx-fall",n:16,x:[38,100],y:[-6,0],s:[8,14],d:[8,14],dx:[-16,4]},
    "ruby-lure":{k:"sparkle",a:"fx-twinkle",n:22,x:[50,96],y:[14,86],s:[8,18],d:[2.5,5],dx:[0,0]}};
  if(!RM){const R=([a,b])=>a+Math.random()*(b-a);
    $$(".fx",root).forEach(el=>{const f=FX[el.dataset.fx];if(!f)return;el.classList.add("fx-"+f.k);
      el.innerHTML=Array.from({length:f.n},()=>`<i style="--x:${R(f.x).toFixed(1)}%;--y:${R(f.y).toFixed(1)}%;--s:${R(f.s).toFixed(1)}px;--d:${R(f.d).toFixed(2)}s;--dl:-${R([0,f.d[1]]).toFixed(2)}s;--dx:${R(f.dx).toFixed(1)}vw;--r:${R([200,540]).toFixed(0)}deg;--a:${f.a}"></i>`).join("")});
    if(!TOUCH){const hs=$("#hs");const mv=e=>{const r=hs.getBoundingClientRect();hs.style.setProperty("--mx",((e.clientX-r.left)/r.width-.5).toFixed(3));hs.style.setProperty("--my",((e.clientY-r.top)/r.height-.5).toFixed(3))};
      hs.addEventListener("pointermove",mv)}}
  if(slides.length){$("#hs").style.setProperty("--dur",DUR+"ms");
    bars.forEach(b=>b.onclick=()=>go(+b.dataset.go));$("#hsPrev").onclick=()=>go(i-1);$("#hsNext").onclick=()=>go(i+1);
    let x0=null;const hs=$("#hs");
    hs.addEventListener("pointerdown",e=>{x0=e.clientX});
    hs.addEventListener("pointerup",e=>{if(x0===null)return;const dx=e.clientX-x0;x0=null;if(Math.abs(dx)>60)go(i+(dx<0?1:-1))});
    hs.addEventListener("keydown",e=>{if(e.key==="ArrowRight")go(i+1);if(e.key==="ArrowLeft")go(i-1)});
    const vis=()=>{if(document.hidden)clearTimeout(timer);else go(i)};document.addEventListener("visibilitychange",vis);
    go(0);CLEAN.push(()=>{clearTimeout(timer);document.removeEventListener("visibilitychange",vis)})}
  /* product carousel: endless loop. Cards are rendered three times; when the view settles on a
     copy at either end it jumps, invisibly, to the same product in the middle copy. */
  const track=$("#carTrack"),cards=$$(".cc",track),info=$("#carInfo"),n=ps.length;let ci=-1,want=0,swapT,settleT,autoT,hold=false;
  if(n){
    /* desktop packs four cards from the left edge; phones centre one card with half of each neighbour showing */
    const DESK=matchMedia("(min-width:900px)");
    const centre=c=>DESK.matches?c.offsetLeft-parseFloat(getComputedStyle(track).paddingLeft):c.offsetLeft+c.offsetWidth/2-track.clientWidth/2;
    const paint=i=>{const p=ps[i];info.innerHTML=`<div class="fam">${esc(CATEGORIES[p.cat]||"")} · ${esc(p.family)}</div><h3><a href="#/product/${p.id}">${esc(p.name)}</a></h3><div class="pr">${money(p.price)}</div>`};
    const setOn=i=>{if(i===ci)return;const prevP=ci<0?-1:ci%n;ci=i;cards.forEach((c,k)=>c.classList.toggle("on",k===i));
      const pi=i%n;if(pi===prevP)return;clearTimeout(swapT);if(prevP<0||RM){paint(pi);return}info.classList.add("swap");swapT=setTimeout(()=>{paint(pi);info.classList.remove("swap")},220)};
    const nearest=()=>{let b=0,bd=1e9;cards.forEach((c,k)=>{const d=Math.abs(centre(c)-track.scrollLeft);if(d<bd){bd=d;b=k}});return b};
    const goTo=(i,smooth=true)=>{want=i;track.scrollTo({left:centre(cards[i]),behavior:smooth&&!RM?"smooth":"auto"})};
    const jump=i=>{track.classList.add("jumping");track.style.scrollSnapType="none";track.scrollLeft=centre(cards[i]);want=i;setOn(i);
      requestAnimationFrame(()=>requestAnimationFrame(()=>{track.style.scrollSnapType="";track.classList.remove("jumping")}))};
    const settle=()=>{const i=nearest();if(i<n)jump(i+n);else if(i>=2*n)jump(i-n);else want=i};
    let tk=false;track.addEventListener("scroll",()=>{if(!tk){tk=true;requestAnimationFrame(()=>{tk=false;setOn(nearest())})}clearTimeout(settleT);settleT=setTimeout(settle,160)},{passive:true});
    cards.forEach((c,k)=>c.addEventListener("click",e=>{if(!DESK.matches&&k!==ci){e.preventDefault();e.stopPropagation();goTo(k);kick()}},true));
    $("#carPrev").onclick=()=>{goTo(Math.max(0,want-1));kick()};$("#carNext").onclick=()=>{goTo(Math.min(3*n-1,want+1));kick()};
    /* gentle auto-advance; pauses while the pointer is over it or a finger is on it */
    const kick=()=>{clearInterval(autoT);if(RM)return;autoT=setInterval(()=>{if(!hold&&!document.hidden)goTo(Math.min(3*n-1,want+1))},4500)};
    const car=track.parentElement;car.addEventListener("pointerenter",()=>hold=true);car.addEventListener("pointerleave",()=>hold=false);
    track.addEventListener("touchstart",()=>{hold=true;kick()},{passive:true});track.addEventListener("touchend",()=>hold=false,{passive:true});
    const start=n+Math.min(1,n-1);setOn(start);requestAnimationFrame(()=>jump(start));kick();
    const onR=()=>jump(n+ci%n);addEventListener("resize",onR);
    CLEAN.push(()=>{removeEventListener("resize",onR);clearTimeout(swapT);clearTimeout(settleT);clearInterval(autoT)});
  }
  /* spotlight */
  let si=0;const grid=$("#spGrid");
  const draw=()=>{const p=ps[si];if(!p)return;const st=stockOf(p.id);
    grid.innerHTML=`<div class="sp-text"><span class="eyebrow">${esc(p.ord)}</span><h3>${esc(p.name)}</h3>
      <div class="sp-price">${money(p.price)} <small style="font-family:var(--body);font-size:14px;color:var(--taupe-d)">${esc(p.conc)}, ${esc(p.size)}</small></div>
      <p>${esc(p.line)}</p>
      <dl class="sp-notes"><div><dt>Top</dt><dd>${p.notes.top.map(esc).join(", ")}</dd></div><div><dt>Heart</dt><dd>${p.notes.heart.map(esc).join(", ")}</dd></div><div><dt>Base</dt><dd>${p.notes.base.map(esc).join(", ")}</dd></div></dl>
      <div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn" data-add="${p.id}" ${st?"":"disabled"}>${st?"Add to bag":"Sold out"}</button><a class="btn ghost" href="#/product/${p.id}">View details</a></div>
      <div class="sp-nav"><button class="sq-btn" id="spPrev" aria-label="Previous edition">${ARROW.l}</button><span class="n">${String(si+1).padStart(2,"0")} — ${String(ps.length).padStart(2,"0")}</span><button class="sq-btn" id="spNext" aria-label="Next edition">${ARROW.r}</button></div></div>
     <a class="sp-media" href="#/product/${p.id}" aria-label="${esc(p.name)}"><span class="sp-big">${productArt(p,0)}</span><span class="sp-small">${productArt(p,1)}</span></a>`;
    $("#spPrev").onclick=()=>turn(-1);$("#spNext").onclick=()=>turn(1)};
  const turn=d=>{si=(si+d+ps.length)%ps.length;if(RM){draw();return}grid.classList.add("swap");setTimeout(()=>{draw();grid.classList.remove("swap")},350)};
  draw();
  /* reveals and banner parallax */
  const rv=$$(".rv",root);
  if(RM||!("IntersectionObserver" in window))rv.forEach(e=>e.classList.add("in"));
  else{const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add("in");io.unobserve(e.target)}}),{threshold:.12});rv.forEach(e=>io.observe(e));CLEAN.push(()=>io.disconnect())}
  if(!RM){const par=$$("[data-par]",root);let tick=false;
    const onS=()=>{if(tick)return;tick=true;requestAnimationFrame(()=>{tick=false;par.forEach(el=>{const r=el.parentElement.getBoundingClientRect();if(r.bottom<0||r.top>innerHeight)return;el.style.transform=`translateY(${((r.top+r.height/2)-innerHeight/2)*-.09}px)`})})};
    addEventListener("scroll",onS,{passive:true});onS();CLEAN.push(()=>removeEventListener("scroll",onS))}
};
function atelierArt(){
  return `<svg class="art" viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><linearGradient id="atl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#EFE6D9"/><stop offset="1" stop-color="#CDBBA5"/></linearGradient>
    <linearGradient id="atd" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".7"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
    <rect width="400" height="500" fill="url(#atl)"/>
    <path d="M250 0h150v500H210c40-80 60-180 30-280S250 60 250 0Z" fill="#132330" opacity=".9"/>
    <g class="drape"><path d="M0 0c80 40 120 120 110 220s40 200 120 280H0Z" fill="url(#atd)" opacity=".8"/>
    <path d="M30 0c60 60 70 150 60 240s30 180 90 260" stroke="#fff" stroke-opacity=".6" fill="none"/>
    <path d="M70 0c40 70 50 160 40 250s20 170 70 250" stroke="#B9A48C" stroke-opacity=".4" fill="none"/></g>
    <rect x="120" y="380" width="230" height="120" fill="#B9A48C" opacity=".55"/>
    <g transform="translate(160 205) scale(.92)">${bottleSVG(P("raaz"),{w:90,cls:""})}</g>
    <g transform="translate(250 245) scale(.72)">${bottleSVG(P("atash"),{w:90,cls:""})}</g>
    <g transform="translate(300 310) rotate(8)"><rect x="0" y="0" width="44" height="66" rx="2" fill="#132330"/><rect x="6" y="6" width="32" height="54" fill="none" stroke="#B9A27A" stroke-opacity=".5" stroke-width=".6"/></g>
  </svg>`;
}

/* hero: the logo's drop grows from a window into the whole night */
function dropPath(cx,cy,H){
  const W=H*.64,X=u=>(cx+(u-.5)*W).toFixed(1),Y=v=>(cy+(v-.64)*H).toFixed(1);
  return `M${X(.5)} ${Y(0)}C${X(.56)} ${Y(.2)} ${X(1)} ${Y(.4)} ${X(1)} ${Y(.68)}C${X(1)} ${Y(.88)} ${X(.78)} ${Y(1)} ${X(.5)} ${Y(1)}C${X(.22)} ${Y(1)} ${X(0)} ${Y(.88)} ${X(0)} ${Y(.68)}C${X(0)} ${Y(.4)} ${X(.44)} ${Y(.2)} ${X(.5)} ${Y(0)}Z`;
}
function heroSilk(){return `<svg class="silk" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs>
   <linearGradient id="sk1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
   <linearGradient id="sk2" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#D8CBBB" stop-opacity=".75"/><stop offset="1" stop-color="#D8CBBB" stop-opacity="0"/></linearGradient>
   <linearGradient id="sk3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E7DDD0" stop-opacity="0"/><stop offset="1" stop-color="#C9B69F" stop-opacity=".8"/></linearGradient>
  </defs>
  <path d="M-40 -20C260 120 420 380 700 430S1180 300 1500 520V-20Z" fill="url(#sk1)"/>
  <path d="M1500 80C1180 160 1060 420 820 520S380 560 -40 900H1500Z" fill="url(#sk2)"/>
  <path d="M-40 640C300 560 520 700 760 690S1200 560 1500 660V920H-40Z" fill="url(#sk3)"/>
  <g fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="1.2"><path d="M-40 60C280 200 460 430 720 470S1200 350 1500 560"/><path d="M-40 140C300 280 480 480 740 510S1210 400 1500 600"/></g>
  <g fill="none" stroke="#B9A48C" stroke-opacity=".4"><path d="M1500 140C1200 220 1080 460 840 560S400 600 -40 940"/><path d="M1500 220C1220 300 1100 500 860 600S440 650 0 960"/></g>
 </svg>`}
/* hero: the logo's drop is a window onto an ivory studio; on desktop it grows to fill the screen */
function heroScroll(){
  const hero=$("#hero"),night=$("#heroNight"),bottle=$("#heroBottle"),ring=$("#heroRing"),copy=$("#nightCopy"),index=$("#heroIndex");
  let intro=RM?1:0,t0=performance.now(),raf;
  const frame=now=>{
    if(intro<1)intro=Math.min(1,(now-t0)/1300);
    const mob=innerWidth<=900,nb=night.getBoundingClientRect(),w=nb.width,h=nb.height;
    const r=hero.getBoundingClientRect(),span=Math.max(1,r.height-innerHeight);
    const p=(RM||mob)?0:Math.min(1,Math.max(0,-r.top/span));
    const e=p<.75?Math.pow(p/.75,2.1):1,ie=1-Math.pow(1-intro,3);
    const H0=mob?h*.9:Math.min(h*.74,w*.5);
    const H=H0*ie+(Math.max(w,h)*3.4-H0)*e;
    const cx0=mob?w*.5:w*.7,cy0=mob?h*.62:h*.56;
    const k=Math.min(1,e*1.4),cx=cx0+(w*.5-cx0)*k,cy=cy0+(h*.5-cy0)*k;
    night.style.clipPath=`path('${dropPath(cx,cy,Math.max(H,1))}')`;
    bottle.style.width=(H0*.36)+"px";bottle.style.left=cx+"px";bottle.style.top=(cy+H0*.02)+"px";
    bottle.style.transform=`translate(-50%,-50%) scale(${(.8+.2*ie)*(1+e*.18)}) translateY(${-e*14}%)`;
    bottle.style.opacity=ie;
    const rr=H0*.62;ring.style.width=ring.style.height=rr+"px";ring.style.left=cx+"px";ring.style.top=(cy+H0*.02)+"px";ring.style.opacity=(1-e*1.5)*ie*.8;
    const c=Math.max(0,Math.min(1,(p-.55)/.25));copy.style.opacity=c;copy.style.transform=`translateY(${(1-c)*30}px)`;copy.style.pointerEvents=c>.5?"auto":"none";
    index.style.visibility=p>.04?"hidden":"";
    if(night.dataset.p!==String(p)){night.dataset.p=p;headTone()}
    raf=requestAnimationFrame(frame);
  };
  raf=requestAnimationFrame(frame);
  CLEAN.push(()=>cancelAnimationFrame(raf));
}

VIEWS.shop=(q)=>{
  const f=CATEGORIES[q]?q:"all";
  return `<div class="page"><section class="wrap page-hero"><h1>The collection</h1><p>Four editions of parfum in two collections, each ${money(999)} for 50 ml. Private Blend is our own signature work. Inspired reimagines celebrated scents in the Orhan style.</p></section>
  <section class="wrap" style="padding-bottom:140px">
    <div class="shop-bar"><div class="chips" role="group" aria-label="Filter by collection"><button class="tab" data-f="all" aria-selected="${f==="all"}">All</button>${Object.entries(CATEGORIES).map(([k,v])=>`<button class="tab" data-f="${k}" aria-selected="${f===k}">${v}<span class="tab-n">${visibleProducts().filter(p=>p.cat===k).length}</span></button>`).join("")}</div>
      <label><span class="sr">Sort</span><select class="select" id="sort"><option value="ord">Sort by edition</option><option value="name">Sort by name</option><option value="stock">In stock first</option></select></label></div>
    <div class="grid-shop editions on-light" id="shopGrid"></div>
  </section></div>`;
};
VIEWS.shop.mount=(root,arg)=>{
  let f=CATEGORIES[arg]?arg:"all";const grid=$("#shopGrid");
  const draw=()=>{let ps=visibleProducts().filter(p=>f==="all"||p.cat===f);
    const s=$("#sort").value;if(s==="name")ps.sort((a,b)=>a.name.localeCompare(b.name));if(s==="stock")ps.sort((a,b)=>(stockOf(b.id)>0)-(stockOf(a.id)>0));
    grid.innerHTML=ps.length?ps.map(p=>editionCard(p)).join(""):`<p class="empty">No edition in this collection right now. Try the other collection.</p>`};
  $$("[data-f]",root).forEach(b=>b.onclick=()=>{f=b.dataset.f;$$("[data-f]",root).forEach(x=>x.setAttribute("aria-selected",x===b));history.replaceState(null,"",f==="all"?"#/shop":"#/shop/"+f);draw()});
  $("#sort").onchange=draw;draw();cursorView(root);
};

/* ---------------- coming soon: a fragrance for every age ---------------- */
const UPCOMING=[
  {id:"cs-adults",age:"For adults",name:"Adults",conc:"Parfum",size:"50 ml",tint:"#8A6A3E",bg:["#2A2320","#5A4632"],dark:true,
   line:"Deep and assured.",text:"A rich, lasting signature for long working days and late evenings, made for the years when you know exactly who you are."},
  {id:"cs-children",age:"For children",name:"Children",conc:"Parfum",size:"50 ml",tint:"#E3A3B2",bg:["#F6EAE6","#EBCDCF"],
   line:"Light and playful.",text:"A soft, cheerful scent made with young wearers in mind, gentle enough for school days and happy enough for birthdays."},
  {id:"cs-seniors",age:"For seniors",name:"Seniors",conc:"Parfum",size:"50 ml",tint:"#8FA39A",bg:["#ECF0EA","#C3CEC5"],
   line:"Calm and comforting.",text:"A soft, familiar warmth that is easy to wear every day, made for the golden years and the stories that come with them."}
];
function upcomingCard(u,compact){
  return `<article class="cs-card${u.dark?" dark":""}">
    <div class="cs-media" style="background:linear-gradient(${u.bg[0]},${u.bg[1]})">
      <span class="cs-tag">Coming soon</span>
      <svg class="cs-bottle" viewBox="-10 -6 120 204" aria-hidden="true">${bottleSVG(u,{w:100,cls:""})}</svg>
    </div>
    <div class="cs-body"><span class="cs-age">${esc(u.age)}</span><h3>${esc(u.line)}</h3>${compact?"":`<p>${esc(u.text)}</p>`}<span class="cs-meta">${esc(u.conc)}, ${esc(u.size)}</span></div>
  </article>`;
}
function notifyForm(id){
  return `<form class="cs-notify" data-notify><label class="sr" for="${id}">Email address</label><input id="${id}" type="email" placeholder="Your email address" required autocomplete="email"><button class="btn light">Notify me at launch</button></form>`;
}
function mountNotify(root){
  $$("[data-notify]",root).forEach(f=>f.onsubmit=e=>{e.preventDefault();const v=f.querySelector("input").value.trim();
    try{const k="orhan.notify";const l=JSON.parse(localStorage.getItem(k)||"[]");if(!l.includes(v))l.push(v);localStorage.setItem(k,JSON.stringify(l))}catch(_){}
    f.reset();toast("You're on the list. We'll write when they launch.")});
}
VIEWS["coming-soon"]=()=>`<div class="page"><section class="wrap page-hero"><span class="eyebrow">Coming soon</span><h1>A fragrance for every age</h1>
  <p>Our next range is made for three stages of life: one scent for adults, one for children and one for seniors. Each comes in a 50 ml bottle, blended with the same care as every Orhan edition.</p></section>
  <section class="wrap" style="padding-bottom:clamp(80px,10vw,140px)">
    <div class="cs-grid">${UPCOMING.map(u=>upcomingCard(u,false)).join("")}</div>
    <div class="cs-cta"><div><h2>Be first to know</h2><p>Leave your email and we'll tell you the day they launch. No other mail.</p></div>${notifyForm("csEmail")}</div>
  </section></div>`;
VIEWS["coming-soon"].mount=root=>{mountNotify(root);cursorView(root)};

VIEWS.product=(id)=>{
  const p=P(id);if(!p||(prodRec(id)&&prodRec(id).active===false))return VIEWS.notfound();
  const st=stockOf(id),others=visibleProducts().filter(x=>x.id!==id);
  return `<div class="page"><section class="wrap" style="padding-block:40px 120px">
    <div class="crumbs"><a href="#/">Home</a><span>/</span><a href="#/shop">Shop</a><span>/</span><span>${esc(p.name)}</span></div>
    <div class="pdp">
      <div class="pdp-media">
        <div class="arch" id="pdpStage">${productArt(p,0)}</div>
        <div class="thumbs" role="group" aria-label="Product views">${["Studio","Close-up","Ingredients"].map((n,i)=>`<button aria-label="${n} view" aria-pressed="${i===0}" data-v="${i}">${productArt(p,i)}</button>`).join("")}</div>
      </div>
      <div class="pdp-info">
        <span class="ord"><a href="#/shop/${catOf(id)}" style="color:inherit">${esc(CATEGORIES[catOf(id)]||"")}</a> · ${esc(p.ord)} · ${esc(p.family)}</span>
        <h1>${esc(p.name)}</h1>
        <p class="fam" style="font-family:var(--display);font-size:24px;color:var(--ink);margin-bottom:26px">${esc(p.line)}</p>
        <div class="price">${money(priceOf(id))}<small>${esc(p.conc)} · ${esc(p.size)}${GST_ON?" · GST included":""}</small></div>
        <div class="buy-row">
          <div class="qty"><button aria-label="Decrease quantity" id="qm">−</button><output id="qv">1</output><button aria-label="Increase quantity" id="qp">+</button></div>
          <button class="btn magnetic" id="addBtn" ${st?"":"disabled"}>${st?"Add to bag":"Sold out"}</button>
          <button class="btn ghost" id="buyBtn" ${st?"":"disabled"}>Buy now</button>
        </div>
        <p class="stock-note ${st&&st<=10?"low":""}">${st?(st<=10?`Only ${st} bottles left`:"In stock, ships within 24 hours"):"Sold out. Back soon."}</p>
        <div class="assure"><div><b>Free shipping</b>Across India</div><div><b>Long lasting</b>8 to 12 hours</div><div><b>Gift ready</b>Signature box</div></div>
        <p class="pdp-story">${esc(p.story)}</p>
        <div style="margin:50px 0 40px">${pyramid(p)}</div>
        <div class="acc">
          <details><summary>How to wear it <i>+</i></summary><div class="in">Spray from 15 cm onto pulse points: wrists, neck and behind the ears. Let it dry without rubbing so the notes unfold in order.</div></details>
          <details><summary>Delivery and returns <i>+</i></summary><div class="in">Orders ship within 24 hours and arrive in 2 to 5 working days. Unopened bottles can be returned within 7 days of delivery.</div></details>
          <details><summary>Ingredients <i>+</i></summary><div class="in">Alcohol denat., parfum (fragrance), aqua. Free from parabens. Store away from direct sunlight.</div></details>
        </div>
      </div>
    </div>
  </section>
  <section class="band-dark sec"><div class="wrap"><div class="sec-head"><h2>Also in the collection</h2><a class="btn ghost on-dark" href="#/shop">See all editions</a></div>
  <div class="editions" style="grid-template-columns:repeat(auto-fit,minmax(240px,1fr))">${others.map(o=>editionCard(o)).join("")}</div></div></section></div>`;
};
VIEWS.product.mount=(root,id)=>{
  const p=P(id);if(!p)return;let q=1;
  const qv=$("#qv");if(!qv)return;
  $("#qm").onclick=()=>{q=Math.max(1,q-1);qv.textContent=q};
  $("#qp").onclick=()=>{q=Math.min(Math.max(1,stockOf(id)),q+1);qv.textContent=q};
  $("#addBtn").onclick=e=>addToCart(id,q,e.currentTarget);
  $("#buyBtn").onclick=e=>{if(addToCart(id,q,e.currentTarget))setTimeout(()=>location.hash="#/checkout",500)};
  $$(".thumbs button",root).forEach(b=>b.onclick=()=>{$$(".thumbs button",root).forEach(x=>x.setAttribute("aria-pressed",x===b));const v=+b.dataset.v;$("#pdpStage").innerHTML=productArt(p,v)});
  fillPyramids(root);cursorView(root);magnetic(root);
};

VIEWS.story=()=>`<div class="page">
  <section class="wrap page-hero"><h1>The art of the moment</h1><p>Orhan Fragrance Moment is a luxury house that celebrates perfumery. We believe a fragrance is the ultimate form of self-expression, a reflection of individuality and a memory waiting to be created.</p></section>
  <section class="wrap" style="padding-bottom:clamp(80px,10vw,140px)"><div class="split">
    <div class="scene tall" data-slot="story">${atelierArt()}<img class="photo" alt="" src="scenes/story.jpg" onerror="this.remove()"></div>
    <div><h2 style="font-size:clamp(34px,3.6vw,54px);margin-bottom:24px">Born from a passion for beautiful fragrance</h2>
    <p style="color:var(--taupe-d);font-size:18px;line-height:1.8">The name Orhan carries the idea of the moment: a scent that is noticed when you walk into a room and remembered after you leave. Every edition starts with a feeling, the warmth of Marrakesh at dusk, the spark of a flame, a secret shared or the glint of a ruby, and is shaped until the bottle holds exactly that.</p>
    <p style="color:var(--taupe-d);font-size:18px;line-height:1.8">We work in small batches, choose our raw materials with intention and test each blend for how it performs on skin over a full day.</p></div>
  </div></section>
  <section class="band-dark sec"><div class="wrap"><div class="sec-head"><h2>How a bottle is made</h2><p class="muted">The same four stages, in the same order, for every edition.</p></div>
    <ol class="steps" style="padding:0;margin:0">
      <li><h3>Source</h3><p>Essential oils and aroma materials are selected from trusted suppliers for purity and character.</p></li>
      <li><h3>Blend</h3><p>Each formula is weighed by hand and balanced across its top, heart and base notes.</p></li>
      <li><h3>Mature</h3><p>The blend rests for several weeks so the notes marry and the scent deepens.</p></li>
      <li><h3>Bottle</h3><p>Filtered, filled, sealed with the knurled cap and checked before it leaves the atelier.</p></li>
    </ol></div></section>
  <section class="sec"><div class="wrap" style="text-align:center"><h2 style="font-size:clamp(36px,4.6vw,68px);max-width:18ch;margin:0 auto 30px">Crafted with care. Worn with confidence. Remembered always.</h2><a class="btn magnetic" href="#/shop">Shop the editions</a></div></section>
</div>`;
VIEWS.story.mount=magnetic;

VIEWS.contact=()=>`<div class="page"><section class="wrap page-hero"><h1>Contact us</h1><p>Questions about an order, a gift or a scent recommendation? Write to us and we reply within one working day.</p></section>
  <section class="wrap" style="padding-bottom:140px"><div class="split" style="align-items:start">
    <form id="contactForm" novalidate>
      <div class="row2"><div class="field"><label for="cn">Name</label><input id="cn" required autocomplete="name"><span class="err">Enter your name.</span></div>
      <div class="field"><label for="ce">Email</label><input id="ce" type="email" required autocomplete="email"><span class="err">Enter a valid email address.</span></div></div>
      <div class="field"><label for="ct">Topic</label><select id="ct"><option>Order help</option><option>Scent recommendation</option><option>Corporate gifting</option><option>Something else</option></select></div>
      <div class="field"><label for="cm">Message</label><textarea id="cm" required></textarea><span class="err">Write a short message.</span></div>
      <button class="btn">Send message</button>
    </form>
    <div style="display:grid;gap:30px;font-size:17px">
      <div><h3 style="font-size:26px;margin-bottom:8px">Customer care</h3><p style="color:var(--taupe-d);margin:0">${esc(BIZ.hours)}${BIZ.email?`<br><a class="link" href="mailto:${esc(BIZ.email)}">${esc(BIZ.email)}</a>`:""}${bizPhones().length?`<br>Call / WhatsApp:<br>${bizPhones().map(telA).join("<br>")}`:""}</p></div>
      <div><h3 style="font-size:26px;margin-bottom:8px">Registered address</h3><p style="color:var(--taupe-d);margin:0">${BIZ.legalName?esc(BIZ.legalName)+"<br>":""}${esc(BIZ.address||"India")}</p></div>
      <div><h3 style="font-size:26px;margin-bottom:8px">Order already placed?</h3><p style="color:var(--taupe-d)">See where it is with your order number.</p><a class="btn ghost sm" href="#/track">Track your order</a></div>
    </div></div></section></div>`;
VIEWS.contact.mount=()=>{$("#contactForm").onsubmit=async e=>{e.preventDefault();if(!validate(e.target))return;
  const b=$("button",e.target);b.disabled=true;
  const ok=sb&&await act(sb.from("messages").insert({name:$("#cn").value.trim(),email:$("#ce").value.trim(),topic:$("#ct").value,message:$("#cm").value.trim()}));
  b.disabled=false;if(!sb){toast("Messaging is not connected yet. Email us instead.",true);return}
  if(ok){e.target.reset();toast("Message sent. We'll reply within one working day.")}}};

function validate(form){let ok=true;$$("[required]",form).forEach(i=>{const f=i.closest(".field");const bad=!i.value.trim()||(i.type==="email"&&!/^\S+@\S+\.\S+$/.test(i.value))||(i.dataset.pattern&&!new RegExp(i.dataset.pattern).test(i.value.trim()));f&&f.classList.toggle("invalid",bad);if(bad&&ok){i.focus();ok=false}});return ok}

VIEWS.checkout=()=>{
  if(!CART.length)return `<div class="page"><section class="wrap page-hero"><h1>Your bag is empty</h1><p>Add an edition to your bag to check out.</p><a class="btn" href="#/shop" style="margin-top:30px">Browse the editions</a></section></div>`;
  return `<div class="page"><section class="wrap" style="padding-block:60px 140px">
  <h1 style="font-size:clamp(44px,5vw,72px);margin-bottom:40px">Checkout</h1>
  <div class="checkout"><form id="coForm" novalidate>
    <section><h2>Contact</h2>
      <div class="row2"><div class="field"><label for="fn">Full name</label><input id="fn" required autocomplete="name"><span class="err">Enter your full name.</span></div>
      <div class="field"><label for="ph">Mobile number</label><input id="ph" required inputmode="numeric" autocomplete="tel" data-pattern="^[6-9][0-9]{9}$" placeholder="10-digit mobile"><span class="err">Enter a 10-digit Indian mobile number.</span></div></div>
      <div class="field"><label for="em">Email</label><input id="em" type="email" required autocomplete="email"><span class="err">Enter a valid email address.</span></div></section>
    <section><h2>Delivery address</h2>
      <div class="field"><label for="ad">House, street and area</label><input id="ad" required autocomplete="street-address"><span class="err">Enter your address.</span></div>
      <div class="row3"><div class="field"><label for="ci">City</label><input id="ci" required autocomplete="address-level2"><span class="err">Enter your city.</span></div>
      <div class="field"><label for="stt">State</label><select id="stt">${["Kerala","Karnataka","Tamil Nadu","Maharashtra","Telangana","Delhi","Gujarat","West Bengal","Other"].map(s=>`<option>${s}</option>`).join("")}</select></div>
      <div class="field"><label for="pin">PIN code</label><input id="pin" required inputmode="numeric" data-pattern="^[1-9][0-9]{5}$" autocomplete="postal-code"><span class="err">Enter a 6-digit PIN code.</span></div></div></section>
    <section><h2>Payment</h2><div class="pay-opts">
      <label class="pay-opt"><input type="radio" name="pay" value="UPI" checked><span>UPI<small>Google Pay, PhonePe, Paytm or any UPI app</small></span></label>
      <label class="pay-opt"><input type="radio" name="pay" value="Card"><span>Credit or debit card<small>Visa, Mastercard, RuPay</small></span></label>
      <label class="pay-opt"><input type="radio" name="pay" value="COD"><span>Cash on delivery<small>Pay when your order arrives</small></span></label></div>
      <p class="muted-s" style="margin-bottom:22px">UPI and card payments open Cashfree's secure payment window.</p>
      <button class="btn block" id="placeBtn">Place order · ${money(cartTotal())}</button>
      <p class="muted-s" style="margin-top:14px;text-align:center">By placing this order you agree to our <a class="link" href="#/terms">terms</a>, <a class="link" href="#/shipping">shipping</a> and <a class="link" href="#/refunds">refund policy</a>.</p></section>
  </form>
  <aside class="summary"><h2 style="font-size:28px;margin-bottom:12px">Order summary</h2>
    ${CART.map(x=>{const p=P(x.id);return `<div class="mini-item"><span class="thumb" style="background:linear-gradient(${p.bg[0]},${p.bg[1]})">${thumbSVG(p)}</span><span><b>${esc(p.name)}</b><small>${x.qty} × ${money(priceOf(p.id))}</small></span><span>${money(priceOf(p.id)*x.qty)}</span></div>`}).join("")}
    <div style="margin-top:14px"><div class="sum-line"><span>Subtotal</span><span>${money(cartTotal())}</span></div><div class="sum-line"><span>Shipping</span><span>Free</span></div>${GST_ON?`<div class="sum-line"><span>GST (included)</span><span>${money(cartTotal()-cartTotal()/1.18)}</span></div>`:""}
    <div class="sum-line total"><span>Total</span><span>${money(cartTotal())}</span></div></div></aside></div></section></div>`;
};
VIEWS.checkout.mount=()=>{const f=$("#coForm");if(!f)return;f.onsubmit=async e=>{e.preventDefault();if(!validate(f))return;
  for(const x of CART){if(x.qty>stockOf(x.id)){toast(`Only ${stockOf(x.id)} ${P(x.id).name} left. Update your bag to continue.`,true);return}}
  const btn=$("#placeBtn"),label=btn.textContent;btn.disabled=true;btn.textContent="Placing your order…";
  const cust={name:$("#fn").value.trim(),phone:$("#ph").value.trim(),email:$("#em").value.trim(),address:$("#ad").value.trim(),city:$("#ci").value.trim(),state:$("#stt").value,pin:$("#pin").value.trim()};
  const pay=f.pay.value;
  try{
    const r=await api("/api/checkout",{customer:cust,items:CART.map(x=>({id:x.id,qty:x.qty})),payment:pay==="COD"?"COD":"Online"});
    rememberOrder(r.id,cust.phone);CART=[];saveCart();loadStore();
    if(r.payment_session_id){btn.textContent="Opening secure payment…";await payOnline(r.payment_session_id,r.mode);return}
    location.hash="#/order/"+r.id;
  }catch(err){toast(err.message,true);btn.disabled=false;btn.textContent=label;loadStore().then(()=>{if(location.hash.startsWith("#/checkout"))renderBag()})}
}};

function trackHTML(o){
  if(o.status==="Cancelled")return `<p style="margin:40px 0;color:var(--bad)">This order was cancelled${o.payment_status==="refund_due"?". Your payment will be refunded to the original method":""}. Contact customer care if you need help.</p>`;
  if(o.status==="Pending payment")return `<p style="margin:40px 0;color:var(--taupe-d)">We're waiting for your payment to complete. If money left your account, it will show here within a few minutes.</p>`;
  const at=STATUSES.indexOf(o.status);
  return `<ol class="track" style="padding:0">${STATUSES.map((s,i)=>{const h=o.history.find(x=>x.status===s);return `<li class="${i<=at?"done":""}">${["Order placed","Packed","Shipped","Delivered"][i]}<small>${h?dtstr(h.date):"Pending"}</small></li>`}).join("")}</ol>`;
}
function orderHTML(o,retry){
  const paidLabel=o.payment==="COD"?"Total to pay on delivery":o.payment_status==="paid"?"Total paid":"Total";
  return `<span class="mark-drop"></span><h1>${o.status==="New"?"Thank you for your order":o.status==="Pending payment"?"Payment pending":"Your order"}</h1>
    <p style="color:var(--taupe-d);font-size:18px">Order <b style="color:var(--ink);font-weight:400">${esc(o.id)}</b> · placed ${dtstr(o.date)}. ${o.status==="New"?"We'll message "+esc(o.customer.phone)+" when it ships.":""}</p>
    ${trackHTML(o)}
    <div class="order-box">${o.items.map(x=>`<div class="sum-line"><span>${esc(x.name)} × ${x.qty}</span><span>${money(x.qty*x.price)}</span></div>`).join("")}
      <div class="sum-line total"><span>${paidLabel}</span><span>${money(o.total)}</span></div>
      <p class="muted-s" style="margin:14px 0 0">Delivering to ${esc(o.customer.name)}, ${esc(o.customer.address)}, ${esc(o.customer.city)} ${esc(o.customer.pin)} · ${esc(o.payment==="Online"?"Online payment":o.payment)}</p></div>
    <div style="display:flex;gap:10px;justify-content:center;margin-top:36px;flex-wrap:wrap">${retry?`<button class="btn" id="retryPay">Complete payment · ${money(o.total)}</button>`:`<a class="btn" href="#/shop">Continue shopping</a>`}<a class="btn ghost" href="#/track">Track another order</a></div>`;
}
VIEWS.order=(id)=>`<div class="page"><section class="wrap" style="padding-block:90px 140px"><div class="confirm" id="orderBox"><span class="mark-drop"></span><h1>Your order</h1><p class="muted-s">Loading order ${esc(id||"")}…</p></div></section></div>`;
VIEWS.order.mount=async(r,id)=>{
  id=(id||"").toUpperCase();const phone=myOrders()[id]||sessionStorage.getItem("orhan.trackPhone")||"";
  if(!phone){location.hash="#/track/"+encodeURIComponent(id);return}
  try{
    const d=await api("/api/order-status?id="+encodeURIComponent(id)+"&phone="+encodeURIComponent(phone));
    rememberOrder(id,phone);const box=$("#orderBox");if(!box)return;box.innerHTML=orderHTML(d.order,d.retry);
    const b=$("#retryPay");b&&(b.onclick=async()=>{b.disabled=true;try{await payOnline(d.retry.payment_session_id,d.retry.mode)}catch(e){toast(e.message,true);b.disabled=false}});
  }catch(e){if(/not_found/.test(e.message)){const a=$("#app");a.innerHTML=VIEWS.track(id,true);VIEWS.track.mount(a,id)}else{const box=$("#orderBox");box&&(box.innerHTML=`<h1>Your order</h1><p style="color:var(--bad)">${esc(e.message)}</p><a class="btn ghost" href="#/track">Try again</a>`)}}
};
VIEWS.track=(id,missing)=>`<div class="page"><section class="wrap page-hero" style="max-width:820px;margin-inline:auto"><h1>Track your order</h1><p>Enter the order number from your confirmation, for example OFM-10240, and the mobile number you ordered with.</p>
  <form id="trackForm" novalidate style="display:flex;gap:10px;margin-top:30px;flex-wrap:wrap"><div class="field" style="flex:1;min-width:200px;margin:0"><label class="sr" for="tid">Order number</label><input id="tid" value="${esc(id||"")}" placeholder="OFM-00000" required></div>
   <div class="field" style="flex:1;min-width:200px;margin:0"><label class="sr" for="tph">Mobile number</label><input id="tph" inputmode="numeric" placeholder="Mobile number" required data-pattern="^[6-9][0-9]{9}$"><span class="err">Enter the 10-digit mobile number.</span></div><button class="btn">Track order</button></form>
  ${missing?`<p style="color:var(--bad);margin-top:16px">We couldn't find order ${esc(id)} with that mobile number. Check both and try again.</p>`:""}</section></div>`;
VIEWS.track.mount=()=>{$("#trackForm").onsubmit=e=>{e.preventDefault();if(!validate(e.target))return;const v=$("#tid").value.trim().toUpperCase(),ph=$("#tph").value.trim();
  if(v){sessionStorage.setItem("orhan.trackPhone",ph);const m=myOrders();if(m[v]&&m[v]!==ph){delete m[v];try{localStorage.setItem(MYORD_KEY,JSON.stringify(m))}catch(err){}}location.hash="#/order/"+v}}};
/* ---------------- legal pages (needed for payment gateway approval) ----------------
   Business details come from config.js (business: {...}) so they can be changed without a rebuild. */
const BIZ=Object.assign({brand:"Orhan Fragrance Moment",legalName:"",type:"Sole proprietorship",address:"",email:"",phone:"",hours:"Monday to Saturday, 10 am to 7 pm",jurisdiction:"Thrissur, Kerala"},CFG.business||{});
const GST_ON=!!CFG.gstin; /* empty gstin = not GST registered: no GST is charged or shown */
const exTax=v=>GST_ON?v/1.18:v;
const telA=n=>`<a class="link" href="tel:${esc(n.replace(/\s/g,""))}">${esc(n)}</a>`;
const bizPhones=()=>[BIZ.phone,...(BIZ.altPhones||[])].filter(Boolean);
const bizContact=()=>[BIZ.email&&`Email: <a class="link" href="mailto:${esc(BIZ.email)}">${esc(BIZ.email)}</a>`,bizPhones().length&&`Call / WhatsApp: ${bizPhones().map(telA).join(", ")}`,BIZ.address&&`Address: ${esc(BIZ.address)}`].filter(Boolean).join("<br>");
const bizOwner=()=>`${esc(BIZ.brand)} is a brand ${BIZ.legalName?`owned and operated by <b>${esc(BIZ.legalName)}</b> (${esc(BIZ.type)})`:"operated as a sole proprietorship"}${BIZ.address?`, ${esc(BIZ.address)}`:""}`;
const LEGAL_UPDATED="5 December 2026";
const LEGAL={
 terms:{title:"Terms and conditions",intro:"These terms apply to every purchase made on this website.",body:()=>`
  <h2>About us</h2><p>${bizOwner()}. In these terms “we”, “us” and “Orhan” mean ${esc(BIZ.legalName||BIZ.brand)}, and “you” means the person using the website or placing an order.</p>
  <h2>Using this website</h2><p>By browsing this website or placing an order you agree to these terms, our <a class="link" href="#/privacy">privacy policy</a>, <a class="link" href="#/shipping">shipping policy</a> and <a class="link" href="#/refunds">refund and cancellation policy</a>. You must be 18 or older, or have a parent's or guardian's consent, to place an order.</p>
  <h2>Products</h2><p>We sell perfumes (eau de parfum and extrait) made in small batches. We describe each product and its notes as accurately as we can. Fragrance is personal and can smell slightly different on different skin, and bottle colours on screen may vary a little from the real product. Our perfumes are for external use only. Do a patch test if you have sensitive skin, and stop using a product if it causes irritation.</p>
  <h2>Prices and payment</h2><p>All prices are in Indian Rupees (₹) and are the final price you pay. ${GST_ON?`Prices include GST (GSTIN ${esc(CFG.gstin)}).`:"We are not registered under GST, so no GST is charged or added to any order."} Shipping within India is free. We may change prices at any time, but the price shown when you place your order is the price you pay.</p>
  <p>You can pay online by UPI, debit or credit card, net banking or wallet through our payment partner <b>Cashfree Payments</b>, or by cash on delivery where available. Online payments are processed on Cashfree's secure pages; we never see or store your card, UPI PIN or bank login details.</p>
  <h2>Orders</h2><p>Your order is confirmed when you receive an order number on screen. For online payment, the order is confirmed only after the payment succeeds. We may cancel an order if a product is out of stock, the price shown was clearly wrong, the address cannot be served, or we suspect fraud. If we cancel an order you have paid for, we refund the full amount as described in our <a class="link" href="#/refunds">refund policy</a>.</p>
  <h2>Delivery, returns and refunds</h2><p>Delivery is covered by our <a class="link" href="#/shipping">shipping policy</a>. Cancellations, replacements and refunds are covered by our <a class="link" href="#/refunds">refund and cancellation policy</a>.</p>
  <h2>Intellectual property</h2><p>The Orhan name, logo, bottle designs, photographs and text on this website belong to us. You may not copy or use them commercially without our written permission.</p>
  <h2>Limitation of liability</h2><p>To the extent the law allows, our liability for any order is limited to the amount you paid for it. We are not responsible for delays or failures caused by events outside our control, such as courier disruptions, natural events or network outages.</p>
  <h2>Governing law</h2><p>These terms are governed by the laws of India. Any dispute is subject to the courts at ${esc(BIZ.jurisdiction)}.</p>
  <h2>Changes</h2><p>We may update these terms. The version on this page at the time of your order applies to that order.</p>`},
 privacy:{title:"Privacy policy",intro:"How we collect, use and protect your personal information.",body:()=>`
  <h2>Who we are</h2><p>${bizOwner()}. This policy explains what we do with the information you give us on this website.</p>
  <h2>What we collect</h2><ul><li><b>Order details:</b> your name, mobile number, email address and delivery address.</li><li><b>Messages:</b> what you write to us through the contact form.</li><li><b>Payment status:</b> for online payments, Cashfree tells us whether a payment succeeded, its reference number and the method used (for example UPI or card). We never receive your card number, CVV, UPI PIN or bank password.</li><li><b>On your device:</b> your shopping bag and recent order numbers are saved in your browser's local storage so they survive a page reload. We do not use advertising or tracking cookies.</li></ul>
  <h2>How we use it</h2><p>Only to process and deliver your order, to send updates about it, to answer your messages, to handle returns and refunds, and to keep the accounts and records the law requires. We do not sell or rent your information, and we do not send marketing messages unless you subscribe.</p>
  <h2>Who we share it with</h2><ul><li><b>Cashfree Payments</b>, to process online payments.</li><li><b>Courier partners</b>, who receive your name, phone number and address to deliver your order.</li><li><b>Our hosting and database providers</b> (Netlify and Supabase), who store the data for us securely.</li><li>Government authorities, only when the law requires it.</li></ul>
  <h2>How we protect it</h2><p>The website uses HTTPS encryption. Order data is stored in a secured database that only our authorised staff can open, using individual logins.</p>
  <h2>How long we keep it</h2><p>We keep order records for as long as the law requires for accounting and tax purposes (generally 8 years), and contact messages for up to 2 years.</p>
  <h2>Your rights</h2><p>You can ask us to show, correct or delete your personal information, except where we must keep it by law. Write to us using the details below.</p>
  <h2>Grievance officer</h2><p>${esc(BIZ.legalName||BIZ.brand)}<br>${bizContact()}<br>We reply within 7 working days.</p>`},
 refunds:{title:"Refund and cancellation policy",intro:"Our perfumes are personal-care products, so we follow these rules for cancellations, replacements and refunds.",body:()=>`
  <h2>Cancelling an order</h2><ul><li><b>Before dispatch:</b> you can cancel any order free of charge. Contact us with your order number and mobile number. If you paid online, we refund the full amount.</li><li><b>After dispatch:</b> the order can no longer be cancelled. For cash on delivery orders, you may refuse the parcel at delivery.</li><li><b>Unpaid online orders:</b> if an online payment is not completed within 30 minutes, the order is cancelled automatically and nothing is charged.</li></ul>
  <h2>Returns</h2><p>For hygiene reasons we cannot accept returns of perfumes that have been opened, sprayed or had their seal removed, or returns because you did not like the scent.</p>
  <h2>Damaged, leaking or wrong items</h2><p>If your parcel arrives damaged, the bottle is leaking or broken, or you received the wrong product, tell us within <b>48 hours of delivery</b> with your order number and photos or an unboxing video. After checking, we will send a <b>free replacement</b>, or a <b>full refund</b> if a replacement is not available. You do not pay for the return shipping.</p>
  <h2>How refunds are paid</h2><ul><li><b>Online payments:</b> refunded to the same UPI, card, bank account or wallet you paid with.</li><li><b>Cash on delivery:</b> refunded by UPI or bank transfer to an account you give us.</li><li>We start an approved refund within <b>2 working days</b>. The money normally reaches your account within <b>5 to 7 working days</b>, depending on your bank.</li><li>If a payment was deducted but your order was not confirmed, the amount is refunded automatically within 5 to 7 working days.</li></ul>
  <h2>Contact for cancellations and refunds</h2><p>${bizContact()}<br>${esc(BIZ.hours)}</p>`},
 shipping:{title:"Shipping and delivery policy",intro:"Free shipping on every order across India.",body:()=>`
  <h2>Where we deliver</h2><p>We deliver to addresses across India through trusted courier partners. We do not ship outside India at present.</p>
  <h2>Shipping charges</h2><p>Shipping is <b>free</b> on all orders. No extra delivery charge is added at checkout.</p>
  <h2>Delivery time</h2><ul><li>Orders are packed and dispatched within <b>1 to 2 working days</b> of confirmation (payment success for online orders).</li><li>Delivery normally takes <b>3 to 7 working days</b> after dispatch, depending on your location. Remote areas may take longer.</li><li>Orders are not dispatched on Sundays and public holidays.</li></ul>
  <h2>Tracking your order</h2><p>You can see the status of your order at any time on the <a class="link" href="#/track">Track order</a> page using your order number and mobile number. Once shipped, we share the courier tracking details by SMS, WhatsApp or email.</p>
  <h2>Delivery problems</h2><p>Please check that your address, PIN code and mobile number are correct when ordering. If a parcel is returned because the address was wrong or nobody was available after repeated attempts, we will contact you to arrange re-delivery. If your parcel arrives damaged, see our <a class="link" href="#/refunds">refund and cancellation policy</a>.</p>
  <h2>Contact</h2><p>${bizContact()}<br>${esc(BIZ.hours)}</p>`}
};
const legalView=k=>()=>{const L=LEGAL[k];return `<div class="page legal"><section class="wrap page-hero" style="max-width:900px;margin-inline:auto"><h1>${L.title}</h1><p>${L.intro}</p><p class="muted-s" style="margin-top:10px">Last updated ${LEGAL_UPDATED}</p></section>
  <section class="wrap legal-body">${L.body()}<nav class="legal-links">${Object.keys(LEGAL).filter(x=>x!==k).map(x=>`<a class="btn ghost sm" href="#/${x}">${LEGAL[x].title}</a>`).join("")}</nav></section></div>`};
VIEWS.terms=legalView("terms");VIEWS.privacy=legalView("privacy");VIEWS.refunds=legalView("refunds");VIEWS.shipping=legalView("shipping");
VIEWS.notfound=()=>`<div class="page"><section class="wrap page-hero"><h1>Page not found</h1><p>This page doesn't exist. Head back to the collection.</p><a class="btn" href="#/shop" style="margin-top:30px">Go to the shop</a></section></div>`;
