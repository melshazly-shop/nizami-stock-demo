'use strict';
const http=require('http'),fs=require('fs'),path=require('path');
const BUILD=((fs.readFileSync(path.join(__dirname,'sw.js'),'utf8').match(/VER='([^']+)'/)||[])[1])||'';
const PUBLIC=fs.existsSync(path.join(__dirname,'PUBLIC_DEMO'));
const PORT=process.env.PORT||3100,DIR=process.env.DATA_DIR||path.join(__dirname,PUBLIC?'data-public':'data'),FILE=path.join(DIR,'nizami.db');
fs.mkdirSync(DIR,{recursive:true});
const {make,UErr}=require('./core.js');
const C=make(FILE);if(C.fresh||!C.one('SELECT 1 x FROM locations LIMIT 1')){C.seedDemo();if(PUBLIC){try{require('./public-seed.js')(C);console.log('public demo seeded with synthetic activity')}catch(e){console.log('public seed failed:',e.message)}}}
const LIC=require('./lic.js');LIC.init(DIR,!C.fresh);
const PUB=fs.existsSync(path.join(__dirname,'public'))?path.join(__dirname,'public'):__dirname;
const MIME={'.html':'text/html;charset=utf-8','.js':'text/javascript;charset=utf-8','.css':'text/css','.svg':'image/svg+xml','.ttf':'font/ttf','.png':'image/png'};
const fails={};
// Optional Hugging Face dataset snapshot (demo persistence across free-tier restarts)
const HF_REPO=PUBLIC?null:process.env.HF_DATA_REPO,HF_TOK=PUBLIC?null:process.env.HF_TOKEN;let dirty=false,pushing=false;
async function push(){if(!HF_REPO||!HF_TOK||pushing||!dirty)return;pushing=true;dirty=false;const snap=path.join(DIR,'snap.db');
  try{try{fs.unlinkSync(snap)}catch(e){}C.db.exec("VACUUM INTO '"+snap.replace(/'/g,"''")+"'");
    const nd=JSON.stringify({key:'header',value:{summary:'nizami db'}})+'\n'+JSON.stringify({key:'file',value:{path:'nizami-db.b64.txt',encoding:'base64',content:Buffer.from(fs.readFileSync(snap).toString('base64')).toString('base64')}});
    const r=await fetch('https://huggingface.co/api/datasets/'+HF_REPO+'/commit/main',{method:'POST',headers:{authorization:'Bearer '+HF_TOK,'content-type':'application/x-ndjson'},body:nd});
    if(!r.ok){console.log('hf push',r.status,(await r.text()).slice(0,200));dirty=true}else console.log('hf push ok')}catch(e){console.log('hf push fail',e.message);dirty=true}finally{pushing=false}}
setInterval(push,15000);
for(const sg of['SIGTERM','SIGINT'])process.on(sg,()=>{Promise.race([push(),new Promise(r=>setTimeout(r,4000))]).then(()=>process.exit())});
const CASH_OPS=new Set(['sale','saveCustomer','invoiceLog','invoiceDetail','prevInvoice']);
// ---------- backups ----------
const BKDIR=path.join(DIR,'backups');fs.mkdirSync(BKDIR,{recursive:true});
const bstamp=d=>{const q=n=>String(n).padStart(2,'0'),x=new Date(d);return x.getFullYear()+'-'+q(x.getMonth()+1)+'-'+q(x.getDate())+'_'+q(x.getHours())+q(x.getMinutes())};
const bkList=()=>{try{return fs.readdirSync(BKDIR).filter(f=>/^nizami-.*\.db$/.test(f)).map(f=>{const st=fs.statSync(path.join(BKDIR,f));return{name:f,ts:st.mtimeMs,size:st.size}}).sort((a,b)=>b.ts-a.ts)}catch(e){return[]}};
const bkPrune=()=>{for(const x of bkList().slice(30)){try{fs.unlinkSync(path.join(BKDIR,x.name))}catch(e){}}};
function bkMake(){const name='nizami-'+bstamp(Date.now())+'.db',dst=path.join(BKDIR,name);try{fs.unlinkSync(dst)}catch(e){}
  C.db.exec("VACUUM INTO '"+dst.replace(/'/g,"''")+"'");bkPrune();return{name,size:fs.statSync(dst).size,ts:Date.now()}}
function bkDaily(){const l=bkList();const today=new Date().toDateString();if(!l.length||new Date(l[0].ts).toDateString()!==today){try{bkMake();console.log('daily backup done')}catch(e){console.log('backup fail',e.message)}}}
setTimeout(bkDaily,5000);setInterval(bkDaily,3600e3);
const OPS={addLocation:C.addLocation,saveLocation:C.saveLocation,receive:C.receive,sale:C.sale,transfer:C.transfer,receiveTransfer:C.receiveTransfer,writeoff:C.writeoff,countAdjust:C.countAdjust,supplierReturn:C.supplierReturn,saveItem:C.saveItem,stocktake:C.stocktake,importItems:C.importItems,supplierPay:C.supplierPay,saveUser:C.saveUser,saveEmployee:C.saveEmployee,importPunches:C.importPunches,setAttendance:C.setAttendance,addPayItem:C.addPayItem,supplierInvoice:C.supplierInvoice,supplierInvoiceLines:C.supplierInvoiceLines,addSupplier:C.addSupplier,addExpense:C.addExpense,delExpense:C.delExpense,punch:C.punch,syncPunches:C.syncPunches,myPunch:C.myPunch,whoIn:C.whoIn,monthSheet:C.monthSheet,addAdj:C.addAdj,delAdj:C.delAdj,setAttRates:C.setAttRates,setOffDay:C.setOffDay,setShift:C.setShift,attEmps:C.attEmps,supplierReturnBatch:C.supplierReturnBatch,saveCustomer:C.saveCustomer,customerPay:C.customerPay,delCustPay:C.delCustPay,savePromo:C.savePromo,setComm:C.setComm,openShift:C.openShift,closeShift:C.closeShift,saveAccount:C.saveAccount,accMove:C.accMove,accTransfer:C.accTransfer,accDel:C.accDel,syncState:C.syncState,setSyncBranch:C.setSyncBranch};
function visibleLocs(u){const all=C.q('SELECT id,name,type FROM locations WHERE active=1 ORDER BY type DESC,name');return u.role==='owner'||!u.location_id?all:all.filter(l=>l.id===u.location_id)}
function view(u){const locs=visibleLocs(u);const stock={};
  for(const r of C.q('SELECT location_id l,variant_id v,SUM(qty) s FROM moves GROUP BY 1,2'))if(locs.some(l=>l.id===r.l))stock[r.l+'|'+r.v]=r.s;
  const allLocs=C.q('SELECT id,name,type FROM locations WHERE active=1 ORDER BY type DESC,name');
  return{me:{id:u.id,name:u.name,role:u.role,location:u.location_id,employee_id:u.employee_id||null},locations:locs,allLocations:u.role==='cashier'?[]:allLocs,
   products:C.q('SELECT id,name,code,category,price,supplier_id,cost,unit,COALESCE(archived,0) archived FROM products').map(p=>u.role==='cashier'?{...p,cost:undefined}:p),
   variants:C.q('SELECT id,product_id productId,size,color,barcode,min_qty minQty FROM variants'),suppliers:u.role==='cashier'?[]:C.q('SELECT id,name,kind FROM suppliers'),customers:C.q('SELECT id,name,phone FROM customers WHERE active=1 ORDER BY name'),
   sellers:C.q('SELECT e.id,e.name,e.location_id loc FROM employees e WHERE e.active=1 ORDER BY e.name'),
   pending:u.role==='cashier'?0:C.incoming(u).filter(t=>t.canRecv).length,pendingDocs:u.role==='cashier'?0:((C.one("SELECT COUNT(*) n FROM outbox WHERE status='pending'")||{}).n||0),stock,settings:Object.fromEntries(C.q('SELECT k,v FROM settings').map(r=>[r.k,r.v])),lic:LIC.status(),
   users:u.role==='cashier'?undefined:C.q('SELECT id,name,role FROM users WHERE active=1 ORDER BY name'),
   build:BUILD,publicMode:PUBLIC,nextNo:C.nextInvNo(),promos:C.q("SELECT id,name,pct,from_d,to_d,category FROM promos WHERE active=1"),
   recent:u.role==='cashier'?C.q('SELECT s.no,s.ts,s.total,s.location_id loc,u.name user FROM sales s JOIN users u ON u.id=s.user_id WHERE s.location_id=? ORDER BY s.ts DESC LIMIT 15',u.location_id||''):C.q('SELECT s.no,s.ts,s.total,s.location_id loc,u.name user FROM sales s JOIN users u ON u.id=s.user_id ORDER BY s.ts DESC LIMIT 15')}}
http.createServer((req,res)=>{
  const send=(c,o)=>{res.writeHead(c,{'content-type':'application/json;charset=utf-8','cache-control':'no-store'});res.end(JSON.stringify(o))};
  if(!req.url.startsWith('/api/')){let f=req.url.split('?')[0];if(f==='/')f='/index.html';const p=path.normalize(path.join(PUB,f));
    if(!p.startsWith(PUB)||(PUB===__dirname&&!['/index.html','/app.css','/app.js','/sw.js'].includes(f))||!fs.existsSync(p)||fs.statSync(p).isDirectory()){res.writeHead(404);return res.end()}
    res.writeHead(200,{'content-type':MIME[path.extname(p)]||'application/octet-stream','cache-control':f==='/sw.js'?'no-cache':'no-cache'});return fs.createReadStream(p).pipe(res)}
  let b='';req.on('data',d=>{b+=d;if(b.length>5e6)req.destroy()});req.on('end',()=>{
    let j={};try{j=JSON.parse(b||'{}')}catch(e){}
    try{
      if(req.url==='/api/license')return send(200,LIC.status());
      if(req.url==='/api/activate'){const r=LIC.activate(j.code);return r.ok?send(200,r.status):send(400,{error:r.error})}
      if(req.url==='/api/login'){const ip=req.socket.remoteAddress;if((fails[ip]||0)>=10)return send(429,{error:'محاولات كتير، استنى شوية'});
        const t=C.login(j.username,j.pin);if(!t){fails[ip]=(fails[ip]||0)+1;setTimeout(()=>fails[ip]=0,6e5);return send(401,{error:'بيانات الدخول غلط'})}return send(200,{token:t})}
      if(!LIC.ok())return send(402,{error:'النظام مقفول. محتاج كود تفعيل',locked:true,lic:LIC.status()});
      dirty=true;const u=C.userByToken((req.headers.authorization||'').replace('Bearer ',''));if(!u)return send(401,{error:'سجل دخول من جديد'});
      if(req.url==='/api/data')return send(200,view(u));
      if(req.url==='/api/ask'){if(u.role==='cashier')return send(403,{error:'الصلاحية مش كفاية — الكاشير بيبيع ويرجّع بس'});return send(200,{result:C.ask(u,j||{})});}
      if(req.url==='/api/op'){if(u.role==='cashier'&&!CASH_OPS.has(String(j.op)))return send(403,{error:'الصلاحية مش كفاية — الكاشير بيبيع ويرجّع بس'});
        if(j.op==='backupNow'||j.op==='backups'||j.op==='restore'){
          if(u.role!=='owner')return send(403,{error:'النسخ الاحتياطي لصاحب المحل بس'});
          if(j.op==='backups')return send(200,{result:{list:bkList().slice(0,10),last:(bkList()[0]||null)}});
          if(j.op==='backupNow'){const b=bkMake();return send(200,{result:{...b,count:bkList().length,file:Buffer.from(fs.readFileSync(path.join(BKDIR,b.name))).toString('base64')}})}
          const buf=Buffer.from(String((j.data&&j.data.file)||j.file||''),'base64');
          if(buf.length<100||buf.subarray(0,16).toString('utf8').replace(/\0/g,'')!=='SQLite format 3')return send(400,{error:'الملف ده مش نسخة احتياطية صحيحة'});
          const tmp=path.join(DIR,'restore.tmp');fs.writeFileSync(tmp,buf);
          try{const test=require('./core.js').make(tmp);const okc=(test.one('SELECT COUNT(*) n FROM products')||{}).n;if(!okc)throw new Error('الملف فاضي');test.db.close()}
          catch(e){try{fs.unlinkSync(tmp)}catch(x){};return send(400,{error:'الملف تالف أو مش نسخة من النظام'})}
          bkMake();try{fs.copyFileSync(FILE,path.join(BKDIR,'before-restore-'+bstamp(Date.now())+'.db'))}catch(e){}
          try{C.db.close()}catch(e){}
          fs.copyFileSync(tmp,FILE);try{fs.unlinkSync(tmp)}catch(e){}
          send(200,{result:{ok:1}});setTimeout(()=>process.exit(0),400);return;
        }
        const f=OPS[j.op];if(f){const r=f(u,j.data||{});return send(200,{result:r,data:view(u)})}
        const Q={shortages:()=>C.shortages(j.data.location),inventory:()=>C.inventory(j.data.location),defects:()=>C.defectsBySupplier(),supBal:()=>C.supplierBalances(u),users:()=>C.listUsers(u),emps:()=>C.listEmployees(u),payroll:()=>C.payroll(u,j.data),payItems:()=>C.payItems(u,j.data),ledger:()=>C.supplierLedger(u,j.data),purchases:()=>C.purchases(u,j.data||{}),purchaseLines:()=>C.purchaseLines(u,j.data||{}),invoiceLines:()=>C.invoiceLines(u,j.data||{}),dupInvoice:()=>C.dupInvoice(u,j.data||{}),incoming:()=>C.incoming(u),transferDiffs:()=>C.transferDiffs(u,j.data||{}),expenses:()=>C.expenses(u,j.data||{}),profit:()=>C.profit(u,j.data||{}),custBal:()=>C.customerBalances(u),priceEdits:()=>C.priceEdits(u),custLedger:()=>C.customerLedger(u,j.data),promos:()=>C.listPromos(u),comms:()=>C.commissions(u,j.data),daySummary:()=>C.daySummary(u,j.data||{}),locations:()=>C.locationsAdmin(u),salesReport:()=>C.salesReport(u,j.data||{}),shiftX:()=>C.shiftX(u,j.data||{}),shifts:()=>C.shifts(u,j.data||{}),curShift:()=>C.currentShift(u,j.data||{}),accounts:()=>C.accounts(u),accJournal:()=>C.accJournal(u,j.data||{}),trialBalance:()=>C.trialBalance(u,j.data||{}),acctRep:()=>C.acctRep(u,j.data||{}),custStatement:()=>C.custStatement(u,j.data||{}),invoiceLog:()=>C.invoiceLog(u,Object.assign({},j.data||{},{qtext:(j.data&&j.data.q)||(j.data&&j.data.qtext)})),invoiceDetail:()=>C.invoiceDetail(u,j.data||{}),prevInvoice:()=>C.prevInvoice(u,j.data||{}),archiveItem:()=>C.archiveItem(u,j.data||{}),archivedItems:()=>C.archivedItems(u)};
        if(Q[j.op]){const r=Q[j.op]();return send(200,{result:r,...(j.op==='archiveItem'?{data:view(u)}:{})})}return send(400,{error:'عملية غير معروفة'})}
      if(req.url==='/api/syncSales'){const out=[];for(const s of j.sales||[]){try{const r=C.sale(u,{...s,off:1});out.push({cuid:s.cuid,ok:1,no:r.no,dup:r.dup?1:0})}catch(e){out.push({cuid:s.cuid,ok:0,error:e.user?e.message:'خطأ'})}}return send(200,{results:out,data:view(u)})}
      send(404,{error:'?'})}catch(e){if(e.user)return send(400,{error:e.message,need:e.need});console.error(e);send(500,{error:'خطأ في السيستم'})}})
}).listen(PORT,()=>console.log('نظامي ستوك on',PORT));

// keep the free-tier demo awake while the shop is open (Cairo 10:00-22:50)
if(PUBLIC){const SELF=(process.env.RENDER_EXTERNAL_URL||'').replace(/\/$/,'');
 if(SELF){
  const nowCairo=()=>{const p=new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(new Date()),o={};for(const x of p)o[x.type]=x.value;return new Date(o.year,o.month-1,o.day,o.hour,o.minute,o.second)};
  const beat=()=>{try{const h=nowCairo().getHours();if(h<10||h>22)return;const c=new AbortController(),t=setTimeout(()=>c.abort(),10000);
   fetch(SELF+'/',{signal:c.signal}).then(r=>console.log('self ping',r.status)).catch(e=>console.log('self ping fail',e.message)).finally(()=>clearTimeout(t))}catch(e){}};
  const plan=()=>{const c=nowCairo(),h=c.getHours();let ms=600000;
   if(h<10||h>22){const t=new Date(c);if(h>22)t.setDate(t.getDate()+1);t.setHours(10,0,20,0);ms=Math.max(t-c,5000)}
   setTimeout(()=>{beat();plan()},ms)};
  console.log('self keep-warm on',SELF);setTimeout(()=>{beat();plan()},120000)}}
