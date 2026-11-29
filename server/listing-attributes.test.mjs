import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateAttributes,mergeResearch} from './listing-attributes.mjs';
import {validateUnit} from './listings.mjs';
test('research merge preserves personal notes and likes, retains photos, and clears old coordinates when address changes',()=>{
 const unit={notes:'Annie prefers this one',likedBy:{Annie:true},images:['https://x.example/old.jpg'],address:'123 Old St',lat:32,lng:-117,status:'Contacted'};
 const merged=mergeResearch(unit,{fields:{price:4000,notes:'Source description',address:'456 New St',images:['https://x.example/new.jpg'],attributes:[{kind:'policy',label:'Pets',value:'Allowed'}]}});
 assert.equal(merged.notes,unit.notes);assert.deepEqual(merged.likedBy,unit.likedBy);assert.equal(merged.sourceNotes,'Source description');assert.equal(merged.status,'Contacted');assert.equal(merged.lat,null);assert.equal(merged.lng,null);assert.equal(merged.images.length,2);assert.equal(merged.attributes[0].value,'Allowed');
});
test('attributes validate and survive normal listing validation',()=>{
 const attributes=[{kind:'fee',label:'Cleaning fee',value:'$100'}];
 assert.deepEqual(validateAttributes(attributes),attributes);
 assert.throws(()=>validateAttributes([{kind:'anything',label:'Bad',value:'x'}]));
 const unit=validateUnit({title:'Unit',city:'San Diego',neighborhood:'Encinitas',status:'Saved',price:3300,beds:1,attributes,sourceNotes:'Description'});
 assert.deepEqual(unit.attributes,attributes);assert.equal(unit.sourceNotes,'Description');
});
