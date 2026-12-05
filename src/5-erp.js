
/* ================= ERP ================= */
const authed=()=>!!ME;
const liveInv=()=>DB.invoices.filter(i=>!i.void);
const inRange=(d,from,to)=>{const t=new Date(d).getTime();return t>=from.getTime()&&t<=to.getTime()};
const startOfDay=d=>{const x=new Date(d);x.setHours(0,0,0,0);return x};
const endOfDay=d=>{const x=new Date(d);x.setHours(23,59,59,999);return x};
const addDays=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const sum=(a,f)=>a.reduce((s,x)=>s+f(x),0);
const cogs=inv=>sum(inv.items,x=>x.qty*((prodRec(x.id)||{cost:0}).cost));
const NAV=[["dashboard","Dashboard",'<path d="M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-4H4zM14 4v4h6V4z"/>'],["billing","Sale billing",'<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>'],["orders","Orders",'<path d="M5 8h14l-1 13H6zM9 8V6a3 3 0 0 1 6 0v2"/>'],["products","Products",'<path d="M9 3h6M10 3v4l-5 11a3 3 0 0 0 3 4h8a3 3 0 0 0 3-4l-5-11V3"/>'],["expenses","Expenses",'<path d="M3 7h18v12H3zM3 11h18M7 15h3"/>',1],["reports","Reports",'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',1],["messages","Messages",'<path d="M4 5h16v11H8l-4 4z"/>'],["users","Staff",'<path d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M17 11a3 3 0 1 0 0-6M22 21a6 6 0 0 0-4-5.6"/>',1]];
const ADMIN_ONLY=["expenses","reports","users"];
function erpShell(active,title,sub,acts,body){
  const unread=DB.messages.filter(m=>!m.handled).length;
  return `<div class="erp"><aside class="erp-side" id="erpSide">
    <a class="brand" href="#/erp/dashboard"><span class="mark-drop"></span><span><b>Orhan</b><small>Back office</small></span></a>
    <nav>${NAV.filter(n=>!n[3]||isAdmin()).map(([k,l,ic])=>`<a href="#/erp/${k}" class="${k===active?"active":""}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">${ic}</svg>${l}${k==="messages"&&unread?` <span class="badge New" style="margin-left:auto">${unread}</span>`:""}</a>`).join("")}</nav>
    <div class="foot"><span class="muted-s" style="display:block;margin-bottom:6px">${esc(ME.name)} · ${ME.role==="admin"?"Admin":"Staff"}</span><a href="#/">View store</a><button id="erpReset">Refresh data</button><button id="erpOut">Log out</button></div></aside>
    <section class="erp-main"><button class="erp-burger" id="erpBurger"><svg width="20" height="12"><path d="M0 1h20M0 11h14" stroke="currentColor"/></svg>Menu</button>
    <div class="erp-top"><div><h1>${title}</h1>${sub?`<div class="sub">${sub}</div>`:""}</div><div class="acts">${acts||""}</div></div>${body}</section></div>`;
}
function erpMountCommon(){
  $("#erpOut").onclick=async()=>{await sb.auth.signOut();ME=null;ERP_LOADED=0;location.hash="#/erp"};
  $("#erpReset").onclick=async()=>{await reloadERP();toast("Data refreshed")};
  $("#erpBurger").onclick=()=>$("#erpSide").classList.toggle("open");
}
function modal(html,onMount){closeModal();const m=document.createElement("div");m.className="modal";m.id="modal";m.innerHTML=`<div class="box" role="dialog" aria-modal="true">${html}</div>`;m.onclick=e=>{if(e.target===m)closeModal()};document.body.appendChild(m);onMount&&onMount(m);const f=$("input,select,textarea,button",m);f&&f.focus()}
function closeModal(){const m=$("#modal");m&&m.remove()}
function confirmModal(t,msg,label,ok){modal(`<h2>${esc(t)}</h2><p style="color:var(--taupe-d)">${esc(msg)}</p><div class="acts"><button class="btn ghost" data-x>Cancel</button><button class="btn" data-ok>${esc(label)}</button></div>`,m=>{$("[data-x]",m).onclick=closeModal;$("[data-ok]",m).onclick=()=>{closeModal();ok()}})}

/* ---- charts ---- */
function lineChart(points,{h=240,fmt=money}={}){
  const W=760,H=h,pl=56,pr=12,pt=14,pb=28,max=Math.max(1,...points.map(p=>p.v))*1.1;
  const x=i=>pl+(W-pl-pr)*(points.length<2?0:i/(points.length-1)),y=v=>pt+(H-pt-pb)*(1-v/max);
  const ticks=4,grid=Array.from({length:ticks+1},(_,i)=>max/ticks*i);
  const d=points.map((p,i)=>(i?"L":"M")+x(i).toFixed(1)+" "+y(p.v).toFixed(1)).join("");
  const area=d+`L${x(points.length-1)} ${H-pb}L${x(0)} ${H-pb}Z`;
  const step=Math.ceil(points.length/7);
  const k=uid("lc");
  return `<div class="chart" data-line='${esc(JSON.stringify(points.map(p=>[p.l,p.v])))}' data-k="${k}">
   <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Line chart">
    <defs><linearGradient id="${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#132330" stop-opacity=".14"/><stop offset="1" stop-color="#132330" stop-opacity="0"/></linearGradient></defs>
    ${grid.map(g=>`<line x1="${pl}" x2="${W-pr}" y1="${y(g)}" y2="${y(g)}" stroke="#EAE2D8"/><text x="${pl-8}" y="${y(g)+4}" text-anchor="end" font-size="11" fill="#5F5652">${g>=1000?Math.round(g/1000)+"k":Math.round(g)}</text>`).join("")}
    ${points.map((p,i)=>i%step===0?`<text x="${x(i)}" y="${H-8}" text-anchor="middle" font-size="11" fill="#5F5652">${esc(p.l)}</text>`:"").join("")}
    <path d="${area}" fill="url(#${k})"/><path d="${d}" fill="none" stroke="#132330" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
    <line class="xh" y1="${pt}" y2="${H-pb}" stroke="#807673" stroke-dasharray="3 3" opacity="0"/><circle class="dot" r="5" fill="#132330" stroke="#fff" stroke-width="2" opacity="0"/>
    <rect class="hit" x="${pl}" y="0" width="${W-pl-pr}" height="${H}" fill="transparent"/>
   </svg><div class="tip"></div></div>`;
}
function wireCharts(root,fmt=money){
  $$(".chart[data-line]",root).forEach(c=>{
    const pts=JSON.parse(c.dataset.line),svg=$("svg",c),tip=$(".tip",c),xh=$(".xh",c),dot=$(".dot",c);
    const vb=svg.viewBox.baseVal,pl=56,pr=12,pt=14,pb=28,max=Math.max(1,...pts.map(p=>p[1]))*1.1;
    const X=i=>pl+(vb.width-pl-pr)*(pts.length<2?0:i/(pts.length-1)),Y=v=>pt+(vb.height-pt-pb)*(1-v/max);
    const show=e=>{const r=svg.getBoundingClientRect(),sx=(e.clientX-r.left)*vb.width/r.width;
      const i=Math.max(0,Math.min(pts.length-1,Math.round((sx-pl)/(vb.width-pl-pr)*(pts.length-1))));
      xh.setAttribute("x1",X(i));xh.setAttribute("x2",X(i));xh.setAttribute("opacity",1);dot.setAttribute("cx",X(i));dot.setAttribute("cy",Y(pts[i][1]));dot.setAttribute("opacity",1);
      tip.innerHTML=`<b>${esc(fmt(pts[i][1]))}</b>${esc(pts[i][0])}`;tip.style.left=X(i)*r.width/vb.width+"px";tip.style.top=Y(pts[i][1])*r.height/vb.height+"px";tip.style.opacity=1};
    svg.addEventListener("pointermove",show);svg.addEventListener("pointerleave",()=>{tip.style.opacity=0;xh.setAttribute("opacity",0);dot.setAttribute("opacity",0)});
  });
}
function barList(rows,fmt=money){const max=Math.max(1,...rows.map(r=>r.v));
  return `<div class="bars">${rows.map(r=>`<div class="b" title="${esc(r.l)}: ${esc(fmt(r.v))}"><span>${esc(r.l)}</span><span class="t"><i style="width:${(r.v/max*100).toFixed(1)}%"></i></span><span class="v">${esc(fmt(r.v))}</span></div>`).join("")}</div>`}
