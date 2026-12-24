'use strict';
// نظامي ستوك core: SQLite ledger. Stock = sum of moves.
const {DatabaseSync}=require('node:sqlite'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const uid=()=>crypto.randomBytes(5).toString('hex');
const hash=p=>crypto.createHash('sha256').update('nz:'+p).digest('hex');
const now=()=>new Date().toISOString();
class UErr extends Error{constructor(m,need){super(m);this.user=1;this.need=need}}
const err=(m,n)=>{throw new UErr(m,n)};
const CAP={cashier:0.10,manager:0.30,owner:1};
function open(file){
  const fresh=file===':memory:'||!fs.existsSync(file);
  const db=new DatabaseSync(file);db.exec('PRAGMA journal_mode=WAL;PRAGMA foreign_keys=OFF');
  db.exec(fs.readFileSync(path.join(__dirname,'schema.sql'),'utf8').replace(/CREATE TABLE /g,'CREATE TABLE IF NOT EXISTS ').replace(/CREATE INDEX /g,'CREATE INDEX IF NOT EXISTS '));
  db.exec("CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY,v TEXT);CREATE TABLE IF NOT EXISTS seq(k TEXT PRIMARY KEY,n INT);CREATE TABLE IF NOT EXISTS sessions(t TEXT PRIMARY KEY,user_id TEXT)");
  try{db.exec("ALTER TABLE attendance ADD COLUMN leave INTEGER NOT NULL DEFAULT 0")}catch(e){}
  try{db.exec("ALTER TABLE transfers ADD COLUMN recv_user TEXT")}catch(e){}
  try{db.exec("ALTER TABLE transfers ADD COLUMN recv_ts TEXT")}catch(e){}
  try{db.exec("ALTER TABLE products ADD COLUMN code TEXT")}catch(e){}
  try{db.exec("ALTER TABLE products ADD COLUMN unit TEXT")}catch(e){}
  try{db.exec("ALTER TABLE products ADD COLUMN archived INTEGER DEFAULT 0")}catch(e){}
  // nz-48: صنف واحد لكل كود — دمج نسخ المقاس/اللون في نسخة واحدة مع الحفاظ على كل الحركات والأرقام
  try{
    const vtabs=db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(r=>r.name).filter(n=>{try{return db.prepare("PRAGMA table_info("+n+")").all().some(c=>c.name==='variant_id')}catch(e){return false}});
    const multi=db.prepare("SELECT product_id FROM variants GROUP BY product_id HAVING COUNT(*)>1").all();
    if(multi.length){
      db.exec("BEGIN");
      db.exec("CREATE TEMP TABLE vmap AS SELECT id old_id,(SELECT MIN(v2.id) FROM variants v2 WHERE v2.product_id=v.product_id) new_id FROM variants v");
      for(const t of vtabs)db.exec("UPDATE "+t+" SET variant_id=(SELECT new_id FROM vmap WHERE old_id=variant_id) WHERE variant_id IN (SELECT old_id FROM vmap WHERE old_id<>new_id)");
      db.exec("UPDATE variants SET min_qty=COALESCE((SELECT SUM(v3.min_qty) FROM variants v3 WHERE v3.product_id=variants.product_id),2) WHERE id IN (SELECT MIN(id) FROM variants GROUP BY product_id)");
      db.exec("UPDATE variants SET size='',color='' WHERE id IN (SELECT MIN(id) FROM variants GROUP BY product_id)");
      db.exec("DELETE FROM variants WHERE id NOT IN (SELECT MIN(id) FROM variants GROUP BY product_id)");
      db.exec("DROP TABLE vmap");db.exec("COMMIT")
    }
  }catch(e){try{db.exec("ROLLBACK")}catch(x){}}
  try{db.exec("ALTER TABLE employees ADD COLUMN shift_start TEXT")}catch(e){}
  try{db.exec("ALTER TABLE employees ADD COLUMN shift_end TEXT")}catch(e){}
  try{db.exec("ALTER TABLE employees ADD COLUMN base REAL")}catch(e){}
  try{db.exec("ALTER TABLE users ADD COLUMN employee_id TEXT")}catch(e){}
  try{db.exec("ALTER TABLE attendance ADD COLUMN note TEXT")}catch(e){}
  try{db.exec("ALTER TABLE pay_items ADD COLUMN date TEXT")}catch(e){}
  try{db.exec("ALTER TABLE locations ADD COLUMN off_day INTEGER")}catch(e){}
  try{db.exec("UPDATE employees SET base=salary WHERE base IS NULL AND salary IS NOT NULL AND salary>0")}catch(e){}
  try{db.exec("ALTER TABLE sales ADD COLUMN seller_id TEXT")}catch(e){}
  try{db.exec("ALTER TABLE sales ADD COLUMN seller TEXT")}catch(e){}
  try{db.exec("UPDATE sales SET seller=(SELECT name FROM users WHERE users.id=sales.user_id) WHERE seller IS NULL OR seller=''")}catch(e){}
  try{db.exec("CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY,name TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN('cash','bank')),opening REAL DEFAULT 0,location_id TEXT,active INT DEFAULT 1,ts TEXT)")}catch(e){}
  try{db.exec("CREATE TABLE IF NOT EXISTS acc_moves(id TEXT PRIMARY KEY,ts TEXT,acc_id TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN('in','out')),amount REAL NOT NULL,ref_kind TEXT,ref_id TEXT,note TEXT,user_id TEXT)")}catch(e){}
  try{db.exec("CREATE INDEX IF NOT EXISTS am_acc ON acc_moves(acc_id,ts)")}catch(e){}
  try{db.exec("ALTER TABLE expenses ADD COLUMN acc_id TEXT")}catch(e){}
  try{db.exec("ALTER TABLE cust_txn ADD COLUMN acc_id TEXT")}catch(e){}
  try{db.exec("ALTER TABLE supplier_txn ADD COLUMN acc_id TEXT")}catch(e){}
  try{db.exec("CREATE TABLE IF NOT EXISTS outbox(id TEXT PRIMARY KEY,doc_kind TEXT NOT NULL,doc_key TEXT NOT NULL,loc TEXT,doc_no TEXT,ts TEXT,user_id TEXT,payload TEXT,status TEXT DEFAULT 'pending',tries INT DEFAULT 0,last_error TEXT,created_ts TEXT)")}catch(e){}
  try{db.exec("CREATE UNIQUE INDEX IF NOT EXISTS ob_doc ON outbox(doc_kind,doc_key)")}catch(e){}
  try{db.exec("CREATE INDEX IF NOT EXISTS ob_st ON outbox(status,ts)")}catch(e){}
  try{db.exec("CREATE TABLE IF NOT EXISTS doc_seq(k TEXT PRIMARY KEY,n INT)")}catch(e){}
  try{db.exec("CREATE TABLE IF NOT EXISTS sync_meta(k TEXT PRIMARY KEY,v TEXT)")}catch(e){}
  db.exec("CREATE TABLE IF NOT EXISTS emp_log(id INTEGER PRIMARY KEY AUTOINCREMENT,ts TEXT,emp_id TEXT,date TEXT,action TEXT,detail TEXT,by_user TEXT)")
  db.exec("CREATE TABLE IF NOT EXISTS transfer_lines(id INTEGER PRIMARY KEY AUTOINCREMENT,transfer_id TEXT,variant_id TEXT,qty_sent INT,qty_recv INT)");
  {const mv=db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='moves'").get();
   if(mv&&mv.sql&&!mv.sql.includes('emp_out')){db.exec("BEGIN");try{
     db.exec("ALTER TABLE moves RENAME TO moves_old");
     db.exec("CREATE TABLE moves(id INTEGER PRIMARY KEY AUTOINCREMENT,ts TEXT,location_id TEXT,variant_id TEXT,qty INT,kind TEXT CHECK(kind IN('receipt','sale','return_in','transfer_out','transfer_in','count_adj','writeoff','defect_in','supplier_return','opening','emp_out')),doc_type TEXT,doc_id TEXT,supplier_id TEXT,user_id TEXT,reason TEXT,cost REAL)");
     db.exec("INSERT INTO moves SELECT * FROM moves_old");db.exec("DROP TABLE moves_old");db.exec("COMMIT")}catch(e){db.exec("ROLLBACK");throw e}}}
  {const pi=db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='pay_items'").get();
   if(pi&&pi.sql&&!pi.sql.includes('withdrawal')){db.exec("BEGIN");try{
     const cols=db.prepare("SELECT sql FROM sqlite_master WHERE name='pay_items'").get().sql;
     db.exec("ALTER TABLE pay_items RENAME TO pay_items_old");
     db.exec(cols.replace(/CREATE TABLE (IF NOT EXISTS )?pay_items/,'CREATE TABLE pay_items').replace("CHECK(kind IN('advance','bonus','penalty'))","CHECK(kind IN('advance','bonus','penalty','withdrawal'))"));
     const cn=db.prepare("PRAGMA table_info(pay_items_old)").all().map(c=>c.name).join(',');
     db.exec("INSERT INTO pay_items("+cn+") SELECT "+cn+" FROM pay_items_old");db.exec("DROP TABLE pay_items_old");db.exec("COMMIT")}catch(e){db.exec("ROLLBACK");throw e}}}
  try{db.exec('CREATE INDEX IF NOT EXISTS acc_moves_ts ON acc_moves(ts)')}catch(e){}
  try{db.exec('CREATE INDEX IF NOT EXISTS shifts_opened ON shifts(opened_at)')}catch(e){}
  try{db.exec('CREATE INDEX IF NOT EXISTS moves_ts ON moves(ts)')}catch(e){}
  try{db.exec('CREATE INDEX IF NOT EXISTS audit_ts ON audit(ts)')}catch(e){}
  try{db.exec('CREATE INDEX IF NOT EXISTS pay_items_emp ON pay_items(emp_id,month)')}catch(e){}
  return {db,fresh};
}
function make(file){
  const {db,fresh}=open(file);
  const q=(sql,...a)=>db.prepare(sql).all(...a),one=(sql,...a)=>db.prepare(sql).get(...a),run=(sql,...a)=>db.prepare(sql).run(...a);
  let depth=0;const tx=f=>{if(depth)return f();depth=1;db.exec('BEGIN');try{const r=f();db.exec('COMMIT');depth=0;return r}catch(e){depth=0;try{db.exec('ROLLBACK')}catch(x){}throw e}};
  const next=k=>{run('INSERT INTO seq(k,n) VALUES(?,1) ON CONFLICT(k) DO UPDATE SET n=n+1',k);return one('SELECT n FROM seq WHERE k=?',k).n};
  const log=(u,action,detail)=>run('INSERT INTO audit(ts,user_id,action,detail) VALUES(?,?,?,?)',now(),u&&u.id||null,action,detail||'');
  const pg=(page,per,def)=>{const P=Math.min(2000,Math.max(1,Math.round(+per||def||50)));const N=Math.max(1,Math.round(+page||1));return{P,N,off:(N-1)*P}};
  const stock=(loc,v)=>{const r=one('SELECT COALESCE(SUM(qty),0) s FROM moves WHERE location_id=? AND variant_id=?',loc,v);return r.s};
  const move=(o)=>run('INSERT INTO moves(ts,location_id,variant_id,qty,kind,doc_type,doc_id,supplier_id,user_id,reason,cost) VALUES(?,?,?,?,?,?,?,?,?,?,?)',o.ts||now(),o.loc,o.v,o.qty,o.kind,o.doc_type||null,o.doc_id||null,o.supplier||null,o.user||null,o.reason||null,o.cost==null?null:o.cost);
  const loc=id=>{const l=one('SELECT * FROM locations WHERE id=? AND active=1',id);if(!l)err('المكان غير موجود');return l};
  const variant=id=>{const v=one('SELECT * FROM variants WHERE id=?',id);if(!v)err('الصنف غير موجود');return v};
  const canSee=(u,l)=>u.role==='owner'||!u.location_id||u.location_id===l||(u.role==='manager'&&false);
  const need=(u,r)=>{const R={cashier:0,manager:1,owner:2};if(R[u.role]<R[r])err('الصلاحية مش كفاية',r)};
  const rnd2=n=>Math.round((+n||0)*100)/100;
  const hhmm=s=>{const m=/^(\d{1,2}):(\d{2})$/.exec(String(s==null?'':s).trim());if(!m)return '';const h=+m[1],mi=+m[2];if(h>23||mi>59)return '';return String(h).padStart(2,'0')+':'+String(mi).padStart(2,'0')};
  const mins=t=>{const p=String(t||'').split(':');return (+p[0]||0)*60+(+p[1]||0)};
  const todayOf=d=>/^\d{4}-\d{2}-\d{2}$/.test(String(d||''))?d:new Date().toISOString().slice(0,10);
  const empOfUser=u=>u&&u.employee_id?one('SELECT * FROM employees WHERE id=?',u.employee_id):null;
  const shiftOf=e=>{const g=k=>(one('SELECT v FROM settings WHERE k=?',k)||{v:''}).v;
    return{s:hhmm(e&&e.shift_start)||hhmm(g('shift_start'))||'10:00',e2:hhmm(e&&e.shift_end)||hhmm(g('shift_end'))||'18:00'}};
  const eLog=(u,emp,date,action,detail)=>run('INSERT INTO emp_log(ts,emp_id,date,action,detail,by_user) VALUES(?,?,?,?,?,?)',now(),emp,date||'',action,detail||'',u&&u.id||null);
  const canSeeEmp=(u,e)=>{if(!e)err('الموظف غير موجود');
    if(u.role==='cashier'&&u.employee_id!==e.id)err('ده شيت حد تاني');
    if(u.role==='manager'&&u.location_id&&e.location_id&&e.location_id!==u.location_id)err('الموظف مش في فرعك');return 1};
  const api={db,fresh,q,one,run,tx,stock,uid,hash,UErr,err};

  api.login=(username,pin)=>{const u=one('SELECT * FROM users WHERE username=? AND pin_hash=? AND active=1',username,hash(pin));if(!u)return null;const t=crypto.randomBytes(16).toString('hex');run('INSERT INTO sessions(t,user_id) VALUES(?,?)',t,u.id);return t};
  api.userByToken=t=>{const s=one('SELECT user_id FROM sessions WHERE t=?',t||'');return s?one('SELECT * FROM users WHERE id=?',s.user_id):null};

  api.receive=(u,{location,supplier,items,note})=>tx(()=>{need(u,'manager');loc(location);if(!items||!items.length)err('مفيش أصناف');
    const id=uid(),no=next('rc');run('INSERT INTO receipts(id,no,ts,location_id,supplier_id,user_id,note) VALUES(?,?,?,?,?,?,?)',id,no,now(),location,supplier||null,u.id,note||'');
    for(const it of items){const qn=+it.qty;if(!(qn>0))err('الكمية لازم تكون أكبر من صفر');const df=Math.min(Math.max(+it.defect||0,0),qn);const v=variant(it.variantId);const sup=supplier||one('SELECT supplier_id s FROM products WHERE id=?',v.product_id).s;
      if(qn-df>0)move({loc:location,v:v.id,qty:qn-df,kind:'receipt',doc_type:'receipt',doc_id:id,supplier:sup,user:u.id,cost:it.cost});
      if(df>0)move({loc:location,v:v.id,qty:df,kind:'defect_in',doc_type:'receipt',doc_id:id,supplier:sup,user:u.id,cost:it.cost,reason:'ديفو استلام'});}
    if(supplier){const tot=items.reduce((a,i)=>a+(+i.qty)*(+i.cost||0),0);if(tot>0)run('INSERT INTO supplier_txn(id,ts,supplier_id,kind,amount,ref,note,user_id,location_id) VALUES(?,?,?,?,?,?,?,?,?)',uid(),now(),supplier,'invoice',tot,'إذن استلام '+no,note||'',u.id,location)}
    enq('receipt',id,location,{id,no,ts:now(),loc:location,user:u.id,supplier:supplier||null,items:items.map(i=>({variantId:i.variantId,qty:+i.qty,defect:+i.defect||0,cost:i.cost}))},u.id);
    log(u,'استلام بضاعة','إذن '+no);return{id,no}});

  api.sale=(u,{location,items,discount,pay,paid,cuid,cno,date,off,refSale,customer,sellerId})=>tx(()=>{
    location=location||u.location_id;loc(location);if(!canSee(u,location))err('مش مسموح بالفرع ده');
    if(cuid){const d=one('SELECT id,no FROM sales WHERE cuid=?',cuid);if(d)return{...d,dup:1}}
    if(!items||!items.length)err('الفاتورة فاضية');
    const _sl=sellerId?one('SELECT id,name FROM employees WHERE id=? AND active=1',sellerId):null;
    if(sellerId&&!_sl)err('البائع مش في قائمة الموظفين');
    const _sellerName=_sl?_sl.name:u.name,_sellerId=_sl?_sl.id:null;
    let sub=0;const lines=[];const cum={},edits=[];
    for(const it of items){const v=variant(it.variantId),p=one('SELECT * FROM products WHERE id=?',v.product_id);const qn=+it.qty;if(!qn)continue;
      const price=it.price!=null?+it.price:p.price;
      if(qn>0){const _pr=api.promoFor(v.id,date||now()),_exp=_pr?_pr.price:p.price;
        if((one('SELECT archived a FROM products WHERE id=?',p.id)||{}).a)err('الصنف ده مؤرشف — مش متاح للبيع');
      if(Math.abs(price-_exp)>1e-9){if(u.role==='cashier')err('تعديل السعر للمدير أو صاحب المحل بس');edits.push({n:p.name+' '+v.size+(v.color?' / '+v.color:''),from:_exp,to:price})}}
      if(qn>0){cum[v.id]=(cum[v.id]||0)+qn;if(cum[v.id]>stock(location,v.id)&&!off){const here=stock(location,v.id);const oth=here<=0?q('SELECT l.name FROM locations l WHERE l.active=1 AND l.id<>? AND (SELECT COALESCE(SUM(m.qty),0) FROM moves m WHERE m.location_id=l.id AND m.variant_id=?)>0',location,v.id).map(l=>l.name):[];err(here<=0&&oth.length?('الصنف ده مش متاح في «'+loc(location).name+'». موجود في: '+oth.join('، ')+'. غيّر الفرع من فوق'):('الكمية غير متاحة: '+p.name+' '+v.size+' '+v.color))}}
      sub+=price*qn;lines.push({v,p,qn,price,defect:it.defect?1:0})}
    const disc=Math.min(Math.max(+discount||0,0),Math.max(sub,0));
    if(sub>0&&disc>sub*CAP[u.role]+1e-9)err('الخصم أكبر من المسموح ليك',u.role==='cashier'?'manager':'owner');
    const total=sub-disc,pd=paid==null||paid===''?(pay==='credit'?0:total):+paid;if(sub>0&&pd<total-1e-9&&pay!=='credit')err('المدفوع أقل من الإجمالي');
    if(pay==='credit'&&sub>0){if(!customer)err('اختار العميل');if(!one('SELECT 1 x FROM customers WHERE id=? AND active=1',customer))err('العميل غير موجود')}
    const id=uid(),no=next('inv');
    run('INSERT INTO sales(id,no,cuid,ts,location_id,user_id,total,discount,paid,pay,ref_sale,offline,seller_id,seller) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',id,no,cuid||null,date||now(),location,u.id,total,disc,pd,pay||'cash',refSale||null,off?1:0,_sellerId,_sellerName);
    for(const e of edits)log(u,'تعديل سعر',e.n+' | من '+e.from+' إلى '+e.to+' | فاتورة '+no);
    const _cash=+pd||0;if(Math.abs(_cash)>0.005){const _ca=cashAccFor(location);if(_ca)accPost({acc:_ca.id,kind:_cash>0?'in':'out',amount:Math.abs(_cash),ref_kind:'sale',ref_id:id,note:(_cash>0?'فاتورة رقم ':'مرتجع فاتورة ')+no+(pay==='credit'&&_cash>0?' (دفعة)':''),user:u.id,ts:date||now()})}
    if(pay==='credit'&&sub>0){run("INSERT INTO cust_txn(id,ts,customer_id,kind,amount,ref,note,method,user_id,location_id) VALUES(?,?,?,'sale',?,?,?,?,?,?)",uid(),date||now(),customer,total,id,'فاتورة رقم '+no,'',u.id,location);
      if(pd>1e-9)run("INSERT INTO cust_txn(id,ts,customer_id,kind,amount,ref,note,method,user_id,location_id) VALUES(?,?,?,'payment',?,?,?,?,?,?)",uid(),date||now(),customer,pd,id,'دفعة مع الفاتورة','cash',u.id,location)}
    for(const l of lines){run('INSERT INTO sale_lines(sale_id,variant_id,qty,price,cost,defect) VALUES(?,?,?,?,?,?)',id,l.v.id,l.qn,l.price,l.p.cost,l.defect);
      if(l.qn>0)move({loc:location,v:l.v.id,qty:-l.qn,kind:'sale',doc_type:'sale',doc_id:id,user:u.id,cost:l.p.cost,supplier:l.p.supplier_id});
      else if(l.defect)move({loc:location,v:l.v.id,qty:-l.qn,kind:'defect_in',doc_type:'sale',doc_id:id,user:u.id,cost:l.p.cost,supplier:l.p.supplier_id,reason:'عيب مصنع'});
      else move({loc:location,v:l.v.id,qty:-l.qn,kind:'return_in',doc_type:'sale',doc_id:id,user:u.id,cost:l.p.cost,supplier:l.p.supplier_id});}
    enq((refSale||total<0)?'sale_return':'sale',id,location,{id,no,ts:date||now(),loc:location,user:u.id,pay:pay||'cash',total,discount:disc,paid:pd,customer:customer||null,ref_sale:refSale||null,cuid:cuid||null,items:lines.map(l=>({variantId:l.v.id,qty:l.qn,price:l.price,cost:l.p.cost,defect:l.defect}))},u.id,date||now());
    return{id,no,total,change:Math.max(0,pd-total)}});

  api.transfer=(u,{from,to,items})=>tx(()=>{need(u,'manager');loc(from);loc(to);if(from===to)err('نفس المكان');if(!items||!items.length)err('مفيش أصناف');
    const id=uid(),no=next('tr');run('INSERT INTO transfers(id,no,ts,from_loc,to_loc,status,user_id) VALUES(?,?,?,?,?,?,?)',id,no,now(),from,to,'transit',u.id);
    const cum={};
    for(const it of items){const qn=+it.qty;if(!(qn>0)||!Number.isInteger(qn))err('الكمية لازم تكون رقم صحيح أكبر من صفر');cum[it.variantId]=(cum[it.variantId]||0)+qn;if(cum[it.variantId]>stock(from,it.variantId))err('الرصيد مش كفاية للتحويل');
      move({loc:from,v:it.variantId,qty:-qn,kind:'transfer_out',doc_type:'transfer',doc_id:id,user:u.id});run('INSERT INTO transfer_lines(transfer_id,variant_id,qty_sent,qty_recv) VALUES(?,?,?,NULL)',id,it.variantId,qn)}
    enq('transfer',id,from,{id,no,ts:now(),from,to,user:u.id,items:items.map(x=>({variantId:x.variantId,qty:+x.qty}))},u.id);
    log(u,'تحويل (في الطريق)','إذن '+no);return{id,no}});
  const tLines=id=>q('SELECT l.variant_id vid,l.qty_sent sent,l.qty_recv recv,p.name,p.unit FROM transfer_lines l JOIN variants v ON v.id=l.variant_id JOIN products p ON p.id=v.product_id WHERE l.transfer_id=? ORDER BY l.id',id);
  api.incoming=(u)=>{need(u,'manager');const own=u.role==='owner'||!u.location_id;
    const rows=q("SELECT t.id,t.no,t.ts,t.from_loc,t.to_loc,t.user_id,us.name sender FROM transfers t LEFT JOIN users us ON us.id=t.user_id WHERE t.status='transit' ORDER BY t.ts DESC");
    return rows.filter(t=>own||t.to_loc===u.location_id||t.from_loc===u.location_id).map(t=>({...t,lines:tLines(t.id),canRecv:u.role!=='cashier'&&u.id!==t.user_id&&(own||u.location_id===t.to_loc)}))};
  api.receiveTransfer=(u,{id,lines})=>tx(()=>{need(u,'manager');const t=one('SELECT * FROM transfers WHERE id=?',id);if(!t)err('التحويل مش موجود');
    if(t.status!=='transit')err('التحويل ده اتأكد قبل كده');
    if(t.user_id===u.id)err('اللي عمل التحويل مينفعش يأكد الاستلام بنفسه. لازم مدير الفرع المستقبل');
    if(!(u.role==='owner'||!u.location_id||u.location_id===t.to_loc))err('تأكيد الاستلام من الفرع المستقبل بس');
    const given={};for(const l of lines||[])given[l.vid||l.variantId]=l.qty;
    for(const l of q('SELECT * FROM transfer_lines WHERE transfer_id=?',id)){let r=given[l.variant_id];r=r==null||r===''?l.qty_sent:+r;
      if(!Number.isInteger(r)||r<0)err('الكمية لازم تكون رقم صحيح من صفر وفوق');if(r>l.qty_sent)err('الكمية المستلمة أكبر من المبعوتة');
      if(r>0)move({loc:t.to_loc,v:l.variant_id,qty:r,kind:'transfer_in',doc_type:'transfer',doc_id:id,user:u.id});
      run('UPDATE transfer_lines SET qty_recv=? WHERE id=?',r,l.id)}
    run("UPDATE transfers SET status='done',recv_user=?,recv_ts=? WHERE id=?",u.id,now(),id);
    enq('transfer_recv',id,t.to_loc,{id,no:t.no,ts:now(),from:t.from_loc,to:t.to_loc,user:u.id,lines:(lines||[]).map(l=>({variantId:l.vid||l.variantId,qty:+l.qty}))},u.id);
    log(u,'استلام تحويل','إذن '+t.no);return{ok:1}});
  api.transferDiffs=(u,{from,to}={})=>{need(u,'owner');
    return q("SELECT t.no,t.ts,t.recv_ts,t.from_loc,t.to_loc,us.name sender,ru.name receiver,p.name,p.unit,l.qty_sent sent,l.qty_recv recv FROM transfer_lines l JOIN transfers t ON t.id=l.transfer_id JOIN variants v ON v.id=l.variant_id JOIN products p ON p.id=v.product_id LEFT JOIN users us ON us.id=t.user_id LEFT JOIN users ru ON ru.id=t.recv_user WHERE t.status='done' AND l.qty_recv IS NOT NULL AND l.qty_recv<>l.qty_sent AND t.ts>=? AND t.ts<? ORDER BY t.ts DESC LIMIT 300",from||'0',to||'9')};

  api.writeoff=(u,{location,variantId,qty,reason})=>tx(()=>{need(u,'manager');loc(location);const qn=+qty;if(!(qn>0))err('الكمية غلط');if(!reason)err('اكتب السبب');if(qn>stock(location,variantId))err('الرصيد مش كفاية');
    move({loc:location,v:variantId,qty:-qn,kind:'writeoff',user:u.id,reason});log(u,'هالك',reason);return{ok:1}});

  api.countAdjust=(u,{location,variantId,counted})=>tx(()=>{need(u,'manager');loc(location);const cur=stock(location,variantId),d=+counted-cur;if(d!==0){move({loc:location,v:variantId,qty:d,kind:'count_adj',user:u.id,reason:'جرد'});log(u,'تسوية جرد','فرق '+d)}return{diff:d}});

  api.supplierReturn=(u,{location,variantId,qty,supplier,reason})=>tx(()=>{need(u,'manager');loc(location);const qn=+qty;if(qn>stock(location,variantId))err('الرصيد مش كفاية');
    const pc=one('SELECT p.cost c FROM variants v JOIN products p ON p.id=v.product_id WHERE v.id=?',variantId).c||0;
    move({loc:location,v:variantId,qty:-qn,kind:'supplier_return',user:u.id,supplier,reason:reason||'مرتجع للمورد',cost:pc});
    if(pc*qn>0)run('INSERT INTO supplier_txn(id,ts,supplier_id,kind,amount,ref,note,user_id,location_id) VALUES(?,?,?,?,?,?,?,?,?)',uid(),now(),supplier,'credit',pc*qn,'مرتجع',reason||'',u.id,location);return{ok:1}});

  // Shortage view: for a location, every variant at or below its minimum, with other locations' balances
  api.shortages=(location)=>{const locs=q('SELECT id,name,type FROM locations WHERE active=1');
    const rows=q(`SELECT v.id vid,v.barcode,v.min_qty,p.name,p.unit,p.supplier_id,COALESCE((SELECT SUM(qty) FROM moves m WHERE m.variant_id=v.id AND m.location_id=?),0) bal FROM variants v JOIN products p ON p.id=v.product_id WHERE EXISTS(SELECT 1 FROM moves m2 WHERE m2.variant_id=v.id AND m2.location_id=?)`,location,location);
    return rows.filter(r=>r.bal<=r.min_qty).map(r=>{const others=locs.filter(l=>l.id!==location).map(l=>({id:l.id,name:l.name,type:l.type,qty:stock(l.id,r.vid)})).filter(o=>o.qty>0);
      return{...r,need:Math.max(0,r.min_qty+1-r.bal),others}}).sort((a,b)=>a.bal-b.bal)};

  // Inventory: per variant and location: received total, operation count, current balance
  api.inventory=(location)=>q(`SELECT v.id vid,p.name,p.unit,v.barcode,
    COALESCE(SUM(CASE WHEN m.kind IN('receipt','opening','transfer_in') THEN m.qty END),0) received,
    COUNT(m.id) ops, COALESCE(SUM(m.qty),0) bal, v.min_qty
    FROM variants v JOIN products p ON p.id=v.product_id LEFT JOIN moves m ON m.variant_id=v.id AND m.location_id=? GROUP BY v.id ORDER BY p.name`,location);

  api.defectsBySupplier=()=>q(`SELECT COALESCE(s.name,'بدون مورد') supplier,COUNT(*) moves,SUM(m.qty) qty,SUM(m.qty*COALESCE(m.cost,0)) value FROM moves m LEFT JOIN suppliers s ON s.id=m.supplier_id WHERE m.kind='defect_in' GROUP BY m.supplier_id`);

  api.seedDemo=()=>tx(()=>{
    run("INSERT INTO settings(k,v) VALUES('shop','محل تجريبي') ON CONFLICT(k) DO NOTHING");
    for(const [id,n,t] of [['w0','مخزن رئيسي','warehouse'],['b1','فرع ١','branch'],['b2','فرع ٢','branch']])run('INSERT OR IGNORE INTO locations(id,name,type) VALUES(?,?,?)',id,n,t);
    run("UPDATE locations SET off_day=5 WHERE off_day IS NULL");
    for(const [id,n,r,l] of [['u1','صاحب المحل','owner',null],['u2','مدير ١','manager','b1'],['u3','موظف ١','cashier','b1']])run('INSERT OR IGNORE INTO users(id,username,name,role,pin_hash,location_id) VALUES(?,?,?,?,?,?)',id,['owner','manager','cashier'][+id[1]-1],n,r,hash('1234'),l);
    run("INSERT OR IGNORE INTO suppliers(id,name,kind) VALUES('s1','مورد ١','factory'),('s2','مورد ٢','office')");
    {const EM=[['e1','موظف ١','101','b1','بائعة',3500,'10:00','18:00'],['e2','موظف ٢','102','b1','كاشير',3200,'14:00','22:00'],['e3','موظف ٣','201','b2','بائعة',3300,'10:00','18:00'],['e4','موظف ٤','103','b1','مديرة فرع',5000,'13:00','21:00']];
     for(const [id,n,cd,l,j,s,ss,se] of EM)run('INSERT OR IGNORE INTO employees(id,name,code,location_id,job,salary,hire_date,active,shift_start,shift_end,base) VALUES(?,?,?,?,?,?,?,1,?,?,?)',id,n,cd,l,j,s,'2026-01-01',ss,se,s);
     run("UPDATE users SET employee_id='e4' WHERE id='u2' AND employee_id IS NULL");
     run("UPDATE users SET employee_id='e2' WHERE id='u3' AND employee_id IS NULL");
     const addm=(t,k)=>{const p=String(t).split(':');const x=(+p[0])*60+(+p[1])+k;return String(Math.floor(x/60)%24).padStart(2,'0')+':'+String(x%60).padStart(2,'0')};
     const td=new Date();const tds=td.getFullYear()+'-'+String(td.getMonth()+1).padStart(2,'0')+'-'+String(td.getDate()).padStart(2,'0');for(let d=1;d<=td.getDate();d++){const dt=new Date(td.getFullYear(),td.getMonth(),d);if(dt.getDay()===5)continue;const ds=td.getFullYear()+'-'+String(dt.getMonth()+1).padStart(2,'0')+'-'+String(d).padStart(2,'0');
       EM.forEach(([id,,,,,,ss,se],i)=>{if(i===3)return;if(id==='e1'&&d===2)return;if((d*7+i*3)%11===0)return;const mi=(d*5+i*7)%40;const late=mi>30?mi-30:0;const extra=mi%20-5;
         if(ds===tds){if(id==='e2')return;run('INSERT OR IGNORE INTO attendance(emp_id,date,in_time,out_time,punches) VALUES(?,?,?,NULL,1)',id,ds,addm(ss,late));return}
         run('INSERT OR IGNORE INTO attendance(emp_id,date,in_time,out_time,punches) VALUES(?,?,?,?,2)',id,ds,addm(ss,late),addm(se,extra))})}
     {const mo=td.getFullYear()+'-'+String(td.getMonth()+1).padStart(2,'0'),day=k=>mo+'-'+String(Math.max(1,td.getDate()-k)).padStart(2,'0');
      run("INSERT OR IGNORE INTO pay_items(id,emp_id,month,kind,amount,note,ts,user_id,date) VALUES('pb1','e1',?,'bonus',150,'مكافأة بيع فوق التارجت',?,'u2',?)",mo,now(),day(6));
      run("INSERT OR IGNORE INTO pay_items(id,emp_id,month,kind,amount,note,ts,user_id,date) VALUES('pb2','e1',?,'bonus',50,'تغطية شيفت زميلة',?,'u2',?)",mo,now(),day(3));
      run("INSERT OR IGNORE INTO pay_items(id,emp_id,month,kind,amount,note,ts,user_id,date) VALUES('pb3','e2',?,'bonus',100,'مكافأة انتظام',?,'u2',?)",mo,now(),day(4));
      run("INSERT OR IGNORE INTO pay_items(id,emp_id,month,kind,amount,note,ts,user_id,date) VALUES('pb4','e1',?,'penalty',40,'تأخير متكرر',?,'u2',?)",mo,now(),day(1));
      run("INSERT OR IGNORE INTO settings(k,v) VALUES('late_rate','2'),('absent_rate','100')")}}
    const d0=Date.now();const T=(n)=>new Date(d0-n*864e5).toISOString();
    run("INSERT INTO supplier_txn(id,ts,supplier_id,kind,amount,ref,note,method) VALUES('d1',?,'s1','invoice',18500,'فاتورة 1021','','') ,('d2',?,'s1','payment',10000,'دفعة','','cash'),('d3',?,'s2','invoice',7200,'فاتورة 88','',''),('d4',?,'s2','payment',2000,'دفعة','','wallet'),('d5',?,'s1','credit',900,'مرتجع','ديفو','')",T(20),T(12),T(9),T(5),T(3));
    run("INSERT OR IGNORE INTO customers(id,name,phone) VALUES('c1','عميل ١','01000000001'),('c2','عميل ٢','01000000002'),('c3','عميل ٣','01000000003')");
    run("INSERT OR IGNORE INTO accounts(id,name,kind,opening,location_id,active,ts) VALUES('ac1','خزنة فرع ١','cash',5000,'b1',1,?),('ac2','خزنة فرع ٢','cash',3000,'b2',1,?),('ac3','بنك ١','bank',20000,NULL,1,?)",now());
    {const x1=uid(),x2=uid();
     run("INSERT OR IGNORE INTO expenses(id,ts,location_id,category,amount,note,user_id,acc_id) VALUES(?,'2026-12-01T09:00:00.000Z','b1','إيجار',2500,'إيجار ديسمبر','u1','ac1')",x1);
     run("INSERT INTO acc_moves(id,ts,acc_id,kind,amount,ref_kind,ref_id,note,user_id) VALUES(?,'2026-12-01T09:00:00.000Z','ac1','out',2500,'expense',?,'إيجار - إيجار ديسمبر','u1')",uid(),x1);
     run("INSERT OR IGNORE INTO expenses(id,ts,location_id,category,amount,note,user_id,acc_id) VALUES(?,'2026-12-03T11:20:00.000Z','b1','كهرباء ومياه',380,'فاتورة الكهرباء','u1','ac1')",x2);
     run("INSERT INTO acc_moves(id,ts,acc_id,kind,amount,ref_kind,ref_id,note,user_id) VALUES(?,'2026-12-03T11:20:00.000Z','ac1','out',380,'expense',?,'كهرباء ومياه - فاتورة الكهرباء','u1')",uid(),x2);}
    run("INSERT INTO cust_txn(id,ts,customer_id,kind,amount,ref,note,method) VALUES('cd1',?,'c1','sale',1180,'','فاتورة رقم 1',''),('cd2',?,'c1','payment',500,'','دفعة','cash'),('cd3',?,'c2','sale',790,'','فاتورة رقم 2',''),('cd4',?,'c2','payment',790,'','تسوية','wallet')",T(8),T(5),T(3),T(1));
    {const tdm=new Date(),fd=tdm.getFullYear()+'-'+String(tdm.getMonth()+1).padStart(2,'0')+'-01',td2=new Date(tdm.getFullYear(),tdm.getMonth()+1,0),tds=td2.getFullYear()+'-'+String(td2.getMonth()+1).padStart(2,'0')+'-'+String(td2.getDate()).padStart(2,'0');
     run("INSERT INTO promos(id,name,pct,from_d,to_d,category,active,note) VALUES('pr1','تخفيض الشهر',15,?,?,'بلوزات',1,'')",fd,tds);
     run("INSERT INTO comm(user_id,pct) VALUES('u3',5) ON CONFLICT(user_id) DO UPDATE SET pct=excluded.pct")}
    const demo=[['بلوزة قطن','بلوزات',90,150,'s1','قطعة','BLZ/11/101'],['فستان سهرة','فساتين',400,790,'s2','قطعة','FSD/22/202'],['بنطلون جينز','بناطيل',200,390,'s1','قطعة','JNZ/33/303']];
    let bc=100000;for(const [n,c,cost,price,sup,unit,code] of demo){const pid=uid();run('INSERT INTO products(id,name,code,category,cost,price,supplier_id,unit) VALUES(?,?,?,?,?,?,?,?)',pid,n,code,c,cost,price,sup,unit);
      const vid=uid();run("INSERT INTO variants(id,product_id,size,color,barcode,min_qty) VALUES(?,?,'','',?,2)",vid,pid,String(++bc));
      move({loc:'w0',v:vid,qty:20,kind:'opening',supplier:sup,cost});move({loc:'b1',v:vid,qty:5,kind:'opening',cost});move({loc:'b2',v:vid,qty:3,kind:'opening',cost})}});
  api.archiveItem=(u,{id,archived,confirm})=>tx(()=>{if(u.role==='cashier')err('الصلاحية مش كفاية');
    const p=one('SELECT id,name FROM products WHERE id=?',id);if(!p)err('الصنف مش موجود');
    const on=archived?1:0;
    if(!on&&u.role!=='owner')err('إرجاع الصنف المؤرشف لصاحب المحل بس',null);
    if(on){const mv=(one('SELECT COUNT(*) n FROM moves m JOIN variants v ON v.id=m.variant_id WHERE v.product_id=?',id)||{}).n||0;
      const bal=(one('SELECT COALESCE(SUM(m.qty),0) s FROM moves m JOIN variants v ON v.id=m.variant_id WHERE v.product_id=?',id)||{}).s||0;
      if((mv||bal)&&!confirm)return{needConfirm:1,moves:mv,stock:bal,name:p.name}}
    run('UPDATE products SET archived=? WHERE id=?',on,id);log(u,on?'أرشفة صنف':'إرجاع صنف',p.name);return{ok:1,archived:on}});
  api.archivedItems=(u)=>{need(u,'manager');return q('SELECT id,name,code,price,unit FROM products WHERE archived=1 ORDER BY name')};
  api.saveItem=(u,{id,name,code,unit,category,price,cost,supplier_id,barcode,min_qty})=>tx(()=>{need(u,'manager');name=String(name||'').trim();code=String(code||'').trim();if(!name)err('اكتب اسم الصنف');price=+price;if(!(price>=0))err('السعر غلط');
    const sup=supplier_id||null,un=String(unit||'').trim();let pid=id;
    if(pid){if(!one('SELECT 1 x FROM products WHERE id=?',pid))err('الصنف غير موجود');run('UPDATE products SET name=?,code=?,category=?,price=?,cost=?,supplier_id=?,unit=? WHERE id=?',name,code,category||'',price,+cost||0,sup,un,pid)}
    else{pid=uid();run('INSERT INTO products(id,name,code,category,price,cost,supplier_id,unit) VALUES(?,?,?,?,?,?,?,?)',pid,name,code,category||'',price,+cost||0,sup,un)}
    const maxBc=()=>one("SELECT COALESCE(MAX(CAST(barcode AS INTEGER)),100000) m FROM variants WHERE barcode GLOB '[0-9]*'").m;
    let bc=String(barcode||'').trim();const mq=Number.isFinite(+min_qty)&&min_qty!==''&&min_qty!=null?+min_qty:2;
    const ex=one('SELECT * FROM variants WHERE product_id=? ORDER BY id LIMIT 1',pid);
    if(ex){if(!bc)bc=ex.barcode;if(one('SELECT 1 x FROM variants WHERE barcode=? AND id<>?',bc,ex.id))err('الباركود '+bc+' مستخدم قبل كده');run("UPDATE variants SET size='',color='',barcode=?,min_qty=? WHERE id=?",bc,mq,ex.id)}
    else{if(!bc)bc=String(maxBc()+1);if(one('SELECT 1 x FROM variants WHERE barcode=?',bc))err('الباركود '+bc+' مستخدم قبل كده');run("INSERT INTO variants(id,product_id,size,color,barcode,min_qty) VALUES(?,?,'','',?,?)",uid(),pid,bc,mq)}
    log(u,'saveItem',pid+' '+name);return {id:pid}});
  api.priceEdits=(u)=>{need(u,'manager');return q("SELECT a.ts,a.detail,COALESCE(us.name,'—') usr FROM audit a LEFT JOIN users us ON us.id=a.user_id WHERE a.action='تعديل سعر' ORDER BY a.ts DESC LIMIT 50")};
  api.nextInvNo=()=>((one("SELECT n FROM seq WHERE k='inv'")||{}).n||0)+1;
  api.stocktake=(u,{location,counts,zeroOthers,preview})=>tx(()=>{need(u,'manager');loc(location);const seen={};for(const c of counts||[])seen[c.variantId]=(seen[c.variantId]||0)+(+c.counted||0);
    const ids=zeroOthers?q('SELECT id FROM variants').map(r=>r.id):Object.keys(seen);const diffs=[];
    for(const id of ids){const v=variant(id);const cur=stock(location,id),cn=seen[id]||0;if(cn!==cur)diffs.push({variantId:id,system:cur,counted:cn,diff:cn-cur})}
    if(!preview){for(const d of diffs)move({loc:location,v:d.variantId,qty:d.diff,kind:'count_adj',user:u.id,reason:'جرد'});log(u,'جرد',diffs.length+' فرق')}
    return{diffs,applied:preview?0:diffs.length}});
  api.supplierReturnBatch=(u,{location,supplier,items,reason})=>tx(()=>{need(u,'manager');if(reason!=='ديفو'&&reason!=='صنف راكد')err('اختار سبب المرتجع');if(!supplier)err('اختار المورد');if(!items||!items.length)err('مفيش أصناف');
    for(const i of items)api.supplierReturn(u,{location,variantId:i.variantId,qty:i.qty,supplier,reason});return{ok:items.length}});
  api.importItems=(u,{location,rows})=>tx(()=>{need(u,'manager');if(location)loc(location);if(!rows||!rows.length)err('الملف فاضي');if(rows.length>5000)err('الملف كبير، قسمه');let np=0,nv=0,uv=0,nq=0;
    const maxBc=()=>one("SELECT COALESCE(MAX(CAST(barcode AS INTEGER)),100000) m FROM variants WHERE barcode GLOB '[0-9]*'").m;
    for(const [i,r] of rows.entries()){const name=String(r.name||'').trim();if(!name)err('سطر '+(i+2)+': الاسم فاضي');const price=+r.price;if(!(price>=0))err('سطر '+(i+2)+': السعر غلط');
      const code=String(r.code||'').trim(),unit=String(r.unit||'').trim();
      let p=code?one('SELECT * FROM products WHERE code=?',code):null;if(!p)p=one('SELECT * FROM products WHERE name=?',name);
      let sup=null;if(r.supplier){const s=one('SELECT id FROM suppliers WHERE name=?',String(r.supplier).trim());sup=s?s.id:null}
      if(!p){const pid=uid();run('INSERT INTO products(id,name,code,category,price,cost,supplier_id,unit) VALUES(?,?,?,?,?,?,?,?)',pid,name,code,r.category||'',price,+r.cost||0,sup,unit);p={id:pid};np++}
      else run("UPDATE products SET price=?,code=COALESCE(NULLIF(?,''),code),category=COALESCE(NULLIF(?,''),category),cost=CASE WHEN ?>0 THEN ? ELSE cost END,supplier_id=COALESCE(?,supplier_id),unit=COALESCE(NULLIF(?,''),unit) WHERE id=?",price,code,r.category||'',+r.cost||0,+r.cost||0,sup,unit,p.id);
      const mq=Number.isFinite(+r.min_qty)&&r.min_qty!==''&&r.min_qty!=null?+r.min_qty:2;let bc=String(r.barcode||'').trim();
      let v=bc?one('SELECT * FROM variants WHERE barcode=?',bc):one('SELECT * FROM variants WHERE product_id=?',p.id);let vid;
      if(v){if(v.product_id!==p.id)err('سطر '+(i+2)+': الباركود '+bc+' تابع لصنف تاني');run("UPDATE variants SET size='',color='',min_qty=? WHERE id=?",mq,v.id);vid=v.id;uv++}
      else{vid=uid();if(!bc)bc=String(maxBc()+1);run("INSERT INTO variants(id,product_id,size,color,barcode,min_qty) VALUES(?,?,'','',?,?)",vid,p.id,bc,mq);nv++}
      const qn=Math.floor(+r.qty);if(location&&qn>0){move({loc:location,v:vid,qty:qn,kind:'opening',user:u.id,reason:'رصيد افتتاحي (استيراد)'});nq+=qn}}
    log(u,'استيراد أصناف',rows.length+' سطر');return{rows:rows.length,newProducts:np,newVariants:nv,updated:uv,qty:nq}});
  // ---- stage 2: supplier accounts, expenses, profit ----
  api.supplierBalances=(u)=>{need(u,'owner');return q(`SELECT s.id,s.name,s.kind,
    COALESCE(SUM(CASE WHEN t.kind='invoice' THEN t.amount END),0) invoices,COALESCE(SUM(CASE WHEN t.kind='payment' THEN t.amount END),0) payments,COALESCE(SUM(CASE WHEN t.kind='credit' THEN t.amount END),0) credits
    FROM suppliers s LEFT JOIN supplier_txn t ON t.supplier_id=s.id GROUP BY s.id ORDER BY s.name`).map(r=>({...r,balance:r.invoices-r.payments-r.credits}))};
  api.supplierLedger=(u,{supplier,page,per})=>{need(u,'owner');const {P,N,off}=pg(page,per,50);
    const cnt=one('SELECT COUNT(*) n FROM supplier_txn WHERE supplier_id=?',supplier).n||0;
    const rows=q('SELECT t.id,t.ts,t.kind,t.amount,t.ref,t.note,t.method FROM supplier_txn t WHERE supplier_id=? ORDER BY ts DESC LIMIT ? OFFSET ?',supplier,P,off);
    return{rows,count:cnt,page:N,per:P}};
  const money=(a)=>{const n=+a;if(!(n>0))err('المبلغ غلط');return Math.round(n*100)/100};
  api.supplierPay=(u,{supplier,amount,method,note,acc})=>tx(()=>{need(u,'owner');if(!one('SELECT 1 x FROM suppliers WHERE id=?',supplier))err('المورد غير موجود');const a=money(amount);
    const A=acc?one('SELECT * FROM accounts WHERE id=? AND active=1',acc):cashAccFor(u.location_id);
    const id=uid(),ts=now();
    run('INSERT INTO supplier_txn(id,ts,supplier_id,kind,amount,ref,note,method,user_id,acc_id) VALUES(?,?,?,?,?,?,?,?,?,?)',id,ts,supplier,'payment',a,'دفعة',note||'',method||'cash',u.id,A?A.id:null);
    if(A)accPost({acc:A.id,kind:'out',amount:a,ref_kind:'supplier_pay',ref_id:id,note:'دفعة مورد'+(note?' - '+note:''),user:u.id,ts});
    enq('supplier_pay',id,u.location_id||syncBranch(),{id,ts,supplier,amount:a,method:method||'cash',note:note||'',acc:A?A.id:null,user:u.id},u.id,ts);
    log(u,'دفعة مورد',supplier+' '+a+(A?' من '+A.name:''));return{ok:1,acc:A?A.name:''}});
  api.supplierInvoice=(u,{supplier,amount,ref,note})=>tx(()=>{need(u,'owner');if(!one('SELECT 1 x FROM suppliers WHERE id=?',supplier))err('المورد غير موجود');const a=money(amount);
    run('INSERT INTO supplier_txn(id,ts,supplier_id,kind,amount,ref,note,user_id) VALUES(?,?,?,?,?,?,?,?)',uid(),now(),supplier,'invoice',a,ref||'فاتورة','' +(note||''),u.id);log(u,'فاتورة مورد',supplier+' '+a);return{ok:1}});
  api.supplierInvoiceLines=(u,{supplier,ref,note,location,lines})=>tx(()=>{need(u,'owner');
    if(!one('SELECT 1 x FROM suppliers WHERE id=?',supplier))err('المورد غير موجود');
    const ls=(lines||[]).map(l=>({variant_id:l.variantId||null,name:String(l.name||'').trim(),qty:+l.qty||0,cost:l.cost===''||l.cost==null?null:+l.cost}));
    if(!ls.length)err('ضيف سطر واحد على الأقل');let tot=0;
    for(const l of ls){if(!(l.qty>0))err('الكمية لازم أكبر من صفر');if(l.cost==null||!(l.cost>=0))err('اكتب سعر الشراء');if(!l.variant_id&&!l.name)err('اختار الصنف أو اكتب اسمه');tot+=l.qty*l.cost}
    tot=Math.round(tot*100)/100;const id=uid();
    run('INSERT INTO supplier_txn(id,ts,supplier_id,kind,amount,ref,note,user_id,location_id) VALUES(?,?,?,?,?,?,?,?,?)',id,now(),supplier,'invoice',tot,String(ref||'').trim()||'فاتورة يدوية',String(note||'').trim(),u.id,location||u.location_id||null);
    for(const l of ls)run('INSERT INTO supplier_inv_lines(txn_id,variant_id,name,qty,cost) VALUES(?,?,?,?,?)',id,l.variant_id,l.name,l.qty,l.cost);
    log(u,'فاتورة شراء يدوية',supplier+' '+tot+' ('+ls.length+' سطر)');return{id,total:tot,lines:ls.length}});
  api.dupInvoice=(u,{supplier,amount,days})=>{need(u,'manager');const a=+amount||0;if(!supplier||!(a>0))return null;
    const since=new Date(Date.now()-(+days||7)*864e5).toISOString();
    return one("SELECT id,ts,ref,amount FROM supplier_txn WHERE supplier_id=? AND kind='invoice' AND ts>=? AND ABS(amount-?)<0.01 ORDER BY ts DESC LIMIT 1",supplier,since,a)||null};
  api.invoiceLog=(u,{from,to,loc,user,pay,kind,qtext,limit,tFrom,tTo,tz,totMin,totMax,page,per})=>{
    if(!u||!u.id)err('محتاج تسجيل الدخول');
    if(u.role==='cashier'){loc=u.location_id||'-';user=''}
    let w="1=1";const a=[];
    if(from){w+=' AND s.ts>=?';a.push(String(from))}
    if(to){w+=' AND s.ts<=?';a.push(String(to))}
    if(loc){w+=' AND s.location_id=?';a.push(loc)}
    if(user){w+=' AND s.user_id=?';a.push(user)}
    if(pay){w+=' AND s.pay=?';a.push(pay)}
    if(kind==='ret')w+=' AND s.total<0';else if(kind==='sale')w+=' AND s.total>=0';
    if(qtext){w+=' AND CAST(s.no AS TEXT) LIKE ?';a.push('%'+String(qtext).trim()+'%')}
    const num=v=>{if(v==null||v==='')return null;const n=+v;return isFinite(n)?n:null};
    const t1=num(tFrom),t2=num(tTo);
    if(t1!=null||t2!=null){
      const off=Math.round(num(tz)||0),mod=(off>=0?'+':'')+off+' minutes';
      const m="(CAST(strftime('%H',s.ts,?) AS INTEGER)*60+CAST(strftime('%M',s.ts,?) AS INTEGER))";
      const lo=Math.max(0,Math.min(1439,t1==null?0:Math.round(t1)));
      const hi=Math.max(0,Math.min(1439,t2==null?1439:Math.round(t2)));
      if(lo<=hi){w+=' AND '+m+' BETWEEN ? AND ?';a.push(mod,mod,lo,hi)}
      else{w+=' AND ('+m+'>=? OR '+m+'<=?)';a.push(mod,mod,lo,mod,mod,hi)}
    }
    const mn=num(totMin),mx=num(totMax);
    if(mn!=null){w+=' AND s.total>=?';a.push(mn)}
    if(mx!=null){w+=' AND s.total<=?';a.push(mx)}
    const P=Math.min(5000,Math.max(1,Math.round(num(per)||num(limit)||50)));
    const PG=Math.max(1,Math.round(num(page)||1));
    const agg=one('SELECT COUNT(*) n,COALESCE(SUM(s.total),0) t FROM sales s WHERE '+w,...a)||{n:0,t:0};
    const rows=q(`SELECT s.id,s.no,s.ts,s.total,s.discount,s.paid,s.pay,s.offline,s.location_id loc,s.user_id uid,us.name user,COALESCE(NULLIF(s.seller,''),us.name) seller,
      (SELECT COUNT(*) FROM sale_lines l WHERE l.sale_id=s.id) items,
      (SELECT COALESCE(SUM(l.qty),0) FROM sale_lines l WHERE l.sale_id=s.id) qty
      FROM sales s LEFT JOIN users us ON us.id=s.user_id WHERE ${w} ORDER BY s.ts DESC, s.no DESC LIMIT ? OFFSET ?`,...a,P,(PG-1)*P);
    const names={};for(const r of q('SELECT id,name FROM locations'))names[r.id]=r.name;
    return{rows:rows.map(r=>({...r,locName:names[r.loc]||r.loc,status:r.total<0?'return':(r.offline?'offline':'normal')})),total:agg.n,sum:Math.round((+agg.t||0)*100)/100,page:PG,per:P}};
  api.invoiceDetail=(u,{id})=>{
    if(!u||!u.id)err('محتاج تسجيل الدخول');
    const s=one('SELECT s.*,us.name user FROM sales s LEFT JOIN users us ON us.id=s.user_id WHERE s.id=?',id);if(!s)err('الفاتورة مش موجودة');
    if(u.role==='cashier'&&s.location_id!==(u.location_id||''))err('الفاتورة دي مش في فرعك');
    const loc=one('SELECT name FROM locations WHERE id=?',s.location_id);
    const lines=q(`SELECT l.variant_id vid,l.qty,l.price,l.cost,l.defect,p.name,p.code,p.unit,v.barcode FROM sale_lines l
      LEFT JOIN variants v ON v.id=l.variant_id LEFT JOIN products p ON p.id=v.product_id WHERE l.sale_id=?`,id);
    return{no:s.no,ts:s.ts,total:s.total,discount:s.discount,paid:s.paid,pay:s.pay,offline:s.offline,user:s.user,seller:s.seller||s.user,loc:loc?loc.name:s.location_id,locId:s.location_id,lines}};
  api.prevInvoice=(u,{before,loc})=>{
    if(!u||!u.id)err('محتاج تسجيل الدخول');
    const lid=u.role==='cashier'?(u.location_id||'-'):(loc||u.location_id||null);
    const a=[];let w='1=1';
    if(lid){w+=' AND s.location_id=?';a.push(lid)}
    if(before){w+=' AND s.ts<?';a.push(String(before))}
    const r=one('SELECT s.id FROM sales s WHERE '+w+' ORDER BY s.ts DESC, s.no DESC LIMIT 1',...a);
    if(!r)err('مفيش فاتورة قبل كده');
    return api.invoiceDetail(u,{id:r.id})};
  api.invoiceLines=(u,{id})=>{need(u,'owner');const t=one("SELECT id,ts,ref,note,amount,supplier_id FROM supplier_txn WHERE id=? AND kind='invoice'",id);if(!t)return{lines:[],total:0};
    return{id:t.id,ts:t.ts,ref:t.ref,note:t.note,total:t.amount,lines:q('SELECT variant_id vid,name,qty,cost FROM supplier_inv_lines WHERE txn_id=? ORDER BY id',id)}};
  api.addSupplier=(u,{name,kind,phone})=>tx(()=>{need(u,'owner');name=String(name||'').trim();if(!name)err('اكتب اسم المورد');if(one('SELECT 1 x FROM suppliers WHERE name=?',name))err('المورد موجود');const id=uid();run('INSERT INTO suppliers(id,name,kind,phone) VALUES(?,?,?,?)',id,name,kind||'factory',phone||'');return{id}});
  api.addExpense=(u,{location,category,amount,note,acc})=>tx(()=>{need(u,'manager');location=location||u.location_id;loc(location);const a=money(amount);if(!category)err('اختار نوع المصروف');
    const A=acc?one('SELECT * FROM accounts WHERE id=? AND active=1',acc):cashAccFor(location);
    if(!A)err('مفيش خزنة مسجلة — اعمل خزنة من شاشة الخزائن الأول');
    if(u.role!=='owner'&&A.location_id&&u.location_id&&A.location_id!==u.location_id)err('الخزنة دي مش فرعك');
    const id=uid(),ts=now();
    run('INSERT INTO expenses(id,ts,location_id,category,amount,note,user_id,acc_id) VALUES(?,?,?,?,?,?,?,?)',id,ts,location,category,a,note||'',u.id,A.id);
    accPost({acc:A.id,kind:'out',amount:a,ref_kind:'expense',ref_id:id,note:category+(note?' - '+note:''),user:u.id,ts});
    enq('expense',id,location,{id,ts,loc:location,user:u.id,category,amount:a,note:note||'',acc:A.id,acc_name:A.name},u.id,ts);
    log(u,'مصروف',category+' '+a+' من '+A.name);return{ok:1,acc:A.name}});
  api.delExpense=(u,{id})=>tx(()=>{need(u,'owner');const e=one('SELECT * FROM expenses WHERE id=?',id);if(!e)err('المصروف مش موجود');run('DELETE FROM expenses WHERE id=?',id);log(u,'مسح مصروف',e.category+' '+e.amount);return{ok:1}});
  api.expenses=(u,{from,to,location,page,per})=>{need(u,'manager');const a=[from||'0',to||'9'];let w='ts>=? AND ts<?';if(location){w+=' AND location_id=?';a.push(location)}if(u.role!=='owner'&&u.location_id){w+=' AND location_id=?';a.push(u.location_id)}
    const W=w.replace(/ts/g,'e.ts').replace(/location_id/g,'e.location_id');
    const {P,N,off}=pg(page,per,50);
    const agg=one('SELECT COUNT(*) n,COALESCE(SUM(e.amount),0) t FROM expenses e WHERE '+W,...a)||{n:0,t:0};
    const rows=q('SELECT e.id,e.ts,e.location_id,e.category,e.amount,e.note,e.acc_id,ac.name acc FROM expenses e LEFT JOIN accounts ac ON ac.id=e.acc_id WHERE '+W+' ORDER BY e.ts DESC LIMIT ? OFFSET ?',...a,P,off);
    return{rows,total:rnd2(agg.t||0),count:agg.n||0,page:N,per:P}};
  api.purchases=(u,{from,to,location,page,per})=>{need(u,'owner');const a=[from||'0',to||'9'];let w="t.kind='invoice' AND t.ts>=? AND t.ts<?";if(location){w+=' AND t.location_id=?';a.push(location)}
    const {P,N,off}=pg(page,per,50);
    const agg=one('SELECT COUNT(*) n,COALESCE(SUM(t.amount),0) s FROM supplier_txn t WHERE '+w,...a)||{n:0,s:0};
    const rows=q('SELECT t.id,t.ts,t.supplier_id,s.name supplier,s.kind skind,t.ref,t.note,t.amount FROM supplier_txn t LEFT JOIN suppliers s ON s.id=t.supplier_id WHERE '+w+' ORDER BY t.ts DESC LIMIT ? OFFSET ?',...a,P,off);
    return{rows,total:rnd2(agg.s||0),count:agg.n||0,page:N,per:P}};  api.purchaseLines=(u,{no})=>{need(u,'owner');const r=one('SELECT id,no,ts,location_id,supplier_id,note FROM receipts WHERE no=?',+no);if(!r)return{lines:[],total:0};
    const lines=q("SELECT variant_id vid,SUM(qty) qty,cost FROM moves WHERE doc_type='receipt' AND doc_id=? AND kind IN('receipt','defect_in') GROUP BY variant_id,cost ORDER BY MIN(id)",r.id);
    return{no:r.no,ts:r.ts,lines,total:lines.reduce((a,l)=>a+l.qty*(l.cost||0),0)}};
  api.profit=(u,{from,to,location})=>{need(u,'owner');const a=[from||'0',to||'9'];let lw='';if(location){lw=' AND location_id=?';a.push(location)}
    const s=one('SELECT COALESCE(SUM(total),0) revenue,COUNT(*) n FROM sales WHERE ts>=? AND ts<?'+lw,...a);
    const cg=one('SELECT COALESCE(SUM(l.qty*l.cost),0) cogs FROM sale_lines l JOIN sales s ON s.id=l.sale_id WHERE s.ts>=? AND s.ts<?'+lw.replace('location_id','s.location_id'),...a);
    const ex=one('SELECT COALESCE(SUM(amount),0) expenses FROM expenses WHERE ts>=? AND ts<?'+lw,...a);
    const pay=one("SELECT COALESCE(SUM(amount),0) supplier_paid FROM supplier_txn WHERE kind='payment' AND ts>=? AND ts<?",from||'0',to||'9');
    const bycat=q('SELECT category,SUM(amount) amount FROM expenses WHERE ts>=? AND ts<?'+lw+' GROUP BY category ORDER BY 2 DESC',...a);
    const pur=one("SELECT COALESCE(SUM(amount),0) p FROM supplier_txn WHERE kind='invoice' AND ts>=? AND ts<?"+lw,...a).p;return{revenue:s.revenue,invoices:s.n,cogs:cg.cogs,purchases:pur,gross:s.revenue-cg.cogs,expenses:ex.expenses,net:s.revenue-cg.cogs-ex.expenses,supplier_paid:pay.supplier_paid,bycat}};
  // ---- users management (owner) ----
  api.listUsers=(u)=>{need(u,'owner');return q('SELECT id,username,name,role,location_id,active FROM users ORDER BY role,name')};
  api.saveUser=(u,{id,username,name,role,location_id,pin,active})=>tx(()=>{need(u,'owner');name=String(name||'').trim();username=String(username||'').trim().toLowerCase();
    if(!name||!username)err('اكتب الاسم واسم الدخول');if(!['owner','manager','cashier'].includes(role))err('الدور غلط');if(role!=='owner'&&!location_id)err('اختار الفرع');if(pin!=null&&pin!==''&&!/^\d{4,8}$/.test(String(pin)))err('الرقم السري 4 لـ 8 أرقام');
    const loc_=role==='owner'?null:location_id;
    if(id){const o=one('SELECT * FROM users WHERE id=?',id);if(!o)err('المستخدم غير موجود');if(one('SELECT 1 x FROM users WHERE username=? AND id<>?',username,id))err('اسم الدخول مستخدم');
      if(o.role==='owner'&&(role!=='owner'||active===0)&&one("SELECT COUNT(*) n FROM users WHERE role='owner' AND active=1 AND id<>?",id).n===0)err('لازم يفضل صاحب نشط واحد على الأقل');
      run('UPDATE users SET username=?,name=?,role=?,location_id=?,active=? WHERE id=?',username,name,role,loc_,active===0?0:1,id);if(pin)run('UPDATE users SET pin_hash=? WHERE id=?',hash(String(pin)),id);if(active===0)run('DELETE FROM sessions WHERE user_id=?',id)}
    else{if(!pin)err('اكتب الرقم السري');if(one('SELECT 1 x FROM users WHERE username=?',username))err('اسم الدخول مستخدم');run('INSERT INTO users(id,username,name,role,pin_hash,location_id,active) VALUES(?,?,?,?,?,?,1)',uid(),username,name,role,hash(String(pin)),loc_)}
    log(u,'مستخدم',username+' '+role);return{ok:1}});
  // ---- stage 3: staff / attendance / payroll (owner) ----
  api.listEmployees=(u)=>{need(u,'owner');return q('SELECT id,name,code,location_id,job,salary,hire_date,active,shift_start,shift_end,base FROM employees ORDER BY active DESC,name')};
  api.attEmps=(u)=>{need(u,'manager');let w='1=1',a=[];if(u.role==='manager'&&u.location_id){w='location_id=?';a.push(u.location_id)}
    return q('SELECT id,name,job,location_id,shift_start,shift_end,active FROM employees WHERE active=1 AND '+w+' ORDER BY name',...a)};
  api.saveEmployee=(u,{id,name,code,location_id,job,salary,hire_date,active,shift_start,shift_end,base})=>tx(()=>{need(u,'owner');name=String(name||'').trim();code=String(code||'').trim();if(!name)err('اكتب اسم الموظف');if(!code)err('اكتب رقم البصمة');
    const ss=hhmm(shift_start)||'10:00',se=hhmm(shift_end)||'18:00';if(mins(se)<=mins(ss))err('وقت الانصراف لازم يكون بعد الحضور');
    const raw=(base!==undefined&&base!==null&&base!=='')?base:((salary!==undefined&&salary!==null&&salary!=='')?salary:'');
    const bs=(raw===''||raw==null||isNaN(+raw)||+raw<0)?null:rnd2(+raw);const sal=bs==null?0:bs;
    if(location_id)loc(location_id);
    if(id){if(!one('SELECT 1 x FROM employees WHERE id=?',id))err('الموظف غير موجود');if(one('SELECT 1 x FROM employees WHERE code=? AND id<>?',code,id))err('رقم البصمة مستخدم');run('UPDATE employees SET name=?,code=?,location_id=?,job=?,salary=?,hire_date=?,active=?,shift_start=?,shift_end=?,base=? WHERE id=?',name,code,location_id||null,job||'',sal,hire_date||null,active===0?0:1,ss,se,bs,id)}
    else{if(one('SELECT 1 x FROM employees WHERE code=?',code))err('رقم البصمة مستخدم');run('INSERT INTO employees(id,name,code,location_id,job,salary,hire_date,active,shift_start,shift_end,base) VALUES(?,?,?,?,?,?,?,1,?,?,?)',uid(),name,code,location_id||null,job||'',sal,hire_date||null,ss,se,bs)}
    log(u,'موظف',name);return{ok:1}});
  api.importPunches=(u,{rows})=>tx(()=>{need(u,'owner');if(!rows||!rows.length)err('الملف فاضي');if(rows.length>20000)err('الملف كبير، قسمه');const byCode={};for(const e of q('SELECT id,code FROM employees'))byCode[e.code]=e.id;
    const unknown={};let n=0;const agg={};
    for(const r of rows){const emp=byCode[String(r.code).trim()];if(!emp){unknown[r.code]=1;continue}if(!/^\d{4}-\d{2}-\d{2}$/.test(r.date)||!/^\d{2}:\d{2}/.test(r.time))continue;const k=emp+'|'+r.date,t=r.time.slice(0,5);const a=agg[k]=agg[k]||{emp,date:r.date,mn:t,mx:t,p:0};if(t<a.mn)a.mn=t;if(t>a.mx)a.mx=t;a.p++}
    for(const a of Object.values(agg)){const o=one('SELECT * FROM attendance WHERE emp_id=? AND date=?',a.emp,a.date);
      if(o){const mn=o.in_time<a.mn?o.in_time:a.mn,mx=o.out_time>a.mx?o.out_time:a.mx;run('UPDATE attendance SET in_time=?,out_time=?,punches=? WHERE emp_id=? AND date=?',mn,mx,a.p,a.emp,a.date)}
      else run('INSERT INTO attendance(emp_id,date,in_time,out_time,punches) VALUES(?,?,?,?,?)',a.emp,a.date,a.mn,a.mx,a.p);n++}
    log(u,'استيراد بصمة',n+' يوم');return{days:n,unknown:Object.keys(unknown)}});
  api.setAttendance=(u,{emp,date,in_time,out,leave,note})=>tx(()=>{need(u,'manager');const e=one('SELECT * FROM employees WHERE id=?',emp);canSeeEmp(u,e);if(!/^\d{4}-\d{2}-\d{2}$/.test(date||''))err('التاريخ غلط');
    const lv=leave?1:0,tin=lv?'':hhmm(in_time),tout=lv?'':hhmm(out);
    if(!lv&&!tin)err('اكتب وقت الحضور أو اختر إجازة');
    if(tin&&tout&&mins(tout)<=mins(tin))err('وقت الانصراف لازم يكون بعد الحضور');
    const o=one('SELECT * FROM attendance WHERE emp_id=? AND date=?',emp,date);
    const was=o?(o.leave?'إجازة':((o.in_time||'—')+' → '+(o.out_time||'—'))):'مفيش';
    const nw=lv?'إجازة':((tin||'—')+' → '+(tout||'—'));
    run('INSERT INTO attendance(emp_id,date,in_time,out_time,punches,leave,note) VALUES(?,?,?,?,?,?,?) ON CONFLICT(emp_id,date) DO UPDATE SET in_time=excluded.in_time,out_time=excluded.out_time,punches=excluded.punches,leave=excluded.leave,note=excluded.note',emp,date,tin,tout,tin?2:0,lv,String(note||'').trim());
    eLog(u,emp,date,'تصحيح حضور','كان '+was+' | بقى '+nw+(note?' | '+String(note).trim():''));
    log(u,'حضور يدوي',e.name+' '+date+(lv?' إجازة':' '+tin));return{ok:1}});
  api.punch=(u,{date,time,kind})=>tx(()=>{const e=empOfUser(u);if(!e)err('الحساب ده مش مربوط بموظف — كلّم المدير');if(!e.active)err('الموظف مش شغال');
    const d=todayOf(date),t=hhmm(time)||new Date().toTimeString().slice(0,5);
    if(!['in','out'].includes(kind))err('نوع البصمة غلط');
    const o=one('SELECT * FROM attendance WHERE emp_id=? AND date=?',e.id,d);
    const same=k=>o&&o[k]===t;
    if(kind==='in'){
      if(o&&o.in_time){if(same('in_time'))return{ok:1,dup:1,rec:{date:d,in_time:o.in_time,out_time:o.out_time||''},name:e.name};
        err(o.out_time?'انت قافل يومك خلاص ('+o.in_time+' → '+o.out_time+')':'انت مسجل حضور النهاردة '+o.in_time)}
      run('INSERT INTO attendance(emp_id,date,in_time,out_time,punches,leave) VALUES(?,?,?,?,1,0) ON CONFLICT(emp_id,date) DO UPDATE SET in_time=excluded.in_time,leave=0',e.id,d,t);
    }else{
      if(!o||!o.in_time)err('مسجلتش حضور النهاردة — بصم حضور الأول');
      if(o.out_time){if(same('out_time'))return{ok:1,dup:1,rec:{date:d,in_time:o.in_time,out_time:o.out_time},name:e.name};
        err('انت مسجل انصراف خلاص '+o.out_time)}
      run('UPDATE attendance SET out_time=?,punches=COALESCE(punches,1)+1 WHERE emp_id=? AND date=?',t,e.id,d)}
    const r=one('SELECT * FROM attendance WHERE emp_id=? AND date=?',e.id,d);
    log(u,'بصمة '+(kind==='in'?'حضور':'انصراف'),e.name+' '+d+' '+t);
    return{ok:1,rec:{date:r.date,in_time:r.in_time||'',out_time:r.out_time||''},name:e.name}});
  api.syncPunches=(u,{punches})=>{const out=[];for(const p of (punches||[]).slice(0,500)){try{const r=api.punch(u,{date:p.date,time:p.time,kind:p.kind});out.push({cuid:p.cuid,ok:1,dup:r.dup||0,rec:r.rec})}catch(e){out.push({cuid:p.cuid,ok:0,error:e.user?e.message:'خطأ'})}}return{results:out}};
  api.myPunch=(u,{today})=>{const e=empOfUser(u);if(!e)return{linked:0};const d=todayOf(today);
    const r=one('SELECT * FROM attendance WHERE emp_id=? AND date=?',e.id,d)||{};const sh=shiftOf(e);
    return{linked:1,emp:{id:e.id,name:e.name,job:e.job||''},date:d,shift:sh,in:r.in_time||'',out:r.out_time||'',leave:r.leave?1:0,note:r.note||''}};
  api.whoIn=(u,{today})=>{need(u,'manager');const d=todayOf(today);
    let w='active=1',a=[];if(u.role==='manager'&&u.location_id){w+=' AND location_id=?';a.push(u.location_id)}
    const emps=q('SELECT id,name,job,location_id,shift_start,shift_end FROM employees WHERE '+w+' ORDER BY name',...a);
    const ids=emps.map(x=>x.id);const at=ids.length?q('SELECT * FROM attendance WHERE date=? AND emp_id IN ('+ids.map(()=>'?').join(',')+')',d,...ids):[];
    const rows=emps.map(x=>{const r=at.find(y=>y.emp_id===x.id)||{};const sh=shiftOf(x);
      let state='none';if(r.leave)state='leave';else if(r.in_time&&!r.out_time)state='in';else if(r.out_time)state='out';
      const late=r.in_time?Math.max(0,mins(r.in_time)-mins(sh.s)):0;
      const worked=(r.in_time&&r.out_time)?Math.max(0,mins(r.out_time)-mins(r.in_time)):0;
      return{id:x.id,name:x.name,job:x.job||'',loc:x.location_id,state,in:r.in_time||'',out:r.out_time||'',shift:sh.s+'-'+sh.e2,late,worked}});
    return{date:d,rows,counts:{in:rows.filter(x=>x.state==='in').length,out:rows.filter(x=>x.state==='out').length,leave:rows.filter(x=>x.state==='leave').length,none:rows.filter(x=>x.state==='none').length}}};
  function monthCalc(e,month,today){
    const [Y,M]=month.split('-').map(Number),dim=new Date(Y,M,0).getDate();
    const td=todayOf(today);
    const locRow=e.location_id?one('SELECT off_day FROM locations WHERE id=?',e.location_id):null;
    const off=(locRow&&locRow.off_day!=null)?+locRow.off_day:+(one("SELECT v FROM settings WHERE k='off_day'")||{v:5}).v;
    const sh=shiftOf(e);
    const recs=q('SELECT * FROM attendance WHERE emp_id=? AND date LIKE ?',e.id,month+'-%');const map={};for(const r of recs)map[r.date]=r;
    const WD=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
    const rows=[];let tMin=0,tLate=0,tEarly=0,tLeave=0,tAbsent=0,tRest=0,days=0,wd=0;
    for(let d=1;d<=dim;d++){const dt=new Date(Y,M-1,d);const ds=month+'-'+String(d).padStart(2,'0');const r=map[ds];
      const row={date:ds,day:WD[dt.getDay()],in:'',out:'',hours:'',late:0,early:0,leave:0,note:'',absent:0,rest:0,status:''};
      if(r&&r.leave){row.leave=1;row.note=r.note||'';row.status='leave';tLeave++}
      else if(r&&r.in_time){row.in=r.in_time;row.out=r.out_time||'';row.note=r.note||'';row.status='in';days++;
        const w=r.out_time?Math.max(0,mins(r.out_time)-mins(r.in_time)):null;row.hours=w==null?'':w;if(w!=null)tMin+=w;
        row.late=Math.max(0,mins(r.in_time)-mins(sh.s));tLate+=row.late;
        row.early=r.out_time?Math.max(0,mins(sh.e2)-mins(r.out_time)):0;tEarly+=row.early}
      else if(dt.getDay()===off){row.rest=1;row.status='rest';tRest++}
      else if(ds<td){row.absent=1;row.status='absent';tAbsent++}
      else {row.status=ds===td?'pending':'future'}
      if(dt.getDay()!==off&&ds<=td&&(!e.hire_date||ds>=e.hire_date))wd++;
      rows.push(row)}
    return{off,sh,rows,totals:{days,minutes:tMin,hours:rnd2(tMin/60),late:tLate,early:tEarly,leave:tLeave,absent:tAbsent,rest:tRest,offDay:off,workdays:wd}};
  }
  // one calculation for both screens: الصافي = الأساسي + المكافئات − الخصومات − السلف − المسحوبات
  function payOf(e,month){
    const adj=q('SELECT * FROM pay_items WHERE emp_id=? AND month=? AND kind IN(?,?) ORDER BY COALESCE(date,ts),ts',e.id,month,'bonus','penalty');
    const sum=k=>rnd2(+((one('SELECT COALESCE(SUM(amount),0) s FROM pay_items WHERE emp_id=? AND month=? AND kind=?',e.id,month,k)||{s:0}).s));
    const bonus=sum('bonus'),deduct=sum('penalty'),advance=sum('advance'),withdrawal=sum('withdrawal');
    const base=(e.base==null||e.base==='')?null:rnd2(e.base);
    const net=rnd2((base||0)+bonus-deduct-advance-withdrawal);
    const lr=+(one("SELECT v FROM settings WHERE k='late_rate'")||{v:0}).v,ar=+(one("SELECT v FROM settings WHERE k='absent_rate'")||{v:0}).v;
    return{adj,base,bonus,deduct,advance,withdrawal,net,lr,ar};
  }
  function suggestOf(e,month,totals,p){
    const amount=rnd2(totals.late*p.lr+totals.absent*p.ar);
    const reason='خصم تأخير '+totals.late+' دقيقة وغياب '+totals.absent+' يوم';
    if(!(amount>0))return{amount:0,done:0,reason};
    const done=!!one('SELECT 1 x FROM pay_items WHERE emp_id=? AND month=? AND kind=? AND note=?',e.id,month,'penalty',reason);
    return{amount:done?0:amount,done:done?1:0,reason};
  }
  api.monthSheet=(u,{emp,month,today})=>{if(!/^\d{4}-\d{2}$/.test(month||''))err('الشهر غلط');
    const e=emp?one('SELECT * FROM employees WHERE id=?',emp):empOfUser(u);canSeeEmp(u,e);
    const mc=monthCalc(e,month,today),p=payOf(e,month),sg=suggestOf(e,month,mc.totals,p);
    const t=Object.assign({},mc.totals,{bonus:p.bonus,deduct:p.deduct,advance:p.advance,withdrawal:p.withdrawal,base:p.base,net:p.net,suggest:sg.amount,suggestDone:sg.done,propReason:sg.reason,lr:p.lr,ar:p.ar});
    return{emp:{id:e.id,name:e.name,job:e.job||'',loc:e.location_id,base:p.base,shift:mc.sh},offDay:mc.off,
      month,rows:mc.rows,adj:p.adj.map(x=>({id:x.id,kind:x.kind,date:x.date||String(x.ts||'').slice(0,10),amount:money(x.amount),reason:x.note||''})),
      totals:t,
      log:q('SELECT ts,action,detail,by_user FROM emp_log WHERE emp_id=? AND substr(COALESCE(NULLIF(date,\'\'),ts),1,7)=? ORDER BY id DESC LIMIT 80',e.id,month)}};
  api.addAdj=(u,{emp,date,kind,amount,reason})=>tx(()=>{need(u,'manager');const e=one('SELECT * FROM employees WHERE id=?',emp);canSeeEmp(u,e);
    if(!['bonus','penalty'].includes(kind))err('النوع غلط');const a=rnd2(amount);if(!(a>0))err('المبلغ غلط');
    const rs=String(reason||'').trim();if(!rs)err('اكتب السبب');
    const d=todayOf(date),mo=d.slice(0,7),id=uid();
    run('INSERT INTO pay_items(id,emp_id,month,kind,amount,note,ts,user_id,date) VALUES(?,?,?,?,?,?,?,?,?)',id,emp,mo,kind,a,rs,now(),u.id,d);
    eLog(u,emp,d,kind==='bonus'?'إضافة مكافأة':'إضافة خصم',rnd2(a)+' ج.م — '+rs);log(u,kind==='bonus'?'مكافأة':'خصم',e.name+' '+a);
    return{id}});
  api.delAdj=(u,{id})=>tx(()=>{need(u,'manager');const x=one('SELECT * FROM pay_items WHERE id=?',id);if(!x)err('البند مش موجود');
    const e=one('SELECT * FROM employees WHERE id=?',x.emp_id);canSeeEmp(u,e);
    run('DELETE FROM pay_items WHERE id=?',id);
    eLog(u,x.emp_id,x.date||String(x.ts||'').slice(0,10),x.kind==='bonus'?'حذف مكافأة':'حذف خصم',rnd2(x.amount)+' ج.م — '+(x.note||''));
    log(u,'حذف بند',e.name+' '+x.amount);return{ok:1}});
  api.setOffDay=(u,{location,day})=>tx(()=>{need(u,'manager');const d=+day;if(!(d>=0&&d<=6))err('اليوم غلط');
    const l=one('SELECT * FROM locations WHERE id=?',location);if(!l)err('الفرع مش موجود');
    if(u.role==='manager'&&u.location_id&&l.id!==u.location_id)err('ده فرع تاني');
    run('UPDATE locations SET off_day=? WHERE id=?',d,l.id);log(u,'يوم الراحة',l.name+' '+d);return{ok:1}});
  api.setAttRates=(u,{late,absent})=>tx(()=>{need(u,'manager');const L=+late||0,A=+absent||0;if(L<0||A<0)err('السعر غلط');
    run("INSERT INTO settings(k,v) VALUES('late_rate',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v",String(rnd2(L)));
    run("INSERT INTO settings(k,v) VALUES('absent_rate',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v",String(money(A)));return{ok:1}});
  api.setShift=(u,{emp,start,end})=>tx(()=>{need(u,'manager');const e=one('SELECT * FROM employees WHERE id=?',emp);canSeeEmp(u,e);
    const a=hhmm(start),b=hhmm(end);if(!a||!b)err('الوقت غلط');if(mins(b)<=mins(a))err('وقت الانصراف لازم يكون بعد الحضور');
    run('UPDATE employees SET shift_start=?,shift_end=? WHERE id=?',a,b,emp);
    eLog(u,emp,'','تعديل الشيفت','من '+((e.shift_start||'—')+' → '+(e.shift_end||'—'))+' لـ '+(a+' → '+b));log(u,'شيفت',e.name+' '+a+'-'+b);return{ok:1}});
  api.addPayItem=(u,{emp,month,kind,amount,note,variantId,qty})=>tx(()=>{need(u,'owner');if(!one('SELECT 1 x FROM employees WHERE id=?',emp))err('الموظف غير موجود');if(!/^\d{4}-\d{2}$/.test(month))err('الشهر غلط');const a=+amount;if(!(a>0))err('المبلغ غلط');if(!['advance','bonus','penalty','withdrawal'].includes(kind))err('النوع غلط');
    if(kind==='withdrawal'&&variantId){const qn=+qty;if(!(qn>0))err('الكمية غلط');const e2=one('SELECT * FROM employees WHERE id=?',emp);const l2=e2.location_id||'b1';if(qn>stock(l2,variantId))err('الرصيد مش كفاية');move({loc:l2,v:variantId,qty:-qn,kind:'emp_out',user:u.id,reason:'سحب موظف '+e2.name});}
    run('INSERT INTO pay_items(id,emp_id,month,kind,amount,note,ts,user_id) VALUES(?,?,?,?,?,?,?,?)',uid(),emp,month,kind,a,note||'',now(),u.id);log(u,'بند مرتب',kind+' '+a);return{ok:1}});
  api.payItems=(u,{emp,month})=>{need(u,'owner');return q('SELECT id,kind,amount,note,ts FROM pay_items WHERE emp_id=? AND month=? ORDER BY ts DESC',emp,month)};
  api.payroll=(u,{month,today})=>{need(u,'owner');if(!/^\d{4}-\d{2}$/.test(month))err('الشهر غلط');
    return q('SELECT * FROM employees ORDER BY active DESC,name').map(e=>{const mc=monthCalc(e,month,today),p=payOf(e,month),sg=suggestOf(e,month,mc.totals,p);
      return{id:e.id,name:e.name,code:e.code,job:e.job,location_id:e.location_id,active:e.active,salary:e.salary,base:p.base,
        workdays:mc.totals.workdays,present:mc.totals.days,late:mc.totals.late,leave:mc.totals.leave,absent:mc.totals.absent,
        advance:p.advance,penalty:p.deduct,withdrawal:p.withdrawal,bonus:p.bonus,suggest:sg.amount,suggestDone:sg.done,propReason:sg.reason,net:p.net}})};
  // ---------- customers (آجل) ----------
  api.listCustomers=(u)=>q('SELECT id,name,phone,note,active FROM customers ORDER BY active DESC,name');
  const nrmPh=v=>{let d=String(v||'').replace(/\D/g,'');if(d.length>10&&d.startsWith('20'))d='0'+d.slice(2);return d};
  api.saveCustomer=(u,{id,name,phone,note,active})=>tx(()=>{name=String(name||'').trim();if(!name)err('اكتب اسم العميل');phone=String(phone||'').trim();
    const ph=nrmPh(phone);if(!ph)err('اكتب رقم الموبايل');
    const dup=q('SELECT id,name,phone FROM customers').find(c=>c.id!==id&&nrmPh(c.phone)===ph);
    if(dup)err('الرقم ده مسجل لعميل تاني: '+dup.name+' — اختاره بدل ما تعمل عميل جديد');
    if(id){const c=one('SELECT * FROM customers WHERE id=?',id);if(!c)err('العميل غير موجود');
      const ac=active==null?c.active:(u.role==='cashier'?c.active:(active?1:0));
      run('UPDATE customers SET name=?,phone=?,note=?,active=? WHERE id=?',name,phone,note||'',ac,id);log(u,'تعديل عميل',name);return{id}}
    if(one('SELECT 1 x FROM customers WHERE name=? AND phone=?',name,phone))err('العميل موجود');
    const nid=uid();run('INSERT INTO customers(id,name,phone,note) VALUES(?,?,?,?)',nid,name,phone,note||'');log(u,'عميل جديد',name);return{id:nid}});
  api.customerBalances=(u)=>{need(u,'manager');return q(`SELECT c.id,c.name,c.phone,
      COALESCE(SUM(CASE WHEN t.kind='sale' THEN t.amount END),0) sales,COALESCE(SUM(CASE WHEN t.kind='payment' THEN t.amount END),0) payments,MAX(t.ts) last
      FROM customers c LEFT JOIN cust_txn t ON t.customer_id=c.id WHERE c.active=1 GROUP BY c.id ORDER BY c.name`).map(r=>({id:r.id,name:r.name,phone:r.phone,last:r.last,balance:Math.round((r.sales-r.payments)*100)/100}))};
  api.customerLedger=(u,{customer})=>{need(u,'manager');return q(`SELECT t.id,t.ts,t.kind,t.amount,t.note,t.method,u.name user FROM cust_txn t LEFT JOIN users u ON u.id=t.user_id WHERE t.customer_id=? ORDER BY t.ts DESC LIMIT 300`,customer)};
  api.customerPay=(u,{customer,amount,method,note,acc})=>tx(()=>{need(u,'manager');const c=one('SELECT * FROM customers WHERE id=? AND active=1',customer);if(!c)err('العميل غير موجود');const a=money(amount);
    const A=acc?one('SELECT * FROM accounts WHERE id=? AND active=1',acc):cashAccFor(u.location_id);
    const id=uid(),ts=now();
    run('INSERT INTO cust_txn(id,ts,customer_id,kind,amount,ref,note,method,user_id,location_id,acc_id) VALUES(?,?,?,?,?,?,?,?,?,?,?)',id,ts,customer,'payment',a,'',note||'',method||'cash',u.id,u.location_id||null,A?A.id:null);
    if(A)accPost({acc:A.id,kind:'in',amount:a,ref_kind:'cust_pay',ref_id:id,note:'دفعة من '+c.name+(note?' - '+note:''),user:u.id,ts});
    enq('customer_pay',id,u.location_id||syncBranch(),{id,ts,customer,amount:a,method:method||'cash',note:note||'',acc:A?A.id:null,user:u.id},u.id,ts);
    log(u,'دفعة من عميل',c.name+' '+a+(A?' في '+A.name:''));return{ok:1,acc:A?A.name:''}});
  api.delCustPay=(u,{id})=>tx(()=>{need(u,'owner');const t=one('SELECT * FROM cust_txn WHERE id=?',id);if(!t)err('الحركة مش موجودة');if(t.kind!=='payment')err('مسموح مسح الدفعات بس، الفواتير لأ');run('DELETE FROM cust_txn WHERE id=?',id);log(u,'مسح دفعة عميل',t.customer_id+' '+t.amount);return{ok:1}});
  // ---------- promos & commissions ----------
  api.listPromos=(u)=>{need(u,'manager');return q('SELECT * FROM promos ORDER BY active DESC,to_d DESC')};
  api.savePromo=(u,{id,name,pct,from_d,to_d,category,active,note})=>tx(()=>{need(u,'manager');name=String(name||'').trim();if(!name)err('اكتب اسم العرض');const p=+pct;if(!(p>0&&p<=90))err('النسبة غلط');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(from_d||'')||!/^\d{4}-\d{2}-\d{2}$/.test(to_d||''))err('التاريخ غلط');if(to_d<from_d)err('النهاية قبل البداية');category=String(category||'').trim();
    if(id){if(!one('SELECT 1 x FROM promos WHERE id=?',id))err('العرض غير موجود');run('UPDATE promos SET name=?,pct=?,from_d=?,to_d=?,category=?,active=?,note=? WHERE id=?',name,p,from_d,to_d,category,active?1:0,note||'',id);log(u,'تعديل عرض',name);return{id}}
    const nid=uid();run('INSERT INTO promos(id,name,pct,from_d,to_d,category,active,note) VALUES(?,?,?,?,?,?,1,?)',nid,name,p,from_d,to_d,category,note||'');log(u,'عرض جديد',name+' '+p+'%');return{id:nid}});
  api.promoFor=(variantId,date)=>{const v=variant(variantId),p=one('SELECT * FROM products WHERE id=?',v.product_id),d=(date||now()).slice(0,10);
    const pr=q("SELECT * FROM promos WHERE active=1 AND from_d<=? AND to_d>=? AND (category='' OR category=?)",d,d,p.category);if(!pr.length)return null;
    const best=pr.reduce((a,x)=>x.pct>a.pct?x:a);return{id:best.id,name:best.name,pct:best.pct,price:Math.round(p.price*(1-best.pct/100)*100)/100}};
  api.setComm=(u,{user,pct})=>tx(()=>{need(u,'owner');if(!one('SELECT 1 x FROM users WHERE id=?',user))err('المستخدم غير موجود');const p=+pct||0;if(p<0||p>50)err('النسبة غلط');
    run('INSERT INTO comm(user_id,pct) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET pct=excluded.pct',user,p);log(u,'عمولة بائع',user+' '+p+'%');return{ok:1}});
  api.commissions=(u,{month})=>{need(u,'owner');if(!/^\d{4}-\d{2}$/.test(month||''))err('الشهر غلط');
    return q(`SELECT us.id,us.name,us.role,COALESCE(c.pct,0) pct,COALESCE(SUM(s.total),0) sales,COUNT(s.id) invoices
      FROM users us LEFT JOIN sales s ON s.user_id=us.id AND s.ts>=? AND s.ts<? AND s.total>0 LEFT JOIN comm c ON c.user_id=us.id
      WHERE us.active=1 GROUP BY us.id ORDER BY sales DESC`,month+'-01',month+'-32').map(r=>({...r,due:Math.round(r.sales*r.pct/100*100)/100}))};
  // ---------- cash drawer (تقفيل اليوم) ----------
  api.currentShift=(u,{location})=>{location=location||u.location_id;return one("SELECT * FROM shifts WHERE location_id=? AND status='open' ORDER BY opened_at DESC LIMIT 1",location)||null};
  const shiftTotals=(s)=>{const cash=one("SELECT COALESCE(SUM(CASE WHEN pay='cash' THEN paid WHEN pay='credit' THEN paid ELSE 0 END),0) c,COUNT(*) n,COALESCE(SUM(total),0) t FROM sales WHERE location_id=? AND ts>=? AND ts<=? AND total>0",s.location_id,s.opened_at,s.closed_at||now());
    const ret=one("SELECT COALESCE(SUM(total),0) t,COUNT(*) n FROM sales WHERE location_id=? AND ts>=? AND ts<=? AND total<0",s.location_id,s.opened_at,s.closed_at||now());
    const cpay=one("SELECT COALESCE(SUM(amount),0) c FROM cust_txn WHERE kind='payment' AND method='cash' AND location_id=? AND ts>=? AND ts<=?",s.location_id,s.opened_at,s.closed_at||now());
    const exp=one("SELECT COALESCE(SUM(amount),0) e FROM expenses WHERE location_id=? AND ts>=? AND ts<=?",s.location_id,s.opened_at,s.closed_at||now());
    return{sales_cash:cash.c,invoices:cash.n,sales_total:cash.t,returns_total:ret.t,returns_n:ret.n,cust_payments:cpay.c,expenses:exp.e,expected:Math.round((s.opening+cash.c+cpay.c-exp.e)*100)/100}};
  api.openShift=(u,{location,opening})=>tx(()=>{location=location||u.location_id;loc(location);if(!canSee(u,location))err('مش مسموح بالفرع ده');
    if(api.currentShift(u,{location}))err('في وردية مفتوحة للفرع ده');const o=+opening||0;if(o<0)err('العهدة غلط');
    const id=uid();run("INSERT INTO shifts(id,location_id,user_id,opened_at,opening) VALUES(?,?,?,?,?)",id,location,u.id,now(),o);
    enq('shift_open',id,location,{id,loc:location,user:u.id,ts:now(),opening:o},u.id);
    log(u,'فتح وردية',location+' عهدة '+o);return{id}});
  api.closeShift=(u,{location,counted})=>tx(()=>{location=location||u.location_id;const s=api.currentShift(u,{location});if(!s)err('مفيش وردية مفتوحة');
    const c=+counted;if(!(c>=0))err('العدّ غلط');const t=shiftTotals({...s,closed_at:now()});
    run("UPDATE shifts SET closed_at=?,counted=?,expected=?,diff=?,status='closed' WHERE id=?",now(),c,t.expected,Math.round((c-t.expected)*100)/100,s.id);
    enq('shift_close',s.id,location,{id:s.id,loc:location,user:u.id,ts:now(),counted:c,expected:t.expected,diff:Math.round((c-t.expected)*100)/100},u.id);
    log(u,'تقفيل وردية',location+' فرق '+(c-t.expected));return{id:s.id,ok:1}});
  api.shiftX=(u,{location})=>{location=location||u.location_id;const s=api.currentShift(u,{location});if(!s)err('مفيش وردية مفتوحة');const t=shiftTotals(s);
    const zz=v=>v==null?0:v;
    if(u.role==='cashier')return{opened_at:s.opened_at,invoices:zz(t.invoices),returns_n:zz(t.returns_n)};
    return{opened_at:s.opened_at,opening:s.opening,...t,invoices:zz(t.invoices),returns_n:zz(t.returns_n)}};
  api.shifts=(u,{location,limit})=>{need(u,'manager');let w='1=1';const a=[];if(u.role!=='owner'&&u.location_id){w+=' AND s.location_id=?';a.push(u.location_id)}if(location){w+=' AND s.location_id=?';a.push(location)}
    return q(`SELECT s.*,us.name user,l.name loc FROM shifts s LEFT JOIN users us ON us.id=s.user_id LEFT JOIN locations l ON l.id=s.location_id WHERE ${w} ORDER BY s.opened_at DESC LIMIT ?`,...a,+(limit||100)).map(s=>s.status==='open'?{...s,...shiftTotals(s),counted:undefined,diff:undefined}:s)};
  api.addLocation=(u,{name,type})=>tx(()=>{need(u,'owner');name=String(name||'').trim();if(!name)err('اكتب اسم المكان');if(!['branch','warehouse'].includes(type))err('النوع غلط');if(one('SELECT 1 x FROM locations WHERE name=?',name))err('المكان موجود');const id=uid();run('INSERT INTO locations(id,name,type) VALUES(?,?,?)',id,name,type);log(u,'مكان جديد',name);return{id}});
  api.saveLocation=(u,{id,name,type,active})=>tx(()=>{need(u,'owner');const l=one('SELECT * FROM locations WHERE id=?',id);if(!l)err('المكان مش موجود');
    if(name!=null){name=String(name).trim();if(!name)err('اكتب اسم المكان');if(one('SELECT 1 x FROM locations WHERE name=? AND id<>?',name,id))err('فيه مكان تاني بنفس الاسم')}
    if(type&&type!==l.type)err('نوع المكان مش بيتغير بعد الإنشاء');
    const act=active==null?+l.active:(+active?1:0);
    if(!act&&+l.active){
      if(l.type==='branch'&&!one("SELECT 1 x FROM locations WHERE type='branch' AND active=1 AND id<>?",id))err('لازم يفضل فرع واحد شغال على الأقل');
      const st=one('SELECT COALESCE(SUM(qty),0) s FROM moves WHERE location_id=?',id).s;if(Math.abs(+st)>1e-9)err('فيه '+st+' قطعة في «'+l.name+'». حوّل البضاعة الأول وبعدين وقّفه');
      const us=one('SELECT COUNT(*) n FROM users WHERE location_id=? AND active=1',id).n;if(us)err('فيه '+us+' مستخدم متسجل على المكان ده. غيّر فرعهم الأول');
      const acc=one('SELECT COUNT(*) n FROM accounts WHERE location_id=? AND active=1',id).n;if(acc)err('فيه '+acc+' خزنة/حساب على المكان ده. راجع الخزائن الأول');
      if((one("SELECT v FROM settings WHERE k='sync.branch'")||{}).v===id)err('المكان ده متسجل كهوية الفرع للمزامنة. غيّرها من شاشة المزامنة الأول')}
    run('UPDATE locations SET name=?,active=? WHERE id=?',name||l.name,act,id);
    if(name&&name!==l.name)log(u,'تغيير اسم مكان',l.name+' ← '+name);
    if(act!==+l.active)log(u,act?'تشغيل مكان':'إيقاف مكان',name||l.name);
    return{id,active:act}});
  api.locationsAdmin=(u)=>{need(u,'owner');
    return q("SELECT l.id,l.name,l.type,l.active,(SELECT COALESCE(SUM(qty),0) FROM moves m WHERE m.location_id=l.id) stock,(SELECT COUNT(*) FROM users us WHERE us.location_id=l.id AND us.active=1) users FROM locations l ORDER BY l.active DESC,l.type DESC,l.name").map(r=>({id:r.id,name:r.name,type:r.type,active:+r.active,stock:Math.round((+r.stock||0)*100)/100,users:+r.users||0}))};
  api.salesReport=(u,{from,to,location,q:qq})=>{need(u,'manager');if(!from||!to)err('التاريخ ناقص');
    if(u.role!=='owner'&&u.location_id){if(!location||location==='all')location=u.location_id;else if(location!==u.location_id)err('مش مسموح بالفرع ده')}
    const a=[from,to];let w='s.ts>=? AND s.ts<?';
    if(location&&location!=='all'){loc(location);w+=' AND s.location_id=?';a.push(location)}
    const term=String(qq||'').trim();
    if(term){w+=" AND (COALESCE(p.code,'') LIKE ? OR COALESCE(p.name,'') LIKE ? OR COALESCE(v.barcode,'') LIKE ?)";const like='%'+term+'%';a.push(like,like,like)}
    const rows=q("SELECT COALESCE(p.code,'') code,p.name name,"+
      "SUM(CASE WHEN l.qty>0 THEN l.qty ELSE 0 END) sold,SUM(CASE WHEN l.qty<0 THEN -l.qty ELSE 0 END) ret,"+ 
      "SUM(CASE WHEN l.qty>0 THEN l.qty*l.price ELSE 0 END) sold_amt,SUM(CASE WHEN l.qty<0 THEN -l.qty*l.price ELSE 0 END) ret_amt,"+
      "SUM(l.qty) net,SUM(l.qty*l.price) amount FROM sale_lines l JOIN sales s ON s.id=l.sale_id JOIN variants v ON v.id=l.variant_id JOIN products p ON p.id=v.product_id WHERE "+w+" GROUP BY v.id ORDER BY sold DESC,p.name LIMIT 2000",...a)
      .map(r=>({code:r.code||'',name:r.name||'',sold:Math.round(+r.sold||0),ret:Math.round(+r.ret||0),net:Math.round(+r.net||0),sold_amt:rnd2(r.sold_amt),ret_amt:rnd2(r.ret_amt),amount:rnd2(r.amount)}));
    const ia=[from,to];let iw='ts>=? AND ts<?';if(location&&location!=='all'){iw+=' AND location_id=?';ia.push(location)}
    const inv=one('SELECT COUNT(*) n,COALESCE(SUM(CASE WHEN total>0 THEN total ELSE 0 END),0) gross,COALESCE(SUM(CASE WHEN total<0 THEN -total ELSE 0 END),0) back FROM sales WHERE '+iw,...ia);
    const t=rows.reduce((x,r)=>({sold:x.sold+r.sold,ret:x.ret+r.ret,net:x.net+r.net,sold_amt:x.sold_amt+r.sold_amt,ret_amt:x.ret_amt+r.ret_amt,amount:x.amount+r.amount}),{sold:0,ret:0,net:0,sold_amt:0,ret_amt:0,amount:0});
    const ba=[from,to];let bw='s.ts>=? AND s.ts<?';
    if(location&&location!=='all'){bw+=' AND s.location_id=?';ba.push(location)}
    const bySeller=q("SELECT COALESCE(NULLIF(s.seller,''),us.name,'غير محدد') seller,COUNT(*) n,COALESCE(SUM(CASE WHEN s.total>0 THEN s.total ELSE 0 END),0) gross,COALESCE(SUM(CASE WHEN s.total<0 THEN -s.total ELSE 0 END),0) back,COALESCE(SUM(s.total),0) net FROM sales s LEFT JOIN users us ON us.id=s.user_id WHERE "+bw+" GROUP BY 1 ORDER BY net DESC",...ba)
      .map(r=>({seller:r.seller,n:+r.n||0,gross:rnd2(r.gross),back:rnd2(r.back),net:rnd2(r.net)}));
    return{rows,totals:{sold:t.sold,ret:t.ret,net:t.net,sold_amt:rnd2(t.sold_amt),ret_amt:rnd2(t.ret_amt),amount:rnd2(t.amount)},invoices:{n:+inv.n||0,gross:rnd2(inv.gross),back:rnd2(inv.back)},bySeller,from,to,location:location||'all',q:term}};
  api.daySummary=(u,{from,to})=>{need(u,'owner');if(!from||!to)err('التاريخ ناقص');const r2=x=>Math.round((+x||0)*100)/100;
    const br=q("SELECT id,name FROM locations WHERE active=1 AND type='branch' ORDER BY name").map(l=>{
      const s=one("SELECT COUNT(*) n,COALESCE(SUM(total),0) t,COALESCE(SUM(CASE WHEN pay='credit' THEN total ELSE 0 END),0) cr FROM sales WHERE location_id=? AND ts>=? AND ts<? AND total>0",l.id,from,to);
      const rt=one("SELECT COUNT(*) n,COALESCE(-SUM(total),0) t FROM sales WHERE location_id=? AND ts>=? AND ts<? AND total<0",l.id,from,to);
      const df=one("SELECT COALESCE(SUM(sl.qty),0) n FROM sale_lines sl JOIN sales s ON s.id=sl.sale_id WHERE s.location_id=? AND s.ts>=? AND s.ts<? AND s.total<0 AND sl.defect=1",l.id,from,to);
      const ex=one("SELECT COALESCE(SUM(amount),0) a FROM expenses WHERE location_id=? AND ts>=? AND ts<?",l.id,from,to);
      const sh=one("SELECT status,opening,counted,expected,diff FROM shifts WHERE location_id=? AND opened_at<? AND (closed_at IS NULL OR closed_at>=?) ORDER BY opened_at DESC LIMIT 1",l.id,to,from);
      const low=api.shortages(l.id);
      return{id:l.id,name:l.name,invoices:s.n,sales:r2(s.t),credit:r2(s.cr),cash:r2(s.t-s.cr),returns_n:rt.n,returns:r2(rt.t),defects:df.n,expenses:r2(ex.a),
        shift:sh?{status:sh.status,opening:r2(sh.opening),counted:sh.counted==null?null:r2(sh.counted),diff:sh.diff==null?null:r2(sh.diff)}:null,
        low_n:low.length,low_top:low.slice(0,5).map(x=>({name:x.name,unit:x.unit,bal:x.bal}))}});
    const sup=api.supplierBalances(u).reduce((a,x)=>a+Math.max(0,x.balance),0);
    const sp=one("SELECT COALESCE(SUM(amount),0) a FROM supplier_txn WHERE kind='payment' AND ts>=? AND ts<?",from,to);
    return{branches:br,supplier_due:r2(sup),supplier_paid:r2(sp.a)}};
  // ---- stage 7: بوت أسئلة داخل النظام (كلمات مفتاحية + SQL على نفس الداتا؛ بدون إنترنت وبدون موديل AI) ----
  const an=s=>String(s==null?'':s).toLowerCase()
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g,'')
    .replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ئ/g,'ي').replace(/ؤ/g,'و').replace(/ة/g,'ه')
    .replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-0x660)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-0x6f0))
    .replace(/[^0-9a-z\u0600-\u06FF ]+/g,' ').replace(/\s+/g,' ').trim();
  const mf=n=>(Math.round((+n||0)*100)/100).toLocaleString('en-US');
  // ---------- accounting: cash boxes & banks, trial balance, statements ----------
  function accBalTo(a,end){const m=one("SELECT COALESCE(SUM(CASE WHEN kind='in' THEN amount ELSE 0 END),0) ins,COALESCE(SUM(CASE WHEN kind='out' THEN amount ELSE 0 END),0) outs FROM acc_moves WHERE acc_id=? AND ts<?",a.id,end||'9');return rnd2((+a.opening||0)+(+m.ins||0)-(+m.outs||0))}
  function cashAccFor(locId){let a=locId?one("SELECT * FROM accounts WHERE active=1 AND kind='cash' AND location_id=? ORDER BY rowid LIMIT 1",locId):null;if(!a)a=one("SELECT * FROM accounts WHERE active=1 AND kind='cash' ORDER BY rowid LIMIT 1");return a||null}
  function accPost(o){const id=uid();run('INSERT INTO acc_moves(id,ts,acc_id,kind,amount,ref_kind,ref_id,note,user_id) VALUES(?,?,?,?,?,?,?,?,?)',id,o.ts||now(),o.acc,o.kind,rnd2(o.amount),o.ref_kind||'',o.ref_id||'',o.note||'',o.user||null);return id}

  // ---------- طبقة المزامنة: هوية الفرع وطابور المستندات (محلي فقط) ----------
  const DPRE={sale:'INV',sale_return:'RET',transfer:'TRF',transfer_recv:'RCV',receipt:'RCV',expense:'EXP',supplier_pay:'SPY',customer_pay:'CPY',supplier_invoice:'SIN',shift_open:'SHF',shift_close:'SHF'};
  function syncDevice(){let d=(one("SELECT v FROM settings WHERE k='sync.device'")||{}).v;if(!d){d='dev-'+crypto.randomBytes(4).toString('hex');run("INSERT INTO settings(k,v) VALUES('sync.device',?)",d)}return d}
  function syncBranch(){return (one("SELECT v FROM settings WHERE k='sync.branch'")||{}).v||((q("SELECT id FROM locations WHERE type='branch' AND active=1 ORDER BY id")[0]||{}).id||'')}
  function docNo(loc,kind){const p=DPRE[kind]||'DOC';const k='doc:'+loc+':'+kind;run('INSERT INTO doc_seq(k,n) VALUES(?,1) ON CONFLICT(k) DO UPDATE SET n=n+1',k);const n=(one('SELECT n FROM doc_seq WHERE k=?',k)||{}).n||1;return loc+'-'+p+'-'+String(n).padStart(6,'0')}
  function enq(kind,docKey,loc,payload,user,ts){try{
    const ex=one('SELECT doc_no FROM outbox WHERE doc_kind=? AND doc_key=?',kind,docKey);if(ex)return ex.doc_no;
    const no=docNo(loc,kind);
    run('INSERT INTO outbox(id,doc_kind,doc_key,loc,doc_no,ts,user_id,payload,status,tries,created_ts) VALUES(?,?,?,?,?,?,?,?,?,0,?)',uid(),kind,docKey,loc,no,ts||now(),user||null,JSON.stringify(payload),'pending',now());
    return no}catch(e){console.log('outbox enqueue failed:',kind,e.message);return null}}
  api.syncState=(u)=>{need(u,'manager');
    const dev=syncDevice();
    const br=syncBranch();
    const counts=q('SELECT doc_kind k,status s,COUNT(*) n FROM outbox GROUP BY 1,2 ORDER BY 1');
    const us=Object.fromEntries(q('SELECT id,name FROM users').map(r=>[r.id,r.name]));
    const rows=q('SELECT doc_no,doc_kind,loc,ts,user_id,status,last_error FROM outbox ORDER BY ts DESC LIMIT 60').map(r=>({...r,user:us[r.user_id]||''}));
    const meta=Object.fromEntries(q('SELECT k,v FROM sync_meta').map(r=>[r.k,r.v]));
    const pending=counts.filter(c=>c.s==='pending').reduce((a,c)=>a+c.n,0);
    return{device:dev,branch:br,counts,pending,rows,meta,branches:q("SELECT id,name FROM locations WHERE active=1 AND type='branch' ORDER BY id")}};
  api.setSyncBranch=(u,{location})=>{need(u,'owner');loc(location);run("INSERT INTO settings(k,v) VALUES('sync.branch',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v",location);log(u,'هوية الفرع للمزامنة',location);return{ok:1}};
  api.accounts=(u)=>{need(u,'manager');return q("SELECT * FROM accounts WHERE active=1 ORDER BY kind,name").filter(a=>u.role==='owner'||!a.location_id||a.location_id===u.location_id)
    .map(a=>({id:a.id,name:a.name,kind:a.kind,opening:rnd2(a.opening||0),location_id:a.location_id,balance:accBalTo(a,'9')}))};
  api.saveAccount=(u,{id,name,kind,opening,location})=>tx(()=>{need(u,'owner');name=String(name||'').trim();if(!name)err('اكتب اسم الخزنة');if(!['cash','bank'].includes(kind))err('النوع غلط');
    const op=(opening===''||opening==null)?0:rnd2(opening);if(!(op>=0))err('الرصيد الافتتاحي غلط');
    if(id){if(!one('SELECT 1 x FROM accounts WHERE id=?',id))err('الحساب مش موجود');run('UPDATE accounts SET name=?,kind=?,opening=?,location_id=? WHERE id=?',name,kind,op,location||null,id);log(u,'تعديل حساب',name);return{id}}
    const nid=uid();run('INSERT INTO accounts(id,name,kind,opening,location_id,active,ts) VALUES(?,?,?,?,?,1,?)',nid,name,kind,op,location||null,now());log(u,'حساب جديد',name);return{id:nid}});
  api.accMove=(u,{acc,kind,amount,note,date})=>tx(()=>{need(u,'manager');const A=one('SELECT * FROM accounts WHERE id=? AND active=1',acc);if(!A)err('الحساب مش موجود');
    if(u.role!=='owner'&&A.location_id&&u.location_id&&A.location_id!==u.location_id)err('الحساب ده مش فرعك');
    if(!['in','out'].includes(kind))err('النوع غلط');const a=rnd2(amount);if(!(a>0))err('المبلغ غلط');
    if(kind==='out'&&a>accBalTo(A,'9')+0.001)err('الرصيد في «'+A.name+'» مش كفاية ('+accBalTo(A,'9')+')');
    const ts=(date&&/^\d{4}-\d{2}-\d{2}$/.test(date))?date+'T12:00:00.000Z':now();
    accPost({acc:A.id,kind,amount:a,ref_kind:'manual',note:note||'',user:u.id,ts});
    log(u,kind==='in'?'إيداع':'صرف',A.name+' '+a);return{ok:1,balance:accBalTo(A,'9')}});
  api.accTransfer=(u,{from,to,amount,note,date})=>tx(()=>{need(u,'manager');if(!from||!to||from===to)err('اختار حسابين مختلفين');
    const A=one('SELECT * FROM accounts WHERE id=? AND active=1',from),B=one('SELECT * FROM accounts WHERE id=? AND active=1',to);if(!A||!B)err('الحساب مش موجود');
    const a=rnd2(amount);if(!(a>0))err('المبلغ غلط');const bal=accBalTo(A,'9');if(a>bal+0.001)err('الرصيد في «'+A.name+'» مش كفاية ('+fmtN(bal)+')');
    const ts=(date&&/^\d{4}-\d{2}-\d{2}$/.test(date))?date+'T12:00:00.000Z':now(),rid=uid();
    run('INSERT INTO acc_moves(id,ts,acc_id,kind,amount,ref_kind,ref_id,note,user_id) VALUES(?,?,?,?,?,?,?,?,?)',uid(),ts,A.id,'out',a,'transfer',rid,'تحويل إلى '+B.name+(note?' - '+note:''),u.id);
    run('INSERT INTO acc_moves(id,ts,acc_id,kind,amount,ref_kind,ref_id,note,user_id) VALUES(?,?,?,?,?,?,?,?,?)',uid(),ts,B.id,'in',a,'transfer',rid,'تحويل من '+A.name+(note?' - '+note:''),u.id);
    log(u,'تحويل بين الخزائن',A.name+' ← '+B.name+' '+a);return{ok:1}});
  const fmtN=n=>(Math.round((+n||0)*100)/100).toLocaleString('en-US');
  api.accJournal=(u,{acc,from,to})=>{need(u,'manager');let w='m.ts>=? AND m.ts<?',a=[from||'0',to||'9'];
    if(acc){w+=' AND m.acc_id=?';a.push(acc)}else if(u.role!=='owner'&&u.location_id){w+=' AND (ac.location_id=? OR ac.location_id IS NULL)';a.push(u.location_id)}
    return q('SELECT m.id,m.ts,m.acc_id,ac.name acc,m.kind,m.amount,m.ref_kind,m.note,m.user_id,us.name user FROM acc_moves m LEFT JOIN accounts ac ON ac.id=m.acc_id LEFT JOIN users us ON us.id=m.user_id WHERE '+w+' ORDER BY m.ts DESC,m.id DESC LIMIT 400',...a)};
  api.accDel=(u,{id})=>tx(()=>{need(u,'owner');const m=one('SELECT * FROM acc_moves WHERE id=?',id);if(!m)err('الحركة مش موجودة');if(m.ref_kind!=='manual')err('دي حركة مربوطة بعملية (فاتورة أو مصروف أو دفعة)، امسح العملية نفسها');run('DELETE FROM acc_moves WHERE id=?',id);log(u,'مسح حركة خزنة',m.acc_id+' '+m.amount);return{ok:1}});
  api.trialBalance=(u,{to})=>{need(u,'owner');const end=to||'9';const rows=[];let D=0,C=0;
    const push=(name,d,c)=>{d=rnd2(d);c=rnd2(c);if(!d&&!c)return;rows.push({name,debit:d,credit:c});D=rnd2(D+d);C=rnd2(C+c)};
    for(const a of q("SELECT * FROM accounts WHERE active=1 ORDER BY kind,name")){const b=accBalTo(a,end);push(a.name+(a.kind==='bank'?' (بنك)':' (خزنة)'),b>0?b:0,b<0?-b:0)}
    const cust=rnd2(one("SELECT COALESCE(SUM(CASE WHEN kind='sale' THEN amount ELSE -amount END),0) b FROM cust_txn WHERE ts<?",end).b);push('العملاء (آجل)',cust>0?cust:0,cust<0?-cust:0);
    const pay=rnd2(one("SELECT COALESCE(SUM(CASE WHEN kind='invoice' THEN amount ELSE -amount END),0) b FROM supplier_txn WHERE ts<?",end).b);push('الموردين',pay<0?-pay:0,pay>0?pay:0);
    const inv=rnd2(one("SELECT COALESCE(SUM(m.qty*COALESCE(m.cost,p.cost,0)),0) v FROM moves m JOIN variants v2 ON v2.id=m.variant_id JOIN products p ON p.id=v2.product_id WHERE m.ts<?",end).v);push('المخزون (بالتكلفة)',inv,0);
    const rev=rnd2(one("SELECT COALESCE(SUM(total),0) v FROM sales WHERE ts<?",end).v);push('المبيعات',0,rev);
    const cogs=rnd2(one("SELECT COALESCE(SUM(l.qty*l.cost),0) v FROM sale_lines l JOIN sales s ON s.id=l.sale_id WHERE s.ts<?",end).v);push('تكلفة البضاعة المباعة',cogs,0);
    const ex=rnd2(one("SELECT COALESCE(SUM(amount),0) v FROM expenses WHERE ts<?",end).v);push('المصروفات',ex,0);
    const diff=rnd2(D-C);if(Math.abs(diff)>0.004)push('رأس المال وأرصدة افتتاحية',diff<0?-diff:0,diff>0?diff:0);
    return{rows,debit:D,credit:C,balanced:Math.abs(rnd2(D-C))<0.005}};
  api.acctRep=(u,{from,to})=>{need(u,'owner');return{pl:api.profit(u,{from,to}),tb:api.trialBalance(u,{to:to})}};
  api.custStatement=(u,{customer,page,per})=>{need(u,'manager');const c=one('SELECT * FROM customers WHERE id=?',customer);if(!c)err('العميل مش موجود');
    const {P,N,off}=pg(page,per,50);
    const cnt=one('SELECT COUNT(*) n FROM cust_txn WHERE customer_id=?',customer).n||0;
    const agg=one("SELECT COALESCE(SUM(CASE WHEN kind='sale' THEN amount END),0) s,COALESCE(SUM(CASE WHEN kind='payment' THEN amount END),0) p FROM cust_txn WHERE customer_id=?",customer)||{s:0,p:0};
    const before=one("SELECT COALESCE(SUM(CASE WHEN kind='sale' THEN amount ELSE -amount END),0) b FROM (SELECT kind,amount FROM cust_txn WHERE customer_id=? ORDER BY ts,id LIMIT ? OFFSET 0)",customer,off)||{b:0};
    const rows=q("SELECT t.id,t.ts,t.kind,t.amount,t.ref,t.note,us.name user FROM cust_txn t LEFT JOIN users us ON us.id=t.user_id WHERE t.customer_id=? ORDER BY t.ts,t.id LIMIT ? OFFSET ?",customer,P,off);
    let bal=+before.b||0;const out=rows.map(r=>{bal=rnd2(bal+(r.kind==='sale'?r.amount:-r.amount));return{...r,balance:bal}});
    return{customer:c.name,rows:out,count:cnt,page:N,per:P,sales:rnd2(agg.s||0),payments:rnd2(agg.p||0),balance:rnd2((+agg.s||0)-(+agg.p||0))}};  api.ask=(u,j={})=>{
    const raw=String(j.q||''),t=an(raw),from=j.from||'0',to=j.to||'9';
    const L=u.role==='owner'?null:(u.location_id||null);
    const CL=j.location||u.location_id||((one("SELECT id FROM locations WHERE active=1 ORDER BY type DESC,name LIMIT 1")||{}).id);
    const lw=c=>L?' AND '+c+'=?':'',la=L?[L]:[];
    const ln=L?((one('SELECT name FROM locations WHERE id=?',L)||{}).name||''):'كل الفروع';
    const lnB=((one('SELECT name FROM locations WHERE id=?',CL)||{}).name||'');
    const per=j.label||'كل المدة';
    const moNow=(()=>{const d=String(j.today||now()).slice(0,10);const [Y,M]=d.split('-').map(Number);const dt=new Date(Y,M-1+(j.per==='lastmonth'?-1:0),1);return dt.getFullYear()+'-'+String(dt.getMonth()+1).padStart(2,'0')})();
    const has=(...w)=>w.some(x=>t.includes(x));
    const T=(title,text,cols,rows,tot,note)=>({ok:1,title,text:text||'',cols:cols||[],rows:rows||[],tot:tot||null,note:note||''});
    const unk=()=>{
      const EX=['مبيعات النهارده','النواقص','الربح الشهر ده','المصروفات الشهر ده','فواتير الشراء الشهر ده','مين عليا فلوس'];
      const TOP=[
        {w:['حضور','انصراف','بصمه','غياب','تاخير','دوام','مواعيد الشغل','اجازه','اجازات','ورديه'],t:'الحضور والانصراف متسجل في النظام، بس مش عن طريق الشات. مكانه: «الموظفين والمرتبات» ← زرار «حضور وانصراف» جنب اسم الموظف، وفيه كمان «استيراد البصمة» من ملف Excel. والمرتب بيتحسب على الحضور والغياب والتأخير والإجازات.'},
        {w:['مرتب','مرتبات','رواتب','راتب','اجر','سلفه','جزاء','مكافاه','شيت قبض','قبض'],t:'المرتبات في شاشة «الموظفين والمرتبات»: المرتب والحضور والغياب والتأخير والسلف والمسحوبات، وفيه شيت قبض يتطبع. أنا مش بجاوب على أسئلة المرتبات.'},
        {w:['تحويل','تحويلات','الطريق'],t:'التحويلات في شاشتي «تحويل» و«تحويلات جاية»: البضاعة بتخرج من المكان اللي بيبعت وتبقى في الطريق لحد ما المكان التاني يدوس «استلمت»، والفرق بيتسجل في تقرير فروق التحويلات.'},
        {w:['جرد','الجرده'],t:'الجرد في شاشة «جرد»: بتكتب الأعداد الفعلية والنظام يسجل الفرق.'},
        {w:['سجل عمليات','مين عمل','مين عدل','مين غير','لوج'],t:'سجل العمليات (مين عمل إيه وإمتى) مش في النسخة الحالية.'},
        {w:['امر شراء','اوامر شراء','طلبيات','طلبية'],t:'أوامر الشراء مش في النسخة الحالية. الموجود: «استلام بضاعة» و«فواتير الشراء».'},
        {w:['اونلاين','متجر','لينك للعميل','طلبات اونلاين'],t:'البيع أونلاين مش في النظام، النظام مخصص للمحل نفسه.'},
        {w:['ملصق','ملصقات','طباعه اسعار'],t:'طباعة الملصقات والباركود في شاشة «طباعة ملصقات».'},
        {w:['واتس','واتساب'],t:'ملخص واتس اب في شاشة «ملخص واتس اب» — ملخص الشغل جاهز للنسخ.'},
        {w:['عميل','عملاء','اجل'],t:'حسابات العملاء (الآجل) في شاشة «الآجل (عملاء)». وأنا برد على «مين عليا فلوس» الخاص بالموردين.'},
        {w:['مورد','موردين'],t:'حسابات الموردين في شاشة «حسابات الموردين». واسألني «مين عليا فلوس» أو «فواتير الشراء الشهر ده».'}
      ];
      const hit=TOP.find(o=>o.w.some(w=>t.includes(w)));
      if(hit)return{ok:1,title:'السؤال ده مش من ضمن اللي بجاوب عليه',text:hit.t+' ولو عايز رقم من اللي بعرفه، دوس على واحد من دول:',examples:EX};
      return{ok:1,title:'السؤال ده مش من ضمن اللي بجاوب عليه',text:'أنا بجاوب على المبيعات، المخزون والنواقص، الأرباح، المصروفات، فواتير الشراء، وحسابات الموردين والعملاء. جرّب واحد من دول:',examples:EX};
    };
    const cnt=(n,max)=>n>max?' (أول '+max+' بس)':'';
    const fd=v=>{const d=String(v||'').slice(0,10).split('-');return d.length===3?d[2]+'/'+d[1]+'/'+d[0]:String(v||'')};
    const pl=n=>n===1?'فاتورة واحدة':n===2?'فاتورتين':n+(n<=10?' فواتير':' فاتورة');
    if(has('امر شراء','اوامر شراء','طلبيات','طلبية'))return{ok:1,title:'السؤال ده مش من ضمن اللي بجاوب عليه',text:'أوامر الشراء مش في النسخة الحالية. الموجود: «استلام بضاعة» (بيدخل المخزن ويسجل فاتورة المورد) و«فواتير الشراء» (مستندات المورد بس). ولو عايز رقم من اللي بعرفه، دوس على واحد من دول:',examples:['فواتير الشراء الشهر ده','مين عليا فلوس','النواقص']};
    if(has('اوامر الشراء','امر الشراء','الطلبيات','طلبيات الشراء','اوردر شراء'))return{ok:1,title:'السؤال ده مش من ضمن اللي بجاوب عليه',text:'أوامر الشراء مش في النسخة الحالية. الموجود: «استلام بضاعة» (بيدخل المخزن ويسجل فاتورة المورد) و«فواتير الشراء» (مستندات المورد بس). ولو عايز رقم من اللي بعرفه، دوس على واحد من دول:',examples:['فواتير الشراء الشهر ده','مين عليا فلوس','النواقص']};
    if(has('سجل العمليات','سجل الحركات','مين عمل ايه','مين عدل','مين غير','لوج النظام'))return{ok:1,title:'السؤال ده مش من ضمن اللي بجاوب عليه',text:'سجل العمليات (مين عمل إيه وإمتى) مش في النسخة الحالية.',examples:['مبيعات النهارده','النواقص','المصروفات الشهر ده']};
    if(has('ديفو','عيوب','عيب تصنيع','تالف')){
      if(u.role==='cashier')return T('الديفو','السؤال ده للمدير أو الصاحب بس.');
      const dfr=api.defectsBySupplier();
      if(!dfr.length)return T('الديفو حسب المورد','مفيش ديفو مسجل.');
      const dq=dfr.reduce((a,x)=>a+x.qty,0),dv=dfr.reduce((a,x)=>a+x.value,0);
      return T('الديفو حسب المورد','إجمالي '+dq+' قطعة ديفو بقيمة '+mf(dv)+' ج.م.',['المورد','القطع','القيمة'],dfr.map(x=>[x.supplier,x.qty,mf(x.value)+' ج.م']),['الإجمالي',dq,mf(dv)+' ج.م']);
    }
    if(u.role==='cashier'&&!has('كام في المخزن','المخزن','مخزون','رصيد','كام عندي','ناقص','نواقص','نقص','كام حبه','كام قطعه','مش بيتبيع','راكد'))return T('مش مسموح','الكاشير بيسأل عن المخزون والنواقص بس. مثال: كام في المخزن من فستان، النواقص.');
    // 1) أصناف راكدة
    if(has('راكد','راكن','مش بيتبيع','مش بتتبيع','بايعه قليل')){
      const cut=new Date(Date.now()-30*864e5).toISOString();
      const rows=q(`SELECT p.name,p.unit,COALESCE((SELECT SUM(qty) FROM moves m WHERE m.variant_id=v.id AND m.location_id=?),0) bal FROM variants v JOIN products p ON p.id=v.product_id WHERE COALESCE((SELECT SUM(qty) FROM moves m WHERE m.variant_id=v.id AND m.location_id=?),0)>0 AND NOT EXISTS(SELECT 1 FROM sale_lines l JOIN sales s ON s.id=l.sale_id WHERE l.variant_id=v.id AND s.ts>=? AND s.location_id=?) ORDER BY p.name`,CL,CL,cut,CL);
      return T('الأصناف الراكدة — '+lnB,'في '+rows.length+' صنف عندهم رصيد ومباعتوش في آخر 30 يوم.'+cnt(rows.length,15),['الصنف','الرصيد'],rows.slice(0,15).map(r=>[r.name,r.bal]),null,'لو عايز تصرفهم: مرتجع للمورد بسبب "صنف راكد" أو تخفيض.');
    }
    // 2) النواقص
    if(has('ناقص','نواقص','نقص','تحت الحد')){
      const r=api.shortages(CL);
      return T('النواقص — '+lnB,'في '+r.length+' صنف تحت الحد الأدنى في '+lnB+'.'+cnt(r.length,15),['الصنف','الوحدة','المتاح','المطلوب'],r.slice(0,15).map(x=>[x.name,x.unit||'',x.bal,x.need]));
    }
    // 3) مرتجع للمورد
    if(has('مرتجع','مرتجعات')){
      const rows=q("SELECT COALESCE(s.name,'بدون مورد') supplier,SUM(m.qty) q,SUM(m.qty*COALESCE(m.cost,0)) v FROM moves m LEFT JOIN suppliers s ON s.id=m.supplier_id WHERE m.kind='supplier_return' AND m.ts>=? AND m.ts<?"+lw('m.location_id')+" GROUP BY m.supplier_id ORDER BY 2 DESC",from,to,...la);
      const tq=rows.reduce((a,x)=>a+x.q,0),tv=rows.reduce((a,x)=>a+x.v,0);
      return T('مرتجعات الموردين — '+per,'رجعت '+tq+' قطعة بقيمة '+mf(tv)+' ج.م في '+per+'.',['المورد','القطع','القيمة'],rows.map(x=>[x.supplier,x.q,mf(x.v)+' ج.م']),rows.length?['الإجمالي',tq,mf(tv)+' ج.م']:null);
    }
    // 4) فواتير الشراء
    if(has('فاتوره شراء','فاتوره الشراء','فواتير شراء','فواتير الشراء','مشتريات','اشتريت','شراء')){
      if(u.role!=='owner')return T('فواتير الشراء','السؤال ده للصاحب بس.');
      const r=api.purchases(u,{from,to,location:L});
      return T('فواتير الشراء — '+per,'الإجمالي '+mf(r.total)+' ج.م في '+pl(r.rows.length)+' بسعر الشراء.'+cnt(r.rows.length,20),['التاريخ','المورد','البيان','المبلغ'],r.rows.slice(0,20).map(x=>[fd(x.ts),x.supplier||'',(x.ref||'')+(x.note?' - '+x.note:''),mf(x.amount)+' ج.م']),r.rows.length?['الإجمالي','','',mf(r.total)+' ج.م']:null);
    }
    // 5) فلوس الموردين
    if(has('مورد','موردين','مستحقات','عليا فلوس','عليا للمورد')){
      if(u.role!=='owner')return T('حسابات الموردين','السؤال ده للصاحب بس.');
      const r=api.supplierBalances(u).filter(x=>x.balance>0.009).sort((a,b)=>b.balance-a.balance);
      return T('فلوس الموردين','إجمالي اللي عليك للموردين '+mf(r.reduce((a,x)=>a+x.balance,0))+' ج.م.',['المورد','عليه'],r.map(x=>[x.name,mf(x.balance)+' ج.م']));
    }
    // 6) الآجل (عملاء)
    if(has('عميل','عملا','اجل','عليهم فلوس','ليا فلوس')){
      if(u.role==='cashier')return T('الآجل','السؤال ده للمدير أو الصاحب بس.');
      const r=api.customerBalances(u).filter(x=>x.balance>0.009).sort((a,b)=>b.balance-a.balance);
      return T('الآجل (عملاء)','إجمالي اللي على العملاء '+mf(r.reduce((a,x)=>a+x.balance,0))+' ج.م.',['العميل','عليه'],r.map(x=>[x.name+(x.phone?' - '+x.phone:''),mf(x.balance)+' ج.م']));
    }
    // 7) المصروفات
    if(has('مصروف','مصروفات','صرفت')){
      if(u.role==='cashier')return T('المصروفات','السؤال ده للمدير أو الصاحب بس.');
      const r=api.expenses(u,{from,to,location:L});
      const tot=r.reduce((a,x)=>a+x.amount,0),by={};r.forEach(x=>by[x.category]=(by[x.category]||0)+x.amount);
      return T('المصروفات — '+per,'صرفت '+mf(tot)+' ج.م في '+r.length+' مصروف.',['النوع','المبلغ'],Object.keys(by).map(k=>[k,mf(by[k])+' ج.م']),r.length?['الإجمالي',mf(tot)+' ج.م']:null);
    }
    // 8) الربح
    if(has('ربح','ارباح','مكسب','صافي')){
      if(u.role!=='owner')return T('الأرباح','السؤال ده للصاحب بس.');
      const p=api.profit(u,{from,to,location:L});
      return T('الربح — '+per,'صافي الربح '+mf(p.net)+' ج.م: مبيعات '+mf(p.revenue)+' في '+pl(p.invoices)+'، تكلفة البضاعة '+mf(p.cogs)+'، مصروفات '+mf(p.expenses)+'.',['البند','المبلغ'],[['المبيعات ('+pl(p.invoices)+')',mf(p.revenue)+' ج.م'],['تكلفة البضاعة المباعة',mf(-p.cogs)+' ج.م'],['مجمل الربح',mf(p.gross)+' ج.م'],['المصروفات',mf(-p.expenses)+' ج.م'],['صافي الربح',mf(p.net)+' ج.م']],null,'نفس أرقام شاشة الأرباح بالظبط.');
    }
    // 9) مقارنة
    if(has('قارن','مقارنه')){
      let f1=+new Date(from),t1=+new Date(to);
      if(!(f1>0)||!isFinite(t1)||!(t1-f1>0)){t1=Date.now();f1=t1-30*864e5}
      const span=t1-f1;
      const a1=one('SELECT COUNT(*) n,COALESCE(SUM(total),0) s FROM sales WHERE ts>=? AND ts<?'+lw('location_id'),new Date(f1).toISOString(),new Date(t1).toISOString(),...la);
      const a2=one('SELECT COUNT(*) n,COALESCE(SUM(total),0) s FROM sales WHERE ts>=? AND ts<?'+lw('location_id'),new Date(f1-span).toISOString(),new Date(f1).toISOString(),...la);
      const d=a1.s-a2.s,pct=a2.s?Math.round(d/a2.s*1000)/10:0;
      return T('مقارنة','الفترة الحالية: '+mf(a1.s)+' ج.م ('+pl(a1.n)+'). اللي قبلها: '+mf(a2.s)+' ج.م ('+pl(a2.n)+'). '+(a2.s?'الفرق: '+(d>=0?'+':'')+mf(d)+' ج.م ('+(pct>=0?'+':'')+pct+'%).':'مفيش مبيعات في الفترة اللي قبلها، فمفيش مقارنة.'),['الفترة','المبيعات','فواتير'],[['الفترة الحالية',mf(a1.s)+' ج.م',a1.n],['اللي قبلها',mf(a2.s)+' ج.م',a2.n]]);
    }
    // 10) أكتر صنف بيتبيع
    if(has('افضل بايع','احسن بايع','مين باع','اكتر واحد باع','بايع شاطر','افضل كاشير','مبيعات كل كاشير','مبيعات البايعين')){
      if(u.role!=='owner')return T('مبيعات البائعين','السؤال ده للصاحب بس.');
      const mo=moNow;
      const cm=api.commissions(u,{month:mo});
      if(!cm.length)return T('مبيعات البائعين','مفيش بيانات.');
      const top=cm[0];
      return T('مبيعات البائعين — '+(per&&per!=='كل المدة'?per:mo),'الأول '+top.name+' بمبيعات '+mf(top.sales)+' ج.م في '+top.invoices+' فاتورة.',['البائع','فواتير','مبيعات','نسبة العمولة','العمولة'],cm.map(x=>[x.name,x.invoices,mf(x.sales)+' ج.م',x.pct+'%',mf(x.due)+' ج.م']));
    }
    if(has('اكتر','افضل','بيتبيع','بتتبيع','الاكثر مبيع')){
      const rows=q('SELECT p.name,SUM(l.qty) q,SUM(l.qty*l.price) amt FROM sale_lines l JOIN sales s ON s.id=l.sale_id JOIN variants v ON v.id=l.variant_id JOIN products p ON p.id=v.product_id WHERE s.ts>=? AND s.ts<? AND l.qty>0'+lw('s.location_id')+' GROUP BY p.id ORDER BY 2 DESC LIMIT 10',from,to,...la);
      if(!rows.length)return T('أكتر صنف بيتبيع','مفيش مبيعات في '+per+'.');
      return T('أكتر صنف بيتبيع — '+per,'أول صنف: '+rows[0].name+' ('+rows[0].q+' قطعة).',['الصنف','القطع','القيمة'],rows.map(x=>[x.name,x.q,mf(x.amt)+' ج.م']));
    }
    // ---------- new sections ----------
    const todayS=String(j.today||now()).slice(0,10), tmrS=new Date(new Date(todayS+'T00:00:00Z').getTime()+864e5).toISOString().slice(0,10);
    const own=u.role==='owner', mgr=u.role!=='cashier';
    const M=id=>((one('SELECT name FROM locations WHERE id=?',id)||{}).name||'');
    const moS=moNow;
    if(has('فرق تحويل','فروق تحويل','فرق التحويلات','فروق التحويلات','تحويل ناقص','نقص تحويل','ناقص من التحويل')){
      let w="t.status='done' AND l.qty_recv IS NOT NULL AND l.qty_recv<>l.qty_sent AND t.ts>=? AND t.ts<?",a=[from,to];
      if(!own){if(!u.location_id)return T('فروق التحويلات','محتاج تحدد الفرع.');w+=' AND t.to_loc=?';a.push(u.location_id)}
      const rows=q("SELECT t.no,t.ts,t.from_loc,t.to_loc,us.name sender,ru.name receiver,p.name,p.unit,l.qty_sent sent,l.qty_recv recv FROM transfer_lines l JOIN transfers t ON t.id=l.transfer_id JOIN variants v ON v.id=l.variant_id JOIN products p ON p.id=v.product_id LEFT JOIN users us ON us.id=t.user_id LEFT JOIN users ru ON ru.id=t.recv_user WHERE "+w+" ORDER BY t.ts DESC LIMIT 20",...a);
      if(!rows.length)return T('فروق التحويلات — '+per,'مفيش فروق تحويلات في '+per+'.');
      const miss=rows.reduce((x,r)=>x+(r.recv-r.sent),0);
      return T('فروق التحويلات — '+per,'في '+rows.length+' فرق، إجمالي الناقص '+Math.abs(miss)+' قطعة.',['الإذن','التاريخ','من ← إلى','الصنف','اتبعت','وصل','الفرق','حوّل','استلم'],rows.map(r=>[r.no,fd(r.ts),M(r.from_loc)+' ← '+M(r.to_loc),r.name,r.sent,r.recv,r.recv-r.sent,r.sender||'',r.receiver||'']));
    }
    if(has('في الطريق','تحويلات جايه','تحويلات جاية','تحويل جايه','تحويل جاي','مستني استلام','لسه موصلش','موصلش')){
      let rows=q("SELECT t.id,t.no,t.ts,t.from_loc,t.to_loc,us.name sender FROM transfers t LEFT JOIN users us ON us.id=t.user_id WHERE t.status='transit' ORDER BY t.ts DESC");
      if(!own&&u.location_id)rows=rows.filter(t=>t.to_loc===u.location_id||t.from_loc===u.location_id);
      if(!rows.length)return T('تحويلات في الطريق','مفيش أي تحويل في الطريق دلوقتي. كل التحويلات اتستلمت.');
      const rows2=rows.map(t=>{const l=q('SELECT l.qty_sent s,p.name FROM transfer_lines l JOIN variants v ON v.id=l.variant_id JOIN products p ON p.id=v.product_id WHERE l.transfer_id=?',t.id);
        return [t.no,fd(t.ts),M(t.from_loc)+' ← '+M(t.to_loc),t.sender||'',l.reduce((x,y)=>x+y.s,0),l.map(y=>y.name).slice(0,3).join('، ')+(l.length>3?' …':'')]});
      return T('تحويلات في الطريق','في '+rows.length+' تحويل مستني استلام، إجمالي '+rows2.reduce((x,r)=>x+r[4],0)+' قطعة.',['الإذن','التاريخ','من ← إلى','حوّل','القطع','أصناف'],rows2);
    }
    if(has('تحويل','تحويلات','نقل بضاعه','منقول')){
      let w='t.ts>=? AND t.ts<?',a=[from,to];
      if(!own&&u.location_id){w+=' AND (t.to_loc=? OR t.from_loc=?)';a.push(u.location_id,u.location_id)}
      const rows=q("SELECT t.no,t.ts,t.from_loc,t.to_loc,t.status,us.name sender,(SELECT COALESCE(SUM(qty_sent),0) FROM transfer_lines WHERE transfer_id=t.id) q FROM transfers t LEFT JOIN users us ON us.id=t.user_id WHERE "+w+" ORDER BY t.ts DESC LIMIT 20",...a);
      if(!rows.length)return T('التحويلات — '+per,'مفيش تحويلات في '+per+'.');
      const pend=rows.filter(r=>r.status==='transit').length;
      return T('التحويلات — '+per,'في '+rows.length+' تحويل، منهم '+pend+' لسه في الطريق.',['الإذن','التاريخ','من ← إلى','القطع','الحالة','حوّل'],rows.map(r=>[r.no,fd(r.ts),M(r.from_loc)+' ← '+M(r.to_loc),r.q,r.status==='transit'?'في الطريق':'تم الاستلام',r.sender||'']));
    }
    if(has('استلام','استلمت','وارد','دخل المخزن','استلامات')){
      let w='r.ts>=? AND r.ts<?',a=[from,to];
      if(!own&&u.location_id){w+=' AND r.location_id=?';a.push(u.location_id)}
      const rows=q("SELECT r.no,r.ts,r.location_id loc,s.name sup,COALESCE(SUM(CASE WHEN m.kind IN('receipt','defect_in') THEN m.qty END),0) qty,COALESCE(SUM(CASE WHEN m.kind IN('receipt','defect_in') THEN m.qty*COALESCE(m.cost,0) END),0) val FROM receipts r LEFT JOIN moves m ON m.doc_type='receipt' AND m.doc_id=r.id LEFT JOIN suppliers s ON s.id=r.supplier_id WHERE "+w+" GROUP BY r.id ORDER BY r.ts DESC LIMIT 20",...a);
      if(!rows.length)return T('استلامات البضاعة — '+per,'مفيش استلامات في '+per+'.');
      const tq=rows.reduce((x,r)=>x+r.qty,0),tv=rows.reduce((x,r)=>x+r.val,0);
      return T('استلامات البضاعة — '+per,'استلمت '+tq+' قطعة بقيمة '+mf(tv)+' ج.م في '+rows.length+' إذن.',['الإذن','التاريخ','المكان','المورد','القطع','القيمة'],rows.map(r=>[r.no,fd(r.ts),M(r.loc),r.sup||'بدون مورد',r.qty,mf(r.val)+' ج.م']),['الإجمالي','','','',tq,mf(tv)+' ج.م']);
    }
    if(has('جرد','تسويه جرد','فروق الجرد','عد البضاعه')){
      let w="m.kind='count_adj' AND m.ts>=? AND m.ts<?",a=[from,to];
      if(!own&&u.location_id){w+=' AND m.location_id=?';a.push(u.location_id)}
      const rows=q("SELECT m.ts,m.location_id loc,p.name,m.qty,us.name usr FROM moves m JOIN variants v ON v.id=m.variant_id JOIN products p ON p.id=v.product_id LEFT JOIN users us ON us.id=m.user_id WHERE "+w+" ORDER BY m.ts DESC LIMIT 20",...a);
      if(!rows.length)return T('الجرد — '+per,'مفيش فروق جرد في '+per+'.');
      const up=rows.filter(r=>r.qty>0).reduce((x,r)=>x+r.qty,0),dn=rows.filter(r=>r.qty<0).reduce((x,r)=>x-r.qty,0);
      return T('الجرد — '+per,'في '+rows.length+' تعديل جرد: زيادة '+up+' قطعة ونقص '+dn+' قطعة.',['التاريخ','المكان','الصنف','الفرق','اللي عمل'],rows.map(r=>[fd(r.ts),M(r.loc),r.name,(r.qty>0?'+':'')+r.qty,r.usr||'']));
    }
    if(has('قيمه المخزون','قيمة المخزون','راس المال','بكام المخزون','عدد الاصناف','كام صنف','قيمه البضاعه','رصيد المخزون','قيمه المخزن')){
      const rows=q("SELECT l.id,l.name,COUNT(DISTINCT CASE WHEN m.qty>0 THEN m.variant_id END) kinds,COALESCE(SUM(m.qty),0) qty,COALESCE(SUM(m.qty*COALESCE(p.cost,0)),0) cost,COALESCE(SUM(m.qty*COALESCE(p.price,0)),0) sale FROM locations l LEFT JOIN moves m ON m.location_id=l.id LEFT JOIN variants v ON v.id=m.variant_id LEFT JOIN products p ON p.id=v.product_id WHERE l.active=1 GROUP BY l.id ORDER BY l.type DESC,l.name");
      const vis=rows.filter(r=>own||!u.location_id||r.id===u.location_id);
      const tc=vis.reduce((a,r)=>a+r.cost,0),t2=vis.reduce((a,r)=>a+r.sale,0),tq=vis.reduce((a,r)=>a+r.qty,0);
      return T('قيمة المخزون'+(own?' — كل الأماكن':' — '+M(CL)),'المخزون '+tq+' قطعة، بتكلفة '+mf(tc)+' ج.م، وبيتباع بـ '+mf(t2)+' ج.م.',['المكان','عدد الأصناف','القطع','التكلفة','سعر البيع'],vis.map(r=>[r.name,r.kinds,r.qty,mf(r.cost)+' ج.م',mf(r.sale)+' ج.م']),['الإجمالي','',tq,mf(tc)+' ج.م',mf(t2)+' ج.م']);
    }
    if(has('خزينه','ورديه','ورديات','تقفيل','عهده','الدرج','درج')){
      if(!mgr)return T('الخزينة','السؤال ده للمدير أو الصاحب بس.');
      const opn=own?q("SELECT * FROM shifts WHERE status='open' ORDER BY opened_at DESC"):[api.currentShift(u,{location:CL})].filter(Boolean);
      let text='',rows=[];
      if(opn.length){const t=shiftTotals(opn[0]);text=(opn.length>1?'في '+opn.length+' ورديات مفتوحة: '+opn.map(x=>M(x.location_id)).join('، ')+'. ':'في وردية مفتوحة في '+M(opn[0].location_id)+' من '+fd(opn[0].opened_at)+'. ');
        rows=[['العهدة الافتتاحية',mf(opn[0].opening)+' ج.م'],['كاش المبيعات',mf(t.sales_cash)+' ج.م'],['عدد الفواتير',t.invoices],['مرتجعات',mf(t.returns_total)+' ج.م'],['مدفوعات عملاء كاش',mf(t.cust_payments)+' ج.م'],['مصروفات',mf(t.expenses)+' ج.م'],['المفروض في الدرج',mf(t.expected)+' ج.م']]}
      else text='مفيش وردية مفتوحة دلوقتي'+(own?' في أي فرع':' في '+M(CL))+'. ';
      let w="s.status='closed' AND s.closed_at>=? AND s.closed_at<?",a=[from,to];
      if(!own&&u.location_id){w+=' AND s.location_id=?';a.push(u.location_id)}
      const cl=q("SELECT s.closed_at,s.location_id loc,s.counted,s.expected,s.diff FROM shifts s WHERE "+w+" ORDER BY s.closed_at DESC LIMIT 10",...a);
      const dsum=cl.reduce((x,r)=>x+Math.abs(r.diff||0),0);
      text+='ورديات مقفولة في '+per+': '+cl.length+(cl.length?'، إجمالي فروق الدرج '+mf(dsum)+' ج.م.':'');
      cl.forEach(r=>rows.push([M(r.loc)+' — '+fd(r.closed_at),'عدّ '+mf(r.counted)+' / متوقع '+mf(r.expected)+' (فرق '+(r.diff>=0?'+':'')+mf(r.diff)+')']));
      return T('الخزينة والوردية',text,['البند','القيمة'],rows);
    }
    if(has('عرض','عروض','عموله','عمولات','برومو')){
      if(!mgr)return T('العروض','السؤال ده للمدير أو الصاحب بس.');
      const pr=api.listPromos(u).filter(p=>p.active);
      const act=pr.filter(p=>(p.from_d||'')<=todayS&&(p.to_d||'9')>=todayS);
      let text='في '+act.length+' عرض ساري النهارده من '+pr.length+' عرض في النظام.';
      const rows=pr.slice(0,12).map(p=>[p.name,p.pct+'%',fd(p.from_d)+' → '+fd(p.to_d),p.category||'كل الأصناف',(p.from_d||'')<=todayS&&(p.to_d||'9')>=todayS?'ساري':'مش ساري']);
      if(own){const cm=api.commissions(u,{month:moS});const due=cm.reduce((x,r)=>x+r.due,0);
        text+=' وعمولات البائعين للشهر: '+cm.filter(x=>x.pct>0).length+' بائع بإجمالي '+mf(due)+' ج.م.';
        cm.filter(x=>x.pct>0).forEach(x=>rows.push(['عمولة '+x.name,x.pct+'% من مبيعات '+mf(x.sales)+' = '+mf(x.due)+' ج.م','','','']))}
      return T('العروض والعمولات',text,['العرض','النسبة','من → إلى','الأصناف','الحالة'],rows);
    }
    if(has('موظف','موظفين','حضور','انصراف','غياب','تاخير','مرتب','مرتبات','رواتب','راتب','بصمه','اجازه','اجازات','دوام','مين موجود','موجود دلوقتي','مين في الشغل','في الشغل دلوقتي')){
      if(!mgr)return T('الموظفين','السؤال ده للمدير أو الصاحب بس.');
      let w='1=1',a=[];
      if(!own&&u.location_id){w+=' AND location_id=?';a.push(u.location_id)}
      const emps=q('SELECT id,name,job,salary,location_id FROM employees WHERE active=1 AND '+w+' ORDER BY name',...a);
      const ids=emps.map(e=>e.id);
      const at=ids.length?q('SELECT emp_id,date,in_time,out_time,leave FROM attendance WHERE date=? AND emp_id IN ('+ids.map(()=>'?').join(',')+')',todayS,...ids):[];
      const present=at.filter(x=>!x.leave&&x.in_time).length,lv=at.filter(x=>x.leave).length;
      const start=(one("SELECT v FROM settings WHERE k='shift_start'")||{v:'10:00'}).v;
      const late=at.filter(x=>!x.leave&&x.in_time&&x.in_time>start).length;
      const inside=at.filter(x=>!x.leave&&x.in_time&&!x.out_time).length;
      let text='عندك '+emps.length+' موظف شغال. النهارده '+fd(todayS)+': '+present+' حضروا (منهم '+late+' متأخر و'+inside+' لسه ما بصموش انصراف)، و'+lv+' في إجازة، و'+Math.max(0,emps.length-present-lv)+' غياب.';
      const rows=emps.slice(0,15).map(e=>{const r=at.find(x=>x.emp_id===e.id);
        return [e.name,e.job||'',r?(r.leave?'إجازة':(r.in_time||'—')+' → '+(r.out_time||'لسه موجود')):'غايب',mf(e.salary)+' ج.م']});
      if(own){const pay=api.payroll(u,{month:moS,today:todayS});const net=pay.filter(x=>x.active).reduce((x,r)=>x+r.net,0);
        const abs=pay.filter(x=>x.active).reduce((x,r)=>x+r.absent,0);text+=' وصافي المرتبات للشهر '+mf(net)+' ج.م (غياب '+abs+' يوم).'}
      return T('الموظفين والحضور',text,['الموظف','الوظيفة','حضور النهارده','المرتب'],rows);
    }
    if(has('ديفو','عيوب','عيب تصنيع','تالف')){
      const r=api.defectsBySupplier();
      if(!r.length)return T('الديفو حسب المورد','مفيش ديفو مسجل.');
      const tq=r.reduce((a,x)=>a+x.qty,0),tv=r.reduce((a,x)=>a+x.value,0);
      return T('الديفو حسب المورد','إجمالي '+tq+' قطعة ديفو بقيمة '+mf(tv)+' ج.م.',['المورد','القطع','القيمة'],r.map(x=>[x.supplier,x.qty,mf(x.value)+' ج.م']),['الإجمالي',tq,mf(tv)+' ج.م']);
    }
    if(has('مستخدم','مستخدمين','يوزر','صلاحيات','مين عنده دخول','كام كاشير','عدد الكاشير','مين الكاشير')){
      if(!own)return T('المستخدمين','السؤال ده للصاحب بس.');
      const us=q('SELECT username,name,role,location_id,active FROM users ORDER BY active DESC,role');
      const K={owner:'صاحب',manager:'مدير',cashier:'كاشير'};
      return T('المستخدمين','عندك '+us.filter(x=>x.active).length+' مستخدم شغال من '+us.length+'.',['الاسم','اسم الدخول','الصلاحية','الفرع','الحالة'],us.map(x=>[x.name,x.username,K[x.role]||x.role,x.location_id?M(x.location_id):'كل الفروع',x.active?'شغال':'موقوف']));
    }
    if(has('ملخص','واتس','واتساب')){
      if(!own)return T('ملخص اليوم','السؤال ده للصاحب بس.');
      const d=api.daySummary(u,{from:todayS,to:tmrS});
      const tq=d.branches.reduce((a,b)=>a+b.sales,0),tn=d.branches.reduce((a,b)=>a+b.invoices,0);
      return T('ملخص اليوم — '+fd(todayS),'مبيعات '+mf(tq)+' ج.م في '+tn+' فاتورة، والمستحق للموردين '+mf(d.supplier_due)+' ج.م.',['الفرع','فواتير','مبيعات','آجل','مرتجعات','مصروفات','نواقص'],d.branches.map(b=>[b.name,b.invoices,mf(b.sales)+' ج.م',mf(b.credit)+' ج.م',mf(b.returns)+' ج.م',mf(b.expenses)+' ج.م',b.low_n]),['الإجمالي',tn,mf(tq)+' ج.م','','','','']);
    }
    // 11) رصيد صنف
    if(has('كام في المخزن','كام في المخزون','المخزن','مخزون','رصيد','كام عندي','كام حبه','كام قطعه','كام مقاس')){
      const bc=(raw.match(/\d{5,}/g)||[])[0];let vids=null,pname='';
      if(bc){const v=one('SELECT * FROM variants WHERE barcode=?',bc);if(v){vids=[v.id];pname=((one('SELECT name FROM products WHERE id=?',v.product_id)||{}).name)||''}}
      if(!vids){const hit=q('SELECT id,name FROM products').map(p=>{const n=an(p.name),ws=n.split(' ').filter(w=>w.length>=3),m=ws.filter(w=>t.includes(w));return{p,id:p.id,n,ws,m,sc:m.length+(t.includes(n)?3:0)}}).filter(x=>x.m.length).sort((a,b)=>b.sc-a.sc||b.n.length-a.n.length)[0];
        if(hit){vids=q('SELECT id FROM variants WHERE product_id=?',hit.id).map(x=>x.id);pname=hit.p.name}}
      if(!vids||!vids.length)return{ok:1,title:'رصيد صنف',text:'مش لاقي الصنف ده. اكتب جزء من اسم الصنف أو الباركود بالظبط.',examples:['كام في المخزن من فستان','كام في المخزن من عباية','النواقص']};
      const rows=vids.map(id=>{const v=one('SELECT * FROM variants WHERE id=?',id);return[v.barcode||'',stock(CL,id)]});
      const tot=rows.reduce((a,x)=>a+x[1],0);
      return T('رصيد: '+pname+' — '+lnB,'الإجمالي '+tot+' قطعة في '+lnB+'.',['الباركود','الرصيد'],rows,['الإجمالي',tot]);
    }
    // 12) المبيعات
    if(has('مبيعات','بعت','بعنا','ايراد','فاتوره','فواتير','كسبنا','دخل')){
      const s=one("SELECT COUNT(*) n,COALESCE(SUM(total),0) t,COALESCE(SUM(CASE WHEN pay='credit' THEN total ELSE 0 END),0) cr,COALESCE(SUM(CASE WHEN total<0 THEN -total ELSE 0 END),0) rt FROM sales WHERE ts>=? AND ts<?"+lw('location_id'),from,to,...la);
      return T('المبيعات — '+per+' — '+ln,'بعتت '+mf(s.t)+' ج.م في '+pl(s.n)+(s.cr?'، منها آجل '+mf(s.cr)+' ج.م':'')+(s.rt?'، ومرتجعات '+mf(s.rt)+' ج.م':'')+'.',['البند','المبلغ'],[['إجمالي المبيعات',mf(s.t)+' ج.م'],['عدد الفواتير',s.n],['منها آجل',mf(s.cr)+' ج.م'],['المرتجعات',mf(s.rt)+' ج.م']],null,'الرقم ده نفس رقم شاشة الأرباح (المبيعات) لنفس المدة.');
    }
    return unk();
  };
  return api}
module.exports={make,UErr,hash,uid};
