import {combineImport,needsResearch} from './import-jobs.mjs';
import {fetchListing} from './listings.mjs';
import {researchListing} from './research-import.mjs';
import {isRequestLimit,scanFailure} from './scan-failures.mjs';
import {searchProfiles,profileFor} from './search-profiles.mjs';
import {notifyNewListings} from './notifications.mjs';
import {WorkflowEntrypoint} from 'cloudflare:workers';
import worker from './worker.mjs';
import {tracksFor,fairLeads,chicagoDate,isSearchTime,discover,verifyListing,targetedURLs} from './cloud-search.mjs';
import {ingestRun} from './daily-search.mjs';
import {canonicalListing} from './research-import.mjs';
const paidStep={retries:{limit:0,delay:'10 seconds',backoff:'constant'},timeout:'4 minutes'};
const safeError=error=>String(error?.message||'Search failed').slice(0,500);
// Bounded batches have independent budgets; completion events avoid status polling.
export class ListingCheck extends WorkflowEntrypoint {
 async run(event,step){
  let results;
  if(event.payload.tracks){
   results=[];
   for(const [index,track] of event.payload.tracks.entries())results.push(await step.do('discover '+index,paidStep,async()=>{
    try{return await discover(this.env,track,event.payload.seen);}
    catch(error){return {urls:[],error:safeError(error)};}
   }));
  }else results=await step.do('verify listing batch',paidStep,()=>Promise.all(event.payload.urls.map(async url=>{
   try{return {candidate:await verifyListing(this.env,url,profileFor(event.payload.city))};}
   catch(error){return {error:safeError(error)};}
  })));
  await step.do('return results',async()=>{
   const parent=await this.env.RENTAL_SEARCH.get(event.payload.parentId);
   await parent.sendEvent({type:event.payload.eventType,payload:results});
  });
  return results;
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
  let pendingChild=null;
  try {
   const seen=await step.do('load existing listings',async()=>{
    const saved=await this.env.DB.prepare('SELECT data FROM units').all(),review=await this.env.DB.prepare('SELECT source_url FROM review_candidates').all();
    return [...new Set([...saved.results.flatMap(r=>{try{return [canonicalListing(JSON.parse(r.data).url)];}catch{return [];}}),...review.results.map(r=>r.source_url)])];
   });
   const found=new Set(),groups=[],gaps=[],sources=[],candidates=[];let discoveries=0,verified=0,infrastructureFailures=0;
   for(let offset=0;!targets&&offset<tracks.length;offset+=4){
    const batch=tracks.slice(offset,offset+4),eventType='discovered-'+offset;
    pendingChild=event.instanceId+'-discovery-'+offset;
    await step.do('start discovery '+offset,async()=>{
     try{await this.env.LISTING_CHECK.create({id:event.instanceId+'-discovery-'+offset,params:{tracks:batch,seen,parentId:event.instanceId,eventType}});}
     catch(error){if(!/already exists/i.test(String(error)))throw error;}
    });
    const {payload:results}=await step.waitForEvent('receive discovery '+offset,{type:eventType,timeout:'20 minutes'});
    pendingChild=null;
    for(const [index,result] of results.entries()){
     const track=batch[index];
     if(result.error)gaps.push(track.domain+' / '+track.area+' / '+track.beds+': '+result.error);else discoveries++;
     sources.push(...(result.sources||[]));
     if(result.notes)gaps.push(track.domain+' / '+track.area+' / '+track.beds+': '+result.notes);
     groups.push((result.urls||[]).filter(url=>!seen.includes(url)));
     for(const url of result.urls||[])if(!seen.includes(url))found.add(url);
    }
   }
   // San Diego: 21 paid discovery calls + 3 public Craigslist reads; Austin: 12 paid discovery calls. Up to 32 verification calls; no automatic retries of paid calls.
   const urls=targets?targets.filter(url=>!seen.includes(url)):fairLeads(groups,32);
   for(let offset=0;offset<urls.length;offset+=3){
    const batch=urls.slice(offset,offset+3);
    const eventType='checked-'+offset;
    pendingChild=event.instanceId+'-batch-'+offset;
    await step.do('start checks '+offset,async()=>{
     const id=event.instanceId+'-batch-'+offset;
     try{await this.env.LISTING_CHECK.create({id,params:{urls:batch,city:profile.city,parentId:event.instanceId,eventType}});}
     catch(error){if(!/already exists/i.test(String(error)))throw error;}
    });
    const {payload:results}=await step.waitForEvent('receive checks '+offset,{type:eventType,timeout:'10 minutes'});
    pendingChild=null;
    for(const [index,result]of results.entries()){
     sources.push(batch[index]);verified++;
     if(result.candidate&&candidates.length<15)candidates.push(result.candidate);
     else if(result.error){gaps.push(batch[index]+': '+result.error);if(infrastructureError(result.error))infrastructureFailures++;}
    }
   }
   if(found.size>urls.length)gaps.push(`${found.size-urls.length} additional leads deferred by daily verification limit.`);
   const requestLimited=gaps.some(isRequestLimit);
   const failed=requestLimited||(!targets&&discoveries<tracks.length)||infrastructureFailures>0;
   const summary=requestLimited?scanFailure(gaps.find(isRequestLimit)).summary:`Cloudflare: ${targets?'targeted recheck':discoveries+'/'+tracks.length+' search tracks completed'}; ${verified} new listing verification attempts; ${candidates.length} verified matches.${failed?' Scan incomplete: some checks failed. See scan details.':''}`;
   const report=await step.do('persist review results',async()=>{
    const result=await ingestRun(this.env.DB,{city:profile.city,date,summary,sources,blindSpots:gaps,candidates});
    await this.env.DB.prepare('UPDATE cloud_search_runs SET state=?,finished_at=?,report=? WHERE date=?').bind(failed?'failed':'completed',new Date().toISOString(),JSON.stringify({...result,...(requestLimited?{failureCode:'request_limit'}:{})}),runKey).run();
    return result;
   });
   if(report.added)await step.do('notify subscribers',{retries:{limit:2,delay:'30 seconds',backoff:'exponential'},timeout:'5 minutes'},()=>notifyNewListings(this.env,report,runKey)).catch(()=>{console.warn('Browser notification delivery failed; scan results remain available.');});
   return {state:failed?'failed':'completed',...report};
  }catch(error){
   if(pendingChild){try{const child=await(await this.env.LISTING_CHECK.get(pendingChild)).status();if(isRequestLimit(child.error?.message))error=new Error(child.error.message);}catch{/* Preserve the original failure if status lookup is unavailable. */}}
   await step.do('record failure',async()=>{await this.env.DB.prepare("UPDATE cloud_search_runs SET state='failed',finished_at=?,report=? WHERE date=?").bind(new Date().toISOString(),JSON.stringify(scanFailure(error)),runKey).run();});
   throw error;
  }
 }
}
export default {...worker,async scheduled(event,env,ctx){
 const now=new Date(event.scheduledTime);
 if(!isSearchTime(now))return;
 for(const profile of Object.values(searchProfiles))if(chicagoDate(now)<=profile.moveInEnd)ctx.waitUntil(env.RENTAL_SEARCH.create({id:'rentals-'+(profile.city==='San Diego'?'':profile.key+'-')+chicagoDate(now),params:{city:profile.city}}));
}};

// Import work belongs to a durable Workflow, not the lifetime of a browser request.
export class ListingImport extends WorkflowEntrypoint {
 async run(event,step) {
  const {id,url}=event.payload;
  try {
   const direct=await step.do('read listing',paidStep,async()=>{try{return await fetchListing(url);}catch(error){return {fields:{},warnings:[safeError(error)]};}});
   const research=needsResearch(direct)?await step.do('research listing',paidStep,async()=>{try{return await researchListing(url,this.env);}catch(error){return {fields:{},warnings:[safeError(error)]};}}):null;
   const result=combineImport(direct,research,url);
   await step.do('save imported draft',()=>this.env.DB.prepare("UPDATE import_jobs SET state='ready',result=?,updated_at=? WHERE id=? AND state='processing'").bind(JSON.stringify(result),new Date().toISOString(),id).run());
   return {state:'ready'};
  } catch(error) {
   await step.do('record import failure',()=>this.env.DB.prepare("UPDATE import_jobs SET state='failed',error=?,updated_at=? WHERE id=? AND state='processing'").bind(safeError(error),new Date().toISOString(),id).run());
   return {state:'failed'};
  }
 }
}