function dailySeries(from,to,invs){const out=[];for(let d=startOfDay(from);d<=to;d=addDays(d,1)){const k=dayKey(d);out.push({l:d.toLocaleDateString("en-IN",{day:"numeric",month:"short"}),v:sum(invs.filter(i=>dayKey(i.date)===k),i=>i.total)})}return out}
function stockBadge(r){return r.stock<=0?`<span class="badge out">Out of stock</span>`:r.stock<=r.reorder?`<span class="badge low">Low · ${r.stock}</span>`:`<span class="badge ok">${r.stock} in stock</span>`}

/* ---- login ---- */
VIEWS.erpLogin=()=>`<div class="login"><div class="side"><span class="mark-drop"></span><span class="mark-word"></span><h2>Back office for the house of Orhan</h2></div>
  <form id="loginForm" novalidate><h1>Staff sign in</h1><p class="muted-s">Billing, orders, stock, expenses and reports.</p>
  <div class="field"><label for="lu">Email</label><input id="lu" type="email" autocomplete="username" required></div>
  <div class="field"><label for="lp">Password</label><input id="lp" type="password" autocomplete="current-password" required></div>
  <p class="form-err" id="lerr" role="alert">${sb?"":"The back office is not connected to its database yet (config.js)."}</p><button class="btn block">Sign in</button>
  <p style="margin-top:22px;font-size:14px"><a class="link" href="#/">Back to the store</a></p></form></div>`;
