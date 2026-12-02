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
VIEWS.home=m=>{const sc=shortCount();const T=[['pos','◉','البيع'],['stock','▤','المخزون'],['short','⚠','النواقص',sc?sc+' صنف ناقص':''],['xfer','⇄','تحويل'],['recv','⬇','استلام بضاعة'],['items','✎','الأصناف'],['count','☑','جرد'],['sup','⌂','حسابات الموردين'],['exp','−','المصروفات'],['profit','↗','الأرباح'],['sret','↩','مرتجع للمورد'],['rep','◔','التقارير']];
  const mg=isMgr();m.innerHTML=head('أهلاً '+esc(D.me.name))+'<div class="tiles">'+T.filter(t=>mg||['pos','stock'].includes(t[0])).filter(t=>isOwner()||!['sup','profit'].includes(t[0])).map(t=>'<div class="tile'+(t[3]?' alert':'')+'" data-v="'+t[0]+'"><span class="ic">'+t[1]+'</span>'+t[2]+(t[3]?'<small>'+t[3]+'</small>':'')+'</div>').join('')+'</div>';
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

// ---------- Items add/edit ----------
VIEWS.items=m=>{m.innerHTML=head('الأصناف','<button class="btn ghost sm" id="exp">تصدير Excel</button> <button class="btn ghost sm" id="imp">استيراد Excel</button> <button class="btn gold sm" id="add">+ صنف جديد</button>')+'<div class="card"><input id="q" placeholder="ابحث بالاسم أو الباركود" value="'+esc(S.iq||'')+'" style="margin-bottom:10px"><div class="tw" id="tb"></div></div>';
  $('#add').onclick=()=>itemModal();$('#exp').onclick=exportItems;$('#imp').onclick=importModal;$('#q').oninput=e=>{S.iq=e.target.value;draw()};draw();
  function draw(){const t=(S.iq||'').toLowerCase();const bp={};D.variants.forEach(v=>(bp[v.productId]=bp[v.productId]||[]).push(v));
    const r=D.products.filter(p=>!t||(p.name+' '+(bp[p.id]||[]).map(v=>v.barcode).join(' ')).toLowerCase().includes(t)).slice(0,200);
    $('#tb').innerHTML='<table><tr><th>الصنف</th><th>السعر</th><th>المقاسات</th><th></th></tr>'+r.map(p=>'<tr><td>'+esc(p.name)+'</td><td class="num">'+fmt(p.price)+'</td><td class="num">'+(bp[p.id]||[]).length+'</td><td><button class="btn sm ghost" data-e="'+p.id+'">تعديل</button></td></tr>').join('')+'</table>';
    $('#tb').querySelectorAll('[data-e]').forEach(b=>b.onclick=()=>itemModal(b.dataset.e))}};
function itemModal(pid){const p=pid?P[pid]:{name:'',category:'',price:'',cost:'',supplier_id:''};let vs=pid?D.variants.filter(v=>v.productId===pid).map(v=>({...v,min_qty:v.minQty})):[{size:'',color:'',barcode:'',min_qty:2}];
  const sup='<select id="isu"><option value="">-</option>'+D.suppliers.map(s=>'<option value="'+s.id+'"'+(s.id===p.supplier_id?' selected':'')+'>'+esc(s.name)+'</option>').join('')+'</select>';
  const vr=()=>vs.map((v,i)=>'<div class="row" style="gap:6px;margin-bottom:6px"><input data-i="'+i+'" data-k="size" placeholder="المقاس" value="'+esc(v.size)+'" style="width:70px"><input data-i="'+i+'" data-k="color" placeholder="اللون" value="'+esc(v.color)+'" style="width:90px"><input data-i="'+i+'" data-k="barcode" placeholder="باركود (تلقائي)" value="'+esc(v.barcode)+'" style="flex:1" inputmode="numeric"><input data-i="'+i+'" data-k="min_qty" type="number" title="الحد الأدنى" value="'+v.min_qty+'" style="width:60px"></div>').join('');
  modal('<h3>'+(pid?'تعديل صنف':'صنف جديد')+'</h3><div class="f"><label>الاسم</label><input id="in" value="'+esc(p.name)+'"></div><div class="row" style="gap:8px;margin-top:8px"><div class="f" style="flex:1"><label>سعر البيع</label><input id="ip" type="number" value="'+(p.price??'')+'"></div>'+(D.me.role==='owner'?'<div class="f" style="flex:1"><label>التكلفة</label><input id="ic" type="number" value="'+(p.cost??'')+'"></div>':'')+'</div><div class="row" style="gap:8px;margin-top:8px"><div class="f" style="flex:1"><label>القسم</label><input id="ig" value="'+esc(p.category||'')+'"></div><div class="f" style="flex:1"><label>المورد</label>'+sup+'</div></div><label style="display:block;margin:10px 0 4px">المقاسات والألوان (المقاس / اللون / الباركود / الحد الأدنى)</label><div id="vr">'+vr()+'</div><button class="btn ghost sm" id="av">+ مقاس</button><div class="row" style="margin-top:12px"><button class="btn gold" id="ok">حفظ</button><button class="btn ghost" id="no">إلغاء</button></div>');
  const bind=()=>{$('#vr').querySelectorAll('input').forEach(i=>i.oninput=()=>{vs[+i.dataset.i][i.dataset.k]=i.value})};bind();
  $('#av').onclick=()=>{vs.push({size:'',color:'',barcode:'',min_qty:2});$('#vr').innerHTML=vr();bind()};$('#no').onclick=closeModal;
  $('#ok').onclick=async()=>{try{await op('saveItem',{id:pid,name:$('#in').value,price:$('#ip').value,cost:$('#ic')?$('#ic').value:p.cost,category:$('#ig').value,supplier_id:$('#isu').value,variants:vs.filter(v=>v.id||v.size||v.color||v.barcode||vs.length===1)});closeModal();render()}catch(e){}}}

// ---------- Stocktake ----------
VIEWS.count=m=>{S.cl=S.cl||myLoc();S.cc=S.cc||{};
  m.innerHTML=head('جرد')+'<div class="card"><div class="row"><div>'+'<label>المكان</label>'+locSel('cl',1)+'</div></div><div id="pk" style="margin:10px 0"></div><div id="tl"></div></div>';
  if($('#cl'))$('#cl').onchange=e=>{S.cl=e.target.value;S.cc={};render()};
  picker('pk',id=>{S.cc[id]=(S.cc[id]||0)+1;draw()},{noStock:1});draw();
  function draw(){const ids=Object.keys(S.cc);$('#tl').innerHTML=(ids.length?ids.map(id=>'<div class="line"><div class="nm">'+esc(vname(id))+'</div><input type="number" data-q="'+id+'" value="'+S.cc[id]+'" style="width:80px"><button class="btn sm red" data-x="'+id+'">✕</button></div>').join(''):'<p class="mute" style="text-align:center">امسح كل قطعة بتعدها (كل مسحة = 1)</p>')+'<label class="row" style="gap:6px;margin:10px 0"><input type="checkbox" id="zo" style="width:auto"> الأصناف اللي ماتعدّتش تتحسب صفر</label><button class="btn gold big" id="go"'+(ids.length?'':' disabled')+'>شوف الفروق</button>';
    $('#tl').querySelectorAll('[data-q]').forEach(i=>i.onchange=()=>S.cc[i.dataset.q]=+i.value);$('#tl').querySelectorAll('[data-x]').forEach(b=>b.onclick=()=>{delete S.cc[b.dataset.x];draw()});
    $('#go').onclick=async()=>{const counts=Object.entries(S.cc).map(([variantId,counted])=>({variantId,counted}));const zo=$('#zo').checked;
      try{const r=await op('stocktake',{location:S.cl,counts,zeroOthers:zo,preview:1},false);
        modal('<h3>فروق الجرد: '+r.diffs.length+' صنف</h3><div class="tw" style="max-height:320px;overflow:auto"><table><tr><th>الصنف</th><th>السيستم</th><th>المعدود</th><th>الفرق</th></tr>'+r.diffs.map(d=>'<tr><td>'+esc(vname(d.variantId))+'</td><td class="num">'+d.system+'</td><td class="num">'+d.counted+'</td><td><span class="tag '+(d.diff<0?'r':'y')+'">'+(d.diff>0?'+':'')+d.diff+'</span></td></tr>').join('')+'</table></div><div class="row" style="margin-top:12px"><button class="btn gold" id="ok"'+(r.diffs.length?'':' disabled')+'>اعتماد الجرد</button><button class="btn ghost" id="no">رجوع</button></div>');
        $('#no').onclick=closeModal;$('#ok').onclick=async()=>{try{await op('stocktake',{location:S.cl,counts,zeroOthers:zo},'تم اعتماد الجرد ✓');S.cc={};closeModal();render()}catch(e){}}}catch(e){}}}};
// ---------- Supplier return ----------
VIEWS.sret=m=>{S.si=S.si||[];S.sl2=S.sl2||myLoc();
  m.innerHTML=head('مرتجع للمورد')+'<div class="card"><div class="row"><div><label>من</label>'+locSel('sl2',1)+'</div><div><label>المورد</label><select id="ss"><option value="">—</option>'+D.suppliers.map(s=>'<option value="'+s.id+'"'+(s.id===S.ss?' selected':'')+'>'+esc(s.name)+'</option>').join('')+'</select></div></div><div id="pk" style="margin:10px 0"></div><div id="tl"></div></div>';
  if($('#sl2'))$('#sl2').onchange=e=>S.sl2=e.target.value;$('#ss').onchange=e=>S.ss=e.target.value;
  picker('pk',id=>{const x=S.si.find(i=>i.id===id);if(x)x.qty++;else S.si.push({id,qty:1});draw()},{});draw();
  function draw(){$('#tl').innerHTML=(S.si.length?S.si.map((x,i)=>'<div class="line"><div class="nm">'+esc(vname(x.id))+'</div><input type="number" data-q="'+i+'" value="'+x.qty+'" style="width:80px"><button class="btn sm red" data-x="'+i+'">✕</button></div>').join(''):'<p class="mute" style="text-align:center">امسح الأصناف اللي راجعة للمورد (ديفو أو غيره)</p>')+'<div class="f" style="margin-top:10px"><label>السبب</label><input id="rs" placeholder="ديفو / مقاس غلط ..."></div><button class="btn gold big" id="go" style="margin-top:10px"'+(S.si.length?'':' disabled')+'>سجّل المرتجع</button>';
    $('#tl').querySelectorAll('[data-q]').forEach(i=>i.onchange=()=>S.si[+i.dataset.q].qty=+i.value);$('#tl').querySelectorAll('[data-x]').forEach(b=>b.onclick=()=>{S.si.splice(+b.dataset.x,1);draw()});
    $('#go').onclick=async()=>{try{await op('supplierReturnBatch',{location:S.sl2,supplier:S.ss,reason:$('#rs').value,items:S.si.map(x=>({variantId:x.id,qty:x.qty}))},'تم تسجيل المرتجع ✓');S.si=[];draw()}catch(e){}}}};

// ---------- Excel (CSV) import / export ----------
const COLS=[['name','الاسم'],['category','القسم'],['price','سعر البيع'],['cost','التكلفة'],['supplier','المورد'],['size','المقاس'],['color','اللون'],['barcode','الباركود'],['min_qty','الحد الأدنى'],['qty','الكمية']];
function csvOut(rows){return '\ufeff'+rows.map(r=>r.map(c=>{c=String(c??'');return /[",\n;]/.test(c)?'"'+c.replace(/"/g,'""')+'"':c}).join(',')).join('\r\n')}
function download(name,text){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'}));a.download=name;document.body.appendChild(a);a.click();a.remove()}
function exportItems(){const l=myLoc(),sn={};D.suppliers.forEach(s=>sn[s.id]=s.name);const rows=[COLS.map(c=>c[1])];
  for(const v of D.variants){const p=P[v.productId];rows.push([p.name,p.category||'',p.price,D.me.role==='owner'?p.cost??'':'',sn[p.supplier_id]||'',v.size,v.color,v.barcode,v.minQty,stock(l,v.id)])}
  download('اصناف-'+new Date().toISOString().slice(0,10)+'.csv',csvOut(rows));toast('تم التصدير ✓')}
function csvParse(t){t=t.replace(/^\ufeff/,'');const d=(t.split('\n')[0].match(/;/g)||[]).length>(t.split('\n')[0].match(/,/g)||[]).length?';':(t.split('\n')[0].includes('\t')?'\t':',');
  const out=[];let row=[],f='',q=false;for(let i=0;i<t.length;i++){const c=t[i];if(q){if(c==='"'){if(t[i+1]==='"'){f+='"';i++}else q=false}else f+=c}else if(c==='"')q=true;else if(c===d){row.push(f);f=''}else if(c==='\n'||c==='\r'){if(c==='\r'&&t[i+1]==='\n')i++;row.push(f);f='';if(row.some(x=>x.trim()!==''))out.push(row);row=[]}else f+=c}
  row.push(f);if(row.some(x=>x.trim()!==''))out.push(row);return out}
function importModal(){modal('<h3>استيراد أصناف من Excel</h3><p class="mute">احفظ الملف كـ CSV (ملف > حفظ باسم > CSV). الأعمدة: '+COLS.map(c=>c[1]).join(' / ')+'. الباركود والكمية اختياريين.</p><div class="f"><label>الكمية تتسجل في</label>'+locSel('il',1)+'</div><input type="file" id="fi" accept=".csv,.txt" style="margin:10px 0"><div id="pv"></div><div class="row" style="margin-top:12px"><button class="btn gold" id="ok" disabled>استيراد</button><button class="btn ghost" id="no">إلغاء</button></div>');
  let rows=[];$('#no').onclick=closeModal;
  $('#fi').onchange=async e=>{const f=e.target.files[0];if(!f)return;const t=await f.text();const g=csvParse(t);const hd=g[0].map(h=>h.trim());const map=hd.map(h=>{const c=COLS.find(c=>c[1]===h||c[0]===h);return c?c[0]:null});
    if(!map.includes('name')||!map.includes('price')){$('#pv').innerHTML='<p style="color:#b4463c">الملف لازم فيه عمود "الاسم" و"سعر البيع"</p>';return}
    rows=g.slice(1).map(r=>{const o={};map.forEach((k,i)=>{if(k)o[k]=(r[i]||'').trim()});return o});
    $('#pv').innerHTML='<p><b>'+rows.length+'</b> سطر جاهز. أول 3:</p><div class="tw"><table>'+rows.slice(0,3).map(r=>'<tr><td>'+esc(r.name)+'</td><td>'+esc(r.size||'')+'</td><td class="num">'+esc(r.price)+'</td></tr>').join('')+'</table></div>';$('#ok').disabled=false};
  $('#ok').onclick=async()=>{try{const r=await op('importItems',{location:$('#il')?$('#il').value:myLoc(),rows},false);closeModal();toast('تم: '+r.newProducts+' صنف جديد، '+r.newVariants+' مقاس جديد، '+r.updated+' اتحدث','');render()}catch(e){}}}

// ---------- Period helper ----------
function period(k){const n=new Date(),d0=new Date(n.getFullYear(),n.getMonth(),n.getDate());
  if(k==='day')return{from:d0.toISOString(),to:new Date(d0.getTime()+864e5).toISOString()};
  if(k==='month')return{from:new Date(n.getFullYear(),n.getMonth(),1).toISOString(),to:new Date(n.getFullYear(),n.getMonth()+1,1).toISOString()};
  return{}}
const PER=[['day','اليوم'],['month','الشهر ده'],['all','كل المدة']];
const perBar=()=>'<div class="row" style="gap:6px;margin:6px 0 10px">'+PER.map(p=>'<button class="btn sm '+((S.per||'month')===p[0]?'gold':'ghost')+'" data-p="'+p[0]+'">'+p[1]+'</button>').join('')+'</div>';
const perBind=()=>document.querySelectorAll('[data-p]').forEach(b=>b.onclick=()=>{S.per=b.dataset.p;render()});
// ---------- Supplier accounts ----------
VIEWS.sup=m=>{m.innerHTML=head('حسابات الموردين','<button class="btn gold sm" id="ns">+ مورد</button>')+'<div class="card"><div class="tw" id="tb">جاري التحميل…</div></div>';
  $('#ns').onclick=()=>{modal('<h3>مورد جديد</h3><div class="f"><label>الاسم</label><input id="sn"></div><div class="f" style="margin-top:8px"><label>النوع</label><select id="sk"><option value="factory">مصنع</option><option value="office">مكتب</option></select></div><div class="row" style="margin-top:12px"><button class="btn gold" id="ok">حفظ</button><button class="btn ghost" id="no">إلغاء</button></div>');$('#no').onclick=closeModal;$('#ok').onclick=async()=>{try{await op('addSupplier',{name:$('#sn').value,kind:$('#sk').value});closeModal();render()}catch(e){}}};
  (async()=>{try{const r=await op('supBal',{},false);const tot=r.reduce((a,x)=>a+x.balance,0);
    $('#tb').innerHTML='<table><tr><th>المورد</th><th>فواتير</th><th>مدفوع</th><th>مرتجع</th><th>المطلوب</th></tr>'+r.map(x=>'<tr data-s="'+x.id+'" style="cursor:pointer"><td>'+esc(x.name)+'</td><td class="num">'+fmt(x.invoices)+'</td><td class="num">'+fmt(x.payments)+'</td><td class="num">'+fmt(x.credits)+'</td><td><span class="tag '+(x.balance>0?'r':'')+'">'+fmt(x.balance)+'</span></td></tr>').join('')+'</table><p style="font-size:18px"><b>إجمالي المطلوب للموردين: '+fmt(tot)+' ج.م</b></p>';
    $('#tb').querySelectorAll('[data-s]').forEach(t=>t.onclick=()=>{S.sup=t.dataset.s;view='ledger';render()})}catch(e){$('#tb').textContent='محتاج اتصال'}})()};
VIEWS.ledger=m=>{const id=S.sup,sp=D.suppliers.find(s=>s.id===id)||{name:''};
  m.innerHTML=head('حساب: '+esc(sp.name),'<button class="btn ghost sm" id="inv">+ فاتورة</button> <button class="btn gold sm" id="pay">+ دفعة</button>')+'<div class="card"><div class="tw" id="tb">جاري التحميل…</div></div>';
  const form=(title,key)=>{modal('<h3>'+title+'</h3><div class="f"><label>المبلغ</label><input id="am" type="number" inputmode="decimal"></div>'+(key==='supplierPay'?'<div class="f" style="margin-top:8px"><label>الطريقة</label><select id="md"><option value="cash">كاش</option><option value="wallet">محفظة</option><option value="bank">تحويل</option></select></div>':'<div class="f" style="margin-top:8px"><label>رقم الفاتورة</label><input id="rf"></div>')+'<div class="f" style="margin-top:8px"><label>ملاحظة</label><input id="nt"></div><div class="row" style="margin-top:12px"><button class="btn gold" id="ok">حفظ</button><button class="btn ghost" id="no">إلغاء</button></div>');$('#no').onclick=closeModal;
    $('#ok').onclick=async()=>{try{await op(key,{supplier:id,amount:$('#am').value,method:$('#md')?$('#md').value:undefined,ref:$('#rf')?$('#rf').value:undefined,note:$('#nt').value});closeModal();render()}catch(e){}}};
  $('#pay').onclick=()=>form('دفعة لـ '+sp.name,'supplierPay');$('#inv').onclick=()=>form('فاتورة من '+sp.name,'supplierInvoice');
  (async()=>{try{const r=await op('ledger',{supplier:id},false);const K={invoice:'فاتورة',payment:'دفعة',credit:'مرتجع'};
    $('#tb').innerHTML=r.length?'<table><tr><th>التاريخ</th><th>النوع</th><th>البيان</th><th>المبلغ</th></tr>'+r.map(t=>'<tr><td>'+dd(t.ts)+'</td><td><span class="tag '+(t.kind==='invoice'?'r':'')+'">'+K[t.kind]+'</span></td><td>'+esc((t.ref||'')+(t.note?' - '+t.note:''))+'</td><td class="num">'+fmt(t.amount)+'</td></tr>').join('')+'</table>':'<p class="mute">مفيش حركات لسه. الاستلام بالتكلفة بيسجل فاتورة تلقائي.</p>'}catch(e){$('#tb').textContent='محتاج اتصال'}})()};
// ---------- Expenses ----------
const EXC=['إيجار','كهرباء ومياه','مرتبات','نقل وشحن','صيانة','تغليف','أخرى'];
VIEWS.exp=m=>{const l=S.el||myLoc();S.el=l;const p=period(S.per||'month');
  m.innerHTML=head('المصروفات','<button class="btn gold sm" id="ne">+ مصروف</button>')+perBar()+'<div class="card"><div class="tw" id="tb">جاري التحميل…</div></div>';perBind();
  $('#ne').onclick=()=>{modal('<h3>مصروف جديد</h3><div class="f"><label>النوع</label><select id="ec">'+EXC.map(c=>'<option>'+c+'</option>').join('')+'</select></div><div class="f" style="margin-top:8px"><label>المبلغ</label><input id="am" type="number" inputmode="decimal"></div>'+(D.allLocations.length>1?'<div class="f" style="margin-top:8px"><label>الفرع</label>'+locSel('el2',1)+'</div>':'')+'<div class="f" style="margin-top:8px"><label>ملاحظة</label><input id="nt"></div><div class="row" style="margin-top:12px"><button class="btn gold" id="ok">حفظ</button><button class="btn ghost" id="no">إلغاء</button></div>');$('#no').onclick=closeModal;
    $('#ok').onclick=async()=>{try{await op('addExpense',{category:$('#ec').value,amount:$('#am').value,note:$('#nt').value,location:$('#el2')?$('#el2').value:myLoc()});closeModal();render()}catch(e){}}};
  (async()=>{try{const r=await op('expenses',p,false);const tot=r.reduce((a,x)=>a+x.amount,0);
    $('#tb').innerHTML=(r.length?'<table><tr><th>التاريخ</th><th>النوع</th><th>الفرع</th><th>ملاحظة</th><th>المبلغ</th></tr>'+r.map(x=>'<tr><td>'+dd(x.ts)+'</td><td>'+esc(x.category)+'</td><td>'+esc(lname(x.location_id))+'</td><td>'+esc(x.note||'')+'</td><td class="num">'+fmt(x.amount)+'</td></tr>').join('')+'</table>':'<p class="mute">مفيش مصروفات في الفترة دي</p>')+'<p style="font-size:18px"><b>الإجمالي: '+fmt(tot)+' ج.م</b></p>'}catch(e){$('#tb').textContent='محتاج اتصال'}})()};
// ---------- Profit ----------
VIEWS.profit=m=>{const p=period(S.per||'month');
  m.innerHTML=head('الأرباح')+perBar()+'<div class="card" id="pf">جاري التحميل…</div>';perBind();
  (async()=>{try{const r=await op('profit',p,false);const row=(k,v,c)=>'<div class="row" style="justify-content:space-between;padding:8px 0;border-bottom:1px solid #eee"><span>'+k+'</span><b class="num"'+(c?' style="color:'+c+'"':'')+'>'+fmt(v)+' ج.م</b></div>';
    $('#pf').innerHTML=row('المبيعات ('+r.invoices+' فاتورة)',r.revenue)+row('تكلفة البضاعة المباعة',-r.cogs)+row('مجمل الربح',r.gross)+row('المصروفات',-r.expenses)+'<div class="row" style="justify-content:space-between;padding:12px 0;font-size:22px"><span>صافي الربح</span><b class="num" style="color:'+(r.net>=0?'#1f6b45':'#b4463c')+'">'+fmt(r.net)+' ج.م</b></div>'+(r.bycat.length?'<h3>المصروفات حسب النوع</h3>'+r.bycat.map(c=>row(esc(c.category),c.amount)).join(''):'')+'<p class="mute">المدفوع للموردين في الفترة: '+fmt(r.supplier_paid)+' ج.م (مش مخصوم من الربح لأنه سداد لفواتير بضاعة)</p>'}catch(e){$('#pf').textContent='محتاج اتصال'}})()};
