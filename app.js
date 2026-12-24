'use strict';
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('/sw.js').catch(()=>{});
let D=null,token=localStorage.ntok||'',view=(localStorage.ntok&&sessionStorage.nzview==='pos')?'pos':'home',S={},ON=true,LOC=null;
const $=s=>document.querySelector(s),esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>(Math.round((+n||0)*100)/100).toLocaleString('en-US');
const dd=s=>{const d=new Date(s);if(isNaN(d))return '';const p=n=>String(n).padStart(2,'0');return p(d.getDate())+'/'+p(d.getMonth()+1)+'/'+d.getFullYear()};
const tt=s=>new Date(s).toLocaleTimeString('ar-EG-u-nu-latn',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:true});
function toast(m,e){const t=$('#toast');t.textContent=m;t.className=e?'e':'';t.style.display='block';clearTimeout(toast.t);toast.t=setTimeout(()=>t.style.display='none',2600)}
function modal(h){$('#modal').innerHTML='<div class="mbox">'+h+'</div>';$('#modal').onclick=e=>{if(e.target.id==='modal')closeModal()}}
const closeModal=()=>$('#modal').innerHTML='';
// ---------- storage / offline ----------
const Q={get:()=>{try{return JSON.parse(localStorage.nq||'[]')}catch(e){return[]}},set:q=>localStorage.nq=JSON.stringify(q)};
const R={get:()=>{try{return JSON.parse(localStorage.nrej||'[]')}catch(e){return[]}},set:q=>localStorage.nrej=JSON.stringify(q)};
const cache=()=>{try{localStorage.ncache=JSON.stringify(D)}catch(e){}};
function badg(){const q=Q.get();let b=$('#offb');if(!b){b=document.createElement('div');b.id='offb';b.onclick=()=>trySync();document.body.appendChild(b)}
  if(!ON||q.length){b.className=ON?'':'off';
    b.textContent=!ON?('🔴 أوفلاين'+(q.length?' — '+q.length+' فاتورة لسه مارفعتش. متقفلش المتصفح ولا تمسح بياناته':''))
      :(trySync.b?('🟠 بيترفع '+q.length+' فاتورة…'):('🟠 '+q.length+' فاتورة لسه مارفعتش — اضغط هنا للرفع. متقفلش المتصفح ولا تمسح بياناته'));
    b.style.display='block'}else b.style.display='none';
  const rj=R.get();let c=$('#rejb');if(!c){c=document.createElement('div');c.id='rejb';c.onclick=showRej;document.body.appendChild(c)}
  if(rj.length&&token){c.textContent='⚠ '+rj.length+' فاتورة مرفوضة — محتاجة مراجعة';c.style.display='block'}else c.style.display='none'}
const rjTot=s=>s.items.reduce((t,x)=>t+x.price*x.qty,0)-(s.discount||0);
function showRej(){if(D&&isMgr()){view='rej';render();return}
  modal('<h3>⚠ فواتير مرفوضة</h3><p class="mute">الفواتير دي متسجلتش في النظام. بلّغ المدير يراجعها.</p>'+R.get().map(s=>'<div class="card" style="margin:8px 0"><b>'+esc(s.cuid)+'</b> · '+fmt(rjTot(s))+' ج.م<br><span style="color:var(--red)">'+esc(s.reason||'')+'</span></div>').join('')+'<div class="row" style="margin-top:12px"><button class="btn ghost" id="no">قفل</button></div>');$('#no').onclick=closeModal}
async function api(url,body){let r;if(window.__off){ON=false;badg();const e=new Error('مفيش اتصال');e.net=1;throw e}
  const ctl=window.AbortController?new AbortController():null,tm=ctl?setTimeout(()=>{try{ctl.abort()}catch(e){}},20000):0;
  try{r=await fetch(url,{method:'POST',headers:{authorization:'Bearer '+token},body:JSON.stringify(body||{}),signal:ctl?ctl.signal:undefined})}catch(x){if(tm)clearTimeout(tm);ON=false;badg();const e=new Error('مفيش اتصال بالسيرفر');e.net=1;throw e}
  if(tm)clearTimeout(tm);
  const j=await r.json().catch(()=>null);if(r.status>=502&&r.status<=504||!j){ON=false;badg();const e=new Error('مفيش اتصال بالسيرفر');e.net=1;throw e}
  ON=true;badg();if(Q.get().length&&url!=='/api/syncSales'&&!trySync.b)setTimeout(()=>{try{trySync()}catch(e){}},0);if(r.status===401&&url!=='/api/login'){token='';localStorage.ntok='';D=null;render();throw new Error(j.error)}
  if(!r.ok){const e=new Error(j.error||'خطأ');e.need=j.need;e.locked=j.locked;throw e}return j}
async function op(name,data,ok){try{const j=await api('/api/op',{op:name,data});if(j.data){D=j.data;cache()}if(ok!==false&&j.data)toast(ok||'تم الحفظ ✓');return j.result}catch(e){toast(e.message,1);throw e}}
async function trySync(){const q=Q.get();if(!q.length||!token||trySync.b)return;trySync.b=1;badg();try{const j=await api('/api/syncSales',{sales:q});const done=j.results.filter(r=>r.ok).map(r=>r.cuid);const bad=j.results.filter(r=>!r.ok);const bc=bad.map(r=>r.cuid);if(bad.length){const rj=R.get();for(const r of bad){const s=q.find(x=>x.cuid===r.cuid);if(s)rj.push({...s,reason:r.error||'السيرفر رفض الفاتورة',rejAt:new Date().toISOString()})}R.set(rj)}Q.set(q.filter(s=>!done.includes(s.cuid)&&!bc.includes(s.cuid)));D=j.data;cache();badg();if(done.length)toast('اتزامنت '+done.length+' فاتورة');if(bad.length)toast('⚠ '+bad.length+' فاتورة اترفضت وطلعت في "فواتير محتاجة مراجعة" — '+(bad[0].error||''),1);render()}catch(e){}finally{trySync.b=0;badg()}}
addEventListener('online',()=>{ON=true;badg();trySync();try{syncPunches(1)}catch(e){}});setInterval(()=>{if(PU.get().length)syncPunches(1)},20000);addEventListener('offline',()=>{ON=false;badg()});setInterval(()=>{if(Q.get().length)trySync()},10000);addEventListener('focus',()=>{if(Q.get().length)trySync()});document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Q.get().length)trySync()});
// ---------- helpers ----------
let V={},P={};const idx=()=>{V={};P={};D.products.forEach(p=>P[p.id]=p);D.variants.forEach(v=>V[v.id]=v)};
const stock=(l,v)=>D.stock[l+'|'+v]||0,vname=id=>{const v=V[id];return v?P[v.productId].name:'؟'};
const normPhone=v=>{let d=String(v||'').replace(/\D/g,'');if(d.length>10&&d.startsWith('20'))d='0'+d.slice(2);return d};
const isMgr=()=>D.me.role!=='cashier',isOwner=()=>D.me.role==='owner';
const CASH_VIEWS=['home','pos','invlog'],canView=v=>isMgr()||CASH_VIEWS.includes(v);
const pagerHtml=r=>{if(!r||!r.count||!r.per||r.count<=r.per)return '';const N=r.page||1,pages=Math.max(1,Math.ceil(r.count/r.per));
  return '<div class="row" style="justify-content:center;gap:10px;margin-top:10px;align-items:center"><button class="btn ghost" data-pg="prev"'+(N<=1?' disabled':'')+'>السابق</button><span class="mute">صفحة '+N+' من '+pages+' · '+r.count+' حركة</span><button class="btn ghost" data-pg="next"'+(N>=pages?' disabled':'')+'>التالي</button></div>'};
const wirePager=(host,r,key)=>{if(!host||!r)return;host.querySelectorAll('[data-pg]').forEach(b=>b.onclick=()=>{S[key]=Math.max(1,(r.page||1)+(b.dataset.pg==='next'?1:-1));render()})};
const myLoc=()=>{if(!LOC){try{const x=localStorage.nzloc;if(x&&D.locations.some(l=>l.id===x))LOC=x}catch(e){}}return LOC||D.me.location||D.locations.find(l=>l.type==='branch').id};const _unused=()=>D.locations.find(l=>l.type==='branch').id;
const lname=id=>((D.allLocations.length?D.allLocations:D.locations).find(l=>l.id===id)||{}).name||'';
function locSel(id,all){const L=all&&D.allLocations.length?D.allLocations:D.locations;return L.length>1?'<select id="'+id+'">'+L.map(l=>'<option value="'+l.id+'"'+(l.id===myLoc()?' selected':'')+'>'+esc(l.name)+'</option>').join('')+'</select>':''}
function picker(id,onPick,opts={}){const el=$('#'+id);el.innerHTML='<input placeholder="امسح الباركود أو اكتب اسم الصنف أو كود القطعة" autocomplete="off"><div class="res" style="display:none"></div>';
  const inp=el.querySelector('input'),res=el.querySelector('.res'),pcode=v=>((P[v.productId]||{}).code||'');
  const show=q=>{q=q.trim().toLowerCase();if(!q){res.style.display='none';return[]}
    const m=D.variants.filter(v=>!(P[v.productId]||{}).archived).filter(v=>v.barcode===q||(vname(v.id)).toLowerCase().includes(q)||v.barcode.includes(q)||pcode(v).toLowerCase().includes(q)).slice(0,30);
    res.style.display=m.length?'block':'none';res.innerHTML=m.map(v=>'<div data-id="'+v.id+'"><b>'+esc(vname(v.id))+'</b><span class="mute num">'+(pcode(v)?esc(pcode(v))+' · ':'')+(opts.noStock?'':'متاح '+stock(opts.loc?opts.loc():myLoc(),v.id))+'</span></div>').join('');return m};
  inp.oninput=()=>{const v=inp.value.trim();if(v){const ex=D.variants.filter(x=>x.barcode===v),longer=D.variants.some(x=>x.barcode!==v&&x.barcode.indexOf(v)===0);if(ex.length===1&&!longer){inp.value='';res.style.display='none';onPick(ex[0].id);return}}show(inp.value)};
  inp.onkeydown=e=>{if(e.key!=='Enter')return;e.preventDefault();const q=inp.value.trim();if(!q)return;
    const byBc=D.variants.find(v=>v.barcode===q);
    const byCode=q?D.variants.filter(v=>pcode(v)&&pcode(v).toLowerCase()===q.toLowerCase()):[];
    const m=show(q);
    const pick=byBc||(byCode.length===1?byCode[0]:null)||(m.length===1?m[0]:null);
    if(pick){onPick(pick.id);inp.value='';res.style.display='none'}
    else if(byCode.length>1)toast('الكود ده متكرر في أكتر من صنف — اختار من القائمة',1);
    else if(!m.length)toast('الصنف مش موجود',1)};
  res.onclick=e=>{const d=e.target.closest('[data-id]');if(d){onPick(d.dataset.id);inp.value='';res.style.display='none';inp.focus()}};setTimeout(()=>inp.focus(),50)}
const head=(t,extra)=>'<div class="row" style="margin-bottom:6px"><h2 class="fix">'+t+'</h2>'+(extra||'')+'</div>';
// ---------- shell ----------
function showUpdate(b){let d=$('#upd');if(!d){d=document.createElement('div');d.id='upd';d.onclick=()=>{try{localStorage.nzbuild='';sessionStorage.nzbust=''}catch(e){};location.reload()};document.body.appendChild(d)}
  d.innerHTML='فيه نسخة جديدة من النظام — اضغط هنا للتحديث';d.style.display='block'}
function verCheck(){try{const b=D&&D.build;if(!b)return false;const seen=localStorage.nzbuild;
  if(seen&&seen!==b){if(sessionStorage.nzbust==='1'){showUpdate(b);return false}sessionStorage.nzbust='1';localStorage.nzbuild=b;location.reload();return true}
  localStorage.nzbuild=b;sessionStorage.removeItem('nzbust');return false}catch(e){return false}}
async function boot(){const sv=localStorage.ncache;
  try{const L=await (await fetch('/api/license')).json();S.lic=L;if(L.state==='locked')S.locked=1}catch(e){}
  if(token&&!S.locked){try{D=await api('/api/data');cache();S.locked=0}catch(e){if(e.locked){S.locked=1;try{S.lic=await (await fetch('/api/license')).json()}catch(x){}}else if(e.net&&sv){try{D=JSON.parse(sv)}catch(x){}}}}
  else if(sv&&false){}
  if(verCheck())return;badg();render();trySync();
  try{if('serviceWorker' in navigator)navigator.serviceWorker.getRegistration().then(r=>{if(r)r.update().catch(()=>{})}).catch(()=>{})}catch(e){}}
function render(){try{sessionStorage.nzview=view}catch(e){}const a=$('#app');if(S.locked){lockScreen(a);return}if(!D){login(a);return}if(!canView(view))view='pos';idx();
  const short=D.me.role==='cashier'?0:shortCount();
  a.innerHTML='<div class="top">'+(view!=='home'?'<button class="back" id="bk">›</button>':'')+'<span class="brand" id="br">نظامي ستوك</span><span class="sp"></span>'+(D.locations.length>1?'<select id="gl">'+D.locations.map(l=>'<option value="'+l.id+'"'+(l.id===myLoc()?' selected':'')+'>'+esc(l.name)+'</option>').join('')+'</select>':'<span class="u">'+esc(lname(myLoc()))+'</span>')+'<span class="u">'+esc(D.me.name)+'</span><button class="btn sm ghost" id="lo">خروج</button></div><main id="m"></main>';
  $('#br').onclick=()=>{view='home';render()};if($('#bk'))$('#bk').onclick=()=>{view='home';render()};
  if($('#gl'))$('#gl').onchange=e=>{LOC=e.target.value;try{localStorage.nzloc=LOC}catch(x){}S.sl=S.sh=S.cl=S.sl2=S.el=S.xt=null;render()};
  $('#lo').onclick=()=>{token='';localStorage.ntok='';D=null;view='home';S={};LOC=null;badg();render()};
  (VIEWS[view]||VIEWS.home)($('#m'));const lb=licBanner();if(lb)a.insertAdjacentHTML('afterbegin',lb);badg()}
function shortCount(){const l=myLoc();let n=0;for(const v of D.variants)if((l+'|'+v.id) in D.stock&&stock(l,v.id)<=v.minQty)n++;return n}
function licBanner(){try{const L=D&&D.lic;if(!L||!D.me||!['owner','manager'].includes(D.me.role))return '';const dn=n=>n===1?'يوم واحد':n===2?'يومين':(n>=3&&n<=10?n+' أيام':n+' يوم');let msg='';if(L.state==='trial'&&L.daysLeft!=null&&L.daysLeft<=2)msg='فاضل '+dn(L.daysLeft)+' في التجربة';else if((L.state==='active'||L.state==='monthly')&&L.daysLeft!=null&&L.daysLeft<=5)msg='الاشتراك فاضل فيه '+dn(L.daysLeft);if(!msg)return '';return '<div id="licbar" style="background:#8a6d1f;color:#fff;padding:10px 12px;text-align:center;font-size:14px;font-weight:700">'+msg+(D.me.role==='owner'?' — من «الإعدادات ← الترخيص»':'')+'</div>'}catch(e){return ''}}
function licBox(prefix,btnText){const L=S.lic||{};return '<div class="f" style="margin-top:8px"><label>رقم التركيب</label><div class="row" style="gap:6px"><input id="iid" value="'+esc(L.installId||'—')+'" readonly style="flex:1"><button class="btn ghost" id="cp">نسخ</button></div></div><div class="f" style="margin-top:10px"><label>كود التفعيل</label><textarea id="licc" rows="3" style="width:100%;font-size:14px;box-sizing:border-box" placeholder="الصق الكود هنا"></textarea></div><button class="btn big gold" id="act" style="margin-top:10px;width:100%">'+(btnText||'تفعيل')+'</button><p id="licm" class="mute" style="font-size:13px;text-align:center"></p>'}
function licWire(){const cp=$('#cp'),act=$('#act');if(cp)cp.onclick=()=>{const v=$('#iid').value;try{navigator.clipboard.writeText(v)}catch(e){toast('اتنسخ')}toast('اتنسخ')};
  if(act)act.onclick=async()=>{const c=($('#licc').value||'').trim();if(!c){toast('اكتب الكود',1);return}act.disabled=true;
    try{const r=await fetch('/api/activate',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({code:c})});const j=await r.json();
      if(!r.ok)throw new Error(j.error||'الكود غلط');S.lic=j;S.locked=0;toast('تم التفعيل');setTimeout(()=>location.reload(),600)}
    catch(e){const m=$('#licm');if(m){m.textContent=e.message;m.style.color='var(--red)'}act.disabled=false}}}
function lockScreen(a){const L=S.lic||{},why=L.reason==='trial_over'?'التجربة خلصت':(L.reason==='expired'?'الاشتراك خلص':(L.reason==='moved'?'النظام ده اتنقل من جهاز تاني':'النظام مقفول'));
  a.innerHTML='<div class="login"><div class="logo">نظامي ستوك</div><div class="card"><h3 style="margin:0 0 8px">'+why+'</h3><p class="mute" style="font-size:14px;margin:0 0 10px">ابعت «رقم التركيب» اللي تحت للمطوّر، وهيوصلك كود تفعيل. الصق الكود واضغط تفعيل.</p>'+licBox('lock','تفعيل')+'</div></div>';licWire()}
function login(a){a.innerHTML='<div class="login"><div class="logo">نظامي ستوك</div><div class="card"><div style="margin-bottom:10px"><input id="lu" placeholder="اسم المستخدم" value="owner"></div><div style="margin-bottom:12px"><input id="lp" type="password" inputmode="numeric" placeholder="الرقم السري"></div><button class="btn big" id="lg">دخول</button><p class="mute" style="font-size:13px">تجريبي: owner / manager / cashier والرقم 1234</p></div></div>';
  if(S.locked)a.insertAdjacentHTML('beforeend','<p style="text-align:center;color:var(--red)">النظام مقفول، محتاج كود تفعيل</p>');
  const go=async()=>{try{const j=await api('/api/login',{username:$('#lu').value.trim(),pin:$('#lp').value});token=j.token;localStorage.ntok=token;await boot()}catch(e){toast(e.message,1)}};$('#lg').onclick=go;$('#lp').onkeydown=e=>{if(e.key==='Enter')go()}}
const VIEWS={};
VIEWS.invlog=m=>{S.il=S.il||{from:'',to:'',loc:'',user:'',pay:'',kind:'',q:'',tf:'',tto:'',amt:'',page:1};
  const mgr=isMgr();
  const f=S.il,locOpts=(D.allLocations||D.locations).map(l=>'<option value="'+l.id+'"'+(f.loc===l.id?' selected':'')+'>'+esc(l.name)+'</option>').join('');
  m.innerHTML=head('سجل الفواتير',mgr?'<button class="btn ghost sm" id="ilx">تصدير Excel</button>':'')
   +'<div class="card"><div class="row" style="gap:8px;flex-wrap:wrap;align-items:flex-end">'
   +'<div class="f" style="min-width:140px"><label>من تاريخ</label><input id="ilf" type="date" value="'+esc(f.from)+'"></div>'
   +'<div class="f" style="min-width:140px"><label>لتاريخ</label><input id="ilt" type="date" value="'+esc(f.to)+'"></div>'
   +'<div class="f" style="min-width:125px"><label>من الساعة</label><input id="iltf" type="time" value="'+esc(f.tf)+'"></div>'
   +'<div class="f" style="min-width:125px"><label>للساعة</label><input id="iltto" type="time" value="'+esc(f.tto)+'"></div>'
   +(mgr?'<div class="f" style="min-width:130px"><label>الفرع</label><select id="ill"><option value="">كل الفروع</option>'+locOpts+'</select></div>':'')
   +(mgr?'<div class="f" style="min-width:130px"><label>الكاشير</label><select id="ilu"><option value="">الكل</option>'+((D.users||[]).map(u=>'<option value="'+u.id+'"'+(f.user===u.id?' selected':'')+'>'+esc(u.name)+'</option>').join('')||'')+'</select></div>':'')
   +'<div class="f" style="min-width:120px"><label>طريقة الدفع</label><select id="ilp"><option value="">الكل</option>'+[['cash','كاش'],['wallet','محفظة'],['instapay','إنستا باي'],['credit','آجل']].map(p=>'<option value="'+p[0]+'"'+(f.pay===p[0]?' selected':'')+'>'+p[1]+'</option>').join('')+'</select></div>'
   +'<div class="f" style="min-width:120px"><label>النوع</label><select id="ilk"><option value="">الكل</option><option value="sale"'+(f.kind==='sale'?' selected':'')+'>فاتورة</option><option value="ret"'+(f.kind==='ret'?' selected':'')+'>مرتجع</option></select></div>'
   +'<div class="f" style="min-width:130px"><label>رقم الفاتورة</label><input id="ilq" value="'+esc(f.q)+'" inputmode="numeric"></div>'
   +'<div class="f" style="min-width:185px"><label>الإجمالي (ج.م)</label><input id="ila" inputmode="decimal" placeholder="250 أو 200-300" value="'+esc(f.amt)+'"></div>'
   +'<button class="btn gold" id="ilgo">عرض</button><button class="btn ghost" id="ilclr">مسح الفلاتر</button></div>'
   +'<p class="mute" style="font-size:12px;margin:8px 0 0">المبلغ: اكتبه بالظبط (مثال 250)، أو من-لحد (مثال 200-300). الوقت بيتقارن بساعة الجهاز.</p></div>'
   +'<div class="card" id="iltb">جاري التحميل…</div>';
  const toMin=v=>{if(!v)return null;const p=String(v).split(':');const h=+p[0],mi=+p[1];if(!isFinite(h)||!isFinite(mi))return null;return h*60+mi};
  const amtParse=v=>{let s=String(v||'').trim();if(!s)return{};
    s=s.replace(/[\u0660-\u0669]/g,d=>String(d.charCodeAt(0)-0x0660)).replace(/\u066B/g,'.').replace(/,/g,'').replace(/\s+/g,'');
    const rg=s.match(/^(-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)$/);
    if(rg){const a=+rg[1],b=+rg[2];return{min:Math.min(a,b),max:Math.max(a,b)}}
    if(!/^-?\d+(?:\.\d+)?$/.test(s))return{bad:1};
    const n=+s;return{min:n-0.005,max:n+0.005}};
  const buildQ=()=>{const am=amtParse(f.amt);if(am.bad)return null;const tfm=toMin(f.tf),tto=toMin(f.tto);
    return{from:f.from?new Date(f.from+'T00:00:00').toISOString():'',to:f.to?new Date(f.to+'T23:59:59').toISOString():'',
      tFrom:tfm==null?'':tfm,tTo:tto==null?'':tto,tz:-new Date().getTimezoneOffset(),
      totMin:am.min==null?'':am.min,totMax:am.max==null?'':am.max,
      loc:f.loc,user:f.user,pay:f.pay,kind:f.kind,q:f.q,page:f.page||1,per:50}};
  let seq=0;
  const draw=async()=>{const my=++seq;try{
    const q=buildQ();
    if(!q){if($('#iltb'))$('#iltb').innerHTML='<p class="mute">صيغة المبلغ مش مفهومة. اكتب رقم زي 250، أو من-لحد زي 200-300.</p>';return}
    if(!$('#iltb'))return;
    $('#iltb').innerHTML='<p class="mute">جاري البحث…</p>';
    const r=await op('invoiceLog',q,false);
    if(my!==seq)return;
    const rows=r.rows||[],pg=r.page||1,per=r.per||50,total=r.total||0,pages=Math.max(1,Math.ceil(total/per));
    S.ilr=rows;
    const bar=total?('<p style="font-size:13px;margin:0 0 8px">عدد الفواتير: <b>'+total+'</b> · إجمالي المبالغ: <b class="num">'+fmt(r.sum)+'</b> ج.م'+(total>per?' <span class="mute">(بتشوف '+((pg-1)*per+1)+'–'+Math.min(total,pg*per)+')</span>':'')+'</p>'):'';
    const pager=total>per?('<div class="row" style="justify-content:center;gap:10px;margin-top:10px;align-items:center"><button class="btn ghost" id="ilprev"'+(pg<=1?' disabled':'')+'>السابق</button><span class="mute">صفحة '+pg+' من '+pages+'</span><button class="btn ghost" id="ilnext"'+(pg>=pages?' disabled':'')+'>التالي</button></div>'):'';
    const tbl=rows.length?'<table><tr><th>رقم</th><th>التاريخ</th><th>الوقت</th><th>الفرع</th><th>الكاشير</th><th>أصناف</th><th>الإجمالي</th><th>الدفع</th><th>الحالة</th></tr>'
      +rows.map(x=>'<tr data-il="'+x.id+'" style="cursor:pointer"><td class="num">'+x.no+'</td><td>'+dd(x.ts)+'</td><td class="num">'+tt(x.ts)+'</td><td>'+esc(x.locName||'')+'</td><td>'+esc(x.user||'')+'</td><td class="num">'+x.items+'</td><td class="num">'+fmt(x.total)+'</td><td>'+(({cash:'كاش',wallet:'محفظة',instapay:'إنستا باي',credit:'آجل'})[x.pay]||x.pay||'')+'</td><td>'+({return:'<span class="tag r">مرتجعة</span>',offline:'<span class="tag y">أوفلاين اترفعت</span>'}[x.status]||'<span class="tag">عادية</span>')+'</td></tr>').join('')+'</table>'
      :'<p class="mute">مفيش فواتير بالمواصفات دي.</p>';
    $('#iltb').innerHTML=bar+'<div class="tw">'+tbl+'</div>'+pager;
    $('#iltb').querySelectorAll('[data-il]').forEach(tr=>tr.onclick=()=>invDetail(tr.dataset.il));
    if($('#ilprev'))$('#ilprev').onclick=()=>{f.page=Math.max(1,pg-1);draw()};
    if($('#ilnext'))$('#ilnext').onclick=()=>{f.page=pg+1;draw()};
  }catch(e){if(my!==seq)return;if($('#iltb'))$('#iltb').textContent=e.message||'محتاج اتصال'}};
  const wire=()=>{f.from=$('#ilf').value;f.to=$('#ilt').value;f.tf=$('#iltf').value;f.tto=$('#iltto').value;f.loc=$('#ill')?$('#ill').value:(D.me.location||'');f.user=$('#ilu')?$('#ilu').value:'';f.pay=$('#ilp').value;f.kind=$('#ilk').value;f.q=$('#ilq').value;f.amt=$('#ila').value;f.page=1;draw()};
  ['#ilf','#ilt','#iltf','#iltto','#ill','#ilu','#ilp','#ilk'].filter(s2=>$(s2)).forEach(s2=>$(s2).onchange=wire);
  ['#ilq','#ila'].forEach(s2=>$(s2).onkeydown=e=>{if(e.key==='Enter')wire()});
  $('#ilgo').onclick=wire;
  $('#ilclr').onclick=()=>{S.il={from:'',to:'',loc:'',user:'',pay:'',kind:'',q:'',tf:'',tto:'',amt:'',page:1};render()};
  if($('#ilx'))$('#ilx').onclick=async()=>{try{
    const q=buildQ();if(!q){toast('صيغة المبلغ مش مفهومة',1);return}
    const all=await op('invoiceLog',Object.assign({},q,{page:1,per:5000}),false);
    const r=all.rows||[];if(!r.length){toast('مفيش حاجة تتصدر',1);return}
    const rows=[['رقم','التاريخ','الوقت','الفرع','الكاشير','أصناف','الإجمالي','الدفع','الحالة'],...r.map(x=>[x.no,dd(x.ts),tt(x.ts),x.locName||'',x.user||'',x.items,x.total,x.pay,({return:'مرتجعة',offline:'أوفلاين اترفعت'}[x.status]||'عادية')])];
    download('سجل-الفواتير-'+new Date().toISOString().slice(0,10)+'.csv',csvOut(rows));
    toast(all.total>r.length?('اتصدّر '+r.length+' من '+all.total+' — ضيّق الفترة للباقي'):'تم التصدير ✓')}catch(e){}};
  draw()};