VIEWS.erpLogin.mount=()=>{$("#loginForm").onsubmit=async e=>{e.preventDefault();if(!sb)return;
  const b=$("button",e.target),err=$("#lerr");b.disabled=true;b.textContent="Signing in…";err.textContent="";
  const {error}=await sb.auth.signInWithPassword({email:$("#lu").value.trim(),password:$("#lp").value});
  if(!error)await loadMe();
  if(error||!ME){b.disabled=false;b.textContent="Sign in";err.textContent=error?"Email or password is incorrect. Check both and try again.":"This account doesn't have back-office access. Ask the owner to add you.";$("#lp").value="";$("#lp").focus();return}
  ERP_LOADED=0;if(/^#\/erp\/?$/.test(location.hash)||!location.hash.startsWith("#/erp"))location.hash="#/erp/dashboard";else route()}};
async function reloadERP(){try{await loadERP()}catch(e){toast(niceErr(e),true)}route()}

/* ---- dashboard ---- */
VIEWS.erp_dashboard=()=>{
  const now=today(),inv=liveInv();
  const todayS=sum(inv.filter(i=>dayKey(i.date)===dayKey(now)),i=>i.total);
  const yS=sum(inv.filter(i=>dayKey(i.date)===dayKey(addDays(now,-1))),i=>i.total);
  const m0=new Date(now.getFullYear(),now.getMonth(),1),pm0=new Date(now.getFullYear(),now.getMonth()-1,1),pmSame=addDays(pm0,now.getDate()-1);
  const mtd=sum(inv.filter(i=>inRange(i.date,m0,now)),i=>i.total),pmtd=sum(inv.filter(i=>inRange(i.date,pm0,endOfDay(pmSame))),i=>i.total);
  const pend=DB.orders.filter(o=>o.status==="New"||o.status==="Packed");
  const low=DB.products.filter(p=>p.stock<=p.reorder);
  const exM=sum(DB.expenses.filter(e=>inRange(e.date,m0,now)),e=>e.amount);
  const from=startOfDay(addDays(now,-29)),last30=inv.filter(i=>inRange(i.date,from,now));
  const byP=DB.products.map(p=>({l:p.name,v:sum(last30,i=>sum(i.items.filter(x=>x.id===p.id),x=>x.qty*x.price))})).sort((a,b)=>b.v-a.v);
  const pct=(a,b)=>b?Math.round((a-b)/b*100):0;const dp=pct(todayS,yS),dm=pct(mtd,pmtd);
  const recent=[...DB.orders].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,6);
  return erpShell("dashboard","Dashboard",now.toLocaleDateString("en-IN",{weekday:"long",day:"numeric",month:"long",year:"numeric"}),`<a class="btn" href="#/erp/billing/new">New bill</a>`,`
   <div class="kpis">
    <div class="kpi"><div class="lbl">Sales today</div><div class="val">${money(todayS)}</div><div class="delta ${dp>=0?"up":"down"}">${dp>=0?"▲":"▼"} ${Math.abs(dp)}% vs yesterday</div></div>
    <div class="kpi"><div class="lbl">Sales this month</div><div class="val">${money(mtd)}</div><div class="delta ${dm>=0?"up":"down"}">${dm>=0?"▲":"▼"} ${Math.abs(dm)}% vs same days last month</div></div>
    <div class="kpi"><div class="lbl">Orders to dispatch</div><div class="val">${pend.length}</div><div class="delta">${DB.orders.filter(o=>o.status==="New").length} new · ${DB.orders.filter(o=>o.status==="Packed").length} packed</div></div>
    ${isAdmin()?`<div class="kpi"><div class="lbl">Expenses this month</div><div class="val">${money(exM)}</div><div class="delta">${low.length?`${low.length} product${low.length>1?"s":""} low on stock`:"Stock levels healthy"}</div></div>`
     :`<div class="kpi"><div class="lbl">Unread messages</div><div class="val">${DB.messages.filter(m=>!m.handled).length}</div><div class="delta">${low.length?`${low.length} product${low.length>1?"s":""} low on stock`:"Stock levels healthy"}</div></div>`}
   </div>
   <div class="grid-2"><div class="panel"><h2>Revenue, last 30 days</h2><p class="hint">Counter and online sales combined. Hover to see each day.</p>${lineChart(dailySeries(from,now,last30))}</div>
    <div class="panel"><h2>Sales by edition, last 30 days</h2><p class="hint">Revenue per product.</p>${barList(byP)}
     <h2 style="margin-top:28px">Stock</h2><p class="hint">Reorder level is ${DB.products[0]?.reorder||15} bottles.</p>
     <div class="tbl-wrap"><table class="tbl"><tbody>${DB.products.map(p=>`<tr><td>${esc(p.name)}</td><td class="num">${stockBadge(p)}</td></tr>`).join("")}</tbody></table></div></div></div>
   <div class="panel"><div class="panel-head"><div><h2>Latest online orders</h2><p class="hint" style="margin:0">From the website checkout.</p></div><a class="btn ghost sm" href="#/erp/orders">All orders</a></div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Order</th><th>Date</th><th>Customer</th><th>Items</th><th>Status</th><th class="num">Total</th></tr></thead><tbody>
    ${recent.map(o=>`<tr><td><a class="rowlink" href="#/erp/order/${o.id}">${o.id}</a></td><td>${dtstr(o.date)}</td><td>${esc(o.customer.name)}</td><td>${o.items.map(x=>esc(x.name)+" × "+x.qty).join(", ")}</td><td><span class="badge ${o.status.replace(/ /g,"-")}">${o.status}</span></td><td class="num">${money(o.total)}</td></tr>`).join("")||`<tr><td colspan="6" class="muted-s" style="padding:30px;text-align:center">No online orders yet.</td></tr>`}</tbody></table></div></div>`);
};
VIEWS.erp_dashboard.mount=r=>wireCharts(r);

/* ---- billing ---- */
VIEWS.erp_billing=()=>erpShell("billing","Sale billing","Every counter and online sale, with its invoice.",`<a class="btn" href="#/erp/billing/new">New bill</a>`,`
  <div class="panel"><div class="filters"><input type="search" id="bq" placeholder="Search invoice, customer or phone"><select id="bch"><option value="">All channels</option><option>Counter</option><option>Online</option></select>
   <select id="bpd"><option value="7">Last 7 days</option><option value="30" selected>Last 30 days</option><option value="90">Last 90 days</option><option value="0">All time</option></select></div>
   <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Invoice</th><th>Date</th><th>Channel</th><th>Customer</th><th>Items</th><th>Payment</th><th class="num">Total</th></tr></thead><tbody id="btb"></tbody></table></div>
   <p class="muted-s" id="bsum" style="margin:14px 0 0"></p></div>`);
VIEWS.erp_billing.mount=r=>{
  const draw=()=>{const q=$("#bq").value.toLowerCase(),ch=$("#bch").value,pd=+$("#bpd").value,from=pd?startOfDay(addDays(today(),-pd+1)):new Date(0);
    const rows=DB.invoices.filter(i=>(!ch||i.channel===ch)&&new Date(i.date)>=from&&(!q||(i.no+" "+i.customer.name+" "+i.customer.phone).toLowerCase().includes(q))).sort((a,b)=>b.date.localeCompare(a.date));
    $("#btb").innerHTML=rows.slice(0,200).map(i=>`<tr><td><a class="rowlink" href="#/erp/invoice/${i.no}">${i.no}</a>${i.void?' <span class="badge Cancelled">Void</span>':""}</td><td>${dtstr(i.date)}</td><td>${i.channel}</td><td>${esc(i.customer.name)}</td><td>${sum(i.items,x=>x.qty)}</td><td>${i.payment}</td><td class="num">${money(i.total)}</td></tr>`).join("")||`<tr><td colspan="7" class="muted-s" style="padding:30px;text-align:center">No invoices match. Change the search or date range.</td></tr>`;
    const live=rows.filter(i=>!i.void);$("#bsum").textContent=`${live.length} invoices · ${money(sum(live,i=>i.total))} total${rows.length>200?" · showing latest 200":""}`};
  ["bq","bch","bpd"].forEach(id=>$("#"+id).oninput=draw);draw();
};
let BILL={items:[],customer:{name:"",phone:""},discount:0,payment:"Cash"};
VIEWS.erp_billing_new=()=>erpShell("billing","New bill","Counter sale. Stock updates when you save.",`<a class="btn ghost" href="#/erp/billing">Billing history</a>`,`
  <div class="pos"><div class="panel"><h2>Products</h2><p class="hint">Click a product to add it to the bill.</p><div class="pos-products">${DB.products.filter(p=>p.active).map(p=>`<button class="pos-card" data-pos="${p.id}" ${p.stock>0?"":"disabled"}><div class="im" style="background:linear-gradient(${P(p.id)?.bg[0]||"#eee"},${P(p.id)?.bg[1]||"#ccc"})">${P(p.id)?productArt(P(p.id),0):""}</div><b>${esc(p.name)}</b><small>${money(p.price)} · ${p.stock} left</small></button>`).join("")}</div></div>
   <div class="panel" id="billPanel"></div></div>`);
VIEWS.erp_billing_new.mount=r=>{
  BILL={items:[],customer:{name:"",phone:""},discount:0,payment:"Cash"};
  const draw=()=>{const sub=sum(BILL.items,x=>x.qty*x.price),disc=Math.min(sub,Math.max(0,+BILL.discount||0)),tot=sub-disc;
    $("#billPanel").innerHTML=`<h2>Bill</h2><p class="hint">${GST_ON?"Prices include 18% GST.":"Not GST registered: no GST is charged."}</p>
     <div class="row2"><div class="field"><label for="bn">Customer name</label><input id="bn" value="${esc(BILL.customer.name)}" placeholder="Walk-in customer"></div><div class="field"><label for="bp">Mobile</label><input id="bp" value="${esc(BILL.customer.phone)}" inputmode="numeric"></div></div>
     ${BILL.items.length?`<table class="tbl"><thead><tr><th>Item</th><th>Qty</th><th class="num">Amount</th><th></th></tr></thead><tbody>${BILL.items.map((x,i)=>`<tr><td>${esc(x.name)}<div class="muted-s">${money(x.price)}</div></td><td style="width:110px"><div class="qty sm"><button data-bq="${i}" data-d="-1" aria-label="Decrease">−</button><output>${x.qty}</output><button data-bq="${i}" data-d="1" aria-label="Increase">+</button></div></td><td class="num">${money(x.qty*x.price)}</td><td><button class="remove" data-brm="${i}">Remove</button></td></tr>`).join("")}</tbody></table>`:`<p class="muted-s" style="padding:30px 0;text-align:center;border:1px dashed var(--line);border-radius:8px">No items yet. Add a product from the left.</p>`}
     <div class="row2" style="margin-top:16px"><div class="field"><label for="bd">Discount (₹)</label><input id="bd" type="number" min="0" value="${BILL.discount||""}"></div>
     <div class="field"><label for="bpm">Payment</label><select id="bpm">${["Cash","UPI","Card"].map(m=>`<option ${m===BILL.payment?"selected":""}>${m}</option>`).join("")}</select></div></div>
     <div class="inv-tot" style="max-width:none"><div class="sum-line"><span>Subtotal</span><span>${money(sub)}</span></div><div class="sum-line"><span>Discount</span><span>− ${money(disc)}</span></div>${GST_ON?`<div class="sum-line"><span>GST included</span><span>${money(tot-tot/1.18)}</span></div>`:""}<div class="sum-line total"><span>Total</span><span>${money(tot)}</span></div></div>
     <button class="btn block" id="bsave" style="margin-top:16px" ${BILL.items.length?"":"disabled"}>Save and print bill</button>`;
    $("#bn").oninput=e=>BILL.customer.name=e.target.value;$("#bp").oninput=e=>BILL.customer.phone=e.target.value;
    $("#bd").onchange=e=>{BILL.discount=+e.target.value||0;draw()};$("#bpm").onchange=e=>BILL.payment=e.target.value;
    $$("[data-bq]",r).forEach(b=>b.onclick=()=>{const it=BILL.items[+b.dataset.bq],n=it.qty+ +b.dataset.d,max=prodRec(it.id).stock;if(n>max){toast(`Only ${max} in stock`,true);return}if(n<=0)BILL.items.splice(+b.dataset.bq,1);else it.qty=n;draw()});
    $$("[data-brm]",r).forEach(b=>b.onclick=()=>{BILL.items.splice(+b.dataset.brm,1);draw()});
    const s=$("#bsave");s&&(s.onclick=async()=>{s.disabled=true;s.textContent="Saving…";
      const no=await act(sb.rpc("create_bill",{p_customer:{name:BILL.customer.name.trim(),phone:BILL.customer.phone.trim()},p_items:BILL.items.map(x=>({id:x.id,qty:x.qty})),p_discount:disc,p_payment:BILL.payment}));
      if(!no){s.disabled=false;s.textContent="Save and print bill";await loadERP().catch(()=>{});return}
      await loadERP().catch(()=>{});toast(`Bill ${no} saved`);location.hash="#/erp/invoice/"+no+"?print=1"})};
  $$("[data-pos]",r).forEach(b=>b.onclick=()=>{const p=prodRec(b.dataset.pos),it=BILL.items.find(x=>x.id===p.id);
    if((it?it.qty:0)+1>p.stock){toast(`Only ${p.stock} ${p.name} in stock`,true);return}
    it?it.qty++:BILL.items.push({id:p.id,name:p.name,qty:1,price:p.price});draw()});
  draw();
};
VIEWS.erp_invoice=(no)=>{const i=DB.invoices.find(x=>x.no===no);if(!i)return erpShell("billing","Invoice not found","","",`<p>No invoice ${esc(no)}. <a class="link" href="#/erp/billing">Back to billing</a></p>`);
  const sub=sum(i.items,x=>x.qty*x.price);
  return erpShell("billing","Invoice "+i.no,i.void?"Voided: the linked order was cancelled.":"",`<a class="btn ghost" href="#/erp/billing">Back</a><button class="btn" onclick="print()">Print</button>`,`
  <div class="inv-paper"><div class="inv-head"><div><span class="mark-word"></span><p class="muted-s" style="margin:6px 0 0">${esc(CFG.invoiceLine||BIZ.brand)}${BIZ.phone?`<br>${esc(BIZ.phone)}`:""}${GST_ON?`<br>GSTIN ${esc(CFG.gstin)}`:""}</p></div><div style="text-align:right"><h2 style="font-size:26px">${GST_ON?"Tax invoice":"Invoice"}</h2><p class="muted-s" style="margin:4px 0 0">${i.no}<br>${dtstr(i.date)}</p></div></div>
   <div class="inv-meta"><div><h4>Billed to</h4>${esc(i.customer.name)}<br>${esc(i.customer.phone||"")}</div><div><h4>Details</h4>${i.channel} sale · ${i.payment}${i.orderId?`<br>Order <a class="rowlink" href="#/erp/order/${i.orderId}">${i.orderId}</a>`:""}</div></div>
   <table class="tbl"><thead><tr><th>Item</th><th class="num">Qty</th><th class="num">Rate</th><th class="num">Amount</th></tr></thead><tbody>${i.items.map(x=>`<tr><td>${esc(x.name)} parfum, 50 ml</td><td class="num">${x.qty}</td><td class="num">${money(x.price)}</td><td class="num">${money(x.qty*x.price)}</td></tr>`).join("")}</tbody></table>
   <div class="inv-tot"><div class="sum-line"><span>Subtotal</span><span>${money(sub)}</span></div>${i.discount?`<div class="sum-line"><span>Discount</span><span>− ${money(i.discount)}</span></div>`:""}
   ${GST_ON?`<div class="sum-line"><span>Taxable value</span><span>${money(i.total/1.18)}</span></div><div class="sum-line"><span>CGST 9%</span><span>${money(i.total/1.18*.09)}</span></div><div class="sum-line"><span>SGST 9%</span><span>${money(i.total/1.18*.09)}</span></div>`:""}
   <div class="sum-line total"><span>Total</span><span>${money(i.total)}</span></div></div>
   <p class="muted-s" style="margin-top:30px">Thank you for choosing Orhan. Scents that stay, memories that last.</p></div>`)};
VIEWS.erp_invoice.mount=()=>{if(location.hash.includes("print=1"))setTimeout(()=>print(),400)};

/* ---- orders ---- */
VIEWS.erp_orders=()=>erpShell("orders","Order management","Online orders from the website. Move each order through packing, shipping and delivery.","",`
  <div class="panel"><div class="filters"><input type="search" id="oq" placeholder="Search order, customer, phone or city">
   <div class="seg" role="group" aria-label="Status">${["All","Pending payment","New","Packed","Shipped","Delivered","Cancelled"].map((s,i)=>`<button data-os="${s}" aria-pressed="${i===0}">${s} <span class="muted-s">${s==="All"?DB.orders.length:DB.orders.filter(o=>o.status===s).length}</span></button>`).join("")}</div></div>
   <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Order</th><th>Date</th><th>Customer</th><th>City</th><th>Items</th><th>Payment</th><th>Status</th><th class="num">Total</th><th></th></tr></thead><tbody id="otb"></tbody></table></div></div>`);
VIEWS.erp_orders.mount=r=>{let st="All";
  const next=s=>({New:"Packed",Packed:"Shipped",Shipped:"Delivered"})[s];
  const draw=()=>{const q=$("#oq").value.toLowerCase();
    const rows=DB.orders.filter(o=>(st==="All"||o.status===st)&&(!q||(o.id+" "+o.customer.name+" "+o.customer.phone+" "+o.customer.city).toLowerCase().includes(q))).sort((a,b)=>b.date.localeCompare(a.date));
    $("#otb").innerHTML=rows.slice(0,200).map(o=>`<tr><td><a class="rowlink" href="#/erp/order/${o.id}">${o.id}</a></td><td>${dtstr(o.date)}</td><td>${esc(o.customer.name)}<div class="muted-s">${esc(o.customer.phone)}</div></td><td>${esc(o.customer.city)}</td><td>${o.items.map(x=>esc(x.name)+" × "+x.qty).join("<br>")}</td><td>${esc(o.payment)}${payNote(o)}</td><td><span class="badge ${o.status.replace(/ /g,"-")}">${o.status}</span></td><td class="num">${money(o.total)}</td>
      <td>${next(o.status)?`<button class="btn ghost sm" data-adv="${o.id}">Mark ${next(o.status).toLowerCase()}</button>`:""}</td></tr>`).join("")||`<tr><td colspan="9" class="muted-s" style="padding:30px;text-align:center">No orders here.</td></tr>`;
    $$("[data-adv]",r).forEach(b=>b.onclick=async()=>{b.disabled=true;await advance(b.dataset.adv);draw();refreshCounts()})};
  const refreshCounts=()=>$$("[data-os]",r).forEach(b=>{const s=b.dataset.os;$("span",b).textContent=s==="All"?DB.orders.length:DB.orders.filter(o=>o.status===s).length});
  $$("[data-os]",r).forEach(b=>b.onclick=()=>{st=b.dataset.os;$$("[data-os]",r).forEach(x=>x.setAttribute("aria-pressed",x===b));draw()});
  $("#oq").oninput=draw;draw();
};
const payNote=o=>o.payment_status==="pending"?`<div class="muted-s">awaiting payment</div>`:o.payment_status==="paid"?`<div class="muted-s">paid</div>`:o.payment_status==="refund_due"?`<div class="muted-s" style="color:var(--bad)">refund due</div>`:o.payment_status==="failed"?`<div class="muted-s">not paid</div>`:"";
async function advance(id,to){const o=DB.orders.find(x=>x.id===id);if(!o)return;const n=to||({New:"Packed",Packed:"Shipped",Shipped:"Delivered"})[o.status];if(!n)return;
  const ok=await act(sb.rpc("set_order_status",{p_id:id,p_status:n}),`${o.id} marked ${n.toLowerCase()}`);
  await loadERP().catch(()=>{});return ok}
VIEWS.erp_order=(id)=>{const o=DB.orders.find(x=>x.id===id);if(!o)return erpShell("orders","Order not found","","",`<a class="link" href="#/erp/orders">Back to orders</a>`);
  const nx=({New:"Packed",Packed:"Shipped",Shipped:"Delivered"})[o.status];
  return erpShell("orders","Order "+o.id,"Placed "+dtstr(o.date)+" · "+esc(o.payment)+({pending:" · awaiting online payment",paid:" · paid online",refund_due:" · refund due to customer",failed:" · payment not completed",cod:" · cash on delivery"}[o.payment_status]||""),`<a class="btn ghost" href="#/erp/orders">Back</a>${o.status!=="Cancelled"&&o.status!=="Delivered"&&o.status!=="Pending payment"?`<button class="btn ghost" id="ocan">Cancel order</button>`:""}${nx?`<button class="btn" id="oadv">Mark ${nx.toLowerCase()}</button>`:""}`,`
  <div class="grid-2"><div class="panel"><div class="panel-head"><h2>Items</h2><span class="badge ${o.status.replace(/ /g,"-")}">${o.status}</span></div>
   <table class="tbl"><tbody>${o.items.map(x=>`<tr><td>${esc(x.name)}</td><td class="num">${x.qty} × ${money(x.price)}</td><td class="num">${money(x.qty*x.price)}</td></tr>`).join("")}<tr><td><b style="font-weight:500">Total</b></td><td></td><td class="num"><b style="font-weight:500">${money(o.total)}</b></td></tr></tbody></table>
   <p class="muted-s" style="margin-top:14px">${o.invoice?`Invoice <a class="rowlink" href="#/erp/invoice/${o.invoice}">${o.invoice}</a>`:"No invoice yet: it is created when payment is confirmed."}</p></div>
   <div class="panel"><h2>Customer</h2><p style="margin:10px 0 22px">${esc(o.customer.name)}<br>${esc(o.customer.phone)}<br>${esc(o.customer.email||"")}<br>${esc(o.customer.address)}, ${esc(o.customer.city)}, ${esc(o.customer.state||"")} ${esc(o.customer.pin)}</p>
   <h2>Timeline</h2><ul class="timeline" style="margin-top:12px">${o.history.map(h=>`<li><span>${esc(h.status)}${h.note?` · ${esc(h.note)}`:""}<br><small>${dtstr(h.date)}</small></span></li>`).join("")}</ul></div></div>`)};
VIEWS.erp_order.mount=(r,id)=>{const a=$("#oadv");a&&(a.onclick=async()=>{a.disabled=true;await advance(id);route()});const c=$("#ocan");c&&(c.onclick=()=>{const o=DB.orders.find(x=>x.id===id);confirmModal("Cancel this order?",`The stock goes back to inventory and the invoice is voided.${o&&o.payment_status==="paid"?" The customer paid online: refund them from the Cashfree dashboard.":""} This can't be undone.`,"Cancel order",async()=>{await advance(id,"Cancelled");route()})})};

/* ---- products ---- */
let ERP_PCAT="all";
const catSelect=p=>`<select data-f="cat" aria-label="Collection of ${esc(p.name)}" ${isAdmin()?"":"disabled"}>${CATEGORIES[p.cat]?"":`<option value="" selected>Choose</option>`}${Object.entries(CATEGORIES).map(([k,v])=>`<option value="${k}" ${p.cat===k?"selected":""}>${v}</option>`).join("")}</select>`;
VIEWS.erp_products=()=>{const A=isAdmin(),dis=A?"":"disabled";
  return erpShell("products","Products",A?"Prices, stock and collection here update the website straight away.":"Stock levels. Ask an admin to change prices.",A?`<button class="btn" id="padd">Add product</button>`:"",`
  <div class="panel"><div class="chips" role="group" aria-label="Filter by collection" style="margin-bottom:18px"><button class="tab" data-pc="all" aria-selected="${ERP_PCAT==="all"}">All<span class="tab-n">${DB.products.length}</span></button>${Object.entries(CATEGORIES).map(([k,v])=>`<button class="tab" data-pc="${k}" aria-selected="${ERP_PCAT===k}">${v}<span class="tab-n">${DB.products.filter(p=>p.cat===k).length}</span></button>`).join("")}${DB.products.some(p=>!CATEGORIES[p.cat])?`<button class="tab" data-pc="none" aria-selected="${ERP_PCAT==="none"}">No collection<span class="tab-n">${DB.products.filter(p=>!CATEGORIES[p.cat]).length}</span></button>`:""}</div>
  <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Product</th><th>SKU</th><th>Collection</th><th>Family</th><th class="num">Price (₹)</th>${A?`<th class="num">Cost (₹)</th>`:""}<th class="num">Stock</th><th class="num">Reorder at</th><th>Status</th><th>On website</th></tr></thead>
  <tbody>${[...DB.products].sort((a,b)=>(a.sku||"").localeCompare(b.sku||"")).map(p=>`<tr data-pid="${esc(p.id)}" data-cat="${CATEGORIES[p.cat]?p.cat:"none"}"><td>${esc(p.name)}<div class="muted-s">${esc(p.ord||"")}</div></td><td>${esc(p.sku)}</td><td style="width:150px">${catSelect(p)}</td><td>${esc(p.family)}</td>
   <td class="num" style="width:110px"><input type="number" min="0" data-f="price" value="${p.price}" aria-label="Price of ${esc(p.name)}" ${dis}></td>
   ${A?`<td class="num" style="width:110px"><input type="number" min="0" data-f="cost" value="${p.cost}" aria-label="Cost of ${esc(p.name)}"></td>`:""}
   <td class="num" style="width:150px"><div style="display:flex;gap:6px"><input type="number" min="0" data-f="stock" value="${p.stock}" aria-label="Stock of ${esc(p.name)}" ${dis}><button class="btn ghost sm" data-restock="${esc(p.id)}" title="Add bottles to stock">+ Add</button></div></td>
   <td class="num" style="width:100px"><input type="number" min="0" data-f="reorder" value="${p.reorder}" aria-label="Reorder level of ${esc(p.name)}" ${dis}></td>
   <td>${stockBadge(p)}</td><td><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" data-f="active" ${p.active?"checked":""} ${dis} style="width:18px;height:18px;accent-color:var(--ink)">${p.active?"Shown":"Hidden"}</label></td></tr>`).join("")}</tbody></table></div>
  <p class="muted-s" style="margin:14px 0 0">${A?"Changes save as soon as you leave a field. Use + Add when a new batch of bottles arrives.":"Use + Add when a new batch of bottles arrives."}</p></div>`)};
VIEWS.erp_products.mount=r=>{
  const filt=()=>$$("tr[data-pid]",r).forEach(tr=>tr.hidden=!(ERP_PCAT==="all"||tr.dataset.cat===ERP_PCAT));
  $$("[data-pc]",r).forEach(b=>b.onclick=()=>{ERP_PCAT=b.dataset.pc;$$("[data-pc]",r).forEach(x=>x.setAttribute("aria-selected",x===b));filt()});
  if(!$(`[data-pc="${ERP_PCAT}"]`,r))ERP_PCAT="all";filt();
  $$("[data-pid] [data-f]",r).forEach(i=>i.onchange=async()=>{const p=prodRec(i.closest("tr").dataset.pid),f=i.dataset.f;let patch;
    if(f==="active")patch={active:i.checked};else if(f==="cat"){if(!CATEGORIES[i.value])return;patch={cat:i.value}}
    else{const v=Math.max(0,Math.round(+i.value||0));i.value=v;patch={[f]:v}}
    const ok=await act(sb.from("products").update(patch).eq("id",p.id),f==="cat"?`${p.name} moved to ${CATEGORIES[i.value]}`:`${p.name} updated`);
    await reloadERP()});
  $$("[data-restock]",r).forEach(b=>b.onclick=()=>{const p=prodRec(b.dataset.restock);modal(`<h2>Add stock: ${esc(p.name)}</h2><form id="rsf" novalidate>
    <div class="field"><label for="rq">Bottles received</label><input id="rq" type="number" min="1" value="24" required data-pattern="^[1-9][0-9]*$"><span class="err">Enter a number above zero.</span></div>
    <p class="muted-s">Now ${p.stock} in stock.</p><div class="acts"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn">Add to stock</button></div></form>`,m=>{
    $("[data-x]",m).onclick=closeModal;$("#rsf").onsubmit=async e=>{e.preventDefault();if(!validate(e.target))return;const q=+$("#rq").value;
      const v=await act(sb.rpc("restock",{p_id:p.id,p_qty:q}));if(v===null)return;closeModal();toast(`Added ${q} bottles of ${p.name}`);await reloadERP()}})});
  const add=$("#padd");add&&(add.onclick=()=>modal(`<h2>Add product</h2><form id="npf" novalidate>
    <div class="field"><label for="np1">Name</label><input id="np1" required><span class="err">Enter a name.</span></div>
    <div class="field"><label for="np7">Collection</label><select id="np7" required><option value="">Choose a collection</option>${Object.entries(CATEGORIES).map(([k,v])=>`<option value="${k}">${v}</option>`).join("")}</select><span class="err">Choose Private Blend or Inspired.</span></div>
    <div class="row2"><div class="field"><label for="np2">Family</label><select id="np2">${Object.values(FAMILIES).map(f=>`<option>${f}</option>`).join("")}</select></div><div class="field"><label for="np3">Edition label</label><input id="np3" placeholder="Fifth edition"></div></div>
    <div class="row3"><div class="field"><label for="np4">Price (₹)</label><input id="np4" type="number" value="999" required></div><div class="field"><label for="np5">Cost (₹)</label><input id="np5" type="number" value="350"></div><div class="field"><label for="np6">Opening stock</label><input id="np6" type="number" value="24"></div></div>
    <p class="muted-s">New products appear in billing and reports. Showing them on the website also needs photos and copy from the web team.</p>
    <div class="acts"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn">Add product</button></div></form>`,m=>{
    $("[data-x]",m).onclick=closeModal;$("#npf").onsubmit=async e=>{e.preventDefault();if(!validate(e.target))return;
      const name=$("#np1").value.trim(),id=name.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")+"-"+Date.now().toString(36).slice(-3);
      const n=Math.max(100,...DB.products.map(p=>+(String(p.sku||"").split("-")[1])||0))+1;
      const ok=await act(sb.from("products").insert({id,name,ord:$("#np3").value.trim(),cat:$("#np7").value,family:$("#np2").value,price:Math.max(0,+$("#np4").value||0),cost:Math.max(0,+$("#np5").value||0),stock:Math.max(0,+$("#np6").value||0),reorder:15,active:true,sku:"OFM-"+n}),`${name} added`);
      if(ok===null)return;closeModal();await reloadERP()}}));
};

