import {test} from 'node:test';
import assert from 'node:assert/strict';
let reduced=false;
globalThis.matchMedia=query=>({matches:query.includes('reduced-motion')?reduced:true});
globalThis.document={getElementById:()=>null,body:{},querySelector:()=>null};
globalThis.MutationObserver=class{observe(){}};
globalThis.window={addEventListener(){}};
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
