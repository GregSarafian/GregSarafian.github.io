import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sameListing} from './listing-identity.mjs';
import {checkGallery,checkSourcePage} from './source-check.mjs';
import {geocodeAustin} from './address-geocode.mjs';
test('canonical slug redirects preserve exact property identity, never another unit or homepage',async()=>{
 const a='https://www.realtor.com/rentals/details/old-slug_M98123-09283';
 const b='https://www.realtor.com/rentals/details/new-slug_M98123-09283';
 assert.equal(sameListing(a,b),true);
 assert.equal(sameListing(a,b.replace('09283','09284')),false);
 assert.equal(sameListing(a,'https://www.realtor.com/'),false);
 let n=0;assert.equal((await checkSourcePage(a,async()=>n++?new Response('ok'):new Response('',{status:301,headers:{location:b}}))).status,'reachable');
});
test('large galleries preserve all photos with a bounded probe budget',async()=>{
 let calls=0;const photos=Array.from({length:100},(_,i)=>'https://www.furnishedfinder.com/_pdp_/123/1/'+i+'.jpg');
 const result=await checkGallery(photos,async()=>{calls++;return new Response('',{headers:{'content-type':'image/jpeg'}});});
 assert.equal(calls,24);assert.deepEqual(result.images,photos);assert.equal(result.unverified,76);
});
test('Austin address geocoding requires source evidence and a unique Austin match',async()=>{
 const create=()=>({fields:{address:'802 S 1st St'},evidence:[{field:'street address',text:'802 S 1st St, Austin TX'}],warnings:[]});
 const response=city=>new Response(JSON.stringify({result:{addressMatches:[{matchedAddress:'802 S 1ST ST, AUSTIN, TX',addressComponents:{city,state:'TX'},coordinates:{x:-97.75,y:30.25}}]}}));
 assert.equal((await geocodeAustin(create(),async()=>response('AUSTIN'))).fields.lat,30.25);
 assert.equal((await geocodeAustin(create(),async()=>response('DALLAS'))).fields.lat,undefined);
 const missing=create();missing.evidence=[];await geocodeAustin(missing,()=>{throw Error('must not fetch');});assert.equal(missing.fields.lat,undefined);
});

test('parent scan delegates checks to child workflows and reports infrastructure failures',async()=>{
 const {readFile}=await import('node:fs/promises');
 let code=await readFile(new URL('./cloud-worker.mjs',import.meta.url),'utf8');
 code=code.replace(/^import .*;\n/gm,'').replace(/export class /g,'class ');
 code=code.slice(0,code.indexOf('export default'))+'\nreturn RentalSearch;';
 const urls=Array.from({length:7},(_,i)=>'https://www.furnishedfinder.com/property/'+(100+i)+'_1');
 const writes=[],jobs=[];let polls=0;
 const DB={prepare(sql){return {bind(...args){this.args=args;return this;},async run(){writes.push({sql,args:this.args});return {meta:{changes:1}};},async all(){return {results:[]};}};}};
 const make=new Function('WorkflowEntrypoint','profileFor','tracksFor','chicagoDate','targetedURLs','canonicalListing','ingestRun','notifyNewListings',code);
 const RentalSearch=make(class {constructor(env){this.env=env;}},()=>({city:'Austin',key:'austin',moveInEnd:'2027-02-28'}),()=>[],()=> '2026-12-01',()=>urls,x=>x,async(_db,input)=>({...input,added:0}),async()=>{});
 const env={DB,LISTING_CHECK:{async create(job){jobs.push(job);},async get(id){return {async status(){polls++;return {status:'complete',output:{error:id.endsWith('-0')?'Too many subrequests by single Worker invocation':'Outside search criteria: exceeds budget'}};}};}}};
 const result=await new RentalSearch(env).run({payload:{city:'Austin',manual:true},timestamp:new Date(),instanceId:'test'}, {async do(_name,...args){return args.at(-1)();},async sleep(){}});
 assert.equal(jobs.length,7);assert.equal(new Set(jobs.map(j=>j.id)).size,7);assert.equal(polls,7);
 assert.deepEqual(jobs.map(j=>j.params.url),urls);assert.equal(result.state,'failed');assert.match(result.summary,/incomplete/);
 assert.equal(writes.at(-1).args[0],'failed');
});
