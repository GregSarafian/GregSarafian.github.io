import {searchProfiles,profileFor} from './search-profiles.mjs';
import {notifyNewListings} from './notifications.mjs';
import {WorkflowEntrypoint} from 'cloudflare:workers';
import worker from './worker.mjs';
import {tracksFor,fairLeads,chicagoDate,isSearchTime,discover,verifyListing,targetedURLs} from './cloud-search.mjs';
import {ingestRun} from './daily-search.mjs';
import {canonicalListing} from './research-import.mjs';
const paidStep={retries:{limit:0,delay:'10 seconds',backoff:'constant'},timeout:'4 minutes'};
const safeError=error=>String(error?.message||'Search failed').slice(0,500);
// Each property gets its own invocation/request budget, independently of discovery.
export class ListingCheck extends WorkflowEntrypoint {
 async run(event,step){
  return step.do('verify listing',paidStep,async()=>{
   try{return {candidate:await verifyListing(this.env,event.payload.url,profileFor(event.payload.city))};}
   catch(error){return {error:safeError(error)};}
  });
 }
}
const infrastructureError=message=>/too many subrequests|OpenAI.*(?:failed|unavailable|quota|credits|limit|rejected)|workflow.*(?:failed|timed out)/i.test(message||'');
export class RentalSearch extends WorkflowEntrypoint {
 async run(event,step){
  const profile=profileFor(event.payload?.city||'San Diego'),tracks=tracksFor(profile);
  const date=chicagoDate(new Date(event.timestamp));
  const targets=targetedURLs(event.payload);
  const runKey=(profile.city==='San Diego'?'':profile.key+':')+(event.payload?.manual===true?date+':'+event.instanceId:date);
  if(date>profile.moveInEnd)return {state:'expired',message:'Move-in dates need updating.'};
  const claimed=await step.do('claim daily run',async()=>{
   const result=await this.env.DB.prepare("INSERT OR IGNORE INTO cloud_search_runs (date,instance_id,state,started_at,city) VALUES (?,?,'running',?,?)").bind(runKey,event.instanceId,new Date().toISOString(),profile.city).run();
   return Boolean(result.meta?.changes);
  });
  if(!claimed)return {state:'skipped',message:'A cloud search already started for this date.'};
  try {
   const seen=await step.do('load existing listings',async()=>{
    const saved=await this.env.DB.prepare('SELECT data FROM units').all(),review=await this.env.DB.prepare('SELECT source_url FROM review_candidates').all();
    return [...new Set([...saved.results.flatMap(r=>{try{return [canonicalListing(JSON.parse(r.data).url)];}catch{return [];}}),...review.results.map(r=>r.source_url)])];
   });
   const found=new Set(),groups=[],gaps=[],sources=[],candidates=[];let discoveries=0,verified=0,infrastructureFailures=0;
   for(const [index,track] of (targets?[]:tracks).entries()){
    const result=await step.do('discover track '+index,paidStep,async()=>{try{return await discover(this.env,track,seen);}catch(error){return {urls:[],error:safeError(error)};}});
    if(result.error)gaps.push(track.domain+' / '+track.area+' / '+track.beds+': '+result.error);else discoveries++;
    if(result.notes)gaps.push(track.domain+' / '+track.area+' / '+track.beds+': '+result.notes);
    groups.push((result.urls||[]).filter(url=>!seen.includes(url)));
    for(const url of result.urls||[])if(!seen.includes(url))found.add(url);
   }
   // At most 16 discovery calls and 32 verification calls; no automatic retries of paid calls.
   const urls=targets?targets.filter(url=>!seen.includes(url)):fairLeads(groups,32);
   for(let offset=0;offset<urls.length;offset+=3){
    const batch=urls.slice(offset,offset+3);
    const ids=await step.do('start checks '+offset,async()=>{
     const ids=batch.map((_,index)=>event.instanceId+'-check-'+(offset+index));
     for(const [index,id] of ids.entries()){
      // Stable IDs make a replay safe if creation succeeded before the step persisted.
      try{await this.env.LISTING_CHECK.create({id,params:{url:batch[index],city:profile.city}});}
      catch(error){if(!/already exists/i.test(String(error)))throw error;}
     }
     return ids;
    });
    let results;
    for(let poll=0;poll<61;poll++){
     const statuses=await step.do('check results '+offset+' '+poll,()=>Promise.all(ids.map(async id=>(await this.env.LISTING_CHECK.get(id)).status())));
     if(statuses.every(s=>['complete','errored','terminated'].includes(s.status))){
      results=statuses.map(s=>s.status==='complete'?s.output:{error:'Verification workflow failed: '+(s.error?.message||s.status)});break;
     }
     if(poll===60)throw new Error('Verification workflow timed out.');
     await step.sleep('wait for checks '+offset+' '+poll,'10 seconds');
    }
    for(const [index,result]of results.entries()){
     sources.push(batch[index]);verified++;
     if(result.candidate&&candidates.length<15)candidates.push(result.candidate);
     else if(result.error){gaps.push(batch[index]+': '+result.error);if(infrastructureError(result.error))infrastructureFailures++;}
    }
   }
   if(found.size>urls.length)gaps.push(`${found.size-urls.length} additional leads deferred by daily verification limit.`);
   const failed=(!targets&&discoveries<tracks.length)||infrastructureFailures>0;
   const summary=`Cloudflare: ${targets?'targeted recheck':discoveries+'/'+tracks.length+' search tracks completed'}; ${verified} new listing verification attempts; ${candidates.length} verified matches.${failed?' Scan incomplete: some checks failed. See scan details.':''}`;
   const report=await step.do('persist review results',async()=>{
    const result=await ingestRun(this.env.DB,{city:profile.city,date,summary,sources,blindSpots:gaps,candidates});
    await this.env.DB.prepare('UPDATE cloud_search_runs SET state=?,finished_at=?,report=? WHERE date=?').bind(failed?'failed':'completed',new Date().toISOString(),JSON.stringify(result),runKey).run();
    return result;
   });
   if(report.added)await step.do('notify subscribers',{retries:{limit:2,delay:'30 seconds',backoff:'exponential'},timeout:'5 minutes'},()=>notifyNewListings(this.env,report,runKey)).catch(()=>{console.warn('Browser notification delivery failed; scan results remain available.');});
   return {state:failed?'failed':'completed',...report};
  }catch(error){
   await step.do('record failure',async()=>{await this.env.DB.prepare("UPDATE cloud_search_runs SET state='failed',finished_at=?,report=? WHERE date=?").bind(new Date().toISOString(),JSON.stringify({summary:safeError(error)}),runKey).run();});
   throw error;
  }
 }
}
export default {...worker,async scheduled(event,env,ctx){
 const now=new Date(event.scheduledTime);
 if(!isSearchTime(now))return;
 for(const profile of Object.values(searchProfiles))if(chicagoDate(now)<=profile.moveInEnd)ctx.waitUntil(env.RENTAL_SEARCH.create({id:'rentals-'+(profile.city==='San Diego'?'':profile.key+'-')+chicagoDate(now),params:{city:profile.city}}));
}};