/* ---- expenses ---- */
VIEWS.erp_expenses=()=>{const now=today(),m0=new Date(now.getFullYear(),now.getMonth(),1);
  const mon=DB.expenses.filter(e=>inRange(e.date,m0,now));
  return erpShell("expenses","Expenses","Record what the business spends. Expenses feed into the profit report.",`<button class="btn" id="eadd">Add expense</button>`,`
  <div class="grid-2"><div class="panel"><div class="filters"><input type="search" id="eq" placeholder="Search description"><select id="ec"><option value="">All categories</option>${EXP_CATS.map(c=>`<option>${c}</option>`).join("")}</select></div>
   <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Category</th><th>Description</th><th>Paid by</th><th class="num">Amount</th><th></th></tr></thead><tbody id="etb"></tbody></table></div></div>
   <div class="panel"><h2>This month by category</h2><p class="hint">${money(sum(mon,e=>e.amount))} spent since ${dstr(m0)}.</p>${barList(EXP_CATS.map(c=>({l:c,v:sum(mon.filter(e=>e.category===c),e=>e.amount)})).filter(x=>x.v).sort((a,b)=>b.v-a.v))}</div></div>`)};
VIEWS.erp_expenses.mount=r=>{
  const draw=()=>{const q=$("#eq").value.toLowerCase(),c=$("#ec").value;
    const rows=DB.expenses.filter(e=>(!c||e.category===c)&&(!q||e.description.toLowerCase().includes(q))).sort((a,b)=>b.date.localeCompare(a.date));
    $("#etb").innerHTML=rows.map(e=>`<tr><td>${dstr(e.date)}</td><td>${esc(e.category)}</td><td>${esc(e.description)}</td><td>${esc(e.mode)}</td><td class="num">${money(e.amount)}</td><td><button class="remove" data-edel="${esc(e.id)}">Delete</button></td></tr>`).join("")||`<tr><td colspan="6" class="muted-s" style="padding:30px;text-align:center">No expenses match.</td></tr>`;
    $$("[data-edel]",r).forEach(b=>b.onclick=()=>confirmModal("Delete this expense?","It will be removed from all reports.","Delete expense",async()=>{await act(sb.from("expenses").delete().eq("id",b.dataset.edel),"Expense deleted");await reloadERP()}))};
  $("#eq").oninput=$("#ec").onchange=draw;draw();
  $("#eadd").onclick=()=>modal(`<h2>Add expense</h2><form id="nef" novalidate>
    <div class="row2"><div class="field"><label for="ne1">Date</label><input id="ne1" type="date" value="${dayKey(today())}" required></div><div class="field"><label for="ne2">Category</label><select id="ne2">${EXP_CATS.map(c=>`<option>${c}</option>`).join("")}</select></div></div>
    <div class="field"><label for="ne3">Description</label><input id="ne3" required placeholder="What was this for?"><span class="err">Add a short description.</span></div>
    <div class="row2"><div class="field"><label for="ne4">Amount (₹)</label><input id="ne4" type="number" min="1" required data-pattern="^[1-9][0-9]*$"><span class="err">Enter an amount above zero.</span></div><div class="field"><label for="ne5">Paid by</label><select id="ne5"><option>Bank transfer</option><option>UPI</option><option>Cash</option><option>Card</option></select></div></div>
    <div class="acts"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn">Add expense</button></div></form>`,m=>{
    $("[data-x]",m).onclick=closeModal;$("#nef").onsubmit=async e=>{e.preventDefault();if(!validate(e.target))return;
      const ok=await act(sb.from("expenses").insert({date:new Date($("#ne1").value+"T12:00").toISOString(),category:$("#ne2").value,description:$("#ne3").value.trim(),amount:+$("#ne4").value,mode:$("#ne5").value}),"Expense added");
      if(ok===null)return;closeModal();await reloadERP()}});
};

