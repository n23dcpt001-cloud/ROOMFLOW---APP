'use strict';
// Local-only QA launcher. Traffic and sample mail stay on the loopback interface.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {prepare,win,free,work,run,install}=require('./setup.cjs');
const rnd=()=>crypto.randomBytes(32).toString('hex');
let pg,db,up=false,ending=false,api,mail,received=0;
function quit(code=0){
 if(ending)return;
 ending=true;
 if(api)api.close();
 if(mail)mail.close();
 if(up)try{run(work,pg,['stop','-D',db,'-m','fast','-w']);}catch(e){console.error(e.message);code=1;}
 console.log('Da dung. Du lieu QA nam trong testing/.local, khong day len Git.');
 process.exit(code);
}
async function main(){
 for(const port of [5000,5441,2525])await free(port);
 console.log('1/4  Chuan bi ban sao backend va bo kiem thu.');
 process.env.NO_PROXY='localhost,127.0.0.1,::1';process.env.no_proxy=process.env.NO_PROXY;
 const runner=path.join(__dirname,'runner');
 const pw=rnd();
 Object.assign(process.env,{NODE_ENV:'development',DATABASE_URL:'postgresql://rfqa:'+pw+'@127.0.0.1:5441/postgres',
 JWT_SECRET:rnd(),JWT_REFRESH_SECRET:rnd(),JWT_ACCESS_EXPIRES_IN:'1h',JWT_REFRESH_EXPIRES_IN:'7d',
 CLIENT_URL:'http://localhost:3000',SMTP_HOST:'127.0.0.1',SMTP_PORT:'2525',SMTP_SECURE:'false',
 SMTP_USER:'qa@example.com',SMTP_PASS:rnd(),MAIL_FROM:'RoomFlow QA <qa@example.com>',PORT:'5000'});
 const be=prepare('backend');
 install(runner);
 const bin=name=>path.join(runner,'node_modules','@embedded-postgres',win?'windows-x64':'linux-x64','native','bin',name+(win?'.exe':''));
 if(!fs.existsSync(bin('postgres')))throw Error('Thieu PostgreSQL nhung. Kiem tra npm va ket noi mang.');
 pg=bin('pg_ctl');
 const tmp=fs.mkdtempSync(path.join(work,'db-'));db=path.join(tmp,'data');
 const pwfile=path.join(tmp,'pw');
 console.log('2/4  Tao PostgreSQL tam, rieng cho lan chay nay.');
 fs.writeFileSync(pwfile,pw+'\n',{mode:0o600});
 try{run(work,bin('initdb'),['-D',db,'--locale=C','-E','UTF8','-U','rfqa','--auth=scram-sha-256','--pwfile='+pwfile]);}
 finally{fs.rmSync(pwfile,{force:true});}
 fs.appendFileSync(path.join(db,'postgresql.conf'),"\nlisten_addresses = '127.0.0.1'\nport = 5441\nunix_socket_directories = ''\n");
 run(work,pg,['start','-D',db,'-l',path.join(tmp,'db.log'),'-w']);up=true;
 process.once('SIGINT',()=>quit());process.once('SIGTERM',()=>quit());
 console.log('3/4  Chuan bi bang va API.');
 const prisma=path.join(be,'node_modules/prisma/build/index.js');
 run(be,process.execPath,[prisma,'generate']);run(be,process.execPath,[prisma,'migrate','deploy']);
 const {SMTPServer}=require('./runner/node_modules/smtp-server');
 mail=new SMTPServer({disabledCommands:['STARTTLS'],allowInsecureAuth:true,disableReverseLookup:true,
 onAuth(a,s,cb){cb(null,{user:'local'});},
 onData(st,s,cb){st.once('end',()=>{received++;cb();});st.resume();}});
 await new Promise((ok,fail)=>{mail.once('error',fail);mail.listen(2525,'127.0.0.1',ok);});
 process.chdir(be);
 const app=require(path.join(be,'src/app.js'));
 await new Promise((ok,fail)=>{api=app.listen(5000,'127.0.0.1',ok);api.once('error',fail);});
 console.log('4/4  Chay collection tu dong bang Newman...');
 const newman=require('./runner/node_modules/newman');
 const collection=require('./postman/RoomFlow.postman_collection.json');
 const sum=await new Promise((ok,fail)=>newman.run({collection,reporters:[],timeoutRequest:30000,iterationCount:1},(err,s)=>err?fail(err):ok(s)));
 const rows=sum.run.executions.map(x=>[x.item.name.split(' ')[0],x.response?.code??0,(x.assertions||[]).length,(x.assertions||[]).filter(a=>a.error).length]);
 const st=sum.run.stats,ok=rows.length===100&&st.assertions.total===292&&!sum.run.failures.length&&received===2;
 const headline='Requests '+st.requests.total+' / Assertions '+st.assertions.total+' / Failures '+sum.run.failures.length+' / Local emails '+received;
 const name='run-'+Date.now()+'.txt';
 fs.writeFileSync(path.join(__dirname,'results',name),[new Date().toISOString(),process.platform+' '+process.arch+' Node '+process.version,'Localhost + PostgreSQL + SMTP test',headline,ok?'PASS':'CHECK','ID HTTP Assertions Failed',...rows.map(r=>r.join(' ')),...sum.run.failures.map(f=>(f.source?.name||'').split(' ')[0]+' '+f.error.name)].join('\n')+'\n');
 console.log('\n'+headline+'\n'+(ok?'PASS':'CHECK')+'  testing/results/'+name);
 console.log('API READY   http://localhost:5000/api/health');
 console.log('Giu cua so nay de chay Postman. Ket thuc bang Ctrl+C.');
}
main().catch(e=>{console.error(String(e.message).replace(/postgresql:\/\/[^ ]+/g,'[local database]'));quit(1);});
