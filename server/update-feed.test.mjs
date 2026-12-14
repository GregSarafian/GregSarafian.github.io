import {test} from 'node:test';
import assert from 'node:assert/strict';
import {listingUpdates} from '../units/update-feed.js';
test('cards show one current active like per user and omit unlike history',()=>{
 const updates=[{id:'note',type:'note',text:'Keep',author:'Greg'},
 {id:'g1',type:'like',author:'Greg',liked:true,createdAt:'2026-12-01'},
 {id:'g2',type:'like',author:'Greg',liked:false,createdAt:'2026-12-02'},
 {id:'a1',type:'like',author:'Annie',liked:true,createdAt:'2026-12-02'},
 {id:'g3',type:'like',author:'Greg',liked:true,createdAt:'2026-12-03'}];
 assert.deepEqual(listingUpdates({updates,likedBy:{Greg:true,Annie:true}}).map(e=>e.id),['note','a1','g3']);
 assert.deepEqual(listingUpdates({updates,likedBy:{Greg:false,Annie:true}}).map(e=>e.id),['note','a1']);
 assert.deepEqual(listingUpdates({updates:updates.filter(e=>e.type==='like'),likedBy:{}}),[]);
 assert.equal(updates.length,5);
});