/* ---- reports ---- */
VIEWS.erp_reports=()=>erpShell("reports","Reports","Sales, profit and expenses for any period.",`<button class="btn ghost" id="rcsv">Export CSV</button><button class="btn" onclick="print()">Print</button>`,`
  <div class="filters no-print"><div class="seg" role="group" aria-label="Period">${[["7","7 days"],["30","30 days"],["90","90 days"],["m","This month"],["pm","Last month"]].map(([k,l],i)=>`<button data-rp="${k}" aria-pressed="${i===1}">${l}</button>`).join("")}</div>
   <label class="muted-s">From <input type="date" id="rf"></label><label class="muted-s">To <input type="date" id="rt"></label></div>
  <div id="rbody"></div>`);
VIEWS.erp_reports.mount=r=>{
  let from,to;
  const setP=k=>{const n=today();to=endOfDay(n);
    if(k==="m")from=new Date(n.getFullYear(),n.getMonth(),1);else if(k==="pm"){from=new Date(n.getFullYear(),n.getMonth()-1,1);to=endOfDay(new Date(n.getFullYear(),n.getMonth(),0))}else from=startOfDay(addDays(n,-(+k)+1));
    $("#rf").value=dayKey(from);$("#rt").value=dayKey(to);draw()};
  const draw=()=>{
    const inv=liveInv().filter(i=>inRange(i.date,from,to)),ex=DB.expenses.filter(e=>inRange(e.date,from,to));
    const rev=sum(inv,i=>i.total),cg=sum(inv,cogs),gst=rev-exTax(rev),exp=sum(ex,e=>e.amount),net=exTax(rev)-cg-exp;
    const prodRows=DB.products.map(p=>{const lines=inv.flatMap(i=>i.items.filter(x=>x.id===p.id));const units=sum(lines,x=>x.qty),rv=sum(lines,x=>x.qty*x.price);return {p,units,rv,margin:exTax(rv)-units*p.cost}}).sort((a,b)=>b.rv-a.rv);
    const ch=["Counter","Online"].map(c=>({l:c,v:sum(inv.filter(i=>i.channel===c),i=>i.total)}));
    const pay=[...new Set(["Cash","UPI","Card","COD",...inv.map(i=>i.payment)])].map(c=>({l:c,v:sum(inv.filter(i=>i.payment===c),i=>i.total)})).filter(x=>x.v);
    const days=Math.round((to-from)/864e5)+1;
    const series=days<=92?dailySeries(from,to,inv):(()=>{const out=[];let d=new Date(from.getFullYear(),from.getMonth(),1);while(d<=to){const e=new Date(d.getFullYear(),d.getMonth()+1,0,23,59);out.push({l:d.toLocaleDateString("en-IN",{month:"short"}),v:sum(inv.filter(i=>inRange(i.date,d,e)),i=>i.total)});d=new Date(d.getFullYear(),d.getMonth()+1,1)}return out})();
    $("#rbody").innerHTML=`
     <div class="kpis"><div class="kpi"><div class="lbl">Revenue${GST_ON?" (incl. GST)":""}</div><div class="val">${money(rev)}</div><div class="delta">${inv.length} invoices · avg ${money(inv.length?rev/inv.length:0)}</div></div>
      ${GST_ON?`<div class="kpi"><div class="lbl">GST collected</div><div class="val">${money(gst)}</div><div class="delta">CGST ${money(gst/2)} · SGST ${money(gst/2)}</div></div>`:`<div class="kpi"><div class="lbl">Cost of goods</div><div class="val">${money(cg)}</div><div class="delta">Not GST registered</div></div>`}
      <div class="kpi"><div class="lbl">Expenses</div><div class="val">${money(exp)}</div><div class="delta">Cost of goods ${money(cg)}</div></div>
      <div class="kpi"><div class="lbl">Net profit</div><div class="val" style="color:${net<0?"var(--bad)":"inherit"}">${money(net)}</div><div class="delta">Revenue${GST_ON?" after GST,":" after"} cost of goods and expenses</div></div></div>
     <div class="panel" style="margin-bottom:16px"><h2>Revenue over the period</h2><p class="hint">${dstr(from)} to ${dstr(to)}</p>${lineChart(series)}</div>
     <div class="grid-2e"><div class="panel"><h2>Sales by channel</h2><p class="hint">Counter billing vs. website orders.</p>${barList(ch)}<h2 style="margin-top:26px">Sales by payment method</h2><p class="hint">Share of revenue.</p>${barList(pay)}</div>
      <div class="panel"><h2>Expenses by category</h2><p class="hint">${ex.length} entries.</p>${barList(EXP_CATS.map(c=>({l:c,v:sum(ex.filter(e=>e.category===c),e=>e.amount)})).filter(x=>x.v).sort((a,b)=>b.v-a.v))||""}</div></div>
     <div class="panel" style="margin-bottom:16px"><h2>Product performance</h2><p class="hint">Margin is revenue${GST_ON?" before GST":""} minus cost of goods.</p><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Product</th><th class="num">Units</th><th class="num">Revenue</th><th class="num">Gross margin</th><th class="num">Stock left</th></tr></thead><tbody>
      ${prodRows.map(x=>`<tr><td>${esc(x.p.name)}</td><td class="num">${x.units}</td><td class="num">${money(x.rv)}</td><td class="num">${money(x.margin)}</td><td class="num">${x.p.stock}</td></tr>`).join("")}</tbody></table></div></div>
     <div class="panel"><h2>Profit and loss</h2><p class="hint">Summary for the selected period.</p><table class="tbl"><tbody>
      <tr><td>Gross sales</td><td class="num">${money(rev)}</td></tr>${GST_ON?`<tr><td>Less GST</td><td class="num">− ${money(gst)}</td></tr><tr><td>Net sales</td><td class="num">${money(rev-gst)}</td></tr>`:""}
      <tr><td>Less cost of goods</td><td class="num">− ${money(cg)}</td></tr><tr><td>Gross profit</td><td class="num">${money(rev-gst-cg)}</td></tr>
      ${EXP_CATS.map(c=>{const v=sum(ex.filter(e=>e.category===c),e=>e.amount);return v?`<tr><td class="muted-s" style="padding-left:24px">${c}</td><td class="num">− ${money(v)}</td></tr>`:""}).join("")}
      <tr><td><b style="font-weight:500">Net profit</b></td><td class="num"><b style="font-weight:500">${money(net)}</b></td></tr></tbody></table></div>`;
    wireCharts($("#rbody"));
    $("#rcsv").onclick=()=>{const rows=[["Invoice","Date","Channel","Customer","Payment","Items","Total"],...inv.map(i=>[i.no,new Date(i.date).toLocaleString("en-IN"),i.channel,i.customer.name,i.payment,i.items.map(x=>x.name+" x"+x.qty).join("; "),i.total])];
      const csv=rows.map(r=>r.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(",")).join("\n");
      const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));a.download=`orhan-sales-${dayKey(from)}-to-${dayKey(to)}.csv`;a.click();URL.revokeObjectURL(a.href)};
  };
  $$("[data-rp]",r).forEach(b=>b.onclick=()=>{$$("[data-rp]",r).forEach(x=>x.setAttribute("aria-pressed",x===b));setP(b.dataset.rp)});
  const custom=()=>{const f=$("#rf").value,t=$("#rt").value;if(!f||!t)return;from=startOfDay(new Date(f+"T00:00"));to=endOfDay(new Date(t+"T00:00"));if(from>to){toast("Start date must be before end date",true);return}$$("[data-rp]",r).forEach(x=>x.setAttribute("aria-pressed","false"));draw()};
  $("#rf").onchange=$("#rt").onchange=custom;
  setP("30");
};

