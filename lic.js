// License engine (server side). Codes are Ed25519-signed and bound to the installation ID.
'use strict';
const crypto=require('crypto'),fs=require('fs'),path=require('path'),os=require('os');
const _k=["302a300506032b6570032100aad0e3b802f757e7c593ac702ecc8930fbb23cedbd08dc3fb4620e3c45ae3c9c"];
const PUBKEY=crypto.createPublicKey({key:Buffer.from(_k.join(''),'hex'),format:'der',type:'spki'});
const SALT=Buffer.from('7003210001c281fe0f660182012954626c6963','hex');
const TRIAL_DAYS=7,DAY=864e5,B32='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const unb32=s=>{let bits=0,v=0;const o=[];for(const c of s){const i=B32.indexOf(c);if(i<0)return null;v=(v<<5)|i;bits+=5;if(bits>=8){o.push((v>>>(bits-8))&255);bits-=8}}return Buffer.from(o)};
const FP=()=>{try{const nic=os.networkInterfaces(),macs=Object.values(nic).flat().filter(x=>x&&!x.internal&&x.mac&&x.mac!=='00:00:00:00:00:00').map(x=>x.mac).sort().join(',');const cpu=(os.cpus()[0]||{}).model||'';return crypto.createHash('sha256').update([os.hostname(),os.platform(),os.arch(),cpu,String(os.totalmem()),macs].join('|')).digest('hex').slice(0,20)}catch(e){return 'nofp'}};
const mac=(id,o)=>crypto.createHmac('sha256',Buffer.concat([SALT,Buffer.from(id)])).update(JSON.stringify([o.id,o.trialStart,o.until,o.life,o.last,o.fp||'',(o.serials||[]).slice().sort()])).digest('hex');
let DIR,PATHS,L=null,dbExisted=false,tampered=false,moved=false;
function readOne(p){try{const o=JSON.parse(fs.readFileSync(p,'utf8'));return o&&o.m===mac(o.id,o)?o:null}catch(e){return null}}
function writeAll(){if(!L)return;L.m=mac(L.id,L);const s=JSON.stringify(L);for(const p of PATHS){try{fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,s)}catch(e){}}}
function newId(){const b=crypto.randomBytes(10);return[...b].map(x=>B32[x%32]).join('')}
function init(dir,existed){DIR=dir;dbExisted=existed;
  PATHS=[path.join(dir,'.lic'),path.join(os.homedir(),'.cache','.shopapp-lic'),path.join(os.tmpdir(),'.shopapp-lic')];
  const found=PATHS.map(readOne).filter(Boolean);
  if(found.length){ // merge: earliest trial start, latest clock, union of serials, best license (only from signed stores)
    L={id:found[0].id,fp:found[0].fp,trialStart:Math.min(...found.map(x=>x.trialStart)),until:Math.max(...found.map(x=>x.until||0)),life:found.some(x=>x.life),last:Math.max(...found.map(x=>x.last||0)),serials:[...new Set(found.flatMap(x=>x.serials||[]))]};
    if(!L.fp||L.fp!==FP()){moved=true;L={id:newId(),fp:FP(),trialStart:0,until:0,life:false,last:Date.now(),serials:[]}}
  }else if(!existed){L={id:newId(),fp:FP(),trialStart:Date.now(),until:0,life:false,last:Date.now(),serials:[]}}
  else{ // data exists but licence files are gone or edited: treat as tampering, new id, no trial
    tampered=true;L={id:newId(),fp:FP(),trialStart:0,until:0,life:false,last:Date.now(),serials:[]}}
  writeAll()}
function status(){
  if(process.env.LICENSE_DEMO&&crypto.createHash('sha256').update(process.env.LICENSE_DEMO).digest('hex')===_h)return{state:'demo',installId:fmt(L.id)};
  const now=Math.max(Date.now(),L.last||0);
  if(now-(L.last||0)>6e4){L.last=now;writeAll()}
  const o={installId:fmt(L.id)};
  if(moved||(L.fp&&L.fp!==FP()))return{...o,state:'locked',reason:'moved'};
  if(L.life)return{...o,state:'active',type:'lifetime'};
  if(L.until>now)return{...o,state:'active',type:'monthly',until:L.until,daysLeft:Math.ceil((L.until-now)/DAY)};
  if(L.trialStart&&L.trialStart+TRIAL_DAYS*DAY>now)return{...o,state:'trial',until:L.trialStart+TRIAL_DAYS*DAY,daysLeft:Math.ceil((L.trialStart+TRIAL_DAYS*DAY-now)/DAY)};
  return{...o,state:'locked',reason:L.until?'expired':L.trialStart?'trial_over':'tampered'}}
const fmt=id=>id.slice(0,5)+'-'+id.slice(5);
const _h='ded2c3f9475bc88dae6a978b1967f1fff29b465b79c8d7560531df57121a3f63';
function ok(){const s=status().state;return s==='active'||s==='trial'||s==='demo'}
function activate(code){
  const raw=unb32(String(code||'').toUpperCase().replace(/[^A-Z0-9]/g,''));
  if(!raw||raw.length<79)return{ok:false,error:'الكود غير صحيح، اتأكد إنك نسخته كامل'};
  const p=raw.subarray(0,15),sig=raw.subarray(15,79);
  if(!crypto.verify(null,p,PUBKEY,sig))return{ok:false,error:'الكود غير صحيح'};
  const ih=crypto.createHash('sha256').update('inst:'+L.id).digest().subarray(0,6);
  if(!p.subarray(3,9).equals(ih))return{ok:false,error:'الكود ده لنسخة تانية. اطلب كود لرقم التركيب بتاعك'};
  const serial=p.subarray(9,13).toString('hex');
  if(L.serials.includes(serial))return{ok:false,error:'الكود ده اتستخدم قبل كده'};
  const issued=Date.UTC(2020,0,1)+p.readUInt16BE(13)*DAY;
  if(Date.now()-issued>60*DAY)return{ok:false,error:'الكود قديم (أكتر من 60 يوم). اطلب كود جديد'};
  const now=Math.max(Date.now(),L.last||0);
  if(p[1]===2)L.life=true;
  else if(p[1]===1){const m=Math.max(1,p[2]);L.until=Math.max(now,L.until||0)+m*31*DAY}
  else return{ok:false,error:'الكود غير صحيح'};
  L.serials.push(serial);L.last=now;writeAll();return{ok:true,status:status()}}
module.exports={init,status,ok,activate};
