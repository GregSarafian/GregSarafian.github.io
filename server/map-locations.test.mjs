import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resolveMapLocations,groupMapLocations} from '../units/map-locations.js';
test('map resolves missing coordinates, labels area estimates, and preserves exact coordinates',async()=>{
 const calls=[];
 const units=[{id:'exact',lat:32.8,lng:-117.2},{id:'street',address:'123 Example St',lat:null,lng:null},{id:'area',neighborhood:'Encinitas'},{id:'bad',lat:NaN,lng:undefined}];
 const result=await resolveMapLocations(units,async unit=>{calls.push(unit.id);if(unit.id==='bad')throw new Error('Unavailable');return {lat:33.03,lng:-117.29};});
 assert.deepEqual(calls,['street','area','bad']);assert.equal(result.length,3);assert.equal(result[0].lat,32.8);assert.equal(result[1].approximate,false);assert.equal(result[2].approximate,true);
 assert.equal(units[1].lat,null);
});
test('co-located rentals share one pin without losing listings',()=>{
 const groups=groupMapLocations([{id:'a',lat:33,lng:-117},{id:'b',lat:33,lng:-117},{id:'c',lat:34,lng:-118}]);
 assert.equal(groups.length,2);assert.deepEqual(groups[0].map(u=>u.id),['a','b']);
});
test('invalid lookup coordinates never create markers',async()=>{
 assert.deepEqual(await resolveMapLocations([{id:'bad'}],async()=>({lat:999,lng:0})),[]);
});