/* ---- messages (contact form) ---- */
VIEWS.erp_messages=()=>erpShell("messages","Messages","Sent from the website contact form. Reply by email, then mark them done.","",`
  <div class="panel"><div class="filters"><div class="seg" role="group" aria-label="Show"><button data-mf="open" aria-pressed="true">To answer</button><button data-mf="all" aria-pressed="false">All</button></div></div>
  <div id="mlist"></div></div>`);
VIEWS.erp_messages.mount=r=>{let f="open";
  const draw=()=>{const rows=DB.messages.filter(m=>f==="all"||!m.handled);
    $("#mlist").innerHTML=rows.map(m=>`<article style="border-top:1px solid var(--line);padding:18px 0;display:grid;gap:6px">
      <div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap"><b style="font-weight:500">${esc(m.name)} · <a class="link" href="mailto:${esc(m.email)}?subject=${encodeURIComponent("Re: "+(m.topic||"your message")+" — Orhan")}">${esc(m.email)}</a></b><span class="muted-s">${esc(m.topic||"")} · ${dtstr(m.date)}</span></div>
      <p style="margin:0;white-space:pre-wrap">${esc(m.message)}</p>
      <div>${m.handled?`<span class="badge Delivered">Done</span> <button class="btn ghost sm" data-mh="${m.id}" data-v="0">Reopen</button>`:`<button class="btn ghost sm" data-mh="${m.id}" data-v="1">Mark done</button>`}</div></article>`).join("")||`<p class="muted-s" style="padding:30px;text-align:center">No messages to answer.</p>`;
    $$("[data-mh]",r).forEach(b=>b.onclick=async()=>{b.disabled=true;await act(sb.from("messages").update({handled:b.dataset.v==="1"}).eq("id",+b.dataset.mh));await reloadERP()})};
  $$("[data-mf]",r).forEach(b=>b.onclick=()=>{f=b.dataset.mf;$$("[data-mf]",r).forEach(x=>x.setAttribute("aria-pressed",x===b));draw()});draw()};

