'use strict';
const {prepare,free,run}=require('./setup.cjs');
(async()=>{
 await free(3000);
 const url='http://localhost:5000/api';
 if(!(await (await fetch(url+'/health')).json()).success)throw Error('Can chay node testing/start.cjs truoc.');
 Object.assign(process.env,{NEXT_TELEMETRY_DISABLED:'1',NODE_ENV:'development',API_URL:url,NEXT_PUBLIC_API_URL:url,NO_PROXY:'localhost,127.0.0.1,::1',no_proxy:'localhost,127.0.0.1,::1'});
 const dir=prepare('frontend');
 console.log('Cho Ready, mo http://localhost:3000/register');
 run(dir,process.execPath,['node_modules/next/dist/bin/next','dev','--hostname','127.0.0.1','--port','3000']);
})().catch(e=>{console.error(e.message);process.exitCode=1;});