function invDetail(id){op('invoiceDetail',{id},false).then(d=>{
  modal('<h3>فاتورة رقم '+esc(String(d.no))+'</h3><div class="l"><span>التاريخ والوقت</span><b class="num">'+dd(d.ts)+' · '+tt(d.ts)+'</b></div><div class="l"><span>الفرع</span><span>'+esc(d.loc||'')+'</span></div><div class="l"><span>اسم المستخدم</span><span>'+esc(d.user||'')+'</span></div><div class="l"><span>اسم البائع</span><span>'+esc(d.seller||d.user||'')+'</span></div>'+(d.offline?'<div class="l"><span>الحالة</span><span>أوفلاين اترفعت</span></div>':'')+'<hr><table><tr><th>الصنف</th><th>العدد</th><th>السعر</th><th>الإجمالي</th></tr>'
   +d.lines.map(l=>'<tr><td>'+esc(l.name||'')+(l.defect?' <span class="tag r">عيب</span>':'')+'</td><td class="num">'+l.qty+'</td><td class="num">'+fmt(l.price)+'</td><td class="num">'+fmt(l.price*l.qty)+'</td></tr>').join('')+'</table>'
   +'<div class="l net" style="margin-top:8px"><b>الصافي</b><b>'+fmt(d.total)+' ج.م</b></div><div class="row" style="margin-top:12px"><button class="btn ghost" id="ilc">قفل</button></div>');
  $('#ilc').onclick=closeModal}).catch(e=>toast(e.message||'مش قادر أفتح الفاتورة',1))}
VIEWS.set=m=>{const L=D.lic||{},st={demo:'نسخة عرض (مفتوحة)',trial:'تجربة',active:'مفعّل',locked:'مقفول'}[L.state]||(L.state||'—');
  S.lic=L;
  m.innerHTML=head('الإعدادات')+'<div class="card"><h3 style="margin:0 0 8px">الترخيص</h3><div class="l"><span>الحالة</span><b>'+esc(st)+(L.type==='lifetime'?' — مدى الحياة':'')+'</b></div>'+(L.until?'<div class="l"><span>ينتهي في</span><span>'+dd(new Date(L.until).toISOString())+'</span></div>':'')+(L.daysLeft!=null?'<div class="l"><span>فاضل</span><span>'+L.daysLeft+' يوم</span></div>':'')+(L.state==='demo'?'<p class="mute" style="font-size:13px">دي نسخة العرض، مفتوحة ومش محتاجة كود.</p>':'')+licBox('set','تفعيل / تجديد')+'</div>';licWire();
  if(isOwner()){setTimeout(()=>{const host=$('#m');if(!host)return;
    const card=document.createElement('div');card.className='card';card.style.marginTop='10px';
    card.innerHTML='<h3 style="margin:0 0 8px">النسخة الاحتياطية</h3><div id="bkst" class="mute" style="font-size:13px;margin-bottom:8px">جاري القراءة…</div>'
      +'<div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn gold" id="bkgo">نسخة احتياطية الآن</button><button class="btn ghost" id="bkrs">استرجاع من ملف</button></div>'
      +'<p class="mute" style="font-size:12px;margin:8px 0 0">النسخ بتتحفظ تلقائيًا كل يوم في مجلد backups جنب البرنامج، وآخر ٣٠ نسخة بتتحفظ.</p>';
    host.appendChild(card);
    const st=$('#bkst');
    const show=r=>{const l=(r&&r.list)||[];st.innerHTML=l.length?('آخر نسخة: <b>'+esc(new Date(l[0].ts).toLocaleString('ar-EG'))+'</b> — عدد النسخ المحفوظة: '+l.length):'مفيش نسخ محفوظة لسه'};
    op('backups',{},false).then(show).catch(()=>{st.textContent='محتاج اتصال'});
    $('#bkgo').onclick=async()=>{try{$('#bkgo').disabled=true;const r=await op('backupNow',{},false);
      const bin=atob(r.file),arr=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)arr[i]=bin.charCodeAt(i);
      const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([arr],{type:'application/octet-stream'}));a.download=r.name;document.body.appendChild(a);a.click();a.remove();
      toast('اتعملت نسخة: '+r.name);op('backups',{},false).then(show)}catch(e){toast(e.message||'فشل',1)}finally{$('#bkgo').disabled=false}};
    $('#bkrs').onclick=()=>{const inp=document.createElement('input');inp.type='file';inp.accept='.db';
      inp.onchange=async()=>{const f=inp.files[0];if(!f)return;
        if(!confirm('الاسترجاع هيستبدل كل البيانات الحالية بالنسخة دي. النسخة الحالية هتتحفظ تلقائيًا قبل الاسترجاع. متأكد؟'))return;
        try{const b=await f.arrayBuffer();const u8=new Uint8Array(b);let bin='';for(let i=0;i<u8.length;i+=8192)bin+=String.fromCharCode.apply(null,u8.subarray(i,i+8192));
          await op('restore',{file:btoa(bin)},false);toast('تم الاسترجاع — النظام هيعيد التشغيل');setTimeout(()=>location.reload(),2500)}catch(e){toast(e.message||'فشل الاسترجاع',1)}};
      inp.click()};
  },60)}};
VIEWS.home=m=>{const sc=shortCount();const T=[['pos','◉','البيع'],['punch','◷','الحضور والانصراف'],['ask','؟','اسأل النظام'],['stock','▤','المخزون'],['short','⚠','النواقص',sc?sc+' صنف ناقص':''],['xfer','⇄','تحويل'],['inc','⇩','تحويلات جاية',D.pending?D.pending+' مستني استلام':''],...(R.get().length?[['rej','⚠','فواتير محتاجة مراجعة',R.get().length+' مرفوضة']]:[]),['recv','⬇','استلام بضاعة'],['items','✎','الأصناف'],['count','☑','جرد'],['sup','⌂','حسابات الموردين'],['purch','▦','فواتير الشراء'],['cust','☏','الآجل (عملاء)'],['promo','٪','العروض والعمولات'],['drawer','▤','الخزينة'],['acct','▣','الخزائن والبنوك'],['exp','−','المصروفات'],['acctrep','⚖','الميزان والأرباح'],['sync','⇄','المزامنة',D.pendingDocs?D.pendingDocs+' مستند في الطابور':''],['profit','↗','الأرباح'],['users','☺','المستخدمين'],['branches','⚑','الفروع'],['staff','☻','الموظفين والمرتبات'],['attsheet','☷','كشف الحضور'],['whosin','◎','مين موجود دلوقتي'],['labels','▥','طباعة ملصقات'],['sret','↩','مرتجع للمورد'],['rep','◔','التقارير'],['salesrep','▩','تقرير المبيعات'],['invlog','🧾','سجل الفواتير'],['wa','✆','ملخص واتس اب'],['set','⚙','الإعدادات']];
  const mg=isMgr();m.innerHTML=head('أهلاً '+esc(D.me.name))+'<div class="tiles">'+T.filter(t=>mg||CASH_VIEWS.includes(t[0])).filter(t=>isOwner()||!['sup','purch','profit','users','staff','wa','set','acctrep','branches'].includes(t[0])).map(t=>'<div class="tile'+(t[3]?' alert':'')+'" data-v="'+t[0]+'"><span class="ic">'+t[1]+'</span>'+t[2]+(t[3]?'<small>'+t[3]+'</small>':'')+'</div>').join('')+'</div>';
  m.querySelectorAll('[data-v]').forEach(e=>e.onclick=()=>{view=e.dataset.v;render()})};
// ---------- POS ----------
const PAYS=[['cash','كاش'],['wallet','محفظة'],['instapay','إنستا باي'],['credit','آجل']];
const CAPU={cashier:0.10,manager:0.30,owner:1};
VIEWS.pos=m=>{if(!S.cart){try{S.cart=JSON.parse(sessionStorage.nzcart||'[]').filter(x=>V[x.id])}catch(e){S.cart=[]}}S.ret=S.ret||false;
  const custs=D.customers||[];
  const custOpts='<option value="">عميل نقدي</option>'+custs.map(c=>'<option value="'+c.id+'"'+(S.cust===c.id?' selected':'')+'>'+esc(c.name)+(c.phone?' · '+esc(c.phone):'')+'</option>').join('');
  const _empId=D.me.employee_id||'';
  const sellerOpts=(_empId?'':'<option value="me" selected>'+esc(D.me.name)+' (أنا)</option>')
    +((D.sellers||[]).map(e=>'<option value="'+e.id+'"'+(_empId&&e.id===_empId?' selected':'')+'>'+esc(e.name)+(e.loc&&e.loc!==D.me.location?' · '+esc(lname(e.loc)):'')+'</option>').join(''));
  const nowIso=new Date().toISOString();
  m.innerHTML=head(S.ret?'مرتجع / استبدال':'البيع','<label class="fix row" style="gap:6px"><input type="checkbox" id="rt" style="width:auto"'+(S.ret?' checked':'')+'> وضع المرتجع</label> <button class="btn ghost" id="pvi" style="padding:8px 14px">↩ آخر فاتورة</button>'+(isMgr()?' <button class="btn ghost" id="dr" style="padding:8px 14px">▤ الدرج</button>':''))
   +'<div class="card">'
   +'<div class="ivh">'
     +'<div class="fld"><label>رقم الفاتورة</label><b class="num">'+esc(D.nextNo||'تلقائي')+'</b></div>'
     +'<div class="fld dt"><div class="dtl"><label>التاريخ</label><b class="num">'+dd(nowIso)+'</b></div><div class="dtl"><label>الوقت</label><b class="num">'+tt(nowIso)+'</b></div></div>'
     +'<div class="fld"><label>اسم العميل</label><div class="row" style="gap:6px"><select id="cu">'+custOpts+'</select><button class="btn ghost sm fix" id="nc" title="عميل جديد">+</button></div></div>'
     +'<div class="fld"><label>اسم المستخدم</label><b>'+esc(D.me.name)+'</b></div>'
     +'<div class="fld"><label>اسم البائع</label><select id="sl">'+sellerOpts+'</select></div>'
   +'</div>'
   +'<div class="ivadd"><button class="btn" id="ab">إضافة بالباركود</button><button class="btn gold" id="ac">إضافة بالكود</button><button class="btn ghost" id="an"'+(isMgr()?'':' disabled title="للمدير أو صاحب المحل"')+'>إضافة صنف جديد</button></div>'
   +'<div id="pk"></div>'
   +'<div class="mute hk" style="font-size:12px;margin:6px 0">F1 مسح · F2 خصم · F3 المدفوع · F4 حفظ وطباعة · F5 تحديث · F6 مرتجع · '+(isMgr()?'F7 الدرج · ':'')+'F8 رجوع</div>'
   +'<div class="ivwrap"><div class="tw ivt" id="cart"></div><div class="ivtot">'
     +'<div class="tr"><label>الخصم</label><span class="amt"><input id="ds" type="number" inputmode="decimal" value="'+(S.disc||'')+'"><i class="u">ج.م</i></span></div>'
     +'<div class="tr"><label>إجمالي النسبة</label><span class="pct"><input id="pc" type="number" inputmode="decimal" value=""><i>%</i></span></div>'
     +'<div id="capn" style="display:none;color:var(--red);font-size:13px;padding:0 2px 6px;line-height:1.5"></div>'
     +'<div class="tr"><label>قيمة الفاتورة</label><span class="amt"><b class="num" id="vSub">0</b><i class="u">ج.م</i></span></div>'
     +'<div class="tr"><label>طريقة الدفع</label><select id="py">'+PAYS.map(p=>'<option value="'+p[0]+'"'+(S.pay===p[0]?' selected':'')+'>'+p[1]+'</option>').join('')+'</select></div>'
     +'<div class="tr"><label>المدفوع</label><span class="amt"><input id="pd" type="number" inputmode="decimal" value="'+(S.paid==null?'':S.paid)+'" placeholder=""><i class="u">ج.م</i></span></div>'
     +'<div class="tr"><label>المتبقي</label><span class="amt"><b class="num" id="vRem">0</b><i class="u">ج.م</i></span></div>'
     +'<div class="tr" id="chgRow" style="display:none"><label>الباقي للعميل</label><span class="amt"><b class="num" id="vChg">0</b><i class="u">ج.م</i></span></div>'
     +'<div class="tr big netlast"><label>الصافي</label><span class="amt"><b class="num" id="vNet">0</b><i class="u">ج.م</i></span></div>'
   +'</div></div>'
   +'<div class="row" style="margin-top:12px"><button class="btn gold big" id="fin" disabled>تم</button></div>'
   +'</div>';
  $('#rt').onchange=e=>{S.ret=e.target.checked;render()};if($('#pvi'))$('#pvi').onclick=()=>openPrevInvoice();if($('#dr'))$('#dr').onclick=()=>drawerModal(myLoc(),()=>draw());
  $('#cu').onchange=e=>S.cust=e.target.value;
  $('#nc').onclick=()=>custModal(null,c=>{S.cust=c&&c.id;render()});
  picker('pk',id=>{const v=V[id],p=P[v.productId];if(ON&&!S.ret&&stock(myLoc(),id)<=0){const o=D.locations.filter(l=>l.id!==myLoc()&&stock(l.id,id)>0).map(l=>l.name);toast('الصنف ده مش متاح في «'+lname(myLoc())+'»'+(o.length?'. موجود في: '+o.join('، ')+'. غيّر الفرع من فوق':''),1);return}const pr=S.ret?null:promoOf(v.productId);S.cart.push({id,qty:S.ret?-1:1,price:pr?pr.price:p.price,orig:pr?pr.price:p.price,promo:pr?pr.name:null,defect:false});draw()});
  $('#ab').onclick=()=>{const i=$('#pk input');i.placeholder='امسح الباركود…';i.focus()};
  $('#ac').onclick=()=>{const i=$('#pk input');i.placeholder='اكتب كود القطعة…';i.focus()};
  $('#an').onclick=()=>itemModal();
  draw();
  function draw(){try{sessionStorage.nzcart=JSON.stringify(S.cart)}catch(e){}
    const c=S.cart,sub=c.reduce((a,x)=>a+x.price*x.qty,0);S.disc=Math.min(Math.max(+S.disc||0,0),Math.max(sub,0));
    const tot=sub-S.disc,paid=(S.paid==null||S.paid==='')?(S.pay==='credit'?0:tot):+S.paid;
    const rem=Math.max(0,tot-paid),chg=Math.max(0,paid-tot);
    $('#cart').innerHTML='<table><tr><th>رقم</th><th>كود القطعة</th><th>اسم الصنف</th><th>الوحدة</th><th>العدد</th><th>السعر</th><th>الإجمالي</th><th>حذف</th></tr>'
      +(c.length?c.map((x,i)=>{const v=V[x.id],p=P[v.productId];const av=stock(myLoc(),x.id),left=av-Math.abs(x.qty),wv=(x.qty>0?(Math.abs(x.qty)>av?2:(Math.abs(x.qty)===av?1:0)):0);return '<tr><td class="num">'+(i+1)+'</td><td class="num">'+esc(p.code||'—')+'</td><td><b>'+esc(vname(x.id))+'</b>'+(x.qty<0?' <span class="tag r">مرتجع</span>':'')+'<div style="font-size:12px;margin-top:3px;'+(wv===2?'color:var(--red);font-weight:700':(wv===1?'color:#b26a00;font-weight:700':'color:#666'))+'">'+(wv?'⚠ ':'')+'المتاح في الفرع: '+av+(wv===2?' — الكمية أكبر من المتاح':(wv===1?' — دي آخر كمية':''))+'</div>'+(x.promo?'<div style="font-size:12px;color:var(--green)">'+esc(x.promo)+'</div>':'')+(x.qty<0?'<label style="font-size:13px;display:block;margin-top:2px"><input type="checkbox" data-df="'+i+'" style="width:auto"'+(x.defect?' checked':'')+'> عيب مصنع</label>':'')+'</td><td>قطعة</td><td><span class="q" style="display:inline-flex;gap:4px;align-items:center"><button data-m="'+i+'">−</button><b class="num" style="min-width:22px;display:inline-block;text-align:center">'+Math.abs(x.qty)+'</b><button data-p="'+i+'">+</button></span></td><td class="num">'+(isMgr()?'<input data-pr="'+i+'" type="number" inputmode="decimal" value="'+x.price+'" style="width:96px;padding:6px;text-align:center">':fmt(x.price))+(x.orig!=null&&Math.abs(x.price-x.orig)>1e-9?'<div style="font-size:11px;color:var(--red);font-weight:700">معدّل</div>':'')+'</td><td class="num"><b>'+fmt(x.price*x.qty)+'</b></td><td><button class="btn sm red" data-x="'+i+'">✕</button></td></tr>'}).join('')
      :'<tr><td colspan="8" class="mute" style="text-align:center;padding:20px">امسح الباركود أو اكتب كود القطعة — كل مسحة بتفتح سطر جديد</td></tr>')+'</table>';
    $('#vSub').textContent=fmt(sub);$('#vNet').textContent=fmt(tot);
    $('#vRem').textContent=fmt(rem);$('#vRem').style.color=rem>0?'var(--red)':'';
    $('#chgRow').style.display=chg>0?'':'none';if(chg>0)$('#vChg').textContent=fmt(chg);
    if(document.activeElement!==$('#ds'))$('#ds').value=S.disc?S.disc:'';
    if(document.activeElement!==$('#pc'))$('#pc').value=sub>0?(Math.round(S.disc/sub*10000)/100):'';
    if(document.activeElement!==$('#pd'))$('#pd').value=S.paid==null?'':S.paid;
    $('#pd').placeholder=S.pay==='credit'?'0':fmt(tot);
    const cap=CAPU[D.me.role]||1,over=sub>0&&S.disc>sub*cap+1e-9;
    $('#capn').style.display=over?'block':'none';
    $('#capn').textContent=over?('الخصم أكبر من المسموح ليك — أقصى '+Math.round(cap*100)+'% = '+fmt(sub*cap)+' ج.م'):'';
    $('#fin').disabled=!c.length;
    const qa=(s,f)=>$('#cart').querySelectorAll(s).forEach(b=>b.onclick=()=>{f(+b.dataset[Object.keys(b.dataset)[0]]);draw()});
    qa('[data-m]',i=>{const x=S.cart[i],n=Math.abs(x.qty)-1;if(!n)S.cart.splice(i,1);else x.qty=x.qty<0?-n:n});
    qa('[data-p]',i=>{const x=S.cart[i],n=Math.abs(x.qty)+1;x.qty=x.qty<0?-n:n});
    qa('[data-x]',i=>S.cart.splice(i,1));
    $('#cart').querySelectorAll('[data-df]').forEach(b=>b.onchange=()=>{S.cart[+b.dataset.df].defect=b.checked});
    $('#cart').querySelectorAll('[data-pr]').forEach(inp=>inp.onchange=()=>{const i=+inp.dataset.pr,v=+inp.value;if(!(v>=0)){toast('السعر غلط',1);draw();return}S.cart[i].price=v;draw()});
    $('#ds').onchange=e=>{S.disc=+e.target.value||0;draw()};
    $('#pc').onchange=e=>{const p=Math.min(Math.max(+e.target.value||0,0),100);S.disc=Math.round(sub*p)/100;draw()};
    $('#py').onchange=e=>{S.pay=e.target.value;draw()};
    $('#pd').onchange=e=>{S.paid=e.target.value;draw()};
    $('#fin').onclick=finish}
  async function finish(){const c=S.cart,sub=c.reduce((a,x)=>a+x.price*x.qty,0),tot=sub-(S.disc||0),loc=myLoc();
    const _sv=($('#sl')||{}).value||'';const sellerId=_sv==='me'?'':_sv;
    const sellerName=(!_sv||_sv==='me')?D.me.name:(((D.sellers||[]).find(e=>e.id===_sv)||{}).name||D.me.name);
    if(S.pay==='credit'&&tot>0&&!S.cust){toast('اختار العميل للآجل',1);return}
    const custName=S.pay==='credit'?((D.customers||[]).find(x=>x.id===S.cust)||{}).name:(S.cust?((D.customers||[]).find(x=>x.id===S.cust)||{}).name:null);
    const pay={location:loc,items:c.map(x=>({variantId:x.id,qty:x.qty,price:x.price,defect:x.defect})),discount:S.disc||0,pay:S.pay||'cash',paid:S.paid===''||S.paid==null?undefined:+S.paid,customer:S.pay==='credit'?S.cust:undefined,sellerId:sellerId||undefined,cuid:(localStorage.dev||(localStorage.dev=Math.random().toString(36).slice(2,5).toUpperCase()))+'-'+Date.now().toString(36)+Math.random().toString(36).slice(2,5)};
    try{const r=await op('sale',pay,false);const sale={no:r.no,ts:new Date().toISOString(),loc,user:D.me.name,seller:sellerName,items:c,total:tot,disc:S.disc||0,paid:(pay.paid==null?(pay.pay==='credit'?0:tot):pay.paid),pay:pay.pay,custName,off:0};S.cart=[];S.disc=0;S.paid='';receipt(sale)}
    catch(e){if(!e.net){toast(e.message||'خطأ',1);return}pay.date=new Date().toISOString();pay.cno=pay.cuid;pay.userName=D.me.name;const q=Q.get();q.push(pay);Q.set(q);
      for(const x of c){const k=loc+'|'+x.id;D.stock[k]=(D.stock[k]||0)-x.qty}cache();badg();
      const sale={no:pay.cuid,ts:pay.date,loc,user:D.me.name,seller:sellerName,items:c,total:tot,disc:S.disc||0,paid:(pay.paid==null?(pay.pay==='credit'?0:tot):pay.paid),pay:pay.pay,custName,off:1};S.cart=[];S.disc=0;S.paid='';receipt(sale)}}
};
function receipt(s,prevTs){try{sessionStorage.removeItem('nzcart')}catch(e){}
  const sub=s.items.reduce((a,x)=>a+x.price*x.qty,0);
  const rows=s.items.map((i,k)=>{const v=V[i.id],p=v?P[v.productId]:null;return '<tr><td class="num">'+(k+1)+'</td><td class="nm">'+esc(i.name||(v?vname(i.id):'—'))+'</td><td class="num">'+Math.abs(i.qty)+'</td><td class="num">'+fmt(i.price)+'</td><td class="num">'+fmt(i.price*i.qty)+'</td></tr>'
    +'<tr class="meta"><td></td><td colspan="4">كود <span dir="ltr" style="unicode-bidi:isolate;display:inline-block">'+esc((p&&p.code)||'—')+'</span> · باركود <span dir="ltr" style="unicode-bidi:isolate;display:inline-block">'+esc((v&&v.barcode)||'—')+'</span> · وحدة '+esc((p&&p.unit)||'—')+'</td></tr>'}).join('');
  modal('<div class="rc" id="rcp"><h3>'+esc(D.settings.shop||'')+'</h3><div style="text-align:center">'+esc(lname(s.loc))+'</div><div class="l"><span>رقم الفاتورة</span><span class="num">'+esc(s.no)+'</span></div>'+(s.off?'<div style="border:1px dashed #000;padding:3px;margin:4px 0;text-align:center">فاتورة أوفلاين، هتترفع لما النت يرجع</div>':'')+((+s.total||0)<0?'<div style="border:1px dashed #000;padding:3px;margin:4px 0;text-align:center">مرتجع</div>':'')+'<div class="l"><span>التاريخ والوقت</span><span class="num">'+dd(s.ts)+' · '+tt(s.ts)+'</span></div><div class="l"><span>اسم العميل</span><span>'+esc(s.custName||'عميل نقدي')+'</span></div><div class="l"><span>اسم المستخدم</span><span>'+esc(s.user)+'</span></div><div class="l"><span>اسم البائع</span><span>'+esc(s.seller||s.user)+'</span></div><hr><table class="rct"><colgroup><col style="width:8%"><col style="width:47%"><col style="width:12%"><col style="width:16%"><col style="width:17%"></colgroup><tr><th>رقم</th><th>اسم الصنف</th><th>العدد</th><th>السعر</th><th>الإجمالي</th></tr>'+rows+'</table><hr>'
   +'<div class="l"><span>الخصم</span><span>'+fmt(s.disc||0)+' ج.م</span></div>'
   +((s.disc||0)>0?'<div class="l"><span>إجمالي النسبة</span><span class="num">'+(sub>0?(Math.round((s.disc||0)/sub*10000)/100):0)+'%</span></div>':'')
   +'<div class="l"><span>قيمة الفاتورة</span><span>'+fmt(sub)+' ج.م</span></div>'
   +'<div class="l"><span>طريقة الدفع</span><span>'+((PAYS.find(p=>p[0]===s.pay)||[])[1]||'')+'</span></div>'
   +'<div class="l"><span>المدفوع</span><span>'+fmt(s.paid)+' ج.م</span></div>'
   +'<div class="l"><b>المتبقي</b><b>'+fmt(Math.max(0,s.total-s.paid))+' ج.م</b></div>'
   +(s.paid>s.total?'<div class="l"><span>الباقي للعميل</span><span>'+fmt(s.paid-s.total)+' ج.م</span></div>':'')
   +'<div class="l net"><b>الصافي</b><b>'+fmt(s.total)+' ج.م</b></div>'
   +'<hr><div style="text-align:center">'+esc(D.settings.footer||'شكراً لزيارتكم')+'</div></div><div class="row" style="margin-top:12px"><button class="btn" id="pr">طباعة</button><button class="btn ghost" id="pr5">فاتورة A5</button>'+(prevTs?'<button class="btn ghost" id="pv">الفاتورة اللي قبلها</button>':'')+'<button class="btn ghost" id="nw">فاتورة جديدة</button></div>');
  $('#nw').onclick=()=>{closeModal();render()};$('#pr5').onclick=()=>printA5(s);if(prevTs&&$('#pv'))$('#pv').onclick=()=>openPrevInvoice(prevTs);if(S.ap&&Date.now()-S.ap<8000){S.ap=0;setTimeout(()=>$('#pr')&&$('#pr').click(),150)}$('#pr').onclick=()=>{const w=window.open('','_blank','width=420,height=640');if(!w){toast('اسمح بالنوافذ المنبثقة',1);return}
    const css='<style>body{font-family:Tahoma;margin:4px;font-size:13px}.rc{width:72mm;max-width:100%;margin:auto}.rc h3{text-align:center;margin:4px}.rc .l{display:flex;justify-content:space-between}.rc table{width:100%;border-collapse:collapse}.rc th,.rc td{border:0;background:none;padding:3px 4px;font-size:12px;text-align:right}.rc th{color:#000;font-size:11px;border-bottom:1px solid #000;white-space:nowrap}.rc td.num{white-space:nowrap}.rc table.rct{width:100%;border-collapse:collapse;table-layout:fixed}.rc table.rct th,.rc table.rct td{border:1px solid #000;padding:2px 1px;font-size:10px;text-align:center;vertical-align:middle;word-wrap:break-word;overflow-wrap:anywhere}.rc table.rct th{background:#eee;font-size:8px;white-space:normal;overflow-wrap:normal}.rc table.rct td.nm{text-align:right}.rc table.rct td.num{text-align:right}.rc table.rct td.cd{font-size:9px}.rc table.rct tr.meta td{border-top:0;font-size:8px;color:#444;text-align:right;padding:0 2px 3px}.rc .l.net{margin-top:4px;padding:3px 2px;border-top:1px solid #000;border-bottom:1px solid #000;background:#eee;font-size:15px}.num{direction:ltr;unicode-bidi:embed}</style>';
    w.document.write('<!doctype html><html dir="rtl"><head><meta charset="utf-8">'+css+'</head><body>'+$('#rcp').outerHTML+'<script>setTimeout(()=>print(),200)<\/script></body></html>');w.document.close()}}