/* ---- staff users (admin) ---- */
VIEWS.erp_users=()=>erpShell("users","Staff","Who can sign in to the back office. Staff can bill, handle orders, add stock and read messages. Admins also see costs, expenses and reports, and manage staff.",`<button class="btn" id="uadd">Add staff</button>`,`
  <div class="panel"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Access</th><th></th></tr></thead><tbody>
  ${DB.staff.map(u=>`<tr><td>${esc(u.name)}${u.user_id===ME.user_id?` <span class="muted-s">(you)</span>`:""}</td><td>${esc(u.email||"")}</td>
   <td style="width:150px"><select data-urole="${u.user_id}" ${u.user_id===ME.user_id?"disabled":""}><option value="staff" ${u.role==="staff"?"selected":""}>Staff</option><option value="admin" ${u.role==="admin"?"selected":""}>Admin</option></select></td>
   <td>${u.active?`<span class="badge ok">Active</span>`:`<span class="badge out">Disabled</span>`}</td>
   <td style="white-space:nowrap"><button class="btn ghost sm" data-upw="${u.user_id}">Set password</button> ${u.user_id===ME.user_id?"":`<button class="btn ghost sm" data-uact="${u.user_id}" data-v="${u.active?0:1}">${u.active?"Disable":"Enable"}</button>`}</td></tr>`).join("")}</tbody></table></div></div>`);
