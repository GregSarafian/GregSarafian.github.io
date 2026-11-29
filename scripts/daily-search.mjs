// Private credentials and run files live under ignored .units-data/.
import {readFile} from 'node:fs/promises';
const base='https://sarafian-units.sarafian-units.workers.dev/api';
const [command,file]=process.argv.slice(2);
if(!['status','import'].includes(command)||(command==='import'&&!file))throw new Error('Usage: node scripts/daily-search.mjs status | import <private-run.json>');
const credentials=JSON.parse(await readFile(new URL('../.units-data/automation-credentials.json',import.meta.url),'utf8'));
let token;
async function request(path,method='GET',data){
 const response=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:data===undefined?undefined:JSON.stringify(data),signal:AbortSignal.timeout(60000)});
 const result=await response.json();if(!response.ok)throw new Error(result.error||'Request failed');return result;
}
try{
 token=(await request('/login','POST',credentials)).token;
 if(command==='status') {
  const workspace=await request('/workspace'),review=await request('/review');
  console.log(JSON.stringify({profile:review.profile,seen:review.seen,savedURLs:workspace.units.map(u=>u.url).filter(Boolean),pendingURLs:review.candidates.map(c=>c.unit.url),lastRun:review.lastRun},null,2));
 }else {
  const run=JSON.parse(await readFile(file,'utf8'));
  console.log(JSON.stringify(await request('/search-runs','POST',run),null,2));
 }
}finally{if(token)await request('/logout','POST').catch(()=>{});}
