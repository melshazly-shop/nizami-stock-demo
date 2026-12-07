// Synthetic activity for the public demo only (PUBLIC_DEMO mode, fresh database).
// Runs right after seedDemo() so the marketing demo always opens with live-looking,
// fully invented numbers. No real shop data is ever created or copied here.
module.exports=(C)=>{
  const U=(id,name,role,loc)=>({id,name,role,location_id:loc});
  const owner=U('u1','صاحب المحل','owner',null), mgr=U('u2','مدير فرع 1','manager','b1'), cash=U('u3','كاشير 1','cashier','b1');
  const vs=C.q("SELECT v.id,v.size,v.color,p.name FROM variants v JOIN products p ON p.id=v.product_id ORDER BY p.name,v.size");
  const pick=(name,i)=>{const a=vs.filter(x=>x.name===name);return (a[i%a.length]||{}).id};
  const vB=pick('بلوزة قطن',0), vB2=pick('بلوزة قطن',1), vD=pick('فستان سهرة',0), vJ=pick('بنطلون جينز',0), vJ2=pick('بنطلون جينز',1);
  if(!vB||!vD||!vJ)return;
  const cuid=()=>'D'+Math.random().toString(36).slice(2,8).toUpperCase();
  // sell at the same price the app computes (promo included) so no line looks like a price override
  const PP=id=>{const pr=C.promoFor(id);if(pr)return pr.price;const r=C.q('SELECT p.price pr FROM variants v JOIN products p ON p.id=v.product_id WHERE v.id=?',id);return (r[0]||{}).pr};
  const pB=PP(vB),pD=PP(vD),pJ=PP(vJ),pJ2=PP(vJ2);
  C.receive(owner,{location:'w0',supplier:'s1',note:'توريد شتاء',items:[{variantId:vB,qty:24,cost:90},{variantId:vB2,qty:12,cost:90,defect:1},{variantId:vD,qty:10,cost:400}]});
  const t1=C.transfer(owner,{from:'w0',to:'b1',items:[{variantId:vB,qty:6},{variantId:vJ,qty:4}]});
  C.receiveTransfer(mgr,{id:t1.id,lines:[{variantId:vB,qty:6},{variantId:vJ,qty:4}]});
  C.transfer(owner,{from:'w0',to:'b2',items:[{variantId:vD,qty:3}]});
  C.sale(mgr,{location:'b1',items:[{variantId:vB,qty:2,price:pB}],pay:'cash',paid:2*pB,cuid:cuid()});
  C.sale(mgr,{location:'b1',items:[{variantId:vD,qty:1,price:pD}],discount:50,pay:'wallet',paid:pD-50,cuid:cuid()});
  C.sale(mgr,{location:'b1',items:[{variantId:vJ,qty:1,price:pJ}],pay:'instapay',paid:pJ,cuid:cuid()});
  C.sale(owner,{location:'b2',items:[{variantId:vB,qty:1,price:pB},{variantId:vJ2,qty:1,price:pJ2}],pay:'cash',paid:pB+pJ2,cuid:cuid()});
  C.sale(mgr,{location:'b1',items:[{variantId:vD,qty:1,price:pD}],pay:'credit',paid:300,customer:'c1',cuid:cuid()});
  C.addExpense(mgr,{location:'b1',category:'كهربا',amount:350,note:'فاتورة الشهر'});
  C.addExpense(owner,{location:'b2',category:'نظافة',amount:150,note:'مستلزمات'});
  C.openShift(cash,{location:'b1',opening:500});
  C.closeShift(cash,{location:'b1',counted:480});
  const inv=C.inventory('b2')||[];
  const tgt=inv.find(x=>x.vid===vJ2)||inv[0];
  if(tgt)C.stocktake(owner,{location:'b2',counts:[{variantId:tgt.vid,counted:Math.max(0,(+tgt.bal||0)-2)}]});
  C.writeoff(mgr,{location:'b1',variantId:vB,qty:1,reason:'قطعة مقطوعة'});
};