async function openPrevInvoice(before){
  try{const d=await op('prevInvoice',{before:before||'',loc:myLoc()},false);
    receipt({no:d.no,ts:d.ts,loc:d.locId,user:d.user,items:d.lines.map(l=>({id:l.vid,qty:l.qty,price:l.price,defect:l.defect,name:l.name})),total:d.total,disc:d.discount||0,paid:d.paid,pay:d.pay,off:d.offline?1:0,custName:null},d.ts)}catch(e){}}
function printA5(s){const w=window.open('','_blank','width=900,height=700');if(!w){toast('اسمح بالنوافذ المنبثقة',1);return}
  const sub=s.items.reduce((a,x)=>a+x.price*x.qty,0);
  const rows=s.items.map((i,k)=>{const v=V[i.id],p=v?P[v.productId]:null;return '<tr><td class="num">'+(k+1)+'</td><td class="nm">'+esc(i.name||(v?vname(i.id):'—'))+'</td><td class="num"><span dir="ltr" style="unicode-bidi:isolate;display:inline-block">'+esc((p&&p.code)||'—')+'</span></td><td class="num"><span dir="ltr" style="unicode-bidi:isolate;display:inline-block">'+esc((v&&v.barcode)||'—')+'</span></td><td>'+esc((p&&p.unit)||'—')+'</td><td class="num">'+Math.abs(i.qty)+'</td><td class="num">'+fmt(i.price)+'</td><td class="num">'+fmt(i.price*i.qty)+'</td></tr>'}).join('');
  const sum='<div><span>قيمة الفاتورة</span><b>'+fmt(sub)+' ج.م</b></div>'
   +'<div><span>الخصم</span><b>'+fmt(s.disc||0)+' ج.م</b></div>'
   +'<div><span>طريقة الدفع</span><b>'+((PAYS.find(p=>p[0]===s.pay)||[])[1]||'')+'</b></div>'
   +'<div><span>المدفوع</span><b>'+fmt(s.paid)+' ج.م</b></div>'
   +(s.paid>s.total?'<div><span>الباقي للعميل</span><b>'+fmt(s.paid-s.total)+' ج.م</b></div>':'<div><span>المتبقي</span><b>'+fmt(Math.max(0,s.total-s.paid))+' ج.م</b></div>')
   +'<div class="net"><span>الصافي</span><b>'+fmt(s.total)+' ج.م</b></div>';
  const css='@page{size:A5;margin:8mm}*{box-sizing:border-box}body{font-family:Tahoma,Arial;color:#111;margin:0;font-size:12px}@media screen{body{padding:12px}}'
   +'.hd{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #111;padding-bottom:6px}'
   +'.hd h1{margin:0;font-size:19px}.hd .s{font-size:11px;color:#444;margin-top:2px}.hd .t{text-align:left;font-size:11px;line-height:1.8}'
   +'.meta{display:flex;flex-wrap:wrap;gap:4px 20px;font-size:11px;margin:8px 0}'
   +'table{width:100%;border-collapse:collapse;table-layout:fixed}th,td{border:1px solid #999;padding:4px 3px;font-size:11px;text-align:center}'
   +'th{background:#eee;font-size:10px}td.nm{text-align:right;font-weight:700}td.num{text-align:right;white-space:nowrap;direction:ltr}'
   +'.ft{display:flex;justify-content:space-between;margin-top:10px;gap:20px;align-items:flex-start}'
   +'.sum{width:52%;border:1px solid #999}.sum div{display:flex;justify-content:space-between;padding:3px 6px;font-size:11px;border-bottom:1px solid #ddd}'
   +'.sum div.net{border-bottom:0;font-weight:800;background:#eee;font-size:13px}'
   +'.sign{width:42%;font-size:11px;color:#444;text-align:center;padding-top:28px;border-bottom:1px dotted #999}'
   +'.thx{text-align:center;font-size:11px;color:#444;margin-top:10px}';
  w.document.write('<!doctype html><html dir="rtl"><head><meta charset="utf-8"><title>فاتورة '+esc(s.no)+'</title><style>'+css+'</style></head><body>'
   +'<div class="hd"><div><h1>'+esc(D.settings.shop||'')+'</h1><div class="s">'+esc(lname(s.loc))+'</div></div>'
   +'<div class="t">فاتورة بيع<br>رقم: <b class="num">'+esc(s.no)+'</b><br>'+dd(s.ts)+' · '+tt(s.ts)+'</div></div>'
   +'<div class="meta"><div>العميل: <b>'+esc(s.custName||'عميل نقدي')+'</b></div><div>البائع: <b>'+esc(s.user)+'</b></div>'+(s.off?'<div>فاتورة أوفلاين — هتترفع لما النت يرجع</div>':'')+'</div>'
   +'<table><colgroup><col style="width:5%"><col style="width:27%"><col style="width:15%"><col style="width:13%"><col style="width:9%"><col style="width:8%"><col style="width:11%"><col style="width:12%"></colgroup>'
   +'<tr><th>#</th><th>اسم الصنف</th><th>كود القطعة</th><th>الباركود</th><th>الوحدة</th><th>العدد</th><th>السعر</th><th>الإجمالي</th></tr>'+rows+'</table>'
   +'<div class="ft"><div class="sign">توقيع المستلم</div><div class="sum">'+sum+'</div></div>'
   +'<div class="thx">'+esc(D.settings.footer||'شكراً لزيارتكم')+'</div>'
   +'<script>setTimeout(function(){print()},250)<\/script></body></html>');w.document.close()}
// ---------- customers (آجل) ----------
function custModal(x,cb){if(typeof x==='function'){cb=x;x=null}x=x||{name:'',phone:'',note:''};
  modal('<h3>'+(x.id?'تعديل عميل':'عميل جديد')+'</h3><div class="f"><label>الاسم</label><input id="cn" value="'+esc(x.name)+'"></div><div class="f" style="margin-top:8px"><label>التليفون (مطلوب)</label><input id="cp" inputmode="tel" placeholder="01xxxxxxxxx" value="'+esc(x.phone||'')+'"></div><div class="f" style="margin-top:8px"><label>ملاحظة</label><input id="ct" value="'+esc(x.note||'')+'"></div><div class="row" style="margin-top:12px"><button class="btn gold" id="ok">حفظ</button><button class="btn ghost" id="no">إلغاء</button></div>');$('#no').onclick=closeModal;
  $('#ok').onclick=async()=>{const ph=normPhone($('#cp').value);
    if(!ph){toast('اكتب رقم الموبايل',1);$('#cp').focus();return}
    const dup=(D.customers||[]).find(c=>c.id!==x.id&&normPhone(c.phone)===ph);
    if(dup){modal('<h3>الرقم ده مسجل قبل كده</h3><p style="font-size:16px;line-height:1.7">الرقم <b class="num">'+esc(dup.phone||ph)+'</b> مسجل باسم <b>'+esc(dup.name)+'</b>. تحب تختار العميل ده بدل ما تعمل واحد جديد؟</p><div class="row" style="margin-top:12px"><button class="btn gold" id="use">استخدم العميل ده</button><button class="btn ghost" id="back">رجوع</button></div>');
      $('#back').onclick=()=>custModal(x,cb);
      $('#use').onclick=()=>{closeModal();toast('اتختار '+dup.name);cb&&cb({id:dup.id,name:dup.name,phone:dup.phone})};return}
    try{const r=await op('saveCustomer',{id:x.id,name:$('#cn').value,phone:ph,note:$('#ct').value},false);closeModal();toast('تم الحفظ');cb&&cb(r)}catch(e){toast(e.message||'محتاج اتصال',1)}}}
function custPayModal(id,name,cb){modal('<h3>دفعة من: '+esc(name)+'</h3><div class="f"><label>المبلغ</label><input id="pa" type="number" inputmode="decimal"></div><div class="f" style="margin-top:8px"><label>الطريقة</label><select id="pm"><option value="cash">كاش</option><option value="wallet">محفظة</option><option value="instapay">إنستا باي</option></select></div><div class="f" style="margin-top:8px"><label>ملاحظة</label><input id="pn"></div><div class="row" style="margin-top:12px"><button class="btn gold" id="ok">حفظ</button><button class="btn ghost" id="no">إلغاء</button></div>');$('#no').onclick=closeModal;
  $('#ok').onclick=async()=>{try{await op('customerPay',{customer:id,amount:$('#pa').value,method:$('#pm').value,note:$('#pn').value},false);closeModal();toast('تم الحفظ');cb&&cb()}catch(e){toast(e.message||'محتاج اتصال',1)}}}
function custView(id,name){const m=$('#m');m.innerHTML=head('كشف حساب: '+esc(name),'<button class="btn gold" id="py2">+ دفعة</button> <button class="btn ghost" id="bk">رجوع</button>')+'<div class="card tw" id="tb">جاري التحميل…</div>';
  $('#bk').onclick=()=>render();$('#py2').onclick=()=>custPayModal(id,name,()=>custView(id,name));
  op('custStatement',{customer:id,page:S.cstg||1,per:50},false).then(ST=>{const r=ST.rows,own=D.me.role==='owner';
    $('#tb').innerHTML=(r.length?'<table><tr><th>التاريخ</th><th>البيان</th><th>عليه</th><th>له</th><th>الرصيد</th>'+(own?'<th></th>':'')+'</tr>'+r.map(t=>'<tr><td>'+dd(t.ts)+'</td><td>'+esc(t.note||(t.kind==='sale'?'فاتورة':'دفعة'))+(t.method?(' · '+({'cash':'كاش','wallet':'محفظة','instapay':'إنستا باي'})[t.method]||''):'')+(t.user?' · '+esc(t.user):'')+'</td><td class="num">'+(t.kind==='sale'?fmt(t.amount):'')+'</td><td class="num">'+(t.kind==='payment'?fmt(t.amount):'')+'</td><td class="num"><b>'+fmt(t.balance)+'</b></td>'+(own?'<td>'+(t.kind==='payment'?'<button class="btn sm ghost" data-d="'+t.id+'">مسح</button>':'')+'</td>':'')+'</tr>').join('')+'</table>':'<p class="mute">مفيش حركات لسه</p>')
     +'<div class="tot" style="margin-top:10px">إجمالي الفواتير: '+fmt(ST.sales)+' ج.م · إجمالي المدفوع: '+fmt(ST.payments)+' ج.م · <b>المتبقي على العميل: '+fmt(ST.balance)+' ج.م</b></div>'+pagerHtml(ST);
    wirePager($('#tb'),ST,'cstg');
    if(own)$('#tb').querySelectorAll('[data-d]').forEach(b=>b.onclick=async()=>{if(!confirm('مسح الدفعة دي من كشف الحساب؟'))return;try{await op('delCustPay',{id:b.dataset.d},false);custView(id,name)}catch(e){toast(e.message||'محتاج اتصال',1)}})}).catch(e=>{$('#tb').textContent=e.message||'محتاج اتصال'})}
VIEWS.cust=m=>{m.innerHTML=head('الآجل (عملاء)','<button class="btn gold" id="nc">+ عميل</button>')+'<div class="card tw" id="tb">جاري التحميل…</div>';
  $('#nc').onclick=()=>custModal(null,()=>render());
  op('custBal',{},false).then(r=>{const tot=r.reduce((a,x)=>a+(x.balance>0?x.balance:0),0);
    $('#tb').innerHTML=(r.length?'<table><tr><th>العميل</th><th>التليفون</th><th>المتبقي عليه</th><th></th></tr>'+r.map(c=>'<tr><td>'+esc(c.name)+'</td><td class="num">'+esc(c.phone||'')+'</td><td class="num"'+(c.balance>0?' style="color:var(--red);font-weight:700"':'')+'>'+fmt(c.balance)+'</td><td><button class="btn sm" data-c="'+c.id+'">كشف حساب</button></td></tr>').join('')+'</table>':'<p class="mute">مفيش عملاء لسه. ضيف أول عميل أو سجل فاتورة آجل من شاشة البيع.</p>')+'<div class="tot" style="margin-top:10px">إجمالي الآجل: '+fmt(tot)+' ج.م</div>';
    $('#tb').querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{const c=r.find(x=>x.id===b.dataset.c);custView(c.id,c.name)})}).catch(e=>{$('#tb').textContent=e.message||'محتاج اتصال'})};
// ---------- promos & commissions ----------
function promoOf(pid){const p=P[pid];if(!p)return null;const d=new Date(),ds=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  const pr=(D.promos||[]).filter(x=>x.from_d<=ds&&x.to_d>=ds&&(!x.category||x.category===p.category));if(!pr.length)return null;
  const b=pr.reduce((a,x)=>x.pct>a.pct?x:a);return{name:b.name,pct:b.pct,price:Math.round(p.price*(1-b.pct/100)*100)/100}}
VIEWS.promo=m=>{S.pt=S.pt||'p';const own=isOwner();
  m.innerHTML=head('العروض والعمولات')+'<div class="row" style="margin-bottom:10px"><button class="btn '+(S.pt==='p'?'gold':'ghost')+'" id="tp">العروض</button>'+(own?' <button class="btn '+(S.pt==='c'?'gold':'ghost')+'" id="tc">العمولات</button>':'')+'</div><div id="tb"></div>';
  $('#tp').onclick=()=>{S.pt='p';render()};if(own)$('#tc').onclick=()=>{S.pt='c';render()};
  if(S.pt==='p')return promoTab($('#tb'));commTab($('#tb'))};
function promoTab(m){m.innerHTML='<div class="row" style="margin-bottom:10px"><button class="btn gold" id="np">+ عرض جديد</button></div><div class="card tw" id="lt">جاري التحميل…</div>';
  $('#np').onclick=()=>promoModal(null,()=>render());
  op('promos',{},false).then(r=>{
    $('#lt').innerHTML=r.length?'<table><tr><th>العرض</th><th>النسبة</th><th>من</th><th>لحد</th><th>القسم</th><th></th></tr>'+r.map(p=>'<tr><td>'+esc(p.name)+'</td><td class="num">'+p.pct+'%</td><td class="num">'+p.from_d+'</td><td class="num">'+p.to_d+'</td><td>'+esc(p.category||'كل الأقسام')+'</td><td><button class="btn sm" data-p="'+p.id+'">'+(p.active?'إيقاف':'تشغيل')+'</button></td></tr>').join('')+'</table>':'<p class="mute">مفيش عروض لسه. اضغط + عرض جديد.</p>';
    $('#lt').querySelectorAll('[data-p]').forEach(b=>b.onclick=async()=>{const p=r.find(x=>x.id===b.dataset.p);try{await op('savePromo',{id:p.id,name:p.name,pct:p.pct,from_d:p.from_d,to_d:p.to_d,category:p.category,active:p.active?0:1},false);render()}catch(e){toast(e.message||'محتاج اتصال',1)}})}).catch(e=>{$('#lt').textContent=e.message||'محتاج اتصال'})}
function promoModal(x,cb){const cats=[...new Set(D.products.map(p=>p.category).filter(Boolean))];x=x||{name:'',pct:'',from_d:new Date().toISOString().slice(0,10),to_d:'',category:''};
  modal('<h3>'+(x.id?'تعديل عرض':'عرض جديد')+'</h3><div class="f"><label>اسم العرض</label><input id="pn" value="'+esc(x.name)+'"></div><div class="row" style="gap:8px;margin-top:8px"><div class="f" style="flex:1"><label>الخصم %</label><input id="pp" type="number" inputmode="decimal" value="'+x.pct+'"></div><div class="f" style="flex:1"><label>القسم</label><select id="pc"><option value="">كل الأقسام</option>'+cats.map(c=>'<option'+(c===x.category?' selected':'')+'>'+esc(c)+'</option>').join('')+'</select></div></div><div class="row" style="gap:8px;margin-top:8px"><div class="f" style="flex:1"><label>من</label><input id="pf" type="date" value="'+x.from_d+'"></div><div class="f" style="flex:1"><label>لحد</label><input id="pt" type="date" value="'+x.to_d+'"></div></div><div class="row" style="margin-top:12px"><button class="btn gold" id="ok">حفظ</button><button class="btn ghost" id="no">إلغاء</button></div>');$('#no').onclick=closeModal;
  $('#ok').onclick=async()=>{try{await op('savePromo',{id:x.id,name:$('#pn').value,pct:$('#pp').value,from_d:$('#pf').value,to_d:$('#pt').value,category:$('#pc').value,active:x.id?x.active:1},false);closeModal();toast('تم الحفظ');cb&&cb()}catch(e){toast(e.message||'محتاج اتصال',1)}}}
function commTab(m){S.cm=S.cm||new Date().toISOString().slice(0,7);m.innerHTML='<div class="row" style="margin-bottom:10px;align-items:center;gap:10px"><button class="btn ghost" id="pv">›</button><b style="font-size:18px">'+mlabel(S.cm)+'</b><button class="btn ghost" id="nx">‹</button></div><div class="card tw" id="lt">جاري التحميل…</div>';
  $('#pv').onclick=()=>{S.cm=mshift(S.cm,-1);render()};$('#nx').onclick=()=>{S.cm=mshift(S.cm,1);render()};
  op('comms',{month:S.cm},false).then(r=>{
    $('#lt').innerHTML='<table><tr><th>البائع</th><th>مبيعات الشهر</th><th>الفواتير</th><th>العمولة %</th><th>المستحق</th></tr>'+r.map(u=>'<tr><td>'+esc(u.name)+'</td><td class="num">'+fmt(u.sales)+'</td><td class="num">'+u.invoices+'</td><td><input type="number" min="0" max="50" data-u="'+u.id+'" value="'+u.pct+'" style="width:70px;display:inline-block"> %</td><td class="num"><b>'+fmt(u.due)+' ج.م</b></td></tr>').join('')+'</table><p class="mute" style="margin-top:8px">غيّر النسبة وسيب الحقل، بتتحفظ لوحدها. المستحق تضيفه كمكافأة من شاشة الموظفين والمرتبات.</p>';
    $('#lt').querySelectorAll('[data-u]').forEach(i=>i.onchange=async()=>{try{await op('setComm',{user:i.dataset.u,pct:i.value},false);toast('تم الحفظ');render()}catch(e){toast(e.message||'محتاج اتصال',1)}})}).catch(e=>{$('#lt').textContent=e.message||'محتاج اتصال'})}
// ---------- cash drawer (تقفيل اليوم) ----------
function drawerModal(loc,cb){op('curShift',{location:loc},false).then(s=>{
  if(!s)return modal('<h3>فتح الدرج</h3><div class="f"><label>عهدة أول اليوم (الكاش اللي في الدرج)</label><input id="fo" type="number" inputmode="decimal"></div><div class="row" style="margin-top:12px"><button class="btn gold" id="ok">فتح</button><button class="btn ghost" id="no">إلغاء</button></div>'),$('#no').onclick=closeModal,$('#ok').onclick=async()=>{try{await op('openShift',{location:loc,opening:$('#fo').value},false);closeModal();toast('الدرج اتفتح');cb&&cb()}catch(e){toast(e.message||'محتاج اتصال',1)}};
  op('shiftX',{location:loc},false).then(x=>{const mgr=isMgr();
    modal('<h3>تقفيل اليوم</h3><p class="mute">مفتوح من: '+dd(x.opened_at)+' '+tt(x.opened_at)+'</p><p>الفواتير: <b>'+x.invoices+'</b> · المرتجعات: <b>'+x.returns_n+'</b></p>'+(mgr?'<div class="card" style="background:var(--bg)"><div class="l"><span>العهدة</span><span>'+fmt(x.opening)+'</span></div><div class="l"><span>مبيعات كاش</span><span>'+fmt(x.sales_cash)+'</span></div><div class="l"><span>دفعات آجل كاش</span><span>'+fmt(x.cust_payments)+'</span></div><div class="l"><span>مصروفات</span><span>'+fmt(x.expenses)+'</span></div><div class="l"><b>المفروض في الدرج</b><b>'+fmt(x.expected)+' ج.م</b></div></div>':'<p class="mute">عدّ الفلوس اللي في الدرج واكتب الرقم، من غير ما تعرف المفروض يبقى كام.</p>')+'<div class="f" style="margin-top:10px"><label>العدّ الفعلي</label><input id="fc" type="number" inputmode="decimal"></div><div class="row" style="margin-top:12px"><button class="btn gold" id="ok">قفل اليوم</button><button class="btn ghost" id="no">إلغاء</button></div>');
    $('#no').onclick=closeModal;
    $('#ok').onclick=async()=>{try{const r=await op('closeShift',{location:loc,counted:$('#fc').value},false);closeModal();toast('تم تقفيل اليوم');cb&&cb()}catch(e){toast(e.message||'محتاج اتصال',1)}}}).catch(e=>toast(e.message||'محتاج اتصال',1))}).catch(e=>toast(e.message||'محتاج اتصال',1))}
VIEWS.drawer=m=>{m.innerHTML=head('الخزينة (تقفيل اليوم)')+'<div class="card tw" id="tb">جاري التحميل…</div>';
  op('shifts',{},false).then(r=>{
    $('#tb').innerHTML=r.length?'<table><tr><th>الفرع</th><th>الكاشير</th><th>فتح</th><th>العهدة</th><th>المفروض</th><th>العدّ</th><th>الفرق</th><th></th></tr>'+r.map(s=>'<tr><td>'+esc(s.loc||'')+'</td><td>'+esc(s.user||'')+'</td><td>'+dd(s.opened_at)+' '+tt(s.opened_at)+'</td><td class="num">'+fmt(s.opening)+'</td><td class="num">'+(s.expected!=null?fmt(s.expected):'')+'</td><td class="num">'+(s.counted!=null?fmt(s.counted):'')+'</td><td class="num"'+(s.diff!=null&&s.diff!==0?' style="color:var(--red);font-weight:700"':'')+'>'+(s.diff!=null?fmt(s.diff):'')+'</td><td>'+(s.status==='open'?'<span style="color:var(--green)">مفتوحة</span>':'مقفولة')+'</td></tr>').join('')+'</table>':'<p class="mute">مفيش ورديات لسه. الكاشير يفتح الدرج من شاشة البيع بزر الدرج.</p>'}).catch(e=>{$('#tb').textContent=e.message||'محتاج اتصال'})};
// ---------- stock ----------
VIEWS.stock=m=>{const l=S.sl||myLoc();S.sl=l;const q=(S.q||'').toLowerCase();
  m.innerHTML=head('المخزون',locSel('sel',1))+'<div class="card"><input id="q" placeholder="ابحث بالصنف أو الباركود" value="'+esc(S.q||'')+'" style="margin-bottom:10px"><label class="row" style="gap:6px;margin-bottom:8px"><input type="checkbox" id="lw" style="width:auto"'+(S.low?' checked':'')+'> الناقص فقط</label><div class="tw" id="tb">جاري التحميل…</div></div>';
  if($('#sel'))$('#sel').onchange=e=>{S.sl=e.target.value;render()};$('#lw').onchange=e=>{S.low=e.target.checked;render()};$('#q').oninput=e=>{S.q=e.target.value;const p=e.target.selectionStart;draw();};
  let rows=[];(async()=>{try{rows=await op('inventory',{location:l},false)}catch(e){rows=D.variants.map(v=>({vid:v.id,name:P[v.productId].name,unit:P[v.productId].unit,barcode:v.barcode,received:0,ops:0,bal:stock(l,v.id),min_qty:v.minQty,off:1}))}draw()})();
  function draw(){let r=rows.filter(x=>!q&&!S.q||(x.name+' '+(x.unit||'')+' '+x.barcode).toLowerCase().includes((S.q||'').toLowerCase())).filter(x=>!S.low||x.bal<=x.min_qty);
    $('#tb').innerHTML='<table><tr><th>الصنف</th><th>المستلم</th><th>العمليات</th><th>الرصيد</th>'+(isMgr()?'<th></th>':'')+'</tr>'+r.slice(0,300).map(x=>'<tr><td>'+esc(x.name)+(x.unit?' <span class="mute">'+esc(x.unit)+'</span>':'')+'</td><td class="num">'+(x.off?'-':x.received)+'</td><td class="num">'+(x.off?'-':x.ops)+'</td><td><span class="tag '+(x.bal<=0?'r':x.bal<=x.min_qty?'y':'')+'">'+x.bal+'</span></td>'+(isMgr()?'<td><button class="btn sm ghost" data-w="'+x.vid+'">هالك</button></td>':'')+'</tr>').join('')+'</table>';
    $('#tb').querySelectorAll('[data-w]').forEach(b=>b.onclick=()=>writeoffModal(b.dataset.w,l))}};
function writeoffModal(vid,l){modal('<h3>هالك: '+esc(vname(vid))+'</h3><p class="mute">الرصيد الحالي: '+stock(l,vid)+'</p><div class="f"><label>الكمية</label><input id="wq" type="number" value="1"></div><div class="f" style="margin-top:8px"><label>السبب</label><select id="wr"><option>تلف</option><option>فقد</option><option>انتهاء صلاحية</option><option>أخرى</option></select></div><div class="row" style="margin-top:12px"><button class="btn red" id="ok">تسجيل الهالك</button><button class="btn ghost" id="no">إلغاء</button></div>');
  $('#no').onclick=closeModal;$('#ok').onclick=async()=>{try{await op('writeoff',{location:l,variantId:vid,qty:$('#wq').value,reason:$('#wr').value});closeModal();render()}catch(e){}}}
// ---------- shortages ----------
VIEWS.short=m=>{const l=S.sh||myLoc();S.sh=l;m.innerHTML=head('النواقص',locSel('sel',1))+'<div class="card tw" id="tb">جاري التحميل…</div>';
  if($('#sel'))$('#sel').onchange=e=>{S.sh=e.target.value;render()};
  (async()=>{let r;try{r=await op('shortages',{location:l},false)}catch(e){$('#tb').textContent='محتاج اتصال بالنت لشاشة النواقص';return}
    if(!r.length){$('#tb').innerHTML='<p style="text-align:center;color:var(--green)">مفيش نواقص في '+esc(lname(l))+' ✓</p>';return}
    $('#tb').innerHTML='<p class="mute" style="margin-top:0">'+r.length+' صنف ناقص في '+esc(lname(l))+'</p><table><tr><th>الصنف</th><th>الرصيد</th><th>الحد الأدنى</th><th>موجود في</th><th></th></tr>'+r.map((x,i)=>{const best=x.others.slice().sort((a,b)=>b.qty-a.qty)[0];return '<tr><td>'+esc(x.name)+(x.unit?' <span class="mute">'+esc(x.unit)+'</span>':'')+'</td><td><span class="tag '+(x.bal<=0?'r':'y')+'">'+x.bal+'</span></td><td class="num">'+x.min_qty+'</td><td>'+(x.others.length?x.others.map(o=>'<span class="chip">'+esc(o.name)+': <b>'+o.qty+'</b></span>').join(''):'<span class="mute">مش موجود في مكان تاني</span>')+'</td><td>'+(best?'<button class="btn sm gold" data-t="'+i+'">حوّل</button>':'')+'</td></tr>'}).join('')+'</table>';
    $('#tb').querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{const x=r[+b.dataset.t],best=x.others.slice().sort((a,c)=>c.qty-a.qty)[0];quickTransfer(x,best,l)})})()};
