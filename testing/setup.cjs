'use strict';
const fs=require('node:fs'), path=require('node:path'), cp=require('node:child_process'), net=require('node:net');
const win=process.platform==='win32';
const root=path.resolve(__dirname,'..'), work=path.join(__dirname,'.local');
function run(cwd,program,args){
 const r=cp.spawnSync(program,args,{cwd,stdio:'inherit',windowsHide:true});
 if(r.error) throw r.error;
 if(r.status!==0)throw Error(path.basename(program)+' failed, code '+r.status+'. Xem dong loi phia tren.');
}
function install(dir){
 console.log('Cai thu vien tai '+dir);
 if(win)run(dir,'cmd.exe',['/d','/c','npm ci --no-audit --no-fund --include=optional']);
 else run(dir,'npm',['ci','--no-audit','--no-fund','--include=optional']);
}
function prepare(type){
 if(!['win32','linux'].includes(process.platform)||process.arch!=='x64'||Number(process.versions.node.split('.')[0])<22)throw Error('Can Node.js 24 LTS x64 tren Windows x64 hoac Linux x64.');
 const src=path.join(root,type),dir=path.join(work,type);
 if(!fs.existsSync(path.join(src,'package-lock.json')))throw Error('Dat thu muc testing canh backend va frontend trong repo.');
 fs.mkdirSync(dir,{recursive:true});
 if(fs.readdirSync(dir).some(x=>x.startsWith('.env')))throw Error('Co file .env trong ban sao QA. Hay dung ban giai nen sach.');
 for(const n of ['src','package.json','package-lock.json',...(type==='backend'?['prisma','prisma.config.ts']:['public','next.config.mjs','jsconfig.json'])]){
  fs.cpSync(path.join(src,n),path.join(dir,n),{recursive:true});
 }
 install(dir);return dir;
}
const free=port=>new Promise((ok,fail)=>{
 const s=net.createServer();s.once('error',()=>fail(Error('Cong '+port+' dang ban. Dung phien local cu roi thu lai.')));
 s.listen(port,'127.0.0.1',()=>s.close(ok));
});
module.exports={prepare,win,free,work,run,install};
