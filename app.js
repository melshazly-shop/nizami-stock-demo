'use strict';
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('/sw.js').catch(()=>{});
let D=null,token=localStorage.ntok||'',view='home',S={},ON=true,LOC=null;
const $=s=>document.querySelector(s),esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>(Math.round((+n||0)*100)/100).toLocaleString('en-US');
const dd=s=>new Date(s).toLocaleDateString('ar-EG',{year:'numeric',month:'2-digit',day:'2-digit'});
const tt=s=>new Date(s).toLocaleTimeString('ar-EG',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:true});
function toast(m,e){const t=$('#toast');t.textContent=m;t.className=e?'e':'';t.style.display='block';clearTimeout(toast.t);toast.t=setTimeout(()=>t.style.display='none',2600)}
function modal(h){$('#modal').innerHTML='<div class="mbox">'+h+'</div>';$('#modal').onclick=e=>{if(e.target.id==='modal')closeModal()}}
const closeModal=()=>$('#modal').innerHTML='';
// ---------- storage / offline ----------
const Q={get:()=>{try{return JSON.parse(localStorage.nq||'[]')}catch(e){return[]}},set:q=>localStorage.nq=JSON.stringify(q)};
const cache=()=>{try{localStorage.ncache=JSON.stringify(D)}catch(e){}};
function badg(){const q=Q.get();let b=$('#offb');if(!b){b=document.createElement('div');b.id='offb';b.onclick=()=>trySync();document.body.appendChild(b)}
  if(!ON||q.length){b.className=ON?'':'off';b.textContent=!ON?'🔴 أوفلاين'+(q.length?' — '+q.length+' فاتورة مستنية رفع':''):'🟠 '+q.length+' فاتورة مستنية رفع (اضغط للرفع)';b.style.display='block'}else b.style.display='none'}
async function api(url,body){let r;if(window.__off){ON=false;badg();const e=new Error('مفيش اتصال');e.net=1;throw e}
  try{r=await fetch(url,{method:'POST',headers:{authorization:'Bearer '+token},body:JSON.stringify(body||{})})}catch(x){ON=false;badg();const e=new Error('مفيش اتصال بالسيرفر');e.net=1;throw e}
  const j=await r.json().catch(()=>null);if(r.status>=502&&r.status<=504||!j){ON=false;badg();const e=new Error('مفيش اتصال بالسيرفر');e.net=1;throw e}
  ON=true;badg();if(r.status===401&&url!=='/api/login'){token='';localStorage.ntok='';D=null;render();throw new Error(j.error)}
  if(!r.ok){const e=new Error(j.error||'خطأ');e.need=j.need;e.locked=j.locked;throw e}return j}