function quickTransfer(x,best,to){const q=Math.min(best.qty,Math.max(x.need,1));modal('<h3>تحويل '+esc(x.name)+'</h3><p>من <b>'+esc(best.name)+'</b> (متاح '+best.qty+') إلى <b>'+esc(lname(to))+'</b></p><div class="f"><label>الكمية</label><input id="tq" type="number" value="'+q+'" max="'+best.qty+'"></div><div class="row" style="margin-top:12px"><button class="btn gold" id="ok">تأكيد التحويل</button><button class="btn ghost" id="no">إلغاء</button></div>');
  $('#no').onclick=closeModal;$('#ok').onclick=async()=>{try{await op('transfer',{from:best.id,to,items:[{variantId:x.vid,qty:+$('#tq').value}]},'اتبعت ✓ البضاعة في الطريق لحد ما الفرع التاني يأكد الاستلام');closeModal();render()}catch(e){}}}
// ---------- transfer & receipt ----------
VIEWS.xfer=m=>{S.xi=S.xi||[];const L=D.allLocations;S.xf=S.xf||'w0';S.xt=S.xt||myLoc();
  m.innerHTML=head('تحويل بين الأماكن')+'<p class="mute" style="font-size:14px;margin-top:-6px">البضاعة بتتخصم من المكان اللي بيبعت وتبقى "في الطريق" لحد ما مدير المكان التاني يدوس "استلمت" من شاشة "تحويلات جاية".</p><div class="card"><div class="row"><div><label>من</label><select id="f">'+L.map(l=>'<option value="'+l.id+'"'+(l.id===S.xf?' selected':'')+'>'+esc(l.name)+'</option>').join('')+'</select></div><div><label>إلى</label><select id="t">'+L.map(l=>'<option value="'+l.id+'"'+(l.id===S.xt?' selected':'')+'>'+esc(l.name)+'</option>').join('')+'</select></div></div><div id="pk" style="margin-top:10px"></div></div><div class="card" id="tl"></div>';
  $('#f').onchange=e=>S.xf=e.target.value;$('#t').onchange=e=>S.xt=e.target.value;
  picker('pk',id=>{const x=S.xi.find(i=>i.id===id);if(x)x.qty++;else S.xi.push({id,qty:1});draw()},{loc:()=>S.xf});draw();
  function draw(){$('#tl').innerHTML=(S.xi.length?S.xi.map((x,i)=>'<div class="line"><div class="nm">'+esc(vname(x.id))+'</div><input type="number" data-q="'+i+'" value="'+x.qty+'" style="width:80px"><button class="btn sm red" data-x="'+i+'">✕</button></div>').join(''):'<p class="mute" style="text-align:center">أضف أصناف للتحويل</p>')+'<div class="row" style="margin-top:12px"><button class="btn gold big" id="go"'+(S.xi.length?'':' disabled')+'>ابعت التحويل</button></div>'+(S.xi.length?'':'<p class="mute" style="text-align:center;font-size:13px;margin-top:8px">الزر مقفول لحد ما تضيف صنف: امسح الباركود أو اكتبه ودوس Enter، أو دوس على الصنف من القايمة. الكمية بتبدأ 1 وتقدر تغيّرها.</p>')+'';
    $('#tl').querySelectorAll('[data-q]').forEach(i=>i.onchange=()=>S.xi[+i.dataset.q].qty=+i.value);$('#tl').querySelectorAll('[data-x]').forEach(b=>b.onclick=()=>{S.xi.splice(+b.dataset.x,1);draw()});
    $('#go').onclick=async()=>{try{await op('transfer',{from:S.xf,to:S.xt,items:S.xi.map(x=>({variantId:x.id,qty:x.qty}))},'اتبعت ✓ البضاعة في الطريق لحد ما الفرع التاني يأكد الاستلام');S.xi=[];draw()}catch(e){}}}};
VIEWS.recv=m=>{S.ri=S.ri||[];S.rl=S.rl||'w0';
  m.innerHTML=head('استلام بضاعة')+'<div style="background:#fff3cd;color:#7a4b00;border:2px solid #e0a800;border-radius:10px;padding:10px 12px;margin:-4px 0 10px;font-size:16px;font-weight:700;line-height:1.6">⚠️ إذن الاستلام بيسجل فاتورة المورد لوحده بسعر الشراء. متسجلهاش تاني كفاتورة يدوية، وإلا حساب المورد هيتعد مرتين.</div><div class="card"><div class="row"><div><label>الاستلام في</label><select id="l">'+D.allLocations.map(l=>'<option value="'+l.id+'"'+(l.id===S.rl?' selected':'')+'>'+esc(l.name)+'</option>').join('')+'</select></div><div><label>المورد (مصنع / مكتب)</label><select id="s"><option value="">—</option>'+D.suppliers.map(s=>'<option value="'+s.id+'"'+(s.id===S.rs?' selected':'')+'>'+esc(s.name)+'</option>').join('')+'</select></div></div><div id="pk" style="margin-top:10px"></div></div><div class="card" id="tl"></div>';
  $('#l').onchange=e=>S.rl=e.target.value;$('#s').onchange=e=>S.rs=e.target.value;
  picker('pk',id=>{const x=S.ri.find(i=>i.id===id);if(x)x.qty++;else S.ri.push({id,qty:1,defect:0,cost:(P[V[id].productId].cost||0)});draw()},{noStock:1});draw();
  function draw(){$('#tl').innerHTML=(S.ri.length?'<div class="row mute" style="font-size:12px"><span style="flex:1"></span><span style="width:80px;text-align:center">سليم</span><span style="width:80px;text-align:center">ديفو</span><span style="width:36px"></span></div>'+S.ri.map((x,i)=>'<div class="line"><div class="nm" style="flex:1">'+esc(vname(x.id))+'</div><input type="number" data-q="'+i+'" value="'+x.qty+'" style="width:80px" title="سليم"><input type="number" data-f="'+i+'" value="'+x.defect+'" style="width:80px" title="ديفو"><button class="btn sm red" data-x="'+i+'">✕</button></div>').join(''):'<p class="mute" style="text-align:center">امسح باركود الأصناف المستلمة</p>')+'<div class="row" style="margin-top:12px"><button class="btn gold big" id="go"'+(S.ri.length?'':' disabled')+'>سجّل الاستلام</button></div>';
    $('#tl').querySelectorAll('[data-q]').forEach(i=>i.onchange=()=>S.ri[+i.dataset.q].qty=+i.value);$('#tl').querySelectorAll('[data-f]').forEach(i=>i.onchange=()=>S.ri[+i.dataset.f].defect=+i.value);$('#tl').querySelectorAll('[data-x]').forEach(b=>b.onclick=()=>{S.ri.splice(+b.dataset.x,1);draw()});
    $('#go').onclick=async()=>{try{if(S.rs){const t1=S.ri.reduce((s,x)=>s+(+x.qty+(+x.defect||0))*(+x.cost||0),0);const dup=await op('dupInvoice',{supplier:S.rs,amount:t1,days:7},false);
      if(dup&&!confirm('فيه فاتورة سابقة ('+(dup.ref||'')+') بنفس المبلغ ('+fmt(dup.amount)+' ج.م) لنفس المورد بتاريخ '+dd(dup.ts)+'.\nلو دي نفس البضاعة، هتتسجل مرتين على المورد. متأكد إنها بضاعة تانية؟'))return}
      await op('receive',{location:S.rl,supplier:S.rs||undefined,items:S.ri.map(x=>({variantId:x.id,qty:x.qty+(x.defect||0),defect:x.defect||0,cost:x.cost}))},S.rs?'تم الاستلام ✓ — اتسجلت فاتورة مورد':'تم الاستلام ✓');S.ri=[];draw()}catch(e){}}}};
// ---------- reports ----------
VIEWS.inc=m=>{m.innerHTML=head('تحويلات جاية')+'<div id="ic">جاري التحميل…</div>';
  (async()=>{let r;try{r=await op('incoming',{},false)}catch(e){$('#ic').textContent='محتاج اتصال';return}
    const box=$('#ic');if(!r.length){box.innerHTML='<div class="card"><p class="mute" style="text-align:center">مفيش تحويلات في الطريق</p></div>';return}
    box.innerHTML=r.map(t=>'<div class="card" data-t="'+t.id+'"><h3 style="margin:0 0 6px">إذن تحويل '+t.no+'</h3><p class="mute" style="margin:0 0 8px">من <b>'+esc(lname(t.from_loc))+'</b> إلى <b>'+esc(lname(t.to_loc))+'</b> · '+dd(t.ts)+' '+tt(t.ts)+' · حوّل: '+esc(t.sender||'')+'</p>'+
      t.lines.map(l=>'<div class="line"><div class="nm" style="flex:1">'+esc(l.name)+'<div class="mute" style="font-size:12px">اتبعت: '+l.sent+'</div></div>'+(t.canRecv?'<input type="number" min="0" max="'+l.sent+'" data-v="'+l.vid+'" data-s="'+l.sent+'" value="'+l.sent+'" style="width:80px" title="وصل فعلا">':'<b>'+l.sent+'</b>')+'</div>').join('')+
      (t.canRecv?'<div class="row" style="margin-top:12px"><button class="btn gold big" data-ok="'+t.id+'">استلمت</button></div><p class="mute" style="font-size:12px">اكتب الكمية اللي وصلت فعلا لو مختلفة. الفرق بيتسجل باسم اللي حوّل.</p>':'<p class="mute" style="margin-top:10px">'+(D.me.id===t.user_id?'انت اللي حوّلت. لازم مدير المكان التاني يأكد الاستلام.':'مستني مدير '+esc(lname(t.to_loc))+' يأكد الاستلام.')+'</p>')+'</div>').join('');
    box.querySelectorAll('[data-ok]').forEach(b=>b.onclick=async()=>{const card=b.closest('.card');const ins=[...card.querySelectorAll('[data-v]')];
      const lines=ins.map(i=>({vid:i.dataset.v,qty:i.value===''?+i.dataset.s:+i.value}));
      if(lines.some(l=>!Number.isInteger(l.qty)||l.qty<0))return toast('اكتب كمية صح',1);
      const short=ins.some(i=>+i.value<+i.dataset.s);
      if(short&&!confirm('الكمية اللي وصلت أقل من المبعوتة. هيتسجل فرق باسم اللي حوّل ويظهر للمالك. تأكيد؟'))return;
      try{await op('receiveTransfer',{id:b.dataset.ok,lines},short?'اتسجل الاستلام ✓ مع فرق':'تم الاستلام ✓');render()}catch(e){}})})()};
VIEWS.rej=m=>{const rj=R.get();m.innerHTML=head('فواتير محتاجة مراجعة')+'<p class="mute" style="margin-top:-6px">دي فواتير اتعملت أوفلاين والسيرفر رفضها. مش مسجلة في النظام لحد ما تعيد المحاولة. لو السبب اتصلح اضغط "إعادة محاولة"، ولو مش هتتسجل اضغط "إلغاء".</p>'+(rj.length?rj.map(s=>'<div class="card" data-c="'+esc(s.cuid)+'"><h3 style="margin:0 0 4px">فاتورة '+esc(s.cuid)+'</h3><p class="mute" style="margin:0 0 6px">'+dd(s.date)+' '+tt(s.date)+' · '+esc(s.userName||'')+' · '+esc(lname(s.location))+'</p>'+
    s.items.map(x=>'<div class="line"><div class="nm" style="flex:1">'+esc(vname(x.variantId))+'</div><span>'+x.qty+' × '+fmt(x.price)+'</span></div>').join('')+
    '<p style="font-size:18px;margin:8px 0">الإجمالي: <b>'+fmt(rjTot(s))+'</b> ج.م'+(s.pay==='credit'?' (آجل)':'')+'</p><div style="background:#fdecea;color:#8a1c12;border:1px solid #e0a39c;border-radius:8px;padding:8px 10px;font-weight:700">السبب: '+esc(s.reason||'')+'</div>'+
    '<div class="row" style="margin-top:12px"><button class="btn gold" data-rt="'+esc(s.cuid)+'">إعادة محاولة</button><button class="btn red" data-cx="'+esc(s.cuid)+'">إلغاء</button></div></div>').join(''):'<div class="card"><p class="mute" style="text-align:center">مفيش فواتير مرفوضة ✓</p></div>');
  m.querySelectorAll('[data-rt]').forEach(b=>b.onclick=async()=>{const rj=R.get(),s=rj.find(x=>x.cuid===b.dataset.rt);if(!s)return;const{reason,rejAt,...p}=s;R.set(rj.filter(x=>x.cuid!==s.cuid));const q=Q.get();q.push(p);Q.set(q);badg();await trySync();render()});
  m.querySelectorAll('[data-cx]').forEach(b=>b.onclick=async()=>{if(!confirm('إلغاء الفاتورة دي نهائي؟ البيعة مش هتتسجل في النظام ومش هتقدر ترجعها.'))return;R.set(R.get().filter(x=>x.cuid!==b.dataset.cx));badg();try{D=await api('/api/data');cache()}catch(e){}toast('اتلغت الفاتورة');render()})};
VIEWS.rep=m=>{m.innerHTML=head('التقارير')+'<div class="card"><h3 style="margin-top:0">ديفو (عيوب التصنيع) حسب المورد</h3><div id="df" class="tw">جاري التحميل…</div></div><div class="card"><h3 style="margin-top:0">تعديلات الأسعار</h3><p class="mute" style="margin:-4px 0 8px;font-size:13px">كل سعر اتغيّر وقت البيع: مين غيّره، والصنف، ومن كام لكام.</p><div id="pe" class="tw">جاري التحميل…</div></div><div class="card"><h3 style="margin-top:0">آخر الفواتير</h3><div class="tw"><table><tr><th>#</th><th>التاريخ</th><th>المكان</th><th>الكاشير</th><th>الإجمالي</th></tr>'+D.recent.map(s=>'<tr><td class="num">'+s.no+'</td><td>'+dd(s.ts)+' '+tt(s.ts)+'</td><td>'+esc(lname(s.loc))+'</td><td>'+esc(s.user)+'</td><td class="num">'+fmt(s.total)+'</td></tr>').join('')+'</table></div></div>'+(isOwner()?'<div class="card"><h3 style="margin-top:0">فروق التحويلات (المبعوت أكتر من المستلم)</h3><div id="td" class="tw">جاري التحميل…</div></div>':'');
  if(isOwner())(async()=>{try{const r=await op('transferDiffs',{},false);$('#td').innerHTML=r.length?'<table><tr><th>إذن</th><th>التاريخ</th><th>من ← إلى</th><th>الصنف</th><th>اتبعت</th><th>وصل</th><th>الفرق</th><th>حوّل</th><th>استلم</th></tr>'+r.map(x=>'<tr><td class="num">'+x.no+'</td><td>'+dd(x.ts)+'</td><td>'+esc(lname(x.from_loc))+' ← '+esc(lname(x.to_loc))+'</td><td>'+esc(x.name)+'</td><td class="num">'+x.sent+'</td><td class="num">'+x.recv+'</td><td class="num" style="color:#b00020;font-weight:700">'+(x.recv-x.sent)+'</td><td>'+esc(x.sender||'')+'</td><td>'+esc(x.receiver||'')+'</td></tr>').join('')+'</table>':'<span class="mute">مفيش فروق</span>'}catch(e){$('#td').textContent='محتاج اتصال'}})();
  (async()=>{try{const r=await op('priceEdits',{},false);$('#pe').innerHTML=r.length?'<table><tr><th>التاريخ</th><th>مين</th><th>التفاصيل</th></tr>'+r.map(x=>'<tr><td>'+dd(x.ts)+' '+tt(x.ts)+'</td><td>'+esc(x.usr)+'</td><td>'+esc(x.detail)+'</td></tr>').join('')+'</table>':'<span class="mute">مفيش تعديلات أسعار</span>'}catch(e){$('#pe').textContent='محتاج اتصال'}})();
  (async()=>{try{const r=await op('defects',{},false);$('#df').innerHTML=r.length?'<table><tr><th>المورد</th><th>عدد القطع</th><th>القيمة</th></tr>'+r.map(x=>'<tr><td>'+esc(x.supplier)+'</td><td class="num">'+x.qty+'</td><td class="num">'+fmt(x.value)+'</td></tr>').join('')+'</table>':'<span class="mute">مفيش ديفو مسجل</span>'}catch(e){$('#df').textContent='محتاج اتصال'}})()};
// ---------- تقرير المبيعات بالتاريخ ----------
VIEWS.salesrep=m=>{const td=todayStr();const nw=new Date();const f1=nw.getFullYear()+'-'+String(nw.getMonth()+1).padStart(2,'0')+'-01';
  S.sr=S.sr||{from:f1,to:td,loc:'all',q:''};
  m.innerHTML=head('تقرير المبيعات','<button class="btn ghost sm" id="srpr">طباعة</button> <button class="btn ghost sm" id="srcv">تصدير Excel</button>')
   +'<div class="card"><div class="row" style="gap:8px;flex-wrap:wrap">'
   +'<div class="f"><label>من تاريخ</label><input type="date" id="srf" value="'+S.sr.from+'"></div>'
   +'<div class="f"><label>إلى تاريخ</label><input type="date" id="srt" value="'+S.sr.to+'"></div>'
   +(D.allLocations.length>1?'<div class="f"><label>الفرع</label><select id="srl"><option value="all">كل الفروع</option>'+D.allLocations.map(l=>'<option value="'+l.id+'"'+(l.id===S.sr.loc?' selected':'')+'>'+esc(l.name)+'</option>').join('')+'</select></div>':'<span id="srlw" style="display:none"></span>')
   +'<div class="f" style="flex:2;min-width:150px"><label>كود أو اسم الصنف</label><input id="srq" value="'+esc(S.sr.q)+'" placeholder="مثال: RWN/51/1121 أو فستان"></div>'
   +'</div><div class="row" style="margin-top:10px"><button class="btn gold" id="srgo">اعرض التقرير</button></div></div><div id="srout"></div>';
  $('#srf').onchange=e=>{S.sr.from=e.target.value;run()};
  $('#srt').onchange=e=>{S.sr.to=e.target.value;run()};
  if($('#srl'))$('#srl').onchange=e=>{S.sr.loc=e.target.value;run()};
  $('#srq').oninput=e=>{S.sr.q=e.target.value};$('#srq').onkeydown=e=>{if(e.key==='Enter')run()};
  $('#srgo').onclick=()=>run();$('#srpr').onclick=()=>printRep();
  $('#srcv').onclick=()=>{const r=S.srres;if(!r){toast('اعرض التقرير الأول',1);return}
    const rows=[['الكود','الصنف','اتباع','مرتجع','الصافي','المبلغ']].concat(r.rows.map(x=>[x.code,x.name,x.sold,x.ret,x.net,x.amount]));
    rows.push(['','الإجمالي','','',r.totals.sold,r.totals.ret,r.totals.net,r.totals.amount]);
    download('مبيعات-'+String(r.from).slice(0,10)+'-'+String(r.to).slice(0,10)+'.csv',csvOut(rows));toast('تم التصدير ✓')};
  run();
  async function run(){S.srres=null;$('#srout').innerHTML='<p class="mute">جاري التحميل…</p>';
    const f=new Date(S.sr.from+'T00:00:00'),t=new Date(S.sr.to+'T00:00:00');t.setDate(t.getDate()+1);
    if(isNaN(f)||isNaN(t)){$('#srout').innerHTML='<p class="mute">التواريخ غلط</p>';return}
    try{const r=await op('salesReport',{from:f.toISOString(),to:t.toISOString(),location:S.sr.loc,q:S.sr.q},false);S.srres=r;draw(r)}catch(e){$('#srout').innerHTML='<p class="mute">'+esc(e.message)+'</p>'}}
  const lastDay=r=>dd(new Date(new Date(r.to).getTime()-86400000).toISOString());
  const invNet=r=>Math.round(((r.invoices.gross-r.invoices.back)||0)*100)/100;
  function draw(r){const lc=r.location==='all'?'كل الفروع':lname(r.location);
    const card=(t,v)=>'<div style="flex:1;min-width:108px;text-align:center"><div class="mute" style="font-size:12px">'+t+'</div><div style="font-size:23px;font-weight:800">'+v+'</div></div>';
    const cards='<div class="card" style="display:flex;gap:10px;flex-wrap:wrap">'+card('قطع اتباعت',fmt(r.totals.sold))+card('مرتجع',fmt(r.totals.ret))+card('إجمالي البنود',fmt(r.totals.amount))+(r.q?'':card('صافي الفواتير',fmt(invNet(r))))+'</div>';
    const dsc=Math.round((r.totals.amount-invNet(r))*100)/100;
    const meta='<p class="mute" style="font-size:13px;margin:0 0 8px">من '+dd(r.from)+' إلى '+lastDay(r)+' · '+esc(lc)+(r.q?' · بحث: '+esc(r.q)+' · '+r.rows.length+' صنف':' · '+r.invoices.n+' فاتورة'+(dsc>0.005?' · خصومات الفواتير '+fmt(dsc)+' ج.م':''))+'</p>';
    const table=r.rows.length?'<div class="tw"><table><tr><th>الكود</th><th>الصنف</th><th>اتباع</th><th>مرتجع</th><th>الصافي</th><th>المبلغ</th></tr>'
      +r.rows.map(x=>'<tr><td class="num">'+esc(x.code||'—')+'</td><td>'+esc(x.name)+'</td><td class="num">'+fmt(x.sold)+'</td><td class="num">'+(x.ret?fmt(x.ret):'—')+'</td><td class="num">'+fmt(x.net)+'</td><td class="num">'+fmt(x.amount)+'</td></tr>').join('')
      +'<tr style="font-weight:800;background:#f1ece1"><td colspan="4">الإجمالي</td><td class="num">'+fmt(r.totals.sold)+'</td><td class="num">'+fmt(r.totals.ret)+'</td><td class="num">'+fmt(r.totals.net)+'</td><td class="num">'+fmt(r.totals.amount)+'</td></tr></table></div>'
      :'<p class="mute">مفيش مبيعات في الفترة دي.</p>';
    const bs=r.bySeller||[];
    const bcard=bs.length?'<div class="card"><h3 style="margin:0 0 8px">مبيعات حسب البائع</h3><div class="tw"><table><tr><th>البائع</th><th>عدد الفواتير</th><th>مبيعات</th><th>مرتجع</th><th>الصافي</th></tr>'
      +bs.map(x=>'<tr><td>'+esc(x.seller)+'</td><td class="num">'+fmt(x.n)+'</td><td class="num">'+fmt(x.gross)+'</td><td class="num">'+(x.back?fmt(x.back):'—')+'</td><td class="num"><b>'+fmt(x.net)+'</b></td></tr>').join('')
      +'</table></div></div>':'';
    $('#srout').innerHTML=cards+'<div class="card">'+meta+table+'</div>'+bcard}
  function printRep(){const r=S.srres;if(!r){toast('اعرض التقرير الأول',1);return}
    const lc=r.location==='all'?'كل الفروع':lname(r.location);
    const html='<h3>'+esc(D.settings.shop||'نظامي ستوك')+' — تقرير المبيعات</h3><div class="meta">من '+dd(r.from)+' إلى '+lastDay(r)+' · '+esc(lc)+(r.q?' · بحث: '+esc(r.q):' · '+r.invoices.n+' فاتورة · صافي الفواتير '+fmt(invNet(r))+' ج.م')+' · اتباع '+fmt(r.totals.sold)+' قطعة · إجمالي البنود '+fmt(r.totals.amount)+' ج.م</div>'
      +'<table><tr><th>الكود</th><th>الصنف</th><th>اتباع</th><th>مرتجع</th><th>الصافي</th><th>المبلغ</th></tr>'
      +r.rows.map(x=>'<tr><td>'+esc(x.code||'—')+'</td><td class="nm">'+esc(x.name)+'</td><td>'+fmt(x.sold)+'</td><td>'+fmt(x.ret)+'</td><td>'+fmt(x.net)+'</td><td>'+fmt(x.amount)+'</td></tr>').join('')
      +'<tr class="tot"><td colspan="4">الإجمالي</td><td>'+fmt(r.totals.sold)+'</td><td>'+fmt(r.totals.ret)+'</td><td>'+fmt(r.totals.net)+'</td><td>'+fmt(r.totals.amount)+'</td></tr></table>'
      +((r.bySeller&&r.bySeller.length)?('<h3 style="margin:12px 0 4px;font-size:13px">مبيعات حسب البائع</h3><table><tr><th>البائع</th><th>عدد الفواتير</th><th>مبيعات</th><th>مرتجع</th><th>الصافي</th></tr>'
        +r.bySeller.map(x=>'<tr><td class="nm">'+esc(x.seller)+'</td><td>'+fmt(x.n)+'</td><td>'+fmt(x.gross)+'</td><td>'+(x.back?fmt(x.back):'—')+'</td><td>'+fmt(x.net)+'</td></tr>').join('')
        +'</table>'):'');
    let st=document.getElementById('rptcss');if(!st){st=document.createElement('style');st.id='rptcss';st.textContent='@media print{@page{size:A4 landscape;margin:8mm}body.printing #app,body.printing #toast,body.printing #modal,body.printing #offb{display:none!important}body.printing #prn{display:block!important;direction:rtl;color:#000}#prn h3{font-size:16px;margin:0 0 6px}#prn .meta{font-size:11px;color:#222;margin:0 0 8px}#prn table{width:100%;border-collapse:collapse;font-size:11px}#prn th,#prn td{border:1px solid #444;padding:3px 4px;text-align:center}#prn td.nm{text-align:right}#prn tr.tot td{font-weight:800;background:#eee}}';document.head.appendChild(st)}
    let w=document.getElementById('prn');if(!w){w=document.createElement('div');w.id='prn';document.body.appendChild(w)}
    w.innerHTML=html;document.body.classList.add('printing');
    setTimeout(()=>{window.print();document.body.classList.remove('printing');try{w.innerHTML=''}catch(e){}},150)}};

// ---------- الفروع والأماكن ----------
VIEWS.branches=m=>{m.innerHTML=head('الفروع والأماكن','<button class="btn gold sm" id="nl">+ فرع جديد</button>')+'<div class="card"><p class="mute" style="font-size:13px;margin:0 0 10px">المخزون والرصيد والتحويلات بتتحسب لكل مكان لوحده. المكان اللي بيتوقف بيختفي من الشاشات، لكن بياناته ومخزونه بيفضلوا محفوظين.</p><div class="tw" id="bt">جاري التحميل…</div></div>';
  $('#nl').onclick=()=>locModal(null);
  (async()=>{try{const r=await op('locations',{},false);
    $('#bt').innerHTML='<table><tr><th>الاسم</th><th>النوع</th><th>قطع</th><th>مستخدمين</th><th>الحالة</th><th></th></tr>'+r.map(x=>'<tr><td>'+esc(x.name)+'</td><td>'+(x.type==='branch'?'فرع':'مخزن')+'</td><td class="num">'+fmt(x.stock)+'</td><td class="num">'+x.users+'</td><td><span class="tag '+(x.active?'g':'r')+'">'+(x.active?'شغال':'موقوف')+'</span></td><td><button class="btn sm ghost" data-l="'+x.id+'">تعديل</button></td></tr>').join('')+'</table>';
    $('#bt').querySelectorAll('[data-l]').forEach(b=>b.onclick=()=>locModal(r.find(x=>x.id===b.dataset.l)))}catch(e){$('#bt').textContent=e.message}})()};
