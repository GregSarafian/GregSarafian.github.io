import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
test('scan badge stays active outside the dialog and restores counts after completion',async()=>{
 const source=(await readFile(new URL('../units/review.js',import.meta.url),'utf8')).replace(/^import .*;\n/gm,'');
 const {setupReview}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
 const elements={};const classes=new Set();
 for(const id of ['review-dialog','review-body','review-status','review-button','scan-now'])elements['#'+id]={open:false,addEventListener(){},setAttribute(key,value){this[key]=value;}};
 const badge={classList:{toggle(name,value){value?classes.add(name):classes.delete(name);}}};
 elements['#review-button'].querySelector=()=>badge;
 const oldDocument=globalThis.document,oldSet=globalThis.setTimeout,oldClear=globalThis.clearTimeout;let scheduled;
 globalThis.document={querySelector:id=>elements[id],addEventListener(){}};
 globalThis.setTimeout=(callback,delay)=>{scheduled={callback,delay};return 1;};globalThis.clearTimeout=()=>{};
 try{
  let signedIn=true,data={cloudRun:{state:'running'},candidates:[]};
  let activity;const refresh=setupReview(async()=>data,()=>{},()=> 'San Diego',()=>signedIn,value=>{activity=value;});
  await refresh();assert.equal(badge.hidden,false);assert.ok(classes.has('is-scanning'));assert.equal(scheduled.delay,15000);
  data={cloudRun:{state:'completed'},candidates:[{},{}]};await scheduled.callback();
  assert.equal(classes.has('is-scanning'),false);assert.equal(badge.textContent,'2');assert.equal(badge.hidden,false);assert.equal(scheduled.delay,60000);
  data.candidates=[];data.cityActivity={Austin:{running:true,count:3}};await refresh();assert.equal(badge.hidden,true);assert.equal(activity.Austin.running,true);assert.equal(activity.Austin.count,3);assert.equal(scheduled.delay,15000);
  signedIn=false;await refresh();assert.equal(badge.hidden,true);
 }finally{globalThis.document=oldDocument;globalThis.setTimeout=oldSet;globalThis.clearTimeout=oldClear;}
});