async function op(name,data,ok){try{const j=await api('/api/op',{op:name,data});if(j.data){D=j.data;cache()}if(ok!==false&&j.data)toast(ok||'تم الحفظ ✓');return j.result}catch(e){toast(e.message,1);throw e}}
async function trySync(){const q=Q.get();if(!q.length||!token||trySync.b)return;trySync.b=1;try{const j=await api('/api/syncSales',{sales:q});const done=j.results.filter(r=>r.ok).map(r=>r.cuid);Q.set(q.filter(s=>!done.includes(s.cuid)));D=j.data;cache();badg();toast('اتزامنت '+done.length+' فاتورة');render()}catch(e){}finally{trySync.b=0}}
addEventListener('online',()=>{ON=true;badg();trySync()});addEventListener('offline',()=>{ON=false;badg()});setInterval(()=>{if(Q.get().length)trySync()},30000);
// ---------- helpers ----------
let V={},P={};const idx=()=>{V={};P={};D.products.forEach(p=>P[p.id]=p);D.variants.forEach(v=>V[v.id]=v)};
const stock=(l,v)=>D.stock[l+'|'+v]||0,vname=id=>{const v=V[id];return v?P[v.productId].name+' '+v.size+(v.color?' / '+v.color:''):'؟'};
const isMgr=()=>D.me.role!=='cashier',isOwner=()=>D.me.role==='owner';
const myLoc=()=>LOC||D.me.location||D.locations.find(l=>l.type==='branch').id;
const lname=id=>((D.allLocations.length?D.allLocations:D.locations).find(l=>l.id===id)||{}).name||'';
function locSel(id,all){const L=all&&D.allLocations.length?D.allLocations:D.locations;return L.length>1?'<select id="'+id+'">'+L.map(l=>'<option value="'+l.id+'"'+(l.id===myLoc()?' selected':'')+'>'+esc(l.name)+'</option>').join('')+'</select>':''}
function picker(id,onPick,opts={}){const el=$('#'+id);el.innerHTML='<input placeholder="امسح الباركود أو اكتب اسم الصنف" autocomplete="off"><div class="res" style="display:none"></div>';
  const inp=el.querySelector('input'),res=el.querySelector('.res');
  const show=q=>{q=q.trim().toLowerCase();if(!q){res.style.display='none';return[]}const m=D.variants.filter(v=>v.barcode===q||(vname(v.id)).toLowerCase().includes(q)||v.barcode.includes(q)).slice(0,30);
    res.style.display=m.length?'block':'none';res.innerHTML=m.map(v=>'<div data-id="'+v.id+'"><b>'+esc(vname(v.id))+'</b><span class="mute num">'+(opts.noStock?'':'متاح '+stock(opts.loc?opts.loc():myLoc(),v.id))+'</span></div>').join('');return m};
  inp.oninput=()=>show(inp.value);
  inp.onkeydown=e=>{if(e.key==='Enter'){const q=inp.value.trim();const ex=D.variants.find(v=>v.barcode===q);const m=ex?[ex]:show(q);if(ex||m.length===1){onPick((ex||m[0]).id);inp.value='';res.style.display='none'}else if(!m.length)toast('الصنف مش موجود',1)}};
  res.onclick=e=>{const d=e.target.closest('[data-id]');if(d){onPick(d.dataset.id);inp.value='';res.style.display='none';inp.focus()}};setTimeout(()=>inp.focus(),50)}
const head=(t,extra)=>'<div class="row" style="margin-bottom:6px"><h2 class="fix">'+t+'</h2>'+(extra||'')+'</div>';
// ---------- shell ----------
async function boot(){const sv=localStorage.ncache;
  if(token){try{D=await api('/api/data');cache()}catch(e){if(e.locked){S.locked=1}else if(e.net&&sv){try{D=JSON.parse(sv)}catch(x){}}}}
  else if(sv&&false){}
  render();trySync()}
function render(){const a=$('#app');if(!D){login(a);return}idx();
  const short=D.me.role==='cashier'?0:shortCount();
  a.innerHTML='<div class="top">'+(view!=='home'?'<button class="back" id="bk">›</button>':'')+'<span class="brand" id="br">نظامي ستوك</span><span class="sp"></span>'+(D.locations.length>1?'<select id="gl">'+D.locations.map(l=>'<option value="'+l.id+'"'+(l.id===myLoc()?' selected':'')+'>'+esc(l.name)+'</option>').join('')+'</select>':'<span class="u">'+esc(lname(myLoc()))+'</span>')+'<span class="u">'+esc(D.me.name)+'</span><button class="btn sm ghost" id="lo">خروج</button></div><main id="m"></main>';
  $('#br').onclick=()=>{view='home';render()};if($('#bk'))$('#bk').onclick=()=>{view='home';render()};
  if($('#gl'))$('#gl').onchange=e=>{LOC=e.target.value;render()};
  $('#lo').onclick=()=>{token='';localStorage.ntok='';D=null;view='home';render()};
  (VIEWS[view]||VIEWS.home)($('#m'));badg()}
function shortCount(){const l=myLoc();let n=0;for(const v of D.variants)if(stock(l,v.id)<=v.minQty)n++;return n}
function login(a){a.innerHTML='<div class="login"><div class="logo">نظامي ستوك</div><div class="card"><div style="margin-bottom:10px"><input id="lu" placeholder="اسم المستخدم" value="owner"></div><div style="margin-bottom:12px"><input id="lp" type="password" inputmode="numeric" placeholder="الرقم السري"></div><button class="btn big" id="lg">دخول</button><p class="mute" style="font-size:13px">تجريبي: owner / manager / cashier والرقم 1234</p></div></div>';
  if(S.locked)a.insertAdjacentHTML('beforeend','<p style="text-align:center;color:var(--red)">النظام مقفول، محتاج كود تفعيل</p>');
  const go=async()=>{try{const j=await api('/api/login',{username:$('#lu').value.trim(),pin:$('#lp').value});token=j.token;localStorage.ntok=token;await boot()}catch(e){toast(e.message,1)}};$('#lg').onclick=go;$('#lp').onkeydown=e=>{if(e.key==='Enter')go()}}