function locModal(x){const isNew=!x;x=x||{name:'',type:'branch',active:1};
  modal('<h3>'+(isNew?'فرع جديد':'تعديل مكان')+'</h3><div class="f"><label>الاسم</label><input id="ln" value="'+esc(x.name)+'" placeholder="مثال: فرع المنصورة"></div>'
   +(isNew?'<div class="f" style="margin-top:8px"><label>النوع</label><select id="lt"><option value="branch">فرع (بيع)</option><option value="warehouse">مخزن</option></select></div>':'')
   +'<div class="row" style="margin-top:12px;flex-wrap:wrap"><button class="btn gold" id="ok">حفظ</button><button class="btn ghost" id="no">إلغاء</button>'+(isNew?'':'<button class="btn ghost" id="tg" style="color:var(--red)">'+(x.active?'إيقاف المكان':'تشغيل المكان')+'</button>')+'</div>');
  $('#no').onclick=closeModal;
  $('#ok').onclick=async()=>{try{if(isNew)await op('addLocation',{name:$('#ln').value,type:$('#lt').value},'تمت إضافة المكان ✓');else await op('saveLocation',{id:x.id,name:$('#ln').value},'تم الحفظ ✓');closeModal();render()}catch(e){}};
  if(!isNew)$('#tg').onclick=async()=>{try{await op('saveLocation',{id:x.id,active:x.active?0:1},x.active?'تم إيقاف المكان ✓':'تم تشغيل المكان ✓');closeModal();render()}catch(e){}}};

boot();

// ---------- Items add/edit ----------
function archiveAsk(id){op('archiveItem',{id,archived:1},false).then(r=>{
  if(r&&r.needConfirm){if(!confirm('الصنف «'+r.name+'» عليه '+r.moves+' حركة ورصيد '+r.stock+'. هيختفي من البيع بس تاريخه هيفضل زي ما هو. تأرشفه؟'))return;
    return op('archiveItem',{id,archived:1,confirm:1},false).then(()=>{toast('اتأرشف');render()})}
  toast('اتأرشف');render()}).catch(e=>toast(e.message||'مش قادر',1))}
VIEWS.archived=m=>{m.innerHTML=head('الأصناف المؤرشفة','<button class="btn ghost sm" id="bk2">رجوع</button>')+'<div class="card tw" id="atb">جاري التحميل…</div>';
  $('#bk2').onclick=()=>{view='items';render()};
  const draw=()=>op('archivedItems',{},false).then(r=>{
    $('#atb').innerHTML=r.length?'<table><tr><th>كود القطعة</th><th>اسم الصنف</th><th>الوحدة</th><th>السعر</th><th></th></tr>'+r.map(p=>'<tr><td class="num">'+esc(p.code||'—')+'</td><td>'+esc(p.name)+'</td><td>'+esc(p.unit||'—')+'</td><td class="num">'+fmt(p.price)+'</td><td><button class="btn sm gold" data-un="'+p.id+'">إرجاع للبيع</button></td></tr>').join('')+'</table>':'<p class="mute">مفيش أصناف مؤرشفة.</p>';
    $('#atb').querySelectorAll('[data-un]').forEach(b=>b.onclick=()=>{if(!confirm('يرجع للبيع تاني؟'))return;
      op('archiveItem',{id:b.dataset.un,archived:0},false).then(()=>{toast('رجع للبيع');draw()}).catch(e=>toast(e.message||'',1))})}).catch(e=>{$('#atb').textContent=e.message||'محتاج اتصال'});
  draw()};
VIEWS.items=m=>{m.innerHTML=head('الأصناف','<button class="btn ghost sm" id="exp">تصدير Excel</button> <button class="btn ghost sm" id="imp">استيراد Excel</button> <button class="btn gold sm" id="add">+ صنف جديد</button>'+(isOwner()?'<button class="btn ghost sm" id="arh">المؤرشفة</button>':'')+'')+'<div class="card"><input id="q" placeholder="ابحث بالاسم أو كود القطعة أو الباركود" value="'+esc(S.iq||'')+'" style="margin-bottom:10px"><div class="tw" id="tb"></div></div>';
  $('#add').onclick=()=>itemModal();$('#exp').onclick=exportItems;$('#imp').onclick=importModal;if($('#arh'))$('#arh').onclick=()=>{view='archived';render()};$('#q').oninput=e=>{S.iq=e.target.value;draw()};draw();
  function draw(){const t=(S.iq||'').toLowerCase();const bp={};D.variants.forEach(v=>(bp[v.productId]=bp[v.productId]||[]).push(v));
    const r=D.products.filter(p=>!p.archived).filter(p=>!t||(p.name+' '+(p.code||'')+' '+(bp[p.id]||[]).map(v=>v.barcode).join(' ')).toLowerCase().includes(t)).slice(0,200);
    $('#tb').innerHTML='<table><tr><th>كود القطعة</th><th>اسم الصنف</th><th>الوحدة</th><th>السعر</th><th>الباركود</th><th></th></tr>'+r.map(p=>{const v=(bp[p.id]||[])[0]||{};return '<tr><td class="num">'+esc(p.code||'—')+'</td><td>'+esc(p.name)+'</td><td>'+esc(p.unit||'—')+'</td><td class="num">'+fmt(p.price)+'</td><td class="num">'+esc(v.barcode||'—')+'</td><td><button class="btn sm ghost" data-e="'+p.id+'">تعديل</button>'+(isMgr()?' <button class="btn sm red" data-ar="'+p.id+'">أرشفة</button>':'')+'</td></tr>'}).join('')+'</table>';
    $('#tb').querySelectorAll('[data-ar]').forEach(b=>b.onclick=()=>archiveAsk(b.dataset.ar));
    $('#tb').querySelectorAll('[data-e]').forEach(b=>b.onclick=()=>itemModal(b.dataset.e))}};
function itemModal(pid){const p=pid?P[pid]:{name:'',code:'',unit:'',category:'',price:'',cost:'',supplier_id:''};const v=pid?(D.variants.filter(x=>x.productId===pid)[0]||{}):{barcode:'',minQty:2};
  const sup='<select id="isu"><option value="">-</option>'+D.suppliers.map(s=>'<option value="'+s.id+'"'+(s.id===p.supplier_id?' selected':'')+'>'+esc(s.name)+'</option>').join('')+'</select>';
  // nz-48: مفيش مقاسات ولا ألوان — الصنف نسخة واحدة بالكود والباركود
  modal('<h3>'+(pid?'تعديل صنف':'صنف جديد')+'</h3><div class="row" style="gap:8px"><div style="flex:2"><label>الاسم</label><input id="in" value="'+esc(p.name)+'"></div><div style="flex:1"><label>كود القطعة</label><input id="icode" placeholder="مثال: RWN/51/1121" value="'+esc(p.code||'')+'"></div></div><div class="row" style="gap:8px;margin-top:8px"><div class="f" style="flex:1"><label>الوحدة</label><input id="iun" placeholder="قطعة / دستة / كرتونة" value="'+esc(p.unit||'')+'"></div><div class="f" style="flex:1"><label>سعر البيع</label><input id="ip" type="number" value="'+(p.price??'')+'"></div>'+(D.me.role==='owner'?'<div class="f" style="flex:1"><label>التكلفة</label><input id="ic" type="number" value="'+(p.cost??'')+'"></div>':'')+'</div><div class="row" style="gap:8px;margin-top:8px"><div class="f" style="flex:1"><label>القسم</label><input id="ig" value="'+esc(p.category||'')+'"></div><div class="f" style="flex:1"><label>المورد</label>'+sup+'</div></div><div class="row" style="gap:8px;margin-top:8px"><div class="f" style="flex:1"><label>الباركود</label><input id="ibc" placeholder="اتركه فاضي والنظام يعمل واحد" value="'+esc(v.barcode||'')+'" inputmode="numeric"></div><div class="f" style="flex:1"><label>الحد الأدنى</label><input id="imq" type="number" value="'+(v.minQty??2)+'"></div></div><div class="row" style="margin-top:12px"><button class="btn gold" id="ok">حفظ</button><button class="btn ghost" id="no">إلغاء</button></div>');
  const bind=()=>{};bind();
  $('#no').onclick=closeModal;
  $('#ok').onclick=async()=>{try{await op('saveItem',{id:pid,name:$('#in').value,code:$('#icode').value,unit:$('#iun').value,price:$('#ip').value,cost:$('#ic')?$('#ic').value:p.cost,category:$('#ig').value,supplier_id:$('#isu').value,barcode:$('#ibc').value,min_qty:$('#imq').value});closeModal();render()}catch(e){}}}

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
  function draw(){$('#tl').innerHTML=(S.si.length?S.si.map((x,i)=>'<div class="line"><div class="nm">'+esc(vname(x.id))+'</div><input type="number" data-q="'+i+'" value="'+x.qty+'" style="width:80px"><button class="btn sm red" data-x="'+i+'">✕</button></div>').join(''):'<p class="mute" style="text-align:center">امسح الأصناف اللي راجعة للمورد</p>')+'<div class="f" style="margin-top:10px"><label>السبب</label><select id="rs"><option value="ديفو"'+((S.rsn||'ديفو')==='ديفو'?' selected':'')+'>ديفو (عيب أو مقاس غلط)</option><option value="صنف راكد"'+(S.rsn==='صنف راكد'?' selected':'')+'>صنف راكد (الموديل ما اتباعش، رجوع في المدة المتفق عليها)</option></select></div><button class="btn gold big" id="go" style="margin-top:10px"'+(S.si.length?'':' disabled')+'>سجّل المرتجع</button>';
    $('#tl').querySelectorAll('[data-q]').forEach(i=>i.onchange=()=>S.si[+i.dataset.q].qty=+i.value);$('#tl').querySelectorAll('[data-x]').forEach(b=>b.onclick=()=>{S.si.splice(+b.dataset.x,1);draw()});
    $('#rs').onchange=e=>{S.rsn=e.target.value};$('#go').onclick=async()=>{try{await op('supplierReturnBatch',{location:S.sl2,supplier:S.ss,reason:$('#rs').value,items:S.si.map(x=>({variantId:x.id,qty:x.qty}))},'تم تسجيل المرتجع ✓');S.si=[];draw()}catch(e){}}}};

