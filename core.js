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
  return {db,fresh};
}
function make(file){
  const {db,fresh}=open(file);
  const q=(sql,...a)=>db.prepare(sql).all(...a),one=(sql,...a)=>db.prepare(sql).get(...a),run=(sql,...a)=>db.prepare(sql).run(...a);
  let depth=0;const tx=f=>{if(depth)return f();depth=1;db.exec('BEGIN');try{const r=f();db.exec('COMMIT');depth=0;return r}catch(e){depth=0;try{db.exec('ROLLBACK')}catch(x){}throw e}};
  const next=k=>{run('INSERT INTO seq(k,n) VALUES(?,1) ON CONFLICT(k) DO UPDATE SET n=n+1',k);return one('SELECT n FROM seq WHERE k=?',k).n};
  const log=(u,action,detail)=>run('INSERT INTO audit(ts,user_id,action,detail) VALUES(?,?,?,?)',now(),u&&u.id||null,action,detail||'');
  const stock=(loc,v)=>{const r=one('SELECT COALESCE(SUM(qty),0) s FROM moves WHERE location_id=? AND variant_id=?',loc,v);return r.s};
  const move=(o)=>run('INSERT INTO moves(ts,location_id,variant_id,qty,kind,doc_type,doc_id,supplier_id,user_id,reason,cost) VALUES(?,?,?,?,?,?,?,?,?,?,?)',o.ts||now(),o.loc,o.v,o.qty,o.kind,o.doc_type||null,o.doc_id||null,o.supplier||null,o.user||null,o.reason||null,o.cost==null?null:o.cost);
  const loc=id=>{const l=one('SELECT * FROM locations WHERE id=? AND active=1',id);if(!l)err('المكان غير موجود');return l};
  const variant=id=>{const v=one('SELECT * FROM variants WHERE id=?',id);if(!v)err('الصنف غير موجود');return v};
  const canSee=(u,l)=>u.role==='owner'||!u.location_id||u.location_id===l||(u.role==='manager'&&false);
  const need=(u,r)=>{const R={cashier:0,manager:1,owner:2};if(R[u.role]<R[r])err('الصلاحية مش كفاية',r)};
  const api={db,fresh,q,one,run,tx,stock,uid,hash,UErr,err};

  api.login=(username,pin)=>{const u=one('SELECT * FROM users WHERE username=? AND pin_hash=? AND active=1',username,hash(pin));if(!u)return null;const t=crypto.randomBytes(16).toString('hex');run('INSERT INTO sessions(t,user_id) VALUES(?,?)',t,u.id);return t};
  api.userByToken=t=>{const s=one('SELECT user_id FROM sessions WHERE t=?',t||'');return s?one('SELECT * FROM users WHERE id=?',s.user_id):null};

  api.receive=(u,{location,supplier,items,note})=>tx(()=>{need(u,'manager');loc(location);if(!items||!items.length)err('مفيش أصناف');
    const id=uid(),no=next('rc');run('INSERT INTO receipts(id,no,ts,location_id,supplier_id,user_id,note) VALUES(?,?,?,?,?,?,?)',id,no,now(),location,supplier||null,u.id,note||'');
    for(const it of items){const qn=+it.qty;if(!(qn>0))err('الكمية لازم تكون أكبر من صفر');const v=variant(it.variantId);const sup=supplier||one('SELECT supplier_id s FROM products WHERE id=?',v.product_id).s;
      move({loc:location,v:v.id,qty:qn,kind:'receipt',doc_type:'receipt',doc_id:id,supplier:sup,user:u.id,cost:it.cost});}
    log(u,'استلام بضاعة','إذن '+no);return{id,no}});

  api.sale=(u,{location,items,discount,pay,paid,cuid,cno,date,off,refSale})=>tx(()=>{
    location=location||u.location_id;loc(location);if(!canSee(u,location))err('مش مسموح بالفرع ده');
    if(cuid){const d=one('SELECT id,no FROM sales WHERE cuid=?',cuid);if(d)return{...d,dup:1}}
    if(!items||!items.length)err('الفاتورة فاضية');
    let sub=0;const lines=[];const cum={};
    for(const it of items){const v=variant(it.variantId),p=one('SELECT * FROM products WHERE id=?',v.product_id);const qn=+it.qty;if(!qn)continue;
      const price=it.price!=null?+it.price:p.price;
      if(qn>0){cum[v.id]=(cum[v.id]||0)+qn;if(cum[v.id]>stock(location,v.id)&&!off)err('الكمية غير متاحة: '+p.name+' '+v.size+' '+v.color)}
      sub+=price*qn;lines.push({v,p,qn,price,defect:it.defect?1:0})}
    const disc=Math.min(Math.max(+discount||0,0),Math.max(sub,0));
    if(sub>0&&disc>sub*CAP[u.role]+1e-9)err('الخصم أكبر من المسموح ليك',u.role==='cashier'?'manager':'owner');
    const total=sub-disc,pd=paid==null||paid===''?total:+paid;if(sub>0&&pd<total-1e-9&&pay!=='credit')err('المدفوع أقل من الإجمالي');
    const id=uid(),no=next('inv');
    run('INSERT INTO sales(id,no,cuid,ts,location_id,user_id,total,discount,paid,pay,ref_sale,offline) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',id,no,cuid||null,date||now(),location,u.id,total,disc,pd,pay||'cash',refSale||null,off?1:0);
    for(const l of lines){run('INSERT INTO sale_lines(sale_id,variant_id,qty,price,cost,defect) VALUES(?,?,?,?,?,?)',id,l.v.id,l.qn,l.price,l.p.cost,l.defect);
      if(l.qn>0)move({loc:location,v:l.v.id,qty:-l.qn,kind:'sale',doc_type:'sale',doc_id:id,user:u.id,cost:l.p.cost,supplier:l.p.supplier_id});
      else if(l.defect)move({loc:location,v:l.v.id,qty:-l.qn,kind:'defect_in',doc_type:'sale',doc_id:id,user:u.id,cost:l.p.cost,supplier:l.p.supplier_id,reason:'عيب مصنع'});
      else move({loc:location,v:l.v.id,qty:-l.qn,kind:'return_in',doc_type:'sale',doc_id:id,user:u.id,cost:l.p.cost,supplier:l.p.supplier_id});}
    return{id,no,total,change:Math.max(0,pd-total)}});

  api.transfer=(u,{from,to,items})=>tx(()=>{need(u,'manager');loc(from);loc(to);if(from===to)err('نفس المكان');if(!items||!items.length)err('مفيش أصناف');
    const id=uid(),no=next('tr');run('INSERT INTO transfers(id,no,ts,from_loc,to_loc,status,user_id) VALUES(?,?,?,?,?,?,?)',id,no,now(),from,to,'done',u.id);
    for(const it of items){const qn=+it.qty;if(!(qn>0))err('الكمية لازم تكون أكبر من صفر');if(qn>stock(from,it.variantId))err('الرصيد مش كفاية للتحويل');
      move({loc:from,v:it.variantId,qty:-qn,kind:'transfer_out',doc_type:'transfer',doc_id:id,user:u.id});move({loc:to,v:it.variantId,qty:qn,kind:'transfer_in',doc_type:'transfer',doc_id:id,user:u.id})}
    log(u,'تحويل','إذن '+no);return{id,no}});

  api.writeoff=(u,{location,variantId,qty,reason})=>tx(()=>{need(u,'manager');loc(location);const qn=+qty;if(!(qn>0))err('الكمية غلط');if(!reason)err('اكتب السبب');if(qn>stock(location,variantId))err('الرصيد مش كفاية');
    move({loc:location,v:variantId,qty:-qn,kind:'writeoff',user:u.id,reason});log(u,'هالك',reason);return{ok:1}});

  api.countAdjust=(u,{location,variantId,counted})=>tx(()=>{need(u,'manager');loc(location);const cur=stock(location,variantId),d=+counted-cur;if(d!==0){move({loc:location,v:variantId,qty:d,kind:'count_adj',user:u.id,reason:'جرد'});log(u,'تسوية جرد','فرق '+d)}return{diff:d}});

  api.supplierReturn=(u,{location,variantId,qty,supplier,reason})=>tx(()=>{need(u,'manager');loc(location);const qn=+qty;if(qn>stock(location,variantId))err('الرصيد مش كفاية');
    move({loc:location,v:variantId,qty:-qn,kind:'supplier_return',user:u.id,supplier,reason:reason||'مرتجع للمورد'});return{ok:1}});

  // Shortage view: for a location, every variant at or below its minimum, with other locations' balances
  api.shortages=(location)=>{const locs=q('SELECT id,name,type FROM locations WHERE active=1');
    const rows=q(`SELECT v.id vid,v.size,v.color,v.barcode,v.min_qty,p.name,p.supplier_id,COALESCE((SELECT SUM(qty) FROM moves m WHERE m.variant_id=v.id AND m.location_id=?),0) bal FROM variants v JOIN products p ON p.id=v.product_id`,location);
    return rows.filter(r=>r.bal<=r.min_qty).map(r=>{const others=locs.filter(l=>l.id!==location).map(l=>({id:l.id,name:l.name,type:l.type,qty:stock(l.id,r.vid)})).filter(o=>o.qty>0);
      return{...r,need:Math.max(0,r.min_qty+1-r.bal),others}}).sort((a,b)=>a.bal-b.bal)};

  // Inventory: per variant and location: received total, operation count, current balance
  api.inventory=(location)=>q(`SELECT v.id vid,p.name,v.size,v.color,v.barcode,
    COALESCE(SUM(CASE WHEN m.kind IN('receipt','opening','transfer_in') THEN m.qty END),0) received,
    COUNT(m.id) ops, COALESCE(SUM(m.qty),0) bal, v.min_qty
    FROM variants v JOIN products p ON p.id=v.product_id LEFT JOIN moves m ON m.variant_id=v.id AND m.location_id=? GROUP BY v.id ORDER BY p.name,v.size`,location);

  api.defectsBySupplier=()=>q(`SELECT COALESCE(s.name,'بدون مورد') supplier,COUNT(*) moves,SUM(m.qty) qty,SUM(m.qty*COALESCE(m.cost,0)) value FROM moves m LEFT JOIN suppliers s ON s.id=m.supplier_id WHERE m.kind='defect_in' GROUP BY m.supplier_id`);

  api.seedDemo=()=>tx(()=>{
    run("INSERT INTO settings(k,v) VALUES('shop','محل الأناقة') ON CONFLICT(k) DO NOTHING");
    for(const [id,n,t] of [['w0','المخزن الرئيسي','warehouse'],['b1','الفرع الأول','branch'],['b2','الفرع الثاني','branch']])run('INSERT OR IGNORE INTO locations(id,name,type) VALUES(?,?,?)',id,n,t);
    for(const [id,n,r,l] of [['u1','صاحب المحل','owner',null],['u2','مدير فرع 1','manager','b1'],['u3','كاشير 1','cashier','b1']])run('INSERT OR IGNORE INTO users(id,username,name,role,pin_hash,location_id) VALUES(?,?,?,?,?,?)',id,['owner','manager','cashier'][+id[1]-1],n,r,hash('1234'),l);
    run("INSERT OR IGNORE INTO suppliers(id,name,kind) VALUES('s1','مصنع النيل','factory'),('s2','مكتب الأمل للتوريد','office')");
    const demo=[['بلوزة قطن','بلوزات',90,150,'s1',['S','M','L'],['أبيض','أسود']],['فستان سهرة','فساتين',400,790,'s2',['M','L'],['أحمر','أزرق']],['بنطلون جينز','بناطيل',200,390,'s1',['38','40','42'],['أزرق']]];
    let bc=100000;for(const [n,c,cost,price,sup,sz,cl] of demo){const pid=uid();run('INSERT INTO products(id,name,category,cost,price,supplier_id) VALUES(?,?,?,?,?,?)',pid,n,c,cost,price,sup);
      for(const s of sz)for(const k of cl){const vid=uid();run('INSERT INTO variants(id,product_id,size,color,barcode,min_qty) VALUES(?,?,?,?,?,2)',vid,pid,s,k,String(++bc));
        move({loc:'w0',v:vid,qty:20,kind:'opening',supplier:sup,cost});move({loc:'b1',v:vid,qty:(bc*7)%9,kind:'opening',cost});move({loc:'b2',v:vid,qty:(bc*5)%7+1,kind:'opening',cost})}}});
  api.saveItem=(u,{id,name,category,price,cost,supplier_id,variants})=>tx(()=>{need(u,'manager');name=String(name||'').trim();if(!name)err('اكتب اسم الصنف');price=+price;if(!(price>=0))err('السعر غلط');
    if(!variants||!variants.length)err('ضيف مقاس واحد على الأقل');const sup=supplier_id||null;let pid=id;
    if(pid){if(!one('SELECT 1 x FROM products WHERE id=?',pid))err('الصنف غير موجود');run('UPDATE products SET name=?,category=?,price=?,cost=?,supplier_id=? WHERE id=?',name,category||'',price,+cost||0,sup,pid)}
    else{pid=uid();run('INSERT INTO products(id,name,category,price,cost,supplier_id) VALUES(?,?,?,?,?,?)',pid,name,category||'',price,+cost||0,sup)}
    const maxBc=()=>one("SELECT COALESCE(MAX(CAST(barcode AS INTEGER)),100000) m FROM variants WHERE barcode GLOB '[0-9]*'").m;
    for(const v of variants){let bc=String(v.barcode||'').trim();const mq=Number.isFinite(+v.min_qty)&&v.min_qty!==''?+v.min_qty:2;
      if(v.id){const o=one('SELECT * FROM variants WHERE id=? AND product_id=?',v.id,pid);if(!o)err('مقاس غلط');if(!bc)bc=o.barcode;
        if(one('SELECT 1 x FROM variants WHERE barcode=? AND id<>?',bc,v.id))err('الباركود '+bc+' مستخدم قبل كده');
        run('UPDATE variants SET size=?,color=?,barcode=?,min_qty=? WHERE id=?',v.size||'',v.color||'',bc,mq,v.id)}
      else{if(!bc)bc=String(maxBc()+1);if(one('SELECT 1 x FROM variants WHERE barcode=?',bc))err('الباركود '+bc+' مستخدم قبل كده');
        run('INSERT INTO variants(id,product_id,size,color,barcode,min_qty) VALUES(?,?,?,?,?,?)',uid(),pid,v.size||'',v.color||'',bc,mq)}}
    log(u,'saveItem',pid+' '+name);return {id:pid}});
  api.stocktake=(u,{location,counts,zeroOthers,preview})=>tx(()=>{need(u,'manager');loc(location);const seen={};for(const c of counts||[])seen[c.variantId]=(seen[c.variantId]||0)+(+c.counted||0);
    const ids=zeroOthers?q('SELECT id FROM variants').map(r=>r.id):Object.keys(seen);const diffs=[];
    for(const id of ids){const v=variant(id);const cur=stock(location,id),cn=seen[id]||0;if(cn!==cur)diffs.push({variantId:id,system:cur,counted:cn,diff:cn-cur})}
    if(!preview){for(const d of diffs)move({loc:location,v:d.variantId,qty:d.diff,kind:'count_adj',user:u.id,reason:'جرد'});log(u,'جرد',diffs.length+' فرق')}
    return{diffs,applied:preview?0:diffs.length}});
  api.supplierReturnBatch=(u,{location,supplier,items,reason})=>tx(()=>{need(u,'manager');if(!supplier)err('اختار المورد');if(!items||!items.length)err('مفيش أصناف');
    for(const i of items)api.supplierReturn(u,{location,variantId:i.variantId,qty:i.qty,supplier,reason});return{ok:items.length}});
  api.importItems=(u,{location,rows})=>tx(()=>{need(u,'manager');if(location)loc(location);if(!rows||!rows.length)err('الملف فاضي');if(rows.length>5000)err('الملف كبير، قسمه');let np=0,nv=0,uv=0,nq=0;
    const maxBc=()=>one("SELECT COALESCE(MAX(CAST(barcode AS INTEGER)),100000) m FROM variants WHERE barcode GLOB '[0-9]*'").m;
    for(const [i,r] of rows.entries()){const name=String(r.name||'').trim();if(!name)err('سطر '+(i+2)+': الاسم فاضي');const price=+r.price;if(!(price>=0))err('سطر '+(i+2)+': السعر غلط');
      let p=one('SELECT * FROM products WHERE name=?',name);let sup=null;if(r.supplier){const s=one('SELECT id FROM suppliers WHERE name=?',String(r.supplier).trim());sup=s?s.id:null}
      if(!p){const pid=uid();run('INSERT INTO products(id,name,category,price,cost,supplier_id) VALUES(?,?,?,?,?,?)',pid,name,r.category||'',price,+r.cost||0,sup);p={id:pid};np++}
      else run('UPDATE products SET price=?,category=COALESCE(NULLIF(?,\'\'),category),cost=CASE WHEN ?>0 THEN ? ELSE cost END,supplier_id=COALESCE(?,supplier_id) WHERE id=?',price,r.category||'',+r.cost||0,+r.cost||0,sup,p.id);
      const size=String(r.size||'').trim(),color=String(r.color||'').trim();let bc=String(r.barcode||'').trim();
      let v=bc?one('SELECT * FROM variants WHERE barcode=?',bc):one('SELECT * FROM variants WHERE product_id=? AND size=? AND color=?',p.id,size,color);
      const mq=Number.isFinite(+r.min_qty)&&r.min_qty!==''&&r.min_qty!=null?+r.min_qty:2;let vid;
      if(v){if(v.product_id!==p.id)err('سطر '+(i+2)+': الباركود '+bc+' تابع لصنف تاني');run('UPDATE variants SET size=?,color=?,min_qty=? WHERE id=?',size,color,mq,v.id);vid=v.id;uv++}
      else{vid=uid();if(!bc)bc=String(maxBc()+1);run('INSERT INTO variants(id,product_id,size,color,barcode,min_qty) VALUES(?,?,?,?,?,?)',vid,p.id,size,color,bc,mq);nv++}
      const qn=Math.floor(+r.qty);if(location&&qn>0){move({loc:location,v:vid,qty:qn,kind:'opening',user:u.id,reason:'رصيد افتتاحي (استيراد)'});nq+=qn}}
    log(u,'استيراد أصناف',rows.length+' سطر');return{rows:rows.length,newProducts:np,newVariants:nv,updated:uv,qty:nq}});
  return api}
module.exports={make,UErr,hash,uid};