const VIEWS={};
VIEWS.home=m=>{const sc=shortCount();const T=[['pos','◉','البيع'],['stock','▤','المخزون'],['short','⚠','النواقص',sc?sc+' صنف ناقص':''],['xfer','⇄','تحويل'],['recv','⬇','استلام بضاعة'],['rep','◔','التقارير']];
  const mg=isMgr();m.innerHTML=head('أهلاً '+esc(D.me.name))+'<div class="tiles">'+T.filter(t=>mg||['pos','stock'].includes(t[0])).map(t=>'<div class="tile'+(t[3]?' alert':'')+'" data-v="'+t[0]+'"><span class="ic">'+t[1]+'</span>'+t[2]+(t[3]?'<small>'+t[3]+'</small>':'')+'</div>').join('')+'</div>';
  m.querySelectorAll('[data-v]').forEach(e=>e.onclick=()=>{view=e.dataset.v;render()})};
// ---------- POS ----------
const PAYS=[['cash','كاش'],['wallet','محفظة'],['instapay','إنستا باي']];
VIEWS.pos=m=>{S.cart=S.cart||[];S.ret=S.ret||false;
  m.innerHTML=head(S.ret?'مرتجع / استبدال':'البيع','<label class="fix row" style="gap:6px"><input type="checkbox" id="rt" style="width:auto"'+(S.ret?' checked':'')+'> وضع المرتجع</label>')+'<div class="card"><div id="pk"></div></div><div class="card" id="cart"></div>';
  $('#rt').onchange=e=>{S.ret=e.target.checked;render()};
  picker('pk',id=>{const v=V[id],p=P[v.productId];S.cart.push({id,qty:S.ret?-1:1,price:p.price,defect:false});draw()});draw();
  function draw(){const c=S.cart,sub=c.reduce((a,x)=>a+x.price*x.qty,0);S.disc=Math.min(S.disc||0,Math.max(sub,0));const tot=sub-S.disc,paid=(S.paid==null||S.paid==='')?tot:+S.paid;
    $('#cart').innerHTML=(c.length?c.map((x,i)=>'<div class="line"><div class="nm"><b>'+esc(vname(x.id))+'</b><small class="num">'+V[x.id].barcode+' · '+fmt(x.price)+' ج.م'+(x.qty<0?' · مرتجع'+(x.defect?' (ديفو)':''):'')+'</small></div>'+(x.qty<0?'<label style="font-size:13px"><input type="checkbox" data-df="'+i+'" style="width:auto"'+(x.defect?' checked':'')+'> عيب مصنع</label>':'')+'<span class="q"><button data-m="'+i+'">−</button> <b class="num">'+x.qty+'</b> <button data-p="'+i+'">+</button></span><b class="num" style="width:70px;text-align:left">'+fmt(x.price*x.qty)+'</b><button class="btn sm red" data-x="'+i+'">✕</button></div>').join(''):'<p class="mute" style="text-align:center">امسح الباركود، كل مسحة بتفتح سطر جديد</p>')+
    '<div class="row" style="margin-top:12px"><div><label>خصم</label><input id="ds" type="number" inputmode="decimal" value="'+(S.disc||'')+'"></div><div><label>طريقة الدفع</label><select id="py">'+PAYS.map(p=>'<option value="'+p[0]+'"'+(S.pay===p[0]?' selected':'')+'>'+p[1]+'</option>').join('')+'</select></div><div><label>المدفوع</label><input id="pd" type="number" inputmode="decimal" value="'+(S.paid==null?'':S.paid)+'" placeholder="'+fmt(tot)+'"></div></div>'+
    '<div class="row" style="margin-top:12px"><div class="tot">'+(tot<0?'المسترد: ':'الإجمالي: ')+fmt(Math.abs(tot))+' ج.م</div>'+(paid>tot&&tot>0?'<div class="tot" style="color:var(--gold)">الباقي: '+fmt(paid-tot)+'</div>':'')+'</div><div class="row" style="margin-top:12px"><button class="btn gold big" id="fin"'+(c.length?'':' disabled')+'>تم</button></div>';
    const cb=(s,f)=>$('#cart').querySelectorAll(s).forEach(b=>b.onclick=()=>{f(+b.dataset[Object.keys(b.dataset)[0]]);draw()});
    cb('[data-m]',i=>{S.cart[i].qty+=S.cart[i].qty>0?-1:-1;if(!S.cart[i].qty)S.cart.splice(i,1)});cb('[data-p]',i=>{S.cart[i].qty+=1;if(!S.cart[i].qty)S.cart.splice(i,1)});cb('[data-x]',i=>S.cart.splice(i,1));
    $('#cart').querySelectorAll('[data-df]').forEach(b=>b.onchange=()=>{S.cart[+b.dataset.df].defect=b.checked});
    $('#ds').onchange=e=>{S.disc=+e.target.value||0;draw()};$('#py').onchange=e=>S.pay=e.target.value;$('#pd').onchange=e=>{S.paid=e.target.value;draw()};
    $('#fin').onclick=finish}
  async function finish(){const c=S.cart,sub=c.reduce((a,x)=>a+x.price*x.qty,0),tot=sub-(S.disc||0),loc=myLoc();
    const pay={location:loc,items:c.map(x=>({variantId:x.id,qty:x.qty,price:x.price,defect:x.defect})),discount:S.disc||0,pay:S.pay||'cash',paid:S.paid===''||S.paid==null?undefined:+S.paid,cuid:(localStorage.dev||(localStorage.dev=Math.random().toString(36).slice(2,5).toUpperCase()))+'-'+Date.now().toString(36)+Math.random().toString(36).slice(2,5)};
    try{const r=await op('sale',pay,false);const sale={no:r.no,ts:new Date().toISOString(),loc,user:D.me.name,items:c,total:tot,disc:S.disc||0,paid:pay.paid==null?tot:pay.paid,pay:pay.pay,off:0};S.cart=[];S.disc=0;S.paid='';receipt(sale)}
    catch(e){if(!e.net)return;pay.date=new Date().toISOString();pay.cno=pay.cuid;pay.userName=D.me.name;const q=Q.get();q.push(pay);Q.set(q);
      for(const x of c){const k=loc+'|'+x.id;D.stock[k]=(D.stock[k]||0)-x.qty}cache();badg();
      const sale={no:pay.cuid,ts:pay.date,loc,user:D.me.name,items:c,total:tot,disc:S.disc||0,paid:pay.paid==null?tot:pay.paid,pay:pay.pay,off:1};S.cart=[];S.disc=0;S.paid='';receipt(sale)}}
};
function receipt(s){const rows=s.items.map(i=>'<tr><td><span class="num">'+V[i.id].barcode+'</span><br>'+esc(vname(i.id))+'</td><td class="num">'+i.qty+' × '+fmt(i.price)+'</td><td class="num">'+fmt(i.price*i.qty)+'</td></tr>').join('');
  modal('<div class="rc" id="rcp"><h3>'+esc(D.settings.shop||'')+'</h3><div style="text-align:center">'+esc(lname(s.loc))+'</div><div>فاتورة رقم: <b>'+s.no+'</b></div>'+(s.off?'<div style="border:1px dashed #000;padding:3px;margin:4px 0">فاتورة أوفلاين، هتترفع لما النت يرجع</div>':'')+'<div>الكاشير: <b>'+esc(s.user)+'</b></div><div>التاريخ: <b>'+dd(s.ts)+'</b></div><div>الوقت: <b>'+tt(s.ts)+'</b></div><hr><table>'+rows+'</table><hr>'+(s.disc?'<div class="l"><span>الخصم</span><span>'+fmt(s.disc)+'</span></div>':'')+'<div class="l"><b>الإجمالي</b><b>'+fmt(s.total)+' ج.م</b></div><div class="l"><span>الدفع</span><span>'+(PAYS.find(p=>p[0]===s.pay)||[])[1]+'</span></div><div class="l"><span>المدفوع</span><span>'+fmt(s.paid)+'</span></div><div class="l"><b>الباقي</b><b>'+fmt(Math.max(0,s.paid-s.total))+' ج.م</b></div><hr><div style="text-align:center">'+esc(D.settings.footer||'شكراً لزيارتكم')+'</div></div><div class="row" style="margin-top:12px"><button class="btn" id="pr">طباعة</button><button class="btn ghost" id="nw">فاتورة جديدة</button></div>');
  $('#nw').onclick=()=>{closeModal();render()};$('#pr').onclick=()=>{const w=window.open('','_blank','width=420,height=640');if(!w){toast('اسمح بالنوافذ المنبثقة',1);return}w.document.write('<!doctype html><html dir="rtl"><body style="font-family:Tahoma">'+$('#rcp').outerHTML+'<script>setTimeout(()=>print(),200)<\/script></body></html>');w.document.close()}}