// ---------- Excel (CSV) import / export ----------
const COLS=[['name','الاسم'],['code','كود القطعة'],['category','القسم'],['price','سعر البيع'],['cost','التكلفة'],['supplier','المورد'],['unit','الوحدة'],['barcode','الباركود'],['min_qty','الحد الأدنى'],['qty','الكمية']];
function csvOut(rows){return '\ufeff'+rows.map(r=>r.map(c=>{c=String(c??'');return /[",\n;]/.test(c)?'"'+c.replace(/"/g,'""')+'"':c}).join(',')).join('\r\n')}
function download(name,text){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'}));a.download=name;document.body.appendChild(a);a.click();a.remove()}
function exportItems(){const l=myLoc(),sn={};D.suppliers.forEach(s=>sn[s.id]=s.name);const rows=[COLS.map(c=>c[1])];
  for(const v of D.variants){const p=P[v.productId];rows.push([p.name,p.code||'',p.category||'',p.price,D.me.role==='owner'?p.cost??'':'',sn[p.supplier_id]||'',p.unit||'',v.barcode,v.minQty,stock(l,v.id)])}
  download('اصناف-'+new Date().toISOString().slice(0,10)+'.csv',csvOut(rows));toast('تم التصدير ✓')}
function csvParse(t){t=t.replace(/^\ufeff/,'');const d=(t.split('\n')[0].match(/;/g)||[]).length>(t.split('\n')[0].match(/,/g)||[]).length?';':(t.split('\n')[0].includes('\t')?'\t':',');
  const out=[];let row=[],f='',q=false;for(let i=0;i<t.length;i++){const c=t[i];if(q){if(c==='"'){if(t[i+1]==='"'){f+='"';i++}else q=false}else f+=c}else if(c==='"')q=true;else if(c===d){row.push(f);f=''}else if(c==='\n'||c==='\r'){if(c==='\r'&&t[i+1]==='\n')i++;row.push(f);f='';if(row.some(x=>x.trim()!==''))out.push(row);row=[]}else f+=c}
  row.push(f);if(row.some(x=>x.trim()!==''))out.push(row);return out}
function importModal(){modal('<h3>استيراد أصناف من Excel</h3><p class="mute">احفظ الملف كـ CSV (ملف > حفظ باسم > CSV). الأعمدة: '+COLS.map(c=>c[1]).join(' / ')+'. الباركود والكمية اختياريين.</p><div class="f"><label>الكمية تتسجل في</label>'+locSel('il',1)+'</div><input type="file" id="fi" accept=".csv,.txt" style="margin:10px 0"><div id="pv"></div><div class="row" style="margin-top:12px"><button class="btn gold" id="ok" disabled>استيراد</button><button class="btn ghost" id="no">إلغاء</button></div>');
  let rows=[];$('#no').onclick=closeModal;
  $('#fi').onchange=async e=>{const f=e.target.files[0];if(!f)return;const t=await f.text();const g=csvParse(t);const hd=g[0].map(h=>h.trim());const map=hd.map(h=>{const c=COLS.find(c=>c[1]===h||c[0]===h);return c?c[0]:null});
    if(!map.includes('name')||!map.includes('price')){$('#pv').innerHTML='<p style="color:#b4463c">الملف لازم فيه عمود "الاسم" و"سعر البيع"</p>';return}
    rows=g.slice(1).map(r=>{const o={};map.forEach((k,i)=>{if(k)o[k]=(r[i]||'').trim()});return o});
    $('#pv').innerHTML='<p><b>'+rows.length+'</b> سطر جاهز. أول 3:</p><div class="tw"><table>'+rows.slice(0,3).map(r=>'<tr><td>'+esc(r.name)+'</td><td>'+esc(r.unit||'')+'</td><td class="num">'+esc(r.price)+'</td></tr>').join('')+'</table></div>';$('#ok').disabled=false};
  $('#ok').onclick=async()=>{try{const r=await op('importItems',{location:$('#il')?$('#il').value:myLoc(),rows},false);closeModal();toast('تم: '+r.newProducts+' صنف جديد، '+r.updated+' اتحدث','');render()}catch(e){}}}

// ---------- Period helper ----------
function period(k){const n=new Date(),d0=new Date(n.getFullYear(),n.getMonth(),n.getDate());
  if(k==='day')return{from:d0.toISOString(),to:new Date(d0.getTime()+864e5).toISOString()};
  if(k==='month')return{from:new Date(n.getFullYear(),n.getMonth(),1).toISOString(),to:new Date(n.getFullYear(),n.getMonth()+1,1).toISOString()};
  return{}}
const PER=[['day','اليوم'],['month','الشهر ده'],['all','كل المدة']];
const perBar=()=>'<div class="row" style="gap:6px;margin:6px 0 10px">'+PER.map(p=>'<button class="btn sm '+((S.per||'month')===p[0]?'gold':'ghost')+'" data-p="'+p[0]+'">'+p[1]+'</button>').join('')+'</div>';
const perBind=()=>document.querySelectorAll('[data-p]').forEach(b=>b.onclick=()=>{S.per=b.dataset.p;render()});

// ---------- ملخص واتس اب (owner only; nothing is sent by the app, the owner taps send in WhatsApp) ----------
function waText(r,label){const L=[];const T=r.branches.reduce((a,b)=>({n:a.n+b.invoices,s:a.s+b.sales,cr:a.cr+b.credit,rn:a.rn+b.returns_n,rt:a.rt+b.returns,df:a.df+b.defects,ex:a.ex+b.expenses,lw:a.lw+b.low_n}),{n:0,s:0,cr:0,rn:0,rt:0,df:0,ex:0,lw:0});
  L.push('*ملخص نظامي ستوك*','التاريخ: '+label,'');
  L.push('*المبيعات:* '+fmt(T.s)+' ج.م ('+T.n+' فاتورة)');if(T.cr)L.push('منها آجل: '+fmt(T.cr)+' ج.م');
  L.push('*المرتجعات:* '+(T.rn?T.rn+' ('+fmt(T.rt)+' ج.م)'+(T.df?'، ديفو '+T.df+' قطعة':''):'مفيش'));
  L.push('*المصروفات:* '+fmt(T.ex)+' ج.م','');
  for(const b of r.branches){L.push('*'+b.name+'*','مبيعات '+fmt(b.sales)+' ج.م ('+b.invoices+' فاتورة)'+(b.returns_n?'، مرتجع '+fmt(b.returns)+' ج.م':''));
    const s=b.shift;L.push(!s?'الخزينة: مفيش وردية النهاردة':s.status==='open'?'الخزينة: الوردية لسه مفتوحة (عهدة '+fmt(s.opening)+' ج.م)':'الخزينة: اتقفلت. العد '+fmt(s.counted)+' ج.م، الفرق '+(s.diff>0?'+':'')+fmt(s.diff)+' ج.م');L.push('')}
  
  if(T.lw){L.push('*نواقص:* '+T.lw+' صنف تحت الحد');for(const b of r.branches)for(const x of b.low_top)L.push('- '+[x.name,x.unit].filter(Boolean).join(' ')+' ('+b.name+'): '+x.bal);const more=T.lw-r.branches.reduce((a,b)=>a+b.low_top.length,0);if(more>0)L.push('و '+more+' صنف تاني')}else L.push('*نواقص:* مفيش');
  L.push('','*للموردين:* '+fmt(r.supplier_due)+' ج.م'+(r.supplier_paid?' (اتدفع النهاردة '+fmt(r.supplier_paid)+')':''));
  return L.join('\n')}
VIEWS.wa=m=>{const td=todayStr();S.wd=S.wd||td;
  m.innerHTML=head('ملخص واتس اب')+'<div class="card"><div class="f"><label>اليوم</label><input type="date" id="wd" value="'+S.wd+'" max="'+td+'"></div><div id="wb" class="mute">جاري التحميل…</div></div>';
  $('#wd').onchange=e=>{S.wd=e.target.value||td;render()};
  (async()=>{try{const [Y,M,Dn]=S.wd.split('-').map(Number),d0=new Date(Y,M-1,Dn);const r=await op('daySummary',{from:d0.toISOString(),to:new Date(Y,M-1,Dn+1).toISOString()},false);
    const t=waText(r,Dn+'/'+M+'/'+Y);$('#wb').className='';$('#wb').innerHTML='<pre id="wt" style="white-space:pre-wrap;direction:rtl;text-align:right;font:inherit;background:#f7f5f0;border-radius:12px;padding:12px;margin:0 0 12px">'+esc(t)+'</pre><p class="mute" style="font-size:13px;margin:0 0 10px">الرسالة مش بتتبعت لوحدها. هتفتح واتساب وانت تختار الشخص وتدوس إرسال.</p><div class="row" style="gap:8px;flex-wrap:wrap"><a class="btn big" id="ws" style="text-decoration:none;text-align:center;flex:1" target="_blank" rel="noopener" href="https://wa.me/?text='+encodeURIComponent(t)+'">ابعت على واتساب</a><button class="btn ghost" id="wc">نسخ</button></div>';
    $('#wc').onclick=async()=>{try{await navigator.clipboard.writeText(t);toast('تم النسخ')}catch(e){const r=document.createRange();r.selectNodeContents($('#wt'));const s=getSelection();s.removeAllRanges();s.addRange(r);toast('حدد واختار نسخ',1)}}}catch(e){$('#wb').textContent=e.message}})()};
// ---------- Supplier accounts ----------
VIEWS.sup=m=>{m.innerHTML=head('حسابات الموردين','<button class="btn gold sm" id="ns">+ مورد</button>')+'<div class="card"><div class="tw" id="tb">جاري التحميل…</div></div>';
  $('#ns').onclick=()=>{modal('<h3>مورد جديد</h3><div class="f"><label>الاسم</label><input id="sn"></div><div class="f" style="margin-top:8px"><label>النوع</label><select id="sk"><option value="factory">مصنع</option><option value="office">مكتب</option></select></div><div class="row" style="margin-top:12px"><button class="btn gold" id="ok">حفظ</button><button class="btn ghost" id="no">إلغاء</button></div>');$('#no').onclick=closeModal;$('#ok').onclick=async()=>{try{await op('addSupplier',{name:$('#sn').value,kind:$('#sk').value});closeModal();render()}catch(e){}}};
  (async()=>{try{const r=await op('supBal',{},false);const tot=r.reduce((a,x)=>a+x.balance,0);
    $('#tb').innerHTML='<table><tr><th>المورد</th><th>فواتير</th><th>مدفوع</th><th>مرتجع</th><th>المطلوب</th></tr>'+r.map(x=>'<tr data-s="'+x.id+'" style="cursor:pointer"><td>'+esc(x.name)+'</td><td class="num">'+fmt(x.invoices)+'</td><td class="num">'+fmt(x.payments)+'</td><td class="num">'+fmt(x.credits)+'</td><td><span class="tag '+(x.balance>0?'r':'')+'">'+fmt(x.balance)+'</span></td></tr>').join('')+'</table><p style="font-size:18px"><b>إجمالي المطلوب للموردين: '+fmt(tot)+' ج.م</b></p>';
    $('#tb').querySelectorAll('[data-s]').forEach(t=>t.onclick=()=>{S.sup=t.dataset.s;view='ledger';render()})}catch(e){$('#tb').textContent='محتاج اتصال'}})()};
VIEWS.purch=m=>{const p=period(S.per||'month');
  m.innerHTML=head('فواتير الشراء (بسعر الشراء)')+perBar()+'<div class="card"><div class="tw" id="tb">جاري التحميل…</div><p class="mute" style="font-size:13px">المبالغ هنا بسعر الشراء من المصنع أو المكتب، ومالهاش علاقة بسعر البيع. الاستلام بالتكلفة بيسجل فاتورة هنا تلقائي.</p></div>';perBind();
  (async()=>{try{const r=await op('purchases',Object.assign({},p,{page:S.purg||1,per:50}),false);const K={factory:'مصنع',office:'مكتب'};
    $('#tb').innerHTML=r.rows.length?'<table><tr><th>التاريخ</th><th>المورد</th><th>النوع</th><th>البيان</th><th>الإجمالي (سعر الشراء)</th></tr>'+r.rows.map(t=>'<tr'+(function(){const m=/إذن استلام (\d+)/.exec(t.ref||'');return m?' data-rc="'+m[1]+'"':' data-tx="'+t.id+'"'})()+' style="cursor:pointer"><td>'+dd(t.ts)+'</td><td>'+esc(t.supplier||'')+'</td><td>'+(K[t.skind]||'')+'</td><td>'+esc((t.ref||'')+(t.note?' - '+t.note:''))+'</td><td class="num">'+fmt(t.amount)+'</td></tr>').join('')+'<tr class="tot"><td colspan="4">الإجمالي ('+((r.count||r.rows.length)+' فاتورة')+')</td><td class="num">'+fmt(r.total)+' ج.م</td></tr></table>'+'<p class="mute" style="font-size:13px">دوس على أي فاتورة عشان تشوف الأصناف والكميات وسعر شراء كل صنف.</p>'+pagerHtml(r):'<p class="mute">مفيش فواتير شراء في المدة دي.</p>';wirePager($('#tb'),r,'purg');$('#tb').querySelectorAll('[data-tx]').forEach(t=>t.onclick=async()=>{try{const x=await op('invoiceLines',{id:t.dataset.tx},false);
      modal('<h3>فاتورة شراء'+(x.ref?' '+esc(x.ref):'')+'</h3><div class="tw"><table><tr><th>الصنف</th><th>الكمية</th><th>سعر الشراء</th><th>الإجمالي</th></tr>'+x.lines.map(l=>'<tr><td>'+esc(l.name||vname(l.vid))+'</td><td class="num">'+l.qty+'</td><td class="num">'+fmt(l.cost)+'</td><td class="num">'+fmt(l.qty*l.cost)+'</td></tr>').join('')+(x.lines.length?'<tr class="tot"><td colspan="3">الإجمالي</td><td class="num">'+fmt(x.total)+' ج.م</td></tr>':'')+'</table></div>'+(x.lines.length?'':'<p class="mute">الفاتورة دي اتسجلت بالمبلغ بس من غير أصناف.</p>')+'<div class="row" style="margin-top:12px"><button class="btn ghost" id="no">إغلاق</button></div>');$('#no').onclick=closeModal}catch(e){toast(e.message||'محتاج اتصال',1)}});
$('#tb').querySelectorAll('[data-rc]').forEach(t=>t.onclick=async()=>{try{const x=await op('purchaseLines',{no:t.dataset.rc},false);modal('<h3>فاتورة استلام رقم '+x.no+'</h3><div class="tw"><table><tr><th>الصنف</th><th>الكمية</th><th>سعر الشراء</th><th>الإجمالي</th></tr>'+x.lines.map(l=>'<tr><td>'+esc(vname(l.vid))+'</td><td class="num">'+l.qty+'</td><td class="num">'+fmt(l.cost||0)+'</td><td class="num">'+fmt(l.qty*(l.cost||0))+'</td></tr>').join('')+'<tr class="tot"><td colspan="3">الإجمالي</td><td class="num">'+fmt(x.total)+' ج.م</td></tr></table></div><div class="row" style="margin-top:12px"><button class="btn ghost" id="no">إغلاق</button></div>');$('#no').onclick=closeModal}catch(e){toast(e.message||'محتاج اتصال',1)}})}catch(e){$('#tb').textContent='محتاج اتصال'}})()};
VIEWS.ledger=m=>{const id=S.sup,sp=D.suppliers.find(s=>s.id===id)||{name:''};
  m.innerHTML=head('حساب: '+esc(sp.name),'<button class="btn ghost sm" id="inv">+ فاتورة</button> <button class="btn gold sm" id="pay">+ دفعة</button>')+'<div class="card"><div class="tw" id="tb">جاري التحميل…</div></div>';
  const form=(title,key)=>{modal('<h3>'+title+'</h3><div class="f"><label>المبلغ</label><input id="am" type="number" inputmode="decimal"></div>'+(key==='supplierPay'?'<div class="f" style="margin-top:8px"><label>الطريقة</label><select id="md"><option value="cash">كاش</option><option value="wallet">محفظة</option><option value="bank">تحويل</option></select></div>':'<div class="f" style="margin-top:8px"><label>رقم الفاتورة</label><input id="rf"></div>')+'<div class="f" style="margin-top:8px"><label>ملاحظة</label><input id="nt"></div><div class="row" style="margin-top:12px"><button class="btn gold" id="ok">حفظ</button><button class="btn ghost" id="no">إلغاء</button></div>');$('#no').onclick=closeModal;
    $('#ok').onclick=async()=>{try{await op(key,{supplier:id,amount:$('#am').value,method:$('#md')?$('#md').value:undefined,ref:$('#rf')?$('#rf').value:undefined,note:$('#nt').value});closeModal();render()}catch(e){}}};
  const invForm=()=>{S.il=[{variantId:'',name:'',qty:'',cost:''}];
    const dl='<datalist id="dlp">'+D.products.map(p=>'<option value="'+esc(p.name)+'">').join('')+'</datalist>';
    const rowsHTML=()=>S.il.map((l,i)=>'<div class="ln"><input class="li-n" data-i="'+i+'" list="dlp" value="'+esc(l.name)+'" placeholder="اسم الصنف أو الباركود" autocomplete="off"><div class="row" style="gap:6px;margin-top:6px;align-items:flex-end"><div style="flex:1"><div class="mute" style="font-size:11px">الكمية</div><input class="li-q" data-i="'+i+'" type="number" inputmode="decimal" value="'+esc(l.qty)+'"></div><div style="flex:1"><div class="mute" style="font-size:11px">سعر الشراء</div><input class="li-c" data-i="'+i+'" type="number" inputmode="decimal" value="'+esc(l.cost)+'"></div><div style="min-width:72px"><div class="mute" style="font-size:11px">الإجمالي</div><div class="li-t num" data-i="'+i+'" style="padding:10px 0;text-align:center">'+fmt((+l.qty||0)*(+l.cost||0))+'</div></div><button class="btn sm ghost li-x" data-i="'+i+'">✕</button></div></div>').join('');
    modal('<h3>فاتورة شراء من '+esc(sp.name)+'</h3><div class="f"><label>رقم الفاتورة</label><input id="rf"></div><div class="f" style="margin-top:8px"><label>ملاحظة</label><input id="nt"></div><div id="lbs" style="margin-top:6px"></div>'+dl+'<button class="btn ghost sm" id="addl" style="margin-top:8px">+ سطر جديد</button><p style="margin-top:10px;font-size:18px">الإجمالي: <b id="itot">0</b> ج.م</p><p class="mute" style="font-size:13px">الفاتورة دي بتسجل حساب المورد بس. دخول المخزن بيبقى من "استلام بضاعة" عشان مفيش عد مكرر. ولو البضاعة دي هتستلمها بإذن استلام، متسجلهاش هنا كمان — إذن الاستلام بيعمل فاتورة المورد لوحده.</p><div class="row" style="margin-top:12px"><button class="btn gold" id="ok">حفظ</button><button class="btn ghost" id="no">إلغاء</button></div>');
    const tot=()=>S.il.reduce((a,l)=>a+(+l.qty||0)*(+l.cost||0),0);
    const upd=()=>{$('#itot').textContent=fmt(tot());S.il.forEach((l,i)=>{const c=document.querySelector('.li-t[data-i="'+i+'"]');if(c)c.textContent=fmt((+l.qty||0)*(+l.cost||0))})};
    const bind=()=>{
      document.querySelectorAll('.li-n').forEach(e=>e.oninput=()=>{const i=+e.dataset.i;S.il[i].name=e.value;const p=D.products.find(x=>x.name===e.value);S.il[i].variantId=p?p.id:''});
      document.querySelectorAll('.li-q').forEach(e=>e.oninput=()=>{S.il[+e.dataset.i].qty=e.value;upd()});
      document.querySelectorAll('.li-c').forEach(e=>e.oninput=()=>{S.il[+e.dataset.i].cost=e.value;upd()});
      document.querySelectorAll('.li-x').forEach(e=>e.onclick=()=>{if(S.il.length>1){S.il.splice(+e.dataset.i,1);redraw();upd()}})};
    const redraw=()=>{$('#lbs').innerHTML=rowsHTML();bind()};
    redraw();$('#no').onclick=closeModal;
    $('#addl').onclick=()=>{S.il.push({variantId:'',name:'',qty:'',cost:''});redraw();upd()};
    $('#ok').onclick=async()=>{const ls=S.il.filter(l=>(l.name||'').trim()||+l.qty||l.cost);
      if(!ls.length)return toast('ضيف سطر واحد على الأقل',1);
      if(ls.some(l=>!(+l.qty>0)))return toast('الكمية لازم أكبر من صفر',1);
      if(ls.some(l=>l.cost===''||l.cost==null||!(+l.cost>=0)))return toast('اكتب سعر الشراء',1);
      try{const t0=tot();const dup=await op('dupInvoice',{supplier:id,amount:t0,days:7},false);
        if(dup&&!confirm('فيه فاتورة سابقة ('+(dup.ref||'')+') بنفس المبلغ ('+fmt(dup.amount)+' ج.م) لنفس المورد بتاريخ '+dd(dup.ts)+'.\nمتأكد إن دي فاتورة تانية مش نفس المستند؟'))return;
        await op('supplierInvoiceLines',{supplier:id,ref:$('#rf').value,note:$('#nt').value,location:myLoc(),lines:ls.map(l=>({variantId:l.variantId,name:l.name,qty:+l.qty,cost:+l.cost}))});closeModal();render()}catch(e){}};
  };
  $('#pay').onclick=()=>form('دفعة لـ '+sp.name,'supplierPay');$('#inv').onclick=invForm;
  (async()=>{try{const r=await op('ledger',{supplier:id,page:S.ledg||1,per:50},false);const rows=r.rows||[],K={invoice:'فاتورة',payment:'دفعة',credit:'مرتجع'};
    $('#tb').innerHTML=(rows.length?'<table><tr><th>التاريخ</th><th>النوع</th><th>البيان</th><th>المبلغ</th></tr>'+rows.map(t=>'<tr><td>'+dd(t.ts)+'</td><td><span class="tag '+(t.kind==='invoice'?'r':'')+'">'+K[t.kind]+'</span></td><td>'+esc((t.ref||'')+(t.note?' - '+t.note:''))+'</td><td class="num">'+fmt(t.amount)+'</td></tr>').join('')+'</table>':'<p class="mute">مفيش حركات لسه. الاستلام بالتكلفة بيسجل فاتورة تلقائي.</p>')+pagerHtml(r);wirePager($('#tb'),r,'ledg')}catch(e){$('#tb').textContent='محتاج اتصال'}})()};
// ---------- Expenses ----------
const EXC=['إيجار','كهرباء ومياه','مرتبات','نقل وشحن','صيانة','تغليف','أخرى'];
VIEWS.exp=m=>{const l=S.el||myLoc();S.el=l;const p=period(S.per||'month');
  m.innerHTML=head('المصروفات','<button class="btn gold sm" id="ne">+ مصروف</button>')+perBar()+'<div class="card"><div class="tw" id="tb">جاري التحميل…</div></div>';perBind();
  $('#ne').onclick=async()=>{let AC=[];try{AC=await op('accounts',{},false)}catch(e){}
    const accSel=AC.length?'<div class="f" style="margin-top:8px"><label>مدفوع من</label><select id="ea">'+AC.map(a=>'<option value="'+a.id+'">'+esc(a.name)+' — '+fmt(a.balance)+' ج.م</option>').join('')+'</select></div>':'<p class="mute" style="font-size:13px">مفيش خزنة مسجلة — اعمل خزنة من شاشة الخزائن الأول.</p>';
    modal('<h3>مصروف جديد</h3><div class="f"><label>النوع</label><select id="ec">'+EXC.map(c=>'<option>'+c+'</option>').join('')+'</select></div><div class="f" style="margin-top:8px"><label>المبلغ</label><input id="am" type="number" inputmode="decimal"></div>'+accSel+(D.allLocations.length>1?'<div class="f" style="margin-top:8px"><label>الفرع</label>'+locSel('el2',1)+'</div>':'')+'<div class="f" style="margin-top:8px"><label>ملاحظة</label><input id="nt"></div><div class="row" style="margin-top:12px"><button class="btn gold" id="ok">حفظ</button><button class="btn ghost" id="no">إلغاء</button></div>');$('#no').onclick=closeModal;
    $('#ok').onclick=async()=>{try{await op('addExpense',{category:$('#ec').value,amount:$('#am').value,note:$('#nt').value,acc:$('#ea')?$('#ea').value:undefined,location:$('#el2')?$('#el2').value:myLoc()});closeModal();render()}catch(e){}}};
  (async()=>{try{const r=await op('expenses',Object.assign({},p,{page:S.expg||1,per:50}),false);const rows=r.rows||[],tot=r.total||0;
    const own=D.me.role==='owner';
    $('#tb').innerHTML=(rows.length?'<table><tr><th>التاريخ</th><th>النوع</th><th>الفرع</th><th>مدفوع من</th><th>ملاحظة</th><th>المبلغ</th>'+(own?'<th></th>':'')+'</tr>'+rows.map(x=>'<tr><td>'+dd(x.ts)+'</td><td>'+esc(x.category)+'</td><td>'+esc(lname(x.location_id))+'</td><td>'+esc(x.acc||'—')+'</td><td>'+esc(x.note||'')+'</td><td class="num">'+fmt(x.amount)+'</td>'+(own?'<td><button class="btn sm ghost" data-d="'+x.id+'">مسح</button></td>':'')+'</tr>').join('')+'</table>':'<p class="mute">مفيش مصروفات في الفترة دي</p>')+'<p style="font-size:18px"><b>الإجمالي: '+fmt(tot)+' ج.م</b></p>'+pagerHtml(r);
    wirePager($('#tb'),r,'expg');
    if(own)document.querySelectorAll('#tb [data-d]').forEach(b=>b.onclick=async()=>{if(!confirm('مسح المصروف ده؟'))return;try{await op('delExpense',{id:b.dataset.d});render()}catch(e){}})}catch(e){$('#tb').textContent='محتاج اتصال'}})()};
// ---------- Profit ----------
VIEWS.profit=m=>{const p=period(S.per||'month');
  m.innerHTML=head('الأرباح')+perBar()+'<div class="card" id="pf">جاري التحميل…</div>';perBind();
  (async()=>{try{const r=await op('profit',p,false);const row=(k,v,c)=>'<tr><td>'+k+'</td><td class="num"'+(c?' style="color:'+c+'"':'')+'><b>'+fmt(v)+' ج.م</b></td></tr>';
    $('#pf').innerHTML='<div class="tw"><table class="kv"><tr><th>البند</th><th>المبلغ</th></tr>'+row('المبيعات ('+r.invoices+' فاتورة)',r.revenue)+row('تكلفة البضاعة المباعة',-r.cogs)+row('مجمل الربح',r.gross)+row('المصروفات',-r.expenses)+'<tr class="tot"><td>صافي الربح</td><td class="num" style="color:'+(r.net>=0?'#1f6b45':'#b4463c')+'"><b>'+fmt(r.net)+' ج.م</b></td></tr></table></div>'+(r.bycat.length?'<h3>المصروفات حسب النوع</h3><div class="tw"><table class="kv"><tr><th>النوع</th><th>المبلغ</th></tr>'+r.bycat.map(c=>row(esc(c.category),c.amount)).join('')+'</table></div>':'')+'<h3>المشتريات (معلومة فقط)</h3><div class="tw"><table class="kv"><tr><th>البند</th><th>المبلغ</th></tr>'+row('فواتير الشراء في الفترة (بسعر الشراء)',r.purchases||0)+'</table></div><p class="mute" style="font-size:13px">مش بتتخصم هنا لأن تكلفة البضاعة بتتحسب وقت البيع (تكلفة المباعة). لو اتخصمت كمان هتتحسب مرتين.</p>'+'<p class="mute">المدفوع للموردين في الفترة: '+fmt(r.supplier_paid)+' ج.م (مش مخصوم من الربح لأنه سداد لفواتير بضاعة)</p>'}catch(e){$('#pf').textContent='محتاج اتصال'}})()};


// ---------- الخزائن والبنوك ----------
VIEWS.acct=m=>{const p=period(S.per||'month');
  m.innerHTML=head('الخزائن والبنوك','<button class="btn gold sm" id="na">+ حساب</button>')
   +'<div class="row" style="gap:8px;flex-wrap:wrap;margin:6px 0 12px"><button class="btn sm" id="dep">إيداع</button><button class="btn sm ghost" id="wd">صرف</button><button class="btn sm ghost" id="tr">تحويل بينهم</button></div>'
   +'<div id="cards" class="row" style="gap:10px;flex-wrap:wrap"><p class="mute">جاري التحميل…</p></div>'
   +'<div class="card" style="margin-top:12px"><h3 style="margin-top:0">آخر الحركات</h3><div class="tw" id="tb"><p class="mute">جاري التحميل…</p></div></div>';
  const accOpts=(list,sel)=>list.map(a=>'<option value="'+a.id+'"'+(a.id===sel?' selected':'')+'>'+esc(a.name)+' — '+fmt(a.balance)+' ج.م</option>').join('');
  const load=async()=>{
    let A=[];try{A=await op('accounts',{},false)}catch(e){$('#cards').innerHTML='<p class="mute">'+(e.message||'محتاج اتصال')+'</p>';return}
    $('#cards').innerHTML=A.length?A.map(a=>'<div class="card" style="flex:1;min-width:230px;margin:0"><div class="mute" style="font-size:13px">'+(a.kind==='bank'?'بنك':'خزنة')+(a.location_id?' · '+esc(lname(a.location_id)):'')+'</div><div style="font-size:18px;font-weight:700;margin:4px 0">'+esc(a.name)+'</div><div style="font-size:26px;font-weight:800;color:'+(a.balance>=0?'#1f6b45':'#b4463c')+'">'+fmt(a.balance)+' <span style="font-size:14px">ج.م</span></div><div class="mute" style="font-size:12px">رصيد افتتاحي: '+fmt(a.opening)+' ج.م</div></div>').join(''):'<p class="mute">مفيش خزائن. اضغط «+ حساب» واعمل خزنة أو بنك.</p>';
    S.accs=A;
    try{const J=await op('accJournal',p,false);
      $('#tb').innerHTML=J.length?'<table><tr><th>التاريخ</th><th>الحساب</th><th>النوع</th><th>البيان</th><th>المستخدم</th><th>المبلغ</th><th></th></tr>'+J.map(j=>'<tr><td>'+dd(j.ts)+'</td><td>'+esc(j.acc||'')+'</td><td><span class="tag '+(j.kind==='in'?'':'r')+'">'+(j.kind==='in'?'إيداع':'صرف')+'</span></td><td>'+esc(j.note||'')+'</td><td>'+esc(j.user||'')+'</td><td class="num" style="color:'+(j.kind==='in'?'#1f6b45':'#b4463c')+'">'+(j.kind==='in'?'+ ':'- ')+fmt(j.amount)+'</td><td>'+(isOwner()&&j.ref_kind==='manual'?'<button class="btn sm ghost" data-d="'+j.id+'">مسح</button>':'')+'</td></tr>').join('')+'</table>':'<p class="mute">مفيش حركات في الفترة دي.</p>';
      $('#tb').querySelectorAll('[data-d]').forEach(b=>b.onclick=async()=>{if(!confirm('مسح الحركة دي؟'))return;try{await op('accDel',{id:b.dataset.d});load()}catch(e){toast(e.message||'محتاج اتصال',1)}})
    }catch(e){$('#tb').innerHTML='<p class="mute">'+(e.message||'محتاج اتصال')+'</p>'}
  };
  const moveModal=(kind)=>{const A=S.accs||[];if(!A.length)return toast('اعمل خزنة الأول',1);
    modal('<h3>'+(kind==='in'?'إيداع في خزنة':'صرف من خزنة')+'</h3><div class="f"><label>الحساب</label><select id="aa">'+accOpts(A)+'</select></div><div class="f" style="margin-top:8px"><label>المبلغ</label><input id="am" type="number" inputmode="decimal"></div><div class="f" style="margin-top:8px"><label>التاريخ</label><input id="ad" type="date" value="'+todayStr()+'"></div><div class="f" style="margin-top:8px"><label>البيان</label><input id="nt" placeholder="'+(kind==='in'?'مثال: إيداع من صاحب المحل':'مثال: مصاريف نقل')+'"></div><div class="row" style="margin-top:12px"><button class="btn gold" id="ok">حفظ</button><button class="btn ghost" id="no">إلغاء</button></div>');
    $('#no').onclick=closeModal;
    $('#ok').onclick=async()=>{try{await op('accMove',{acc:$('#aa').value,kind,amount:$('#am').value,date:$('#ad').value,note:$('#nt').value});closeModal();load()}catch(e){toast(e.message||'محتاج اتصال',1)}}};
  const trModal=()=>{const A=S.accs||[];if(A.length<2)return toast('محتاج حسابين على الأقل',1);
    modal('<h3>تحويل بين الخزائن</h3><div class="f"><label>من</label><select id="af">'+accOpts(A)+'</select></div><div class="f" style="margin-top:8px"><label>إلى</label><select id="at">'+accOpts(A,A[1].id)+'</select></div><div class="f" style="margin-top:8px"><label>المبلغ</label><input id="am" type="number" inputmode="decimal"></div><div class="f" style="margin-top:8px"><label>التاريخ</label><input id="ad" type="date" value="'+todayStr()+'"></div><div class="f" style="margin-top:8px"><label>البيان</label><input id="nt"></div><div class="row" style="margin-top:12px"><button class="btn gold" id="ok">حفظ</button><button class="btn ghost" id="no">إلغاء</button></div>');
    $('#no').onclick=closeModal;
    $('#ok').onclick=async()=>{try{await op('accTransfer',{from:$('#af').value,to:$('#at').value,amount:$('#am').value,date:$('#ad').value,note:$('#nt').value});closeModal();load()}catch(e){toast(e.message||'محتاج اتصال',1)}}};
  const accModal=()=>{modal('<h3>حساب جديد</h3><div class="f"><label>الاسم</label><input id="an" placeholder="مثال: خزنة الفرع الأول"></div><div class="f" style="margin-top:8px"><label>النوع</label><select id="ak"><option value="cash">خزنة</option><option value="bank">بنك</option></select></div><div class="f" style="margin-top:8px"><label>الرصيد الافتتاحي</label><input id="ao" type="number" inputmode="decimal" value="0"></div><div class="f" style="margin-top:8px"><label>الفرع (لو خزنة)</label>'+locSel('al',1)+'</div><div class="row" style="margin-top:12px"><button class="btn gold" id="ok">حفظ</button><button class="btn ghost" id="no">إلغاء</button></div>');
    $('#no').onclick=closeModal;
    $('#ok').onclick=async()=>{try{await op('saveAccount',{name:$('#an').value,kind:$('#ak').value,opening:$('#ao').value,location:$('#al')?$('#al').value:null});closeModal();load()}catch(e){toast(e.message||'محتاج اتصال',1)}}};
  $('#dep').onclick=()=>moveModal('in');$('#wd').onclick=()=>moveModal('out');$('#tr').onclick=trModal;$('#na').onclick=accModal;
  load()};
// ---------- ميزان المراجعة والأرباح ----------
VIEWS.acctrep=m=>{const p=period(S.per||'month');
  m.innerHTML=head('الميزان والأرباح')+perBar()+'<div class="card"><h3 style="margin-top:0">ميزان المراجعة</h3><div class="tw" id="tb"><p class="mute">جاري التحميل…</p></div></div><div class="card"><h3 style="margin-top:0">الأرباح والخسائر</h3><div id="pl"><p class="mute">جاري التحميل…</p></div></div>';
  perBind();
  op('acctRep',p,false).then(r=>{const T=r.tb;
    $('#tb').innerHTML='<table><tr><th>البند</th><th>مدين</th><th>دائن</th></tr>'+T.rows.map(x=>'<tr><td>'+esc(x.name)+'</td><td class="num">'+(x.debit?fmt(x.debit):'')+'</td><td class="num">'+(x.credit?fmt(x.credit):'')+'</td></tr>').join('')
      +'<tr class="tot"><td>الإجمالي</td><td class="num">'+fmt(T.debit)+'</td><td class="num">'+fmt(T.credit)+'</td></tr></table>'
      +'<p class="mute" style="font-size:12px">السطر «رأس المال وأرصدة افتتاحية» هو الفرق اللي بيخلي الميزان متوازن. الميزان: '+(T.balanced?'متوازن ✓':'مش متوازن ✗')+'</p>';
    const P2=r.pl,row=(k,v,c)=>'<tr><td>'+k+'</td><td class="num"'+(c?' style="color:'+c+'"':'')+'><b>'+fmt(v)+' ج.م</b></td></tr>';
    $('#pl').innerHTML='<div class="tw"><table class="kv"><tr><th>البند</th><th>المبلغ</th></tr>'+row('المبيعات ('+P2.invoices+' فاتورة)',P2.revenue)+row('تكلفة البضاعة المباعة',-P2.cogs)+row('مجمل الربح',P2.gross)+row('المصروفات',-P2.expenses)+'<tr class="tot"><td>صافي الربح</td><td class="num" style="color:'+(P2.net>=0?'#1f6b45':'#b4463c')+'"><b>'+fmt(P2.net)+' ج.م</b></td></tr></table></div>'
      +(P2.bycat&&P2.bycat.length?'<h3>المصروفات بالبند</h3><div class="tw"><table><tr><th>البند</th><th>المبلغ</th></tr>'+P2.bycat.map(c=>'<tr><td>'+esc(c.category)+'</td><td class="num">'+fmt(c.amount)+' ج.م</td></tr>').join('')+'</table></div>':'');
  }).catch(e=>{$('#tb').innerHTML='<p class="mute">'+(e.message||'محتاج اتصال')+'</p>'})};
// ---------- المزامنة: هوية الفرع والطابور ----------
const DK={sale:'فاتورة بيع',sale_return:'مرتجع بيع',transfer:'تحويل صادر',transfer_recv:'استلام تحويل',receipt:'استلام بضاعة',expense:'مصروف',supplier_pay:'دفعة مورد',customer_pay:'دفعة عميل',supplier_invoice:'فاتورة شراء',shift_open:'فتح وردية',shift_close:'تقفيل وردية'};
const DS={pending:'مستني',sent:'اترفع',error:'مشكلة'};
VIEWS.sync=m=>{m.innerHTML=head('المزامنة','<button class="btn ghost sm" id="rf">تحديث</button>')+'<div class="card"><h3 style="margin-top:0">هوية الفرع</h3><div id="idn"><p class="mute">جاري التحميل…</p></div></div><div class="card"><h3 style="margin-top:0">طابور المستندات</h3><div id="qb"><p class="mute">جاري التحميل…</p></div></div>';
  const load=async()=>{try{const r=await op('syncState',{},false);const own=isOwner();
    $('#idn').innerHTML='<div class="tw"><table class="kv">'
      +'<tr><th>الفرع بتاع الجهاز ده</th><td>'+(own?'<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><select id="br" style="max-width:220px;margin:0">'+r.branches.map(b=>'<option value="'+b.id+'"'+(b.id===r.branch?' selected':'')+'>'+esc(b.name)+'</option>').join('')+'</select><button class="btn sm gold" id="sb" style="margin:0">حفظ</button></div>':esc(lname(r.branch)))+'</td></tr>'
      +'<tr><th>معرّف الجهاز</th><td><code>'+esc(r.device)+'</code></td></tr>'
      +'<tr><th>نسخة البرنامج</th><td><code>'+esc(D.build||'')+'</code></td></tr></table></div>'
      +'<p class="mute" style="font-size:12px">مفيش سيرفر مركزي متوصل لحد الآن. المستندات بتتسجل في الطابور هنا، وكل مستند بياخد رقم من الفرع نفسه ('+esc(r.branch)+'-INV-000001) فمش هيتعارض مع فرع تاني لما المزامنة تتوصل.</p>';
    if(own)$('#sb').onclick=async()=>{try{await op('setSyncBranch',{location:$('#br').value});toast('اتحفظ');load()}catch(e){toast(e.message||'محتاج اتصال',1)}};
    const bys=k=>r.counts.filter(c=>c.k===k).reduce((a,c)=>a+c.n,0);
    const kinds=[...new Set(r.counts.map(c=>c.k))];
    $('#qb').innerHTML='<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:10px">'
      +'<div class="card" style="flex:1;min-width:120px;text-align:center;margin:0"><div class="mute" style="font-size:12px">مستني الرفع</div><div style="font-size:24px;font-weight:800">'+r.pending+'</div></div>'
      +'<div class="card" style="flex:1;min-width:120px;text-align:center;margin:0"><div class="mute" style="font-size:12px">اترفع</div><div style="font-size:24px;font-weight:800">'+bys('sent')+'</div></div>'
      +'<div class="card" style="flex:1;min-width:120px;text-align:center;margin:0"><div class="mute" style="font-size:12px">فيه مشكلة</div><div style="font-size:24px;font-weight:800">'+bys('error')+'</div></div></div>'
      +(kinds.length?'<div class="mute" style="font-size:12px;margin-bottom:8px">'+kinds.map(k=>esc(DK[k]||k)+': '+bys(k)).join(' · ')+'</div>':'')
      +(r.rows.length?'<div class="tw"><table><tr><th>رقم المستند</th><th>النوع</th><th>التاريخ</th><th>المستخدم</th><th>الحالة</th></tr>'+r.rows.map(x=>'<tr><td><code>'+esc(x.doc_no)+'</code></td><td>'+esc(DK[x.doc_kind]||x.doc_kind)+'</td><td>'+dd(x.ts)+'</td><td>'+esc(x.user||'')+'</td><td><span class="tag '+(x.status==='pending'?'':'g')+'">'+esc(DS[x.status]||x.status)+'</span></td></tr>').join('')+'</table></div>':'<p class="mute">الطابور فاضي لسه — أي فاتورة أو مصروف أو دفعة جديدة هتظهر هنا.</p>');
  }catch(e){$('#idn').innerHTML='<p class="mute">'+(e.message||'محتاج اتصال')+'</p>'}};
  $('#rf').onclick=load;load()};
// ---------- Users (owner) ----------
const ROLE={owner:'صاحب',manager:'مدير فرع',cashier:'كاشير'};
VIEWS.users=m=>{m.innerHTML=head('المستخدمين','<button class="btn gold sm" id="nu">+ مستخدم</button>')+'<div class="card"><div class="tw" id="tb">جاري التحميل…</div></div>';
  $('#nu').onclick=()=>userModal();
  (async()=>{try{const r=await op('users',{},false);$('#tb').innerHTML='<table><tr><th>الاسم</th><th>الدور</th><th>الفرع</th><th>الحالة</th><th></th></tr>'+r.map(x=>'<tr><td>'+esc(x.name)+' <span class="mute">'+esc(x.username)+'</span></td><td>'+ROLE[x.role]+'</td><td>'+esc(x.location_id?lname(x.location_id):'كل الفروع')+'</td><td><span class="tag '+(x.active?'':'r')+'">'+(x.active?'شغال':'موقوف')+'</span></td><td><button class="btn sm ghost" data-u="'+x.id+'">تعديل</button></td></tr>').join('')+'</table>';
    $('#tb').querySelectorAll('[data-u]').forEach(b=>b.onclick=()=>userModal(r.find(x=>x.id===b.dataset.u)))}catch(e){$('#tb').textContent='محتاج اتصال'}})()};
function userModal(x){x=x||{name:'',username:'',role:'cashier',location_id:myLoc(),active:1};
  modal('<h3>'+(x.id?'تعديل مستخدم':'مستخدم جديد')+'</h3><div class="f"><label>الاسم</label><input id="un" value="'+esc(x.name)+'"></div><div class="row" style="gap:8px;margin-top:8px"><div class="f" style="flex:1"><label>اسم الدخول</label><input id="uu" value="'+esc(x.username)+'" autocapitalize="none"></div><div class="f" style="flex:1"><label>'+(x.id?'رقم سري جديد (اختياري)':'الرقم السري')+'</label><input id="up" type="password" inputmode="numeric" placeholder="4-8 أرقام"></div></div><div class="row" style="gap:8px;margin-top:8px"><div class="f" style="flex:1"><label>الدور</label><select id="ur">'+Object.entries(ROLE).map(([k,v])=>'<option value="'+k+'"'+(k===x.role?' selected':'')+'>'+v+'</option>').join('')+'</select></div><div class="f" style="flex:1"><label>الفرع</label><select id="ul">'+D.allLocations.map(l=>'<option value="'+l.id+'"'+(l.id===x.location_id?' selected':'')+'>'+esc(l.name)+'</option>').join('')+'</select></div></div>'+(x.id?'<label class="row" style="gap:6px;margin-top:10px"><input type="checkbox" id="ua" style="width:auto"'+(x.active?' checked':'')+'> شغال</label>':'')+'<div class="row" style="margin-top:12px"><button class="btn gold" id="ok">حفظ</button><button class="btn ghost" id="no">إلغاء</button></div>');$('#no').onclick=closeModal;
  $('#ok').onclick=async()=>{try{await op('saveUser',{id:x.id,name:$('#un').value,username:$('#uu').value,pin:$('#up').value,role:$('#ur').value,location_id:$('#ul').value,active:$('#ua')?($('#ua').checked?1:0):1});closeModal();render()}catch(e){}}}

// ---------- Labels (Code128) ----------
const C128="212222,222122,222221,121223,121322,131222,122213,122312,132212,221213,221312,231212,112232,122132,122231,113222,123122,123221,223211,221132,221231,213212,223112,312131,311222,321122,321221,312212,322112,322211,212123,212321,232121,111323,131123,131321,112313,132113,132311,211313,231113,231311,112133,112331,132131,113123,113321,133121,313121,211331,231131,213113,213311,213131,311123,311321,331121,312113,312311,332111,314111,221411,431111,111224,111422,121124,121421,141122,141221,112214,112412,122114,122411,142112,142211,241211,221114,413111,241112,134111,111242,121142,121241,114212,124112,124211,411212,421112,421211,212141,214121,412121,111143,111341,131141,114113,114311,411113,411311,113141,114131,311141,411131,211412,211214,211232,2331112".split(',');
function code128(t){const v=[104];[...String(t)].forEach(ch=>v.push(ch.charCodeAt(0)-32));let s=v[0];for(let i=1;i<v.length;i++)s+=v[i]*i;v.push(s%103,106);
  let x=0,r='';v.forEach(c=>{const p=C128[c];for(let i=0;i<p.length;i++){const w=+p[i];if(i%2===0)r+='<rect x="'+x+'" y="0" width="'+w+'" height="40"/>';x+=w}});return{svg:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+x+' 40" preserveAspectRatio="none" fill="#000">'+r+'</svg>',w:x}}
VIEWS.labels=m=>{S.lb=S.lb||[];
  m.innerHTML=head('طباعة ملصقات')+'<div class="card"><div id="pk" style="margin-bottom:10px"></div><div id="tl"></div></div>';
  picker('pk',id=>{const x=S.lb.find(i=>i.id===id);if(x)x.qty++;else S.lb.push({id,qty:1});draw()},{noStock:1});draw();
  function draw(){$('#tl').innerHTML=(S.lb.length?S.lb.map((x,i)=>'<div class="line"><div class="nm">'+esc(vname(x.id))+' <span class="mute num">'+V[x.id].barcode+'</span></div><input type="number" data-q="'+i+'" value="'+x.qty+'" style="width:80px"><button class="btn sm red" data-x="'+i+'">✕</button></div>').join(''):'<p class="mute" style="text-align:center">امسح أو اكتب الصنف اللي عايز تطبع له ملصق، وحدد العدد</p>')+'<button class="btn gold big" id="go" style="margin-top:12px"'+(S.lb.length?'':' disabled')+'>اطبع ('+S.lb.reduce((a,x)=>a+x.qty,0)+' ملصق)</button>';
    $('#tl').querySelectorAll('[data-q]').forEach(i=>i.onchange=()=>{S.lb[+i.dataset.q].qty=Math.max(1,+i.value||1);draw()});$('#tl').querySelectorAll('[data-x]').forEach(b=>b.onclick=()=>{S.lb.splice(+b.dataset.x,1);draw()});
    $('#go').onclick=printLabels}};
function labelsHtml(items){return items.flatMap(x=>{const v=V[x.id],p=P[v.productId],b=code128(v.barcode);const h='<div class="lbl"><div class="ln">'+esc(p.name)+'</div><div class="ls">'+esc(p.unit||'')+'</div><div class="lbc">'+b.svg+'</div><div class="lt"><span>'+esc(v.barcode)+'</span><b>'+fmt(p.price)+' ج.م</b></div></div>';return Array(x.qty).fill(h)}).join('')}
function printLabels(){let w=document.getElementById('prn');if(!w){w=document.createElement('div');w.id='prn';document.body.appendChild(w)}w.innerHTML=labelsHtml(S.lb);document.body.classList.add('printing');setTimeout(()=>{window.print();document.body.classList.remove('printing')},150)}

// ---------- Staff & payroll (owner) ----------
const mnow=()=>{const n=new Date();return n.getFullYear()+'-'+String(n.getMonth()+1).padStart(2,'0')};
const todayStr=()=>{const n=new Date();return mnow()+'-'+String(n.getDate()).padStart(2,'0')};
const MONTHS=['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
const mlabel=m=>MONTHS[+m.slice(5)-1]+' '+m.slice(0,4);
const mshift=(m,d)=>{const x=new Date(+m.slice(0,4),+m.slice(5)-1+d,1);return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')};
VIEWS.staff=m=>{S.pm=S.pm||mnow();
  m.innerHTML=head('الموظفين والمرتبات','<button class="btn ghost sm" id="pi">استيراد البصمة</button> <button class="btn gold sm" id="ne">+ موظف</button>')+'<div class="row" style="gap:8px;margin:6px 0 10px;align-items:center"><button class="btn sm ghost" id="pv" style="width:auto;padding:0 20px">›</button><b id="ml" style="min-width:110px;text-align:center">'+mlabel(S.pm)+'</b><button class="btn sm ghost" id="nx" style="width:auto;padding:0 20px">‹</button></div><div class="card"><div class="tw" id="tb">جاري التحميل…</div></div>';
  $('#pv').onclick=()=>{S.pm=mshift(S.pm,-1);render()};$('#nx').onclick=()=>{S.pm=mshift(S.pm,1);render()};$('#ne').onclick=()=>empModal();$('#pi').onclick=punchModal;
  (async()=>{try{const r=await op('payroll',{month:S.pm,today:todayStr()},false);const E=await op('emps',{},false);const tot=r.filter(x=>x.active).reduce((a,x)=>a+x.net,0);
    $('#tb').innerHTML='<table><tr><th>الموظف</th><th>الأساسي</th><th>حضور</th><th>إجازات</th><th>غياب</th><th>تأخير</th><th>مكافئات</th><th>خصومات</th><th>سلف</th><th>مسحوبات</th><th>الصافي</th><th>مقترح خصم</th><th></th></tr>'+r.map(x=>'<tr'+(x.active?'':' style="opacity:.5"')+'><td>'+esc(x.name)+' <span class="mute">'+esc(x.job||'')+'</span></td><td class="num">'+(x.base==null?'—':fmt(x.base))+'</td><td class="num">'+x.present+'/'+x.workdays+'</td><td class="num">'+x.leave+'</td><td><span class="tag '+(x.absent?'r':'')+'">'+x.absent+'</span></td><td class="num">'+x.late+'</td><td class="num">'+(x.bonus?fmt(x.bonus):'—')+'</td><td class="num">'+(x.penalty?fmt(x.penalty):'—')+'</td><td class="num">'+fmt(x.advance)+'</td><td class="num">'+fmt(x.withdrawal)+'</td><td><b class="num">'+fmt(x.net)+'</b></td><td>'+(x.suggest>0?'<button class="btn sm" data-g="'+x.id+'">اعتماد '+fmt(x.suggest)+'</button>':(x.suggestDone?'<span class="mute">معتمد ✓</span>':'<span class="mute">—</span>'))+'</td><td style="white-space:nowrap"><button class="btn sm ghost" data-a="'+x.id+'">بصمة</button> <button class="btn sm ghost" data-p="'+x.id+'">+ بند</button> <button class="btn sm ghost" data-s="'+x.id+'">قبض</button> <button class="btn sm ghost" data-e="'+x.id+'">تعديل</button></td></tr>').join('')+'</table><p style="font-size:18px"><b>إجمالي المرتبات الصافية: '+fmt(tot)+' ج.م</b></p><p class="mute">الأساسي هو نفس المرتب اللي بتكتبه من تعديل الموظف، وهو نفس الرقم اللي في شيت العامل. الصافي = الأساسي + المكافئات − الخصومات − السلف − المسحوبات، ومفيش خصم بيتحسب لوحده: الغياب والتأخير بيعملوا مقترح خصم وانت اللي بتعتمده، وأول ما تعتمده بيظهر هنا وفي الشيت بنفس الرقم.</p>';
    $('#tb').querySelectorAll('[data-p]').forEach(b=>b.onclick=()=>payModal(b.dataset.p,r.find(x=>x.id===b.dataset.p).name));
    $('#tb').querySelectorAll('[data-e]').forEach(b=>b.onclick=()=>empModal(E.find(x=>x.id===b.dataset.e)));
    $('#tb').querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>attModal(b.dataset.a,r.find(x=>x.id===b.dataset.a).name));
    $('#tb').querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>printSlip(r.find(x=>x.id===b.dataset.s)));
    $('#tb').querySelectorAll('[data-g]').forEach(b=>b.onclick=()=>{const x=r.find(y=>y.id===b.dataset.g);adjModal(x,'penalty',x.suggest,x.propReason||('خصم تأخير '+x.late+' دقيقة وغياب '+x.absent+' يوم'))})}catch(e){$('#tb').textContent='محتاج اتصال'}})()};
function attModal(id,name){modal('<h3>حضور وانصراف: '+esc(name)+'</h3><p class="mute" style="margin:0 0 8px;font-size:13px">اكتب وقت الحضور ووقت الانصراف لليوم ده، وتقدر تغيرهم وتحفظ تاني.</p><div class="f"><label>اليوم</label><input id="ad" type="date" value="'+todayStr()+'"></div><div class="row" style="gap:8px;margin-top:8px"><div class="f" style="flex:1"><label>حضور</label><input id="ai" type="time" value="10:00"></div><div class="f" style="flex:1"><label>انصراف</label><input id="ao" type="time" value="18:00"></div></div><label class="row" style="gap:6px;margin-top:10px"><input type="checkbox" id="al" style="width:auto"> إجازة (مدفوعة، مش غياب)</label><div class="row" style="margin-top:12px"><button class="btn gold" id="ok">حفظ</button><button class="btn ghost" id="no">إلغاء</button></div>');$('#no').onclick=closeModal;
  $('#al').onchange=e=>{$('#ai').disabled=$('#ao').disabled=e.target.checked};
  $('#ok').onclick=async()=>{try{await op('setAttendance',{emp:id,date:$('#ad').value,in_time:$('#ai').value,out:$('#ao').value,leave:$('#al').checked?1:0});closeModal();render()}catch(e){}}}
function printSlip(x){const row=(k,v)=>'<div class="l"><span>'+k+'</span><span>'+v+'</span></div>';
  const h='<div class="rc"><h3>'+esc(D.settings.shop||'')+'</h3><div style="text-align:center">شيت قبض: '+mlabel(S.pm)+'</div><hr><div><b>'+esc(x.name)+'</b> · '+esc(x.job||'')+'</div><hr>'+(x.base!=null?row('الأساسي (المرتب)',fmt(x.base)+' ج.م'):'')+row('أيام العمل',x.workdays)+row('حضور',x.present)+row('إجازات مدفوعة',x.leave)+row('غياب',x.absent)+row('تأخير',x.late)+(x.advance?row('سلف','- '+fmt(x.advance)):'')+(x.penalty?row('جزاءات','- '+fmt(x.penalty)):'')+(x.withdrawal?row('مسحوبات','- '+fmt(x.withdrawal)):'')+(x.bonus?row('مكافآت','+ '+fmt(x.bonus)):'')+'<hr><div class="l"><b>الصافي المستحق</b><b>'+fmt(x.net)+' ج.م</b></div><hr><div style="margin-top:26px">توقيع المستلم: ______________</div></div>';
  const w=window.open('','_blank','width=420,height=640');if(!w){toast('اسمح بالنوافذ المنبثقة',1);return}w.document.write('<!doctype html><html dir="rtl"><body style="font-family:Tahoma">'+h+'<script>setTimeout(()=>print(),200)<\/script></body></html>');w.document.close()}
function empModal(x){x=x||{name:'',code:'',job:'',salary:'',location_id:myLoc(),hire_date:'',active:1};
  modal('<h3>'+(x.id?'تعديل موظف':'موظف جديد')+'</h3><div class="f"><label>الاسم</label><input id="en" value="'+esc(x.name)+'"></div><div class="row" style="gap:8px;margin-top:8px"><div class="f" style="flex:1"><label>رقم البصمة</label><input id="ec" value="'+esc(x.code)+'" inputmode="numeric"></div><div class="f" style="flex:1"><label>الوظيفة</label><input id="ej" value="'+esc(x.job||'')+'"></div></div><div class="row" style="gap:8px;margin-top:8px"><div class="f" style="flex:1"><label>الأساسي (المرتب) — سيبه فاضي لو مش عايز تحدد</label><input id="eb" type="number" inputmode="decimal" value="'+((x.base!=null)?x.base:(x.salary||''))+'"></div><div class="f" style="flex:1"><label>الفرع</label><select id="el">'+D.allLocations.map(l=>'<option value="'+l.id+'"'+(l.id===x.location_id?' selected':'')+'>'+esc(l.name)+'</option>').join('')+'</select></div></div><div class="row" style="gap:8px;margin-top:8px"><div class="f" style="flex:1"><label>الشيفت من</label><input id="es1" type="time" value="'+(x.shift_start||'10:00')+'"></div><div class="f" style="flex:1"><label>لـ</label><input id="es2" type="time" value="'+(x.shift_end||'18:00')+'"></div></div><div class="f" style="margin-top:8px"><label>تاريخ التعيين</label><input id="eh" type="date" value="'+(x.hire_date||'')+'"></div>'+(x.id?'<label class="row" style="gap:6px;margin-top:10px"><input type="checkbox" id="ea" style="width:auto"'+(x.active?' checked':'')+'> شغال</label>':'')+'<div class="row" style="margin-top:12px"><button class="btn gold" id="ok">حفظ</button><button class="btn ghost" id="no">إلغاء</button></div>');$('#no').onclick=closeModal;
  $('#ok').onclick=async()=>{try{await op('saveEmployee',{id:x.id,name:$('#en').value,code:$('#ec').value,job:$('#ej').value,location_id:$('#el').value,hire_date:$('#eh').value,shift_start:$('#es1').value,shift_end:$('#es2').value,base:$('#eb').value,active:$('#ea')?($('#ea').checked?1:0):1});closeModal();render()}catch(e){}}}
function payModal(id,name){modal('<h3>بند مرتب: '+esc(name)+' ('+mlabel(S.pm)+')</h3><div class="f"><label>النوع</label><select id="pk"><option value="advance">سلفة</option><option value="penalty">جزاء</option><option value="bonus">مكافأة</option><option value="withdrawal">سحب بضاعة</option></select></div><div id="wi" style="display:none"><div class="row" style="gap:8px;margin-top:8px"><div class="f" style="flex:2"><label>الصنف (باركود)</label><input id="wv" inputmode="numeric" placeholder="امسح أو اكتب الباركود"></div><div class="f" style="flex:1"><label>الكمية</label><input id="wq" type="number" value="1"></div></div></div><div class="f" style="margin-top:8px"><label>المبلغ</label><input id="pa" type="number" inputmode="decimal"></div><div class="f" style="margin-top:8px"><label>ملاحظة</label><input id="pn"></div><div id="pl" style="margin-top:10px"></div><div class="row" style="margin-top:12px"><button class="btn gold" id="ok">حفظ</button><button class="btn ghost" id="no">إغلاق</button></div>');$('#no').onclick=closeModal;
  $('#pk').onchange=e=>{$('#wi').style.display=e.target.value==='withdrawal'?'block':'none'};
  $('#wv').onchange=e=>{const v=D.variants.find(v=>v.barcode===e.target.value.trim());if(v){const c=P[v.productId].cost||0;$('#pa').value=c*(+$('#wq').value||1);$('#pn').value=vname(v.id)}};
  op('payItems',{emp:id,month:S.pm},false).then(r=>{const K={advance:'سلفة',penalty:'جزاء',bonus:'مكافأة',withdrawal:'سحب بضاعة'};$('#pl').innerHTML=r.length?'<table>'+r.map(i=>'<tr><td>'+(K[i.kind]||i.kind)+'</td><td class="num">'+fmt(i.amount)+'</td><td>'+esc(i.note||'')+'</td></tr>').join('')+'</table>':''}).catch(()=>{});
  $('#ok').onclick=async()=>{try{const bc=($('#wv')&&$('#wv').value||'').trim();const v=bc&&D.variants.find(v=>v.barcode===bc);await op('addPayItem',{emp:id,month:S.pm,kind:$('#pk').value,amount:$('#pa').value,note:$('#pn').value,variantId:v?v.id:undefined,qty:$('#wq')?$('#wq').value:undefined});closeModal();render()}catch(e){}}}
function normDT(s){s=String(s||'').trim();let m=s.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})[ T]+(\d{1,2}):(\d{2})/);if(m)return[m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0'),m[4].padStart(2,'0')+':'+m[5]];
  m=s.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})[ T]+(\d{1,2}):(\d{2})/);if(m)return[m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0'),m[4].padStart(2,'0')+':'+m[5]];return null}
function punchModal(){modal('<h3>استيراد ملف البصمة</h3><p class="mute">صدّر الملف من جهاز البصمة (Excel أو CSV). لازم يبقى فيه رقم الموظف وتاريخ ووقت الحضور في نفس العمود أو عمودين. الأرقام العربية بتتحول تلقائي.</p><input type="file" id="fi" accept=".csv,.txt,.xls" style="margin:10px 0"><div id="pv"></div><div class="row" style="margin-top:12px"><button class="btn gold" id="ok" disabled>استيراد</button><button class="btn ghost" id="no">إلغاء</button></div>');$('#no').onclick=closeModal;let rows=[];
  $('#fi').onchange=async e=>{const f=e.target.files[0];if(!f)return;let t=await f.text();t=t.replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d));const g=csvParse(t);rows=[];let bad=0;
    for(const r of g){let dt=null,code=null;for(let i=0;i<r.length;i++){const n=normDT(r[i]);if(n&&!dt){dt=n;continue}}
      if(!dt){for(let i=0;i<r.length-1;i++){const dd_=normDT((r[i]||'')+' 00:00'),tm=(r[i+1]||'').trim().match(/^(\d{1,2}):(\d{2})/);if(dd_&&tm){dt=[dd_[0],tm[1].padStart(2,'0')+':'+tm[2]];break}}}
      code=(r.find(c=>/^\d{1,10}$/.test(String(c).trim()))||'').trim();if(dt&&code)rows.push({code,date:dt[0],time:dt[1]});else bad++}
    $('#pv').innerHTML='<p><b>'+rows.length+'</b> بصمة مفهومة'+(bad?'، '+bad+' سطر اتجاهل (عناوين أو غير مفهوم)':'')+'.</p>';$('#ok').disabled=!rows.length};
  $('#ok').onclick=async()=>{try{const r=await op('importPunches',{rows},false);closeModal();toast('تم: '+r.days+' يوم حضور'+(r.unknown.length?' (أرقام بصمة مش معروفة: '+r.unknown.slice(0,5).join('، ')+')':''),'');render()}catch(e){}}}


// ---------- الحضور والانصراف (بصمة بالدقيقة + شيت شهري) ----------
const PU={get:()=>{try{return JSON.parse(localStorage.nzpu||'[]')}catch(e){return[]}},set:q=>localStorage.nzpu=JSON.stringify(q)};
const DAYN=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
const hm=m=>{m=Math.max(0,Math.round(+m||0));return Math.floor(m/60)+':'+String(m%60).padStart(2,'0')};
const hhmmNow=()=>{const d=new Date();return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')};
const clockNow=()=>new Date().toLocaleTimeString('ar-EG-u-nu-latn',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:true});
const pendToday=()=>{const d=todayStr();return PU.get().filter(p=>p.date===d)};
const applyPend=s=>{for(const p of pendToday()){if(p.kind==='in'&&!s.in)s.in=p.time;if(p.kind==='out'&&!s.out)s.out=p.time}return s};
async function syncPunches(silent){const q=PU.get();if(!q.length||!token)return null;
  try{const j=await api('/api/op',{op:'syncPunches',data:{punches:q}});const rs=(j.result&&j.result.results)||[];const done=rs.filter(r=>r.ok).map(r=>r.cuid);const bad=rs.filter(r=>!r.ok);
    PU.set(q.filter(x=>!done.includes(x.cuid)));if(bad.length&&!silent)toast(bad[0].error||'بصمة اترفضت',1);return j}catch(e){return null}}
VIEWS.punch=m=>{
  m.innerHTML=head('الحضور والانصراف')+'<div class="card" style="text-align:center"><div class="clk" id="ck">—</div><div class="mute" id="cd" style="margin-top:2px">—</div><div id="pst" style="margin-top:12px">جاري التحميل…</div><div class="row" style="margin-top:14px;gap:10px"><button class="btn gold big" id="pin" disabled>تسجيل حضور</button><button class="btn big" id="pout" disabled>تسجيل انصراف</button></div><p class="mute" id="pmsg" style="margin-top:10px;font-size:13px"></p></div>';
  const tick=()=>{const c=$('#ck');if(!c){clearInterval(VIEWS.punch.t);return}c.textContent=clockNow();const d=new Date();$('#cd').textContent=DAYN[d.getDay()]+' · '+dd(d)};
  clearInterval(VIEWS.punch.t);VIEWS.punch.t=setInterval(tick,1000);tick();
  const show=async()=>{let s=null;try{s=await op('myPunch',{today:todayStr()},false)}catch(e){s=S.pu||null}
    if(!s||!$('#pst'))return;S.pu=s;
    if(!s.linked){$('#pst').innerHTML='<p class="mute" style="margin:0">الحساب ده مش مربوط بموظف. المدير يربطه من شاشة الموظفين.</p>';return}
    s=applyPend(s);
    const tag=s.leave?'<span class="tag">إجازة النهاردة</span>':(!s.in?'<span class="tag r">لسه ما بصمتش</span>':(!s.out?'<span class="tag" style="background:#e7f2ea;color:#1f6b45">موجود دلوقتي</span>':'<span class="tag">خلص يومه</span>'));
    $('#pst').innerHTML='<div style="font-size:18px"><b>'+esc(s.emp.name)+'</b></div><div class="mute" style="font-size:13px">'+esc(s.emp.job||'')+' · الشيفت '+s.shift.s+' → '+s.shift.e2+'</div><div style="margin-top:8px">'+tag+'</div><div style="margin-top:10px;font-size:17px">حضور: <b class="num">'+(s.in||'—')+'</b> &nbsp;·&nbsp; انصراف: <b class="num">'+(s.out||'—')+'</b></div>';
    $('#pin').disabled=!!s.in;$('#pout').disabled=!s.in||!!s.out;
    const n=pendToday().length;$('#pmsg').textContent=n?('فيه '+n+' بصمة محفوظة على الجهاز وهتترفع لوحدها أول ما النت يرجع.'):''};
  const hit=async kind=>{const q=PU.get();q.push({cuid:'P'+Math.random().toString(36).slice(2,8).toUpperCase(),date:todayStr(),time:hhmmNow(),kind});PU.set(q);
    toast(kind==='in'?('تم تسجيل حضورك '+hhmmNow()):('تم تسجيل انصرافك '+hhmmNow()));
    await show();await syncPunches();await show()};
  $('#pin').onclick=()=>hit('in');$('#pout').onclick=()=>hit('out');
  show();syncPunches(1).then(show)};
VIEWS.whosin=m=>{
  m.innerHTML=head('مين موجود دلوقتي','<button class="btn ghost sm fix" id="rf">تحديث</button>')+'<div class="card" style="text-align:center"><div class="clk" id="ck">—</div><div class="mute" id="cd" style="margin-top:2px"></div></div><div class="card"><div id="wb">جاري التحميل…</div></div>';
  const tick=()=>{const c=$('#ck');if(!c){clearInterval(VIEWS.whosin.t);return}c.textContent=clockNow();const d=new Date();$('#cd').textContent=DAYN[d.getDay()]+' · '+dd(d)};
  clearInterval(VIEWS.whosin.t);VIEWS.whosin.t=setInterval(tick,1000);tick();
  const load=async()=>{if(!$('#wb')){clearInterval(VIEWS.whosin.t2);return}
    try{const w=await op('whoIn',{today:todayStr()},false);S.who=w;drawWho(w)}catch(e){$('#wb').textContent=e.net?'محتاج اتصال':'حصل خطأ'}};
  $('#rf').onclick=load;clearInterval(VIEWS.whosin.t2);VIEWS.whosin.t2=setInterval(load,60000);load()};
function drawWho(w){
  const c=w.counts,rows=w.rows;
  const grp=(title,list)=>'<div style="margin-bottom:12px"><div class="mute" style="font-size:13px;margin-bottom:4px">'+title+' ('+list.length+')</div>'+(list.length?list.map(r=>'<div style="display:flex;justify-content:space-between;gap:8px;padding:7px 0;border-bottom:1px dashed #ddd6c6"><span><b>'+esc(r.name)+'</b> <span class="mute">'+esc(r.job||'')+'</span></span><span class="num" style="white-space:nowrap">'+(r.in?esc(r.in):'—')+(r.out?' → '+esc(r.out):'')+(r.late?' <span class="tag r">متأخر '+r.late+' د</span>':'')+(r.worked?' <span class="mute">('+hm(r.worked)+')</span>':'')+'</span></div>').join(''):'<div class="mute" style="font-size:13px">مفيش</div>')+'</div>';
  $('#wb').innerHTML='<div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap"><span class="tag" style="background:#e7f2ea;color:#1f6b45">موجودين '+c.in+'</span><span class="tag">خرجوا '+c.out+'</span><span class="tag">إجازة '+c.leave+'</span><span class="tag r">لسه ما حضروش '+c.none+'</span></div>'
    +grp('موجودين دلوقتي',rows.filter(r=>r.state==='in'))+grp('خرجوا',rows.filter(r=>r.state==='out'))+grp('لسه ما حضروش',rows.filter(r=>r.state==='none'))+grp('إجازة',rows.filter(r=>r.state==='leave'))}
VIEWS.attsheet=m=>{S.am=S.am||mnow();
  const mg=isMgr();
  m.innerHTML=head('كشف الحضور','<button class="btn ghost sm fix" id="ex">تصدير Excel</button>')
   +'<div class="row" style="gap:8px;margin:6px 0 10px;align-items:center;flex-wrap:wrap">'
   +(mg?'<select id="emp" class="fix" style="max-width:230px"></select>':'')
   +'<span class="fix row" style="gap:6px;flex:none"><button class="btn sm ghost fix" id="pv" style="width:auto;padding:0 14px">›</button><b id="ml" style="min-width:120px;text-align:center">'+mlabel(S.am)+'</b><button class="btn sm ghost fix" id="nx" style="width:auto;padding:0 14px">‹</button></span></div><div id="sh">جاري التحميل…</div>';
  $('#pv').onclick=()=>{S.am=mshift(S.am,-1);render()};$('#nx').onclick=()=>{S.am=mshift(S.am,1);render()};
  $('#ex').onclick=()=>exportSheet();
  const load=async()=>{try{
    if(mg){const emps=await op('attEmps',{},false);const sel=$('#emp');
      if(sel){if(!emps.length){$('#sh').textContent='مفيش موظفين في فرعك';return}
        sel.innerHTML=emps.map(e=>'<option value="'+e.id+'">'+esc(e.name)+' — '+esc(e.job||'')+'</option>').join('');
        if(!S.ae||!emps.some(e=>e.id===S.ae))S.ae=emps[0].id;sel.value=S.ae;sel.onchange=ev=>{S.ae=ev.target.value;load()}}}
    const sh=await op('monthSheet',{emp:mg?S.ae:undefined,month:S.am,today:todayStr()},false);S.sheet=sh;drawSheet(sh)}
    catch(e){const b=$('#sh');if(b)b.textContent=e.net?'محتاج اتصال':(e.message||'حصل خطأ')}};
  load()};
function drawSheet(s){
  const mg=isMgr(),e=s.emp,t=s.totals;
  const un=id=>id===D.me.id?D.me.name:(id||'—');
  let h='<div class="card"><div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap"><div><h3 style="margin:0">'+esc(e.name)+'</h3><div class="mute" style="font-size:13px">'+esc(e.job||'')+' · الشيفت '+e.shift.s+' → '+e.shift.e2+'</div></div>'+(mg?'<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><select id="od" style="width:auto;padding:8px 10px">'+DAYN.map((n,i)=>'<option value="'+i+'"'+(i===s.offDay?' selected':'')+'>راحة الفرع: '+n+'</option>').join('')+'</select><button class="btn ghost sm fix" id="shf">تعديل الشيفت</button></div>':'')+'</div>';
  h+='<div class="tw" style="margin-top:10px"><table><tr><th>التاريخ</th><th>اليوم</th><th>حضور</th><th>انصراف</th><th>ساعات</th><th>تأخير</th><th>انصراف مبكر</th><th>ملاحظات</th>'+(mg?'<th></th>':'')+'</tr>'
   +s.rows.map(r=>{const st=r.leave?'<span class="tag">إجازة</span>':r.rest?'<span class="mute">راحة</span>':r.absent?'<span class="tag r">غياب</span>':(r.in||'—');
     return '<tr'+(r.status==='future'?' style="opacity:.5"':'')+'><td class="num">'+dd(r.date)+'</td><td>'+r.day+'</td><td class="num">'+st+'</td><td class="num">'+((r.leave||r.rest||!r.in)?'':(r.out||'—'))+'</td><td class="num">'+(r.hours!==''?hm(r.hours):'—')+'</td><td class="num">'+(r.late?r.late+' د':'—')+'</td><td class="num">'+(r.early?r.early+' د':'—')+'</td><td>'+esc(r.note||'')+'</td>'+(mg?'<td><button class="btn sm ghost" data-e="'+r.date+'">تعديل</button></td>':'')+'</tr>'}).join('')
   +'<tr class="tot"><td colspan="2">الإجمالي</td><td class="num">'+t.days+' يوم حضور</td><td></td><td class="num">'+hm(t.minutes)+'</td><td class="num">'+t.late+' د</td><td class="num">'+t.early+' د</td><td>'+[t.leave?'إجازة '+t.leave:'',t.absent?'غياب '+t.absent:'',t.rest?'راحة '+t.rest:''].filter(Boolean).join(' · ')+'</td>'+(mg?'<td></td>':'')+'</tr></table></div>'
   +'<p class="mute" style="font-size:12px;margin:6px 0 0">الشيت بيظهر كل أيام الشهر. الساعات من الحضور للانصراف، والتأخير والانصراف المبكر محسوبين على شيفت الموظف. راحة الفرع: '+DAYN[t.offDay]+'، والأيام اللي لسه ما جتش بتبقى فاضية.</p></div>';
  const lines=k=>s.adj.filter(a=>a.kind===k).map(a=>'<tr><td class="num">'+dd(a.date)+'</td><td>'+esc(a.reason)+'</td><td class="num">'+fmt(a.amount)+' ج.م</td>'+(mg?'<td><button class="btn sm red" data-x="'+a.id+'">✕</button></td>':'')+'</tr>').join('');
  h+='<div class="card"><h3 style="margin-top:0">المكافئات</h3><div class="tw"><table><tr><th>التاريخ</th><th>السبب</th><th>المبلغ</th>'+(mg?'<th></th>':'')+'</tr>'+(lines('bonus')||'<tr><td colspan="'+(mg?4:3)+'" class="mute">مفيش مكافئات في الشهر ده</td></tr>')+'<tr class="tot"><td colspan="2">إجمالي المكافئات</td><td class="num">'+fmt(t.bonus)+' ج.م</td>'+(mg?'<td></td>':'')+'</tr></table></div>'+(mg?'<button class="btn gold sm" id="ab" style="margin-top:8px">+ بند مكافأة</button>':'')+'</div>';
  const lr=+(t.lr!=null?t.lr:(D.settings.late_rate||0)),ar=+(t.ar!=null?t.ar:(D.settings.absent_rate||0)),sug=(t.suggest||0);
  h+='<div class="card"><h3 style="margin-top:0">الخصومات</h3><div class="tw"><table><tr><th>التاريخ</th><th>السبب</th><th>المبلغ</th>'+(mg?'<th></th>':'')+'</tr>'+(lines('penalty')||'<tr><td colspan="'+(mg?4:3)+'" class="mute">مفيش خصومات في الشهر ده</td></tr>')+'<tr class="tot"><td colspan="2">إجمالي الخصومات</td><td class="num">'+fmt(t.deduct)+' ج.م</td>'+(mg?'<td></td>':'')+'</tr></table></div>'
   +(mg?'<button class="btn gold sm" id="ad" style="margin-top:8px">+ بند خصم</button><div style="margin-top:12px;border-top:1px dashed #ddd6c6;padding-top:10px"><div class="mute" style="font-size:13px">خصم مقترح من التأخير والغياب — مش بيتحسب لوحده، لازم تأكده:</div><div style="display:flex;gap:10px;margin-top:6px;flex-wrap:wrap;align-items:center"><span>تأخير '+t.late+' دقيقة × <input id="lr" type="number" value="'+lr+'" style="width:70px;display:inline-block;padding:6px;text-align:center"> ج.م</span><span>غياب '+t.absent+' يوم × <input id="ar" type="number" value="'+ar+'" style="width:80px;display:inline-block;padding:6px;text-align:center"> ج.م</span></div><div class="row" style="gap:8px;margin-top:8px;flex-wrap:wrap"><button class="btn sm ghost" id="sv">حفظ الأسعار</button><button class="btn sm" id="as"'+(sug>0?'':' disabled')+'>'+(t.suggestDone?'المقترح معتمد ✓':'إضافة المقترح '+fmt(sug)+' ج.م')+'</button></div></div>':'')+'</div>';
  h+='<div class="card"><div class="ivtot">'+(t.base!=null?'<div class="tr"><label>الأساسي</label><span class="amt"><b class="num">'+fmt(t.base)+'</b><i class="u">ج.م</i></span></div>':'')
   +'<div class="tr"><label>المكافئات</label><span class="amt"><b class="num">'+fmt(t.bonus)+'</b><i class="u">ج.م</i></span></div><div class="tr"><label>الخصومات</label><span class="amt"><b class="num">'+fmt(t.deduct)+'</b><i class="u">ج.م</i></span></div>'+(t.advance?'<div class="tr"><label>السلف</label><span class="amt"><b class="num">- '+fmt(t.advance)+'</b><i class="u">ج.م</i></span></div>':'')+(t.withdrawal?'<div class="tr"><label>المسحوبات</label><span class="amt"><b class="num">- '+fmt(t.withdrawal)+'</b><i class="u">ج.م</i></span></div>':'')+'<div class="tr big netlast"><label>الصافي</label><span class="amt"><b class="num">'+fmt(t.net)+'</b><i class="u">ج.م</i></span></div></div>'
   +(t.base==null?'<p class="mute" style="font-size:12px;margin:6px 0 0">مفيش أساسي متسجل للموظف، فالصافي = المكافئات − الخصومات.</p>':'')+'</div>';
  if(mg&&s.log&&s.log.length)h+='<div class="card"><h3 style="margin-top:0">سجل التعديلات</h3><div class="tw"><table><tr><th>الوقت</th><th>العملية</th><th>التفاصيل</th><th>مين</th></tr>'+s.log.map(l=>'<tr><td class="num">'+dd(l.ts)+' '+tt(l.ts)+'</td><td>'+esc(l.action)+'</td><td>'+esc(l.detail)+'</td><td>'+esc(un(l.by_user))+'</td></tr>').join('')+'</table></div></div>';
  $('#sh').innerHTML=h;
  if(mg){
    const shf=$('#shf');if(shf)shf.onclick=()=>shiftModal(e);
    const od=$('#od');if(od)od.onchange=async()=>{try{await op('setOffDay',{location:e.loc,day:od.value});render()}catch(x){}};
    const ab=$('#ab');if(ab)ab.onclick=()=>adjModal(e,'bonus');
    const ad=$('#ad');if(ad)ad.onclick=()=>adjModal(e,'penalty');
    const sv=$('#sv');if(sv)sv.onclick=async()=>{try{await op('setAttRates',{late:$('#lr').value,absent:$('#ar').value});render()}catch(x){}};
    const as=$('#as');if(as)as.onclick=()=>{if(!(sug>0))return;adjModal(e,'penalty',sug,t.propReason||('خصم تأخير '+t.late+' دقيقة وغياب '+t.absent+' يوم'))};
    $('#sh').querySelectorAll('[data-e]').forEach(b=>b.onclick=()=>attModal2(e.id,e.name,b.dataset.e,s));
    $('#sh').querySelectorAll('[data-x]').forEach(b=>b.onclick=async()=>{if(!confirm('تحذف البند ده؟'))return;try{await op('delAdj',{id:b.dataset.x});render()}catch(x){}})}}
function attModal2(empId,name,date,s){const r=(s.rows.find(x=>x.date===date)||{});
  modal('<h3>تصحيح حضور: '+esc(name)+'</h3><p class="mute" style="margin:0 0 8px;font-size:13px">كل تعديل بيتسجل باسمك ووقته في سجل التعديلات.</p><div class="f"><label>اليوم</label><input id="ad" type="date" value="'+date+'"></div><div class="row" style="gap:8px;margin-top:8px"><div class="f" style="flex:1"><label>حضور</label><input id="ai" type="time" value="'+(r.in||'')+'"></div><div class="f" style="flex:1"><label>انصراف</label><input id="ao" type="time" value="'+(r.out||'')+'"></div></div><div class="f" style="margin-top:8px"><label>ملاحظة</label><input id="an" value="'+esc(r.note||'')+'"></div><label class="row" style="gap:6px;margin-top:10px"><input type="checkbox" id="al" style="width:auto"'+(r.leave?' checked':'')+'> إجازة (مدفوعة، مش غياب)</label><div class="row" style="margin-top:12px"><button class="btn gold" id="ok">حفظ</button><button class="btn ghost" id="no">إلغاء</button></div>');$('#no').onclick=closeModal;
  $('#al').onchange=ev=>{$('#ai').disabled=$('#ao').disabled=ev.target.checked};
  $('#ok').onclick=async()=>{try{await op('setAttendance',{emp:empId,date:$('#ad').value,in_time:$('#ai').value,out:$('#ao').value,leave:$('#al').checked?1:0,note:$('#an').value});closeModal();render()}catch(er){}}}
function adjModal(emp,kind,amt,reason){const B=kind==='bonus';
  modal('<h3>'+(B?'بند مكافأة':'بند خصم')+': '+esc(emp.name)+'</h3><div class="f"><label>التاريخ</label><input id="jd" type="date" value="'+todayStr()+'"></div><div class="f" style="margin-top:8px"><label>المبلغ</label><span class="amt"><input id="ja" type="number" inputmode="decimal" value="'+(amt||'')+'"><i class="u">ج.م</i></span></div><div class="f" style="margin-top:8px"><label>السبب</label><input id="jr" value="'+esc(reason||'')+'"></div><div class="row" style="margin-top:12px"><button class="btn gold" id="ok">حفظ</button><button class="btn ghost" id="no">إلغاء</button></div>');$('#no').onclick=closeModal;
  $('#ok').onclick=async()=>{try{await op('addAdj',{emp:emp.id,date:$('#jd').value,kind,amount:$('#ja').value,reason:$('#jr').value});closeModal();render()}catch(er){}}}
function shiftModal(e){modal('<h3>شيفت '+esc(e.name)+'</h3><p class="mute" style="margin:0 0 8px;font-size:13px">التأخير والانصراف المبكر بيتحسبوا على الشيفت ده.</p><div class="row" style="gap:8px"><div class="f" style="flex:1"><label>من</label><input id="ss" type="time" value="'+e.shift.s+'"></div><div class="f" style="flex:1"><label>لـ</label><input id="se" type="time" value="'+e.shift.e2+'"></div></div><div class="row" style="margin-top:12px"><button class="btn gold" id="ok">حفظ</button><button class="btn ghost" id="no">إلغاء</button></div>');$('#no').onclick=closeModal;
  $('#ok').onclick=async()=>{try{await op('setShift',{emp:e.id,start:$('#ss').value,end:$('#se').value});closeModal();render()}catch(er){}}}
function exportSheet(){const s=S.sheet;if(!s)return;const t=s.totals;
  const rows=[['كشف حضور '+s.emp.name+' — '+mlabel(s.month)],['الشيفت',s.emp.shift.s+' → '+s.emp.shift.e2],['التاريخ','اليوم','حضور','انصراف','ساعات','تأخير (دقيقة)','انصراف مبكر (دقيقة)','ملاحظات']];
  s.rows.forEach(r=>{const st=r.leave?'إجازة':r.rest?'راحة':r.absent?'غياب':r.status==='future'?'—':(r.in||'—');
    rows.push([dd(r.date),r.day,st,r.out||'',r.hours!==''?hm(r.hours):'',r.late||'',r.early||'',r.note||''])});
  rows.push(['الإجمالي',t.days+' يوم حضور','','',hm(t.minutes),t.late,t.early,'إجازة '+t.leave+' · غياب '+t.absent+' · راحة '+t.rest]);
  rows.push([]);rows.push(['المكافئات','التاريخ','السبب','المبلغ']);
  s.adj.filter(a=>a.kind==='bonus').forEach(a=>rows.push(['',dd(a.date),a.reason,a.amount]));
  rows.push(['','','إجمالي المكافئات',t.bonus]);
  rows.push([]);rows.push(['الخصومات','التاريخ','السبب','المبلغ']);
  s.adj.filter(a=>a.kind==='penalty').forEach(a=>rows.push(['',dd(a.date),a.reason,a.amount]));
  rows.push(['','','إجمالي الخصومات',t.deduct]);
  rows.push([]);if(t.base!=null)rows.push(['الأساسي','','',t.base]);rows.push(['الصافي','','',t.net]);
  download('حضور-'+s.emp.name+'-'+s.month+'.csv',csvOut(rows));toast('تم التصدير ✓')}

// ---------- اختصارات الكيبورد F1..F9 + التلميحات (tooltips) ----------
// F1 مسح/بحث · F2 خصم · F3 المدفوع · F4 حفظ وطباعة · F5 تحديث (المتصفح) · F6 مرتجع · F7 الدرج · F8 رجوع · F9 جديد
const SK_FIXED={'#bk':'F8 أو Esc','#fin':'F4','#pr':'F4','#nw':'F9 أو Enter','#ok':'Enter','#no':'Esc','#dr':'F7','#rt':'F6','#ds':'F2','#pd':'F3','#pk input':'F1'};
const SK_TILE=i=>i<9?String(i+1):i===9?'0':'Shift+'+(i-9);
function applyTips(){const set=(el,k)=>{if(!el.title||el.title.startsWith('اختصار'))el.title='اختصار: '+k};
  for(const s in SK_FIXED)document.querySelectorAll(s).forEach(el=>set(el,SK_FIXED[s]));
  document.querySelectorAll('.tile[data-v]').forEach((el,i)=>i<19&&set(el,SK_TILE(i)));
  const g=document.querySelector('#m .btn.gold:not(#fin):not(.big)');if(g&&view!=='home')set(g,'F9');
  const f=document.querySelector('#m input:not([type=checkbox]):not([type=date]):not([type=time]):not([type=number])');if(f&&view!=='pos')set(f,'F1');
  document.querySelectorAll('#modal .btn.gold').forEach((el,i)=>i===0&&!el.id&&set(el,'Enter'))}
new MutationObserver(()=>{clearTimeout(applyTips.t);applyTips.t=setTimeout(applyTips,60)}).observe(document.body,{childList:true,subtree:true});
const typingNow=()=>{const x=document.activeElement;return !!x&&((x.tagName==='INPUT'&&!['checkbox','radio','button'].includes(x.type))||x.tagName==='TEXTAREA'||x.tagName==='SELECT')};
const visible=el=>!!el&&el.offsetParent!==null&&!el.disabled;
document.addEventListener('keydown',e=>{if(!D||e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey)return;const k=e.key,c=e.code,mod=$('#modal'),rc=$('#rcp');
  const go=el=>{if(visible(el)){e.preventDefault();el.click();return true}if(/^F\d/.test(k))e.preventDefault();return false};
  const foc=i=>{if(visible(i)){e.preventDefault();i.focus();i.select&&i.select()}else if(/^F\d/.test(k))e.preventDefault()};
  if(k==='F5')return; // تحديث الصفحة: سلوك المتصفح (الفاتورة المفتوحة بتفضل)
  if(rc){if(k==='F4')go($('#pr'));else if(k==='F9'||k==='Escape'||k==='Enter')go($('#nw'));else if(/^F\d/.test(k))e.preventDefault();return}
  if(mod&&mod.innerHTML){if(k==='Escape'){e.preventDefault();$('#modal #no')?$('#modal #no').click():closeModal()}
    else if(k==='Enter'&&!e.target.closest('textarea,select,button,a')){go($('#modal #ok')||$('#modal .btn.gold'))}else if(/^F\d/.test(k))e.preventDefault();return}
  if(k==='Escape'||k==='F8'){if(view!=='home')go($('#bk'));else if(k==='F8')e.preventDefault();return}
  if(k==='F1'){foc($('#pk input')||document.querySelector('#m input:not([type=checkbox]):not([type=date]):not([type=time]):not([type=number])'));return}
  if(k==='F9'){if(view!=='pos')go(document.querySelector('#m .btn.gold:not(#fin):not(.big)'));else e.preventDefault();return}
  if(view==='pos'){if(k==='F2')foc($('#ds'));else if(k==='F3')foc($('#pd'));else if(k==='F4'){S.ap=Date.now();if(!go($('#fin')))S.ap=0}else if(k==='F6')go($('#rt'));else if(k==='F7')go($('#dr'));else if(/^F\d/.test(k))e.preventDefault();return}
  if(/^F\d/.test(k)){e.preventDefault();return}
  if(view==='home'&&!typingNow()){const m=/^(?:Digit|Numpad)(\d)$/.exec(c);if(m){let i=(+m[1]+9)%10;if(e.shiftKey)i+=10;const t=document.querySelectorAll('.tile[data-v]')[i];if(t){e.preventDefault();t.click()}}}});
// ---------- اسأل النظام (بوت أسئلة: كلمات مفتاحية + نفس الداتا) ----------
const anT=s=>String(s==null?'':s).toLowerCase()
  .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g,'')
  .replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ئ/g,'ي').replace(/ؤ/g,'و').replace(/ة/g,'ه')
  .replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-0x660)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-0x6f0))
  .replace(/[^0-9a-z\u0600-\u06FF ]+/g,' ').replace(/\s+/g,' ').trim();
