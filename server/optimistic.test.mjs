import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createOptimisticUpdates} from '../units/optimistic.js';
function deferred(){let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};}
test('updates appear before saving and roll back on failure',async()=>{
 let value='old';const errors=[],save=deferred(),updates=createOptimisticUpdates(e=>errors.push(e));
 const task=updates.set({key:'note',value:'draft',read:()=>value,write:v=>value=v,save:()=>save.promise});
 assert.equal(value,'draft');assert.equal(updates.pending,true);
 save.reject(new Error('offline'));await task;
 assert.equal(value,'old');assert.equal(errors.length,1);assert.equal(updates.pending,false);
});
test('rapid edits serialize requests without flashing earlier values',async()=>{
 let value=1;const first=deferred(),second=deferred(),calls=[],updates=createOptimisticUpdates(()=>{});
 const change=(next,save)=>updates.set({key:'guests',value:next,read:()=>value,write:v=>value=v,save:v=>{calls.push(v);return save.promise;}});
 const a=change(2,first),b=change(4,second);assert.equal(value,4);
 await Promise.resolve();assert.deepEqual(calls,[2]);first.resolve();await a;
 assert.equal(value,4);second.reject(new Error('offline'));await b;
 assert.equal(value,2);assert.deepEqual(calls,[2,4]);
});
test('failed earlier request does not undo a later successful choice',async()=>{
 let value=false;const first=deferred(),second=deferred(),updates=createOptimisticUpdates(()=>{});
 const change=(next,save)=>updates.set({key:'like',value:next,read:()=>value,write:v=>value=v,save:()=>save.promise});
 const a=change(true,first),b=change(false,second);first.reject(new Error('offline'));await a;
 assert.equal(value,false);second.resolve(false);await b;assert.equal(value,false);
});
test('independent fields save concurrently and reconcile server values',async()=>{
 const state={a:0,b:0},a=deferred(),b=deferred(),updates=createOptimisticUpdates(()=>{});
 const change=(key,save)=>updates.set({key,value:1,read:()=>state[key],write:v=>state[key]=v,save:()=>save.promise});
 const one=change('a',a),two=change('b',b);b.resolve(3);await two;
 assert.deepEqual(state,{a:1,b:3});assert.equal(updates.pending,true);a.resolve(2);await one;
 assert.deepEqual(state,{a:2,b:3});assert.equal(updates.pending,false);
});
