import {test} from 'node:test';
import assert from 'node:assert/strict';
let reduced=false,modalOpen=false;const observers=[],scrolls=[];
globalThis.matchMedia=query=>({matches:query.includes('reduced-motion')?reduced:true});
globalThis.document={documentElement:{dataset:{}},getElementById:()=>null,body:{style:{},getAttribute:()=>null,removeAttribute(){this.style={};},setAttribute(){}},querySelector:()=>modalOpen?{}:null};
globalThis.MutationObserver=class{constructor(callback){observers.push(callback);}observe(){}};
globalThis.window={addEventListener(){},scrollTo:value=>scrolls.push(value)};globalThis.scrollY=240;
globalThis.getComputedStyle=()=>({transform:'matrix(1,0,0,1,0,0)'});
const {openSheet,closeSheet}=await import('../units/mobile-overlays.js');
test('mobile sheets remain open until the exit motion finishes',async()=>{
 let finish,cancelled=false;
 const dialog={open:false,scrollTop:99,getAnimations:()=>[],showModal(){this.open=true;},close(){this.open=false;},animate(){return {finished:new Promise(resolve=>{finish=resolve;}),cancel(){cancelled=true;}};}};
 openSheet(dialog);assert.equal(dialog.open,true);assert.equal(dialog.scrollTop,0);
 const closing=closeSheet(dialog);assert.equal(dialog.open,true);assert.equal(closeSheet(dialog),closing);
 finish();await closing;assert.equal(dialog.open,false);assert.equal(cancelled,true);
});
test('reduced motion closes sheets immediately',async()=>{
 reduced=true;
 const dialog={open:true,getAnimations:()=>[],close(){this.open=false;},animate(){throw Error('Unexpected motion');}};
 await closeSheet(dialog);assert.equal(dialog.open,false);reduced=false;
});

test('Duo uses only the html scroll lock and restores the original scroll position',()=>{
 document.documentElement.dataset.duoRail='right';modalOpen=true;observers[0]();assert.equal(document.body.style.position,undefined);assert.equal(document.body.style.overflow,undefined);
 modalOpen=false;observers[0]();assert.equal(scrolls.at(-1).top,240);
 delete document.documentElement.dataset.duoRail;modalOpen=true;observers[0]();assert.equal(document.body.style.position,'fixed');assert.equal(document.body.style.overflow,'hidden');modalOpen=false;observers[0]();assert.equal(document.body.style.position,undefined);
});
