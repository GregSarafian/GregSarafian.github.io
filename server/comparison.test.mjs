import {test} from 'node:test';
import assert from 'node:assert/strict';
import {comparisonRows} from '../units/comparison-data.js';

test('comparison aligns source-specific amenities and preserves unknowns',()=>{
 const rows=comparisonRows({beds:0,price:2000,attributes:[{label:'Hot tub',value:'Yes'}]},{beds:2,price:4000,attributes:[{label:'Parking',value:'No'}]});
 assert.deepEqual(rows.find(r=>r.key==='beds').values,['Studio','2']);
 assert.deepEqual(rows.find(r=>r.key==='attribute:hotTub').values,['Available','Not specified']);
 assert.deepEqual(rows.find(r=>r.key==='baths').values,['Not specified','Not specified']);
 assert.deepEqual(rows.find(r=>r.key==='share').values,['$2,000 each · Auto (1)','$2,000 each · Auto (2)']);
 assert.ok(rows.find(r=>r.key==='attribute:parking').values[1].startsWith('Not'));
});
test('comparison uses explicit rent split and retains all users notes and likes',()=>{
 const rows=comparisonRows({price:6000,notesBy:{John:'Ask about parking'},likedBy:{John:true,Greg:false}},{price:null},{guests:3});
 assert.deepEqual(rows.find(r=>r.key==='share').values,['$2,000 each','Not specified']);
 assert.deepEqual(rows.find(r=>r.key==='likes').values,['John','No likes']);
 assert.deepEqual(rows.find(r=>r.key==='notes').values,['John: Ask about parking','No notes']);
});