VIEWS.erp_users.mount=r=>{
  const call=async(body,msg)=>{try{await api("/api/staff-admin",body,true);toast(msg);return true}catch(e){toast(e.message,true);return false}};
  $$("[data-urole]",r).forEach(s=>s.onchange=async()=>{await call({action:"update",user_id:s.dataset.urole,role:s.value},"Role updated");await reloadERP()});
  $$("[data-uact]",r).forEach(b=>b.onclick=()=>{const on=b.dataset.v==="1";const go=async()=>{await call({action:"update",user_id:b.dataset.uact,active:on},on?"Access restored":"Access removed");await reloadERP()};
    on?go():confirmModal("Disable this account?","They will be signed out and can't sign in until you enable them again.","Disable",go)});
  $$("[data-upw]",r).forEach(b=>b.onclick=()=>modal(`<h2>Set a new password</h2><form id="pwf" novalidate><div class="field"><label for="pw1">New password</label><input id="pw1" type="text" required data-pattern="^.{8,}$" autocomplete="new-password"><span class="err">Use at least 8 characters.</span></div>
    <p class="muted-s">Share it with them privately. They can sign in with it straight away.</p><div class="acts"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn">Save password</button></div></form>`,m=>{
    $("[data-x]",m).onclick=closeModal;$("#pwf").onsubmit=async e=>{e.preventDefault();if(!validate(e.target))return;if(await call({action:"password",user_id:b.dataset.upw,password:$("#pw1").value},"Password changed"))closeModal()}}));
  $("#uadd").onclick=()=>modal(`<h2>Add staff</h2><form id="nuf" novalidate>
    <div class="field"><label for="nu1">Name</label><input id="nu1" required><span class="err">Enter their name.</span></div>
    <div class="field"><label for="nu2">Email</label><input id="nu2" type="email" required autocomplete="off"><span class="err">Enter a valid email.</span></div>
    <div class="row2"><div class="field"><label for="nu3">Password</label><input id="nu3" type="text" required data-pattern="^.{8,}$" autocomplete="new-password"><span class="err">Use at least 8 characters.</span></div>
    <div class="field"><label for="nu4">Role</label><select id="nu4"><option value="staff">Staff</option><option value="admin">Admin</option></select></div></div>
    <div class="acts"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn">Add staff</button></div></form>`,m=>{
    $("[data-x]",m).onclick=closeModal;$("#nuf").onsubmit=async e=>{e.preventDefault();if(!validate(e.target))return;const b=$("button.btn:not(.ghost)",m);b.disabled=true;
      if(await call({action:"create",name:$("#nu1").value.trim(),email:$("#nu2").value.trim(),password:$("#nu3").value,role:$("#nu4").value},"Staff member added")){closeModal();await reloadERP()}else b.disabled=false}});
};

/* ================= router ================= */
let CLEAN=[];
function route(){
  CLEAN.forEach(f=>{try{f()}catch(e){}});CLEAN=[];closeModal();openBag(false);
  const raw=(location.hash.replace(/^#\/?/,"")||"").split("?")[0];
  const parts=raw.split("/").filter(Boolean).map(decodeURIComponent);
  let html,mount,arg;
  const erp=parts[0]==="erp";
  document.body.classList.toggle("erp-mode",erp);
  $("#siteHead").hidden=$("#siteFoot").hidden=erp;
  if(erp){
    if(!authed()){html=VIEWS.erpLogin();mount=VIEWS.erpLogin.mount}
    else if(!ERP_LOADED||Date.now()-ERP_LOADED>60000){
      html=`<div class="login"><div class="side"><span class="mark-drop"></span><span class="mark-word"></span><h2>Back office for the house of Orhan</h2></div><div style="display:grid;place-items:center"><p class="muted-s">Loading the latest data…</p></div></div>`;
      mount=()=>{const h=location.hash;loadERP().then(()=>{if(location.hash===h)route()}).catch(e=>{toast(niceErr(e),true);if(/session/i.test(niceErr(e))){ME=null;route()}})}}
    else{let sec=parts[1]||"dashboard";arg=parts[2];
      if(ADMIN_ONLY.includes(sec)&&!isAdmin())sec="dashboard";
      const key=sec==="billing"&&parts[2]==="new"?"erp_billing_new":"erp_"+sec;
      const v=VIEWS[key]||VIEWS.erp_dashboard;html=v(arg);mount=(r,a)=>{erpMountCommon();v.mount&&v.mount(r,a)}}
  }else{
    const name=parts[0]||"home";arg=parts[1];
    const SITE=["home","shop","product","story","contact","checkout","order","track","coming-soon","terms","privacy","refunds","shipping"];
    const v=SITE.includes(name)?VIEWS[name]:VIEWS.notfound;
    html=v(arg);mount=v.mount;
  }
  const app=$("#app");app.innerHTML=html;app.classList.remove("entering");void app.offsetWidth;app.classList.add("entering");
  const pending=sessionStorage.getItem("orhan.scrollTo");sessionStorage.removeItem("orhan.scrollTo");
  if(pending&&document.getElementById(pending))setTimeout(()=>document.getElementById(pending).scrollIntoView({behavior:RM?"auto":"smooth"}),60);else scrollTo(0,0);
  mount&&mount(app,arg);headTone();
  const tabOf={product:"shop",checkout:"shop",order:"track"}[parts[0]]||parts[0]||"home";
  $$("[data-tab]").forEach(a=>a.classList.toggle("active",a.dataset.tab===tabOf));
  $$("[data-nav]").forEach(a=>a.classList.toggle("active",a.dataset.nav===(parts[0]||"home")&&!a.dataset.scroll));
  if(!erp)document.title=(parts[0]==="product"&&P(arg)?P(arg).name+" — ":parts[0]?(LEGAL[parts[0]]?LEGAL[parts[0]].title:(parts[0][0].toUpperCase()+parts[0].slice(1)).replace(/-/g," "))+" — ":"")+"Orhan Fragrance Moment";
  else document.title="Orhan ERP";
}
document.addEventListener("click",e=>{const a=e.target.closest("[data-scroll]");if(!a)return;const id=a.dataset.scroll,el=document.getElementById(id);
  if(el){e.preventDefault();el.scrollIntoView({behavior:RM?"auto":"smooth"})}else sessionStorage.setItem("orhan.scrollTo",id)});
addEventListener("hashchange",route);
function headTone(){const h=$("#siteHead");if(h.hidden)return;h.classList.toggle("solid",scrollY>40);
  h.style.pointerEvents="none";const el=document.elementFromPoint(innerWidth/2,(h.offsetHeight||80)+2);h.style.pointerEvents="";
  const night=$("#heroNight");let dark=!!(el&&el.closest(".band-dark,.site-foot,.tone-dark"));
  if(night&&el&&el.closest(".hero"))dark=parseFloat(night.dataset.p||0)<=.4;h.classList.toggle("dark",dark)}
addEventListener("scroll",headTone,{passive:true});
/* ---- start: products first (prices + stock), staff session if any, then show the page ---- */
(async()=>{
  const q=new URLSearchParams(location.search),cfo=q.get("cf_order");
  if(cfo){history.replaceState(null,"",location.pathname+"#/order/"+encodeURIComponent(cfo))}
  await Promise.all([loadStore(),loadMe().catch(()=>null)]);
  renderBag();route();
  if(sb)sb.auth.onAuthStateChange((ev)=>{if(ev==="SIGNED_OUT"&&ME){ME=null;ERP_LOADED=0;if(location.hash.startsWith("#/erp"))route()}});
})();
</script>
</body>
</html>