function askPer(t){const n=new Date(),d0=new Date(n.getFullYear(),n.getMonth(),n.getDate()),D1=864e5;
  if(/النهارده|النهاردة|اليوم/.test(t))return{per:'day',label:'النهارده',from:d0.toISOString(),to:new Date(d0.getTime()+D1).toISOString()};
  if(/امبارح|امس|البارحه/.test(t))return{per:'yesterday',label:'امبارح',from:new Date(d0.getTime()-D1).toISOString(),to:d0.toISOString()};
  if(/الشهر اللي فات|الشهر الماضي/.test(t))return{per:'lastmonth',label:'الشهر اللي فات',from:new Date(n.getFullYear(),n.getMonth()-1,1).toISOString(),to:new Date(n.getFullYear(),n.getMonth(),1).toISOString()};
  if(/الشهر|شهر/.test(t))return{per:'month',label:'الشهر ده',from:new Date(n.getFullYear(),n.getMonth(),1).toISOString(),to:new Date(n.getFullYear(),n.getMonth()+1,1).toISOString()};
  if(/اسبوع|جمعه|7 ايام/.test(t))return{per:'week',label:'آخر 7 أيام',from:new Date(d0.getTime()-6*D1).toISOString(),to:new Date(d0.getTime()+D1).toISOString()};
  if(/السنه|سنه/.test(t))return{per:'year',label:'السنة',from:new Date(n.getFullYear(),0,1).toISOString(),to:new Date(n.getFullYear()+1,0,1).toISOString()};
  return{per:'all',label:'كل المدة',from:'0',to:'9'}}