// ---------- stock ----------
VIEWS.stock=m=>{const l=S.sl||myLoc();S.sl=l;const q=(S.q||'').toLowerCase();
  m.innerHTML=head('المخزون',locSel('sel',1))+'<div class="card"><input id="q" placeholder="ابحث بالصنف أو الباركود" value="'+esc(S.q||'')+'" style="margin-bottom:10px"><label class="row" style="gap:6px;margin-bottom:8px"><input type="checkbox" id="lw" style="width:auto"'+(S.low?' checked':'')+'> الناقص فقط</label><div class="tw" id="tb">جاري التحميل…</div></div>';
  if($('#sel'))$('#sel').onchange=e=>{S.sl=e.target.value;render()};$('#lw').onchange=e=>{S.low=e.target.checked;render()};$('#q').oninput=e=>{S.q=e.target.value;const p=e.target.selectionStart;draw();};
  let rows=[];(async()=>{try{rows=await op('inventory',{location:l},false)}catch(e){rows=D.variants.map(v=>({vid:v.id,name:P[v.productId].name,size:v.size,color:v.color,barcode:v.barcode,received:0,ops:0,bal:stock(l,v.id),min_qty:v.minQty,off:1}))}draw()})();
  function draw(){let r=rows.filter(x=>!q&&!S.q||(x.name+' '+x.size+' '+x.color+' '+x.barcode).toLowerCase().includes((S.q||'').toLowerCase())).filter(x=>!S.low||x.bal<=x.min_qty);
    $('#tb').innerHTML='<table><tr><th>الصنف</th><th>المستلم</th><th>العمليات</th><th>الرصيد</th>'+(isMgr()?'<th></th>':'')+'</tr>'+r.slice(0,300).map(x=>'<tr><td>'+esc(x.name)+' <span class="mute">'+esc(x.size)+(x.color?' / '+esc(x.color):'')+'</span></td><td class="num">'+(x.off?'-':x.received)+'</td><td class="num">'+(x.off?'-':x.ops)+'</td><td><span class="tag '+(x.bal<=0?'r':x.bal<=x.min_qty?'y':'')+'">'+x.bal+'</span></td>'+(isMgr()?'<td><button class="btn sm ghost" data-w="'+x.vid+'">هالك</button></td>':'')+'</tr>').join('')+'</table>';
    $('#tb').querySelectorAll('[data-w]').forEach(b=>b.onclick=()=>writeoffModal(b.dataset.w,l))}};
