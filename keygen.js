// توليد كود تفعيل لعميل — أداة المطوّر، مش جزء من البرنامج اللي بيتباع.
// الاستخدام:  node keygen.js <رقم التركيب> <عدد الشهور|life>
// المفتاح الخاص لازم يكون بره أي ريبو: مساره من KEYFILE أو ../license/priv.pem
'use strict';
const crypto=require('crypto'),fs=require('fs'),path=require('path');
const B32='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const b32=buf=>{let bits=0,v=0,o='';for(const x of buf){v=(v<<8)|x;bits+=8;while(bits>=5){o+=B32[(v>>>(bits-5))&31];bits-=5}}if(bits>0)o+=B32[(v<<(5-bits))&31];return o};
const keyFile=process.env.KEYFILE||path.join(__dirname,'..','license','priv.pem');
let priv;try{priv=fs.readFileSync(keyFile,'utf8')}catch(e){console.error('مفيش مفتاح خاص في: '+keyFile);process.exit(1)}

if(process.argv[2]==='--rotate'){
  const crypto=require('crypto'),fsx=require('fs'),pathx=require('path');
  const dir=pathx.dirname(process.env.KEYFILE||pathx.join(__dirname,'..','license','priv.pem'));
  const cur=process.env.KEYFILE||pathx.join(dir,'priv.pem');
  const stamp=new Date().toISOString().slice(0,10);
  if(fsx.existsSync(cur))fsx.copyFileSync(cur,pathx.join(dir,'priv-OLD-'+stamp+'.pem'));
  const {publicKey,privateKey}=crypto.generateKeyPairSync('ed25519');
  fsx.writeFileSync(cur,privateKey.export({format:'pem',type:'pkcs8'}),{mode:0o600});
  const pub=publicKey.export({format:'der',type:'spki'}).toString('hex');
  fsx.writeFileSync(pathx.join(dir,'pub.hex'),pub);
  console.log('NEWPUB='+pub);
  console.log('حط المفتاح ده في lic.js مكان القديم، وارفع بناء جديد.');
  process.exit(0);
}

const [idArg,term]=process.argv.slice(2);
const id=String(idArg||'').replace(/[^A-Z0-9]/gi,'').toUpperCase();
if(id.length<10){console.error('اكتب رقم التركيب كامل، مثال: ABCDE-FGHIJ');process.exit(1)}
const life=String(term||'').toLowerCase()==='life';
const months=life?0:Math.max(1,Math.min(255,parseInt(term||'1',10)||1));
const day=Math.floor((Date.now()-Date.UTC(2020,0,1))/864e5);
const p=Buffer.alloc(15);
p[0]=1;p[1]=life?2:1;p[2]=months;
crypto.createHash('sha256').update('inst:'+id).digest().subarray(0,6).copy(p,3);
crypto.randomBytes(4).copy(p,9);
p.writeUInt16BE(day&0xffff,13);
const sig=crypto.sign(null,p,crypto.createPrivateKey(priv));
console.log(b32(Buffer.concat([p,sig])).match(/.{1,5}/g).join('-'));
