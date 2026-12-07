// Restores nizami.db from a private HF dataset (when configured), then starts the server.
const fs=require('fs'),path=require('path');
const PUBLIC=fs.existsSync(path.join(__dirname,'PUBLIC_DEMO'));
const DIR=process.env.DATA_DIR||path.join(__dirname,PUBLIC?'data-public':'data');fs.mkdirSync(DIR,{recursive:true});
const FILE=path.join(DIR,'nizami.db'),REPO=PUBLIC?null:process.env.HF_DATA_REPO,TOK=PUBLIC?null:process.env.HF_TOKEN;
(async()=>{if(REPO&&TOK&&!fs.existsSync(FILE)){
  try{const r=await fetch('https://huggingface.co/datasets/'+REPO+'/resolve/main/nizami-db.b64.txt',{headers:{authorization:'Bearer '+TOK}});
    if(r.ok){fs.writeFileSync(FILE,Buffer.from((await r.text()).trim(),'base64'));console.log('restored db from HF dataset')}else console.log('no remote db yet:',r.status)}catch(e){console.log('restore failed:',e.message)}}
 require('./server.js');})();