function writeoffModal(vid,l){modal('<h3>هالك: '+esc(vname(vid))+'</h3><p class="mute">الرصيد الحالي: '+stock(l,vid)+'</p><div class="f"><label>الكمية</label><input id="wq" type="number" value="1"></div><div class="f" style="margin-top:8px"><label>السبب</label><select id="wr"><option>تلف</option><option>فقد</option><option>انتهاء صلاحية</option><option>أخرى</option></select></div><div class="row" style="margin-top:12px"><button class="btn red" id="ok">تسجيل الهالك</button><button class="btn ghost" id="no">إلغاء</button></div>');
  $('#no').onclick=closeModal;$('#ok').onclick=async()=>{try{await op('writeoff',{location:l,variantId:vid,qty:$('#wq').value,reason:$('#wr').value});closeModal();render()}catch(e){}}}
// ---------- shortages ----------
VIEWS.short=m=>{const l=S.sh||myLoc();S.sh=l;m.innerHTML=head('النواقص',locSel('sel',1))+'<div class="card tw" id="tb">جاري التحميل…</div>';
  if($('#sel'))$('#sel').onchange=e=>{S.sh=e.target.value;render()};
  (async()=>{let r;try{r=await op('shortages',{location:l},false)}catch(e){$('#tb').textContent='محتاج اتصال بالنت لشاشة النواقص';return}
    if(!r.length){$('#tb').innerHTML='<p style="text-align:center;color:var(--green)">مفيش نواقص في '+esc(lname(l))+' ✓</p>';return}
    $('#tb').innerHTML='<p class="mute" style="margin-top:0">'+r.length+' صنف ناقص في '+esc(lname(l))+'</p><table><tr><th>الصنف</th><th>الرصيد</th><th>الحد الأدنى</th><th>موجود في</th><th></th></tr>'+r.map((x,i)=>{const best=x.others.slice().sort((a,b)=>b.qty-a.qty)[0];return '<tr><td>'+esc(x.name)+' <span class="mute">'+esc(x.size)+(x.color?' / '+esc(x.color):'')+'</span></td><td><span class="tag '+(x.bal<=0?'r':'y')+'">'+x.bal+'</span></td><td class="num">'+x.min_qty+'</td><td>'+(x.others.length?x.others.map(o=>'<span class="chip">'+esc(o.name)+': <b>'+o.qty+'</b></span>').join(''):'<span class="mute">مش موجود في مكان تاني</span>')+'</td><td>'+(best?'<button class="btn sm gold" data-t="'+i+'">حوّل</button>':'')+'</td></tr>'}).join('')+'</table>';
    $('#tb').querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{const x=r[+b.dataset.t],best=x.others.slice().sort((a,c)=>c.qty-a.qty)[0];quickTransfer(x,best,l)})})()};