function askLocal(q){const t=anT(q),L=myLoc();
  if(/ناقص|نواقص|نقص/.test(t)){const rows=D.variants.filter(v=>(L+'|'+v.id) in D.stock&&stock(L,v.id)<=v.minQty);
    return{ok:1,title:'النواقص — '+lname(L),text:'في '+rows.length+' صنف تحت الحد الأدنى في '+lname(L)+'.',cols:['الصنف','الوحدة','المتاح','المطلوب'],rows:rows.slice(0,15).map(v=>[P[v.productId].name,P[v.productId].unit||'',stock(L,v.id),Math.max(0,v.minQty+1-stock(L,v.id))])}}
  if(/كام في المخزن|كام في المخزون|مخزون|رصيد|كام عندي|كام حبه|كام قطعه/.test(t)){
    const bc=(String(q).match(/\d{5,}/g)||[])[0];let vs=[],pn='';
    if(bc){const v=D.variants.find(x=>x.barcode===bc);if(v){vs=[v];pn=P[v.productId].name}}
    if(!vs.length){const hit=D.products.map(p=>{const n=anT(p.name),ws=n.split(' ').filter(w=>w.length>=3),m=ws.filter(w=>t.includes(w));return{p,n,m,sc:m.length+(t.includes(n)?3:0)}}).filter(x=>x.m.length).sort((a,b)=>b.sc-a.sc||b.n.length-a.n.length)[0];
      if(hit){vs=D.variants.filter(v=>v.productId===hit.p.id);pn=hit.p.name}}
    if(!vs.length)return{ok:1,title:'رصيد صنف',text:'مش لاقي الصنف ده. اكتب جزء من اسم الصنف أو الباركود بالظبط.',examples:['كام في المخزن من فستان','النواقص']};
    const rows=vs.map(v=>[v.barcode||'',stock(L,v.id)]),tot=rows.reduce((a,x)=>a+x[1],0);
    return{ok:1,title:'رصيد: '+pn+' — '+lname(L),text:'الإجمالي '+tot+' '+(P[vs[0].productId].unit||'قطعة')+' في '+lname(L)+'.',cols:['الباركود','الرصيد'],rows,tot:['الإجمالي',tot]}}
  return null}
const bubbleHTML=x=>{const tbl=x.cols&&x.cols.length&&x.rows&&x.rows.length?'<div class="tw" style="margin-top:8px"><table><tr>'+x.cols.map(c=>'<th>'+esc(c)+'</th>').join('')+'</tr>'+x.rows.map(r=>'<tr>'+r.map(c=>'<td'+(typeof c==='number'?' class="num"':'')+'>'+esc(c)+'</td>').join('')+'</tr>').join('')+(x.tot?'<tr class="tot">'+x.tot.map(c=>'<td>'+esc(c)+'</td>').join('')+'</tr>':'')+'</table></div>':'';
  const ex=x.examples&&x.examples.length?'<div style="margin-top:8px">'+x.examples.map(e=>'<span class="chip" data-q="'+esc(e)+'">'+esc(e)+'</span>').join('')+'</div>':'';
  return '<div class="msg '+(x.who==='me'?'me':'bot')+'"><div class="b">'+(x.title?'<b>'+esc(x.title)+'</b><br>':'')+esc(x.text||'')+(x.note?'<div class="mute" style="font-size:13px;margin-top:6px">'+esc(x.note)+'</div>':'')+tbl+ex+'</div></div>'};
VIEWS.ask=m=>{
  if(!S.chat)S.chat=[{who:'bot',text:'اسألني أي حاجة عن الشغل وأنا أرد بالأرقام من نفس داتا النظام. جرّب: مبيعات النهارده، أو كام في المخزن من فستان.',examples:['مبيعات النهارده','أكتر صنف بيتبيع الشهر ده','النواقص','الربح الشهر ده','فواتير الشراء الشهر ده','مين عليا فلوس']}];
  m.innerHTML=head('اسأل النظام')+'<div class="card" id="cw"><div id="cl"></div></div><div class="row" style="gap:6px;margin-top:8px"><input id="qi" placeholder="اكتب سؤالك هنا…" autocomplete="off" style="flex:1"><button class="btn gold" id="qs">اسأل</button></div><p class="mute" style="font-size:13px">الشات بيقرأ من نفس بيانات النظام، فالأرقام مطابقة للشاشات. لو النت قطع: أسئلة المخزن والنواقص بس اللي هتشتغل.</p>';
  const draw=()=>{const cl=$('#cl');cl.innerHTML=S.chat.map(bubbleHTML).join('');cl.querySelectorAll('[data-q]').forEach(e=>e.onclick=()=>go(e.dataset.q));const cw=$('#cw');cw.scrollTop=cw.scrollHeight};
  const go=async q=>{q=String(q||'').trim();if(!q)return;S.chat.push({who:'me',text:q});draw();
    let r=null;try{r=askLocal(q)}catch(e){}
    if(!r){const p=askPer(anT(q));
      try{const jr=await api('/api/ask',{q,from:p.from,to:p.to,location:myLoc(),per:p.per,label:p.label,today:todayStr()});r=jr.result}
      catch(e){r={ok:1,text:e.net?'محتاج اتصال عشان أجاوب على السؤال ده. الأسئلة اللي بتشتغل أوفلاين: كام في المخزن، النواقص.':(e.message||'حصل خطأ')}}}
    S.chat.push({who:'bot',...(r||{ok:1,text:'حصل خطأ'})});draw()};
  $('#qs').onclick=()=>{const v=$('#qi').value;$('#qi').value='';go(v)};
  $('#qi').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();const v=$('#qi').value;$('#qi').value='';go(v)}};
  draw();setTimeout(()=>{try{$('#qi').focus()}catch(e){}},60);
};
