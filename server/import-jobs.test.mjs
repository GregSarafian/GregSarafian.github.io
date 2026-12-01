import {test} from 'node:test';
import assert from 'node:assert/strict';
import {combineImport,needsResearch} from './import-jobs.mjs';
test('research fills direct data without discarding photos or known fields',()=>{
 const result=combineImport({fields:{title:'Home',price:2000,images:['a','b']}},{fields:{title:'',beds:2,images:['b','c']},warnings:['Confirm availability']},'https://example.com/home');
 assert.equal(result.fields.title,'Home');assert.equal(result.fields.price,2000);assert.equal(result.fields.beds,2);
 assert.deepEqual(result.fields.images,['b','c','a']);assert.deepEqual(result.warnings,['Confirm availability']);
});
test('empty imports fail rather than creating a fabricated listing',()=>{
 assert.throws(()=>combineImport({fields:{}},{fields:{}},'https://example.com'),/No listing details/);
 assert.equal(needsResearch({fields:{title:'Home'}}),true);
 const fields={title:'Home',price:1000,beds:0,baths:1,sqft:500,city:'Austin',neighborhood:'Bouldin',available:'2027-01-01',images:['photo']};
 assert.equal(needsResearch({fields}),false);
});
test('durable import stores a reviewable draft or an explicit failure',async()=>{
 const {readFileSync}=await import('node:fs');
 const source=readFileSync(new URL('./cloud-worker.mjs',import.meta.url),'utf8').split('export class ListingImport')[1];
 const make=new Function('WorkflowEntrypoint','fetchListing','researchListing','needsResearch','combineImport','paidStep','safeError','return class ListingImport'+source);
 for(const fail of [false,true]){
  const writes=[];
  const DB={prepare:sql=>({bind:(...args)=>({run:async()=>writes.push({sql,args})})})};
  const Import=make(class{constructor(env){this.env=env;}},async()=>{if(fail)throw Error('blocked');return {fields:{title:'Home'}};},async()=>{throw Error('research unavailable');},needsResearch,combineImport,{},error=>error.message);
  const result=await new Import({DB}).run({payload:{id:'job',url:'https://example.com/home'}},{do:async(name,...args)=>args.at(-1)()});
  assert.equal(result.state,fail?'failed':'ready');assert.equal(writes.length,1);
  assert.match(writes[0].sql,/state='processing'/); // A hidden job must not reappear.
  if(!fail)assert.equal(JSON.parse(writes[0].args[0]).fields.title,'Home');
 }
});