function quickTransfer(x,best,to){const q=Math.min(best.qty,Math.max(x.need,1));modal('<h3>تحويل '+esc(x.name)+' '+esc(x.size)+'</h3><p>من <b>'+esc(best.name)+'</b> (متاح '+best.qty+') إلى <b>'+esc(lname(to))+'</b></p><div class="f"><label>الكمية</label><input id="tq" type="number" value="'+q+'" max="'+best.qty+'"></div><div class="row" style="margin-top:12px"><button class="btn gold" id="ok">تأكيد التحويل</button><button class="btn ghost" id="no">إلغاء</button></div>');
  $('#no').onclick=closeModal;$('#ok').onclick=async()=>{try{await op('transfer',{from:best.id,to,items:[{variantId:x.vid,qty:+$('#tq').value}]},'تم التحويل ✓');closeModal();render()}catch(e){}}}
// ---------- transfer & receipt ----------
VIEWS.xfer=m=>{S.xi=S.xi||[];const L=D.allLocations;S.xf=S.xf||'w0';S.xt=S.xt||myLoc();
  m.innerHTML=head('تحويل بين الأماكن')+'<div class="card"><div class="row"><div><label>من</label><select id="f">'+L.map(l=>'<option value="'+l.id+'"'+(l.id===S.xf?' selected':'')+'>'+esc(l.name)+'</option>').join('')+'</select></div><div><label>إلى</label><select id="t">'+L.map(l=>'<option value="'+l.id+'"'+(l.id===S.xt?' selected':'')+'>'+esc(l.name)+'</option>').join('')+'</select></div></div><div id="pk" style="margin-top:10px"></div></div><div class="card" id="tl"></div>';
  $('#f').onchange=e=>S.xf=e.target.value;$('#t').onchange=e=>S.xt=e.target.value;
  picker('pk',id=>{const x=S.xi.find(i=>i.id===id);if(x)x.qty++;else S.xi.push({id,qty:1});draw()},{loc:()=>S.xf});draw();
  function draw(){$('#tl').innerHTML=(S.xi.length?S.xi.map((x,i)=>'<div class="line"><div class="nm">'+esc(vname(x.id))+'</div><input type="number" data-q="'+i+'" value="'+x.qty+'" style="width:80px"><button class="btn sm red" data-x="'+i+'">✕</button></div>').join(''):'<p class="mute" style="text-align:center">أضف أصناف للتحويل</p>')+'<div class="row" style="margin-top:12px"><button class="btn gold big" id="go"'+(S.xi.length?'':' disabled')+'>نفّذ التحويل</button></div>';
    $('#tl').querySelectorAll('[data-q]').forEach(i=>i.onchange=()=>S.xi[+i.dataset.q].qty=+i.value);$('#tl').querySelectorAll('[data-x]').forEach(b=>b.onclick=()=>{S.xi.splice(+b.dataset.x,1);draw()});
    $('#go').onclick=async()=>{try{await op('transfer',{from:S.xf,to:S.xt,items:S.xi.map(x=>({variantId:x.id,qty:x.qty}))},'تم التحويل ✓');S.xi=[];draw()}catch(e){}}}};
VIEWS.recv=m=>{S.ri=S.ri||[];S.rl=S.rl||'w0';
  m.innerHTML=head('استلام بضاعة')+'<div class="card"><div class="row"><div><label>الاستلام في</label><select id="l">'+D.allLocations.map(l=>'<option value="'+l.id+'"'+(l.id===S.rl?' selected':'')+'>'+esc(l.name)+'</option>').join('')+'</select></div><div><label>المورد (مصنع / مكتب)</label><select id="s"><option value="">—</option>'+D.suppliers.map(s=>'<option value="'+s.id+'"'+(s.id===S.rs?' selected':'')+'>'+esc(s.name)+'</option>').join('')+'</select></div></div><div id="pk" style="margin-top:10px"></div></div><div class="card" id="tl"></div>';
  $('#l').onchange=e=>S.rl=e.target.value;$('#s').onchange=e=>S.rs=e.target.value;
  picker('pk',id=>{const x=S.ri.find(i=>i.id===id);if(x)x.qty++;else S.ri.push({id,qty:1,cost:(P[V[id].productId].cost||0)});draw()},{noStock:1});draw();
  function draw(){$('#tl').innerHTML=(S.ri.length?S.ri.map((x,i)=>'<div class="line"><div class="nm">'+esc(vname(x.id))+'</div><input type="number" data-q="'+i+'" value="'+x.qty+'" style="width:80px"><button class="btn sm red" data-x="'+i+'">✕</button></div>').join(''):'<p class="mute" style="text-align:center">امسح باركود الأصناف المستلمة</p>')+'<div class="row" style="margin-top:12px"><button class="btn gold big" id="go"'+(S.ri.length?'':' disabled')+'>سجّل الاستلام</button></div>';
    $('#tl').querySelectorAll('[data-q]').forEach(i=>i.onchange=()=>S.ri[+i.dataset.q].qty=+i.value);$('#tl').querySelectorAll('[data-x]').forEach(b=>b.onclick=()=>{S.ri.splice(+b.dataset.x,1);draw()});
    $('#go').onclick=async()=>{try{await op('receive',{location:S.rl,supplier:S.rs||undefined,items:S.ri.map(x=>({variantId:x.id,qty:x.qty,cost:x.cost}))},'تم الاستلام ✓');S.ri=[];draw()}catch(e){}}}};
// ---------- reports ----------
VIEWS.rep=m=>{m.innerHTML=head('التقارير')+'<div class="card"><h3 style="margin-top:0">ديفو (عيوب التصنيع) حسب المورد</h3><div id="df" class="tw">جاري التحميل…</div></div><div class="card"><h3 style="margin-top:0">آخر الفواتير</h3><div class="tw"><table><tr><th>#</th><th>التاريخ</th><th>المكان</th><th>الكاشير</th><th>الإجمالي</th></tr>'+D.recent.map(s=>'<tr><td class="num">'+s.no+'</td><td>'+dd(s.ts)+' '+tt(s.ts)+'</td><td>'+esc(lname(s.loc))+'</td><td>'+esc(s.user)+'</td><td class="num">'+fmt(s.total)+'</td></tr>').join('')+'</table></div></div>';
  (async()=>{try{const r=await op('defects',{},false);$('#df').innerHTML=r.length?'<table><tr><th>المورد</th><th>عدد القطع</th><th>القيمة</th></tr>'+r.map(x=>'<tr><td>'+esc(x.supplier)+'</td><td class="num">'+x.qty+'</td><td class="num">'+fmt(x.value)+'</td></tr>').join('')+'</table>':'<span class="mute">مفيش ديفو مسجل</span>'}catch(e){$('#df').textContent='محتاج اتصال'}})()};
boot();
