import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkSourcePage,checkGallery} from './source-check.mjs';
const url='https://www.furnishedfinder.com/property/545219_1';
test('source checks reject removed listings and homepage redirects but distinguish access blocks',async()=>{
 for(const status of [404,410])assert.equal((await checkSourcePage(url,async()=>new Response('',{status}))).status,'unavailable');
 assert.equal((await checkSourcePage(url,async()=>new Response('',{status:302,headers:{location:'/'}}))).status,'unavailable');
 assert.equal((await checkSourcePage(url,async()=>new Response('',{status:403}))).status,'unverified');
 assert.equal((await checkSourcePage(url,async()=>{throw Error('timeout');})).status,'unverified');
 assert.equal((await checkSourcePage(url,async()=>new Response('listing'))).status,'reachable');
});
test('broken photos are removed without rejecting the listing or confusing access blocks with missing images',async()=>{
 const base='https://www.furnishedfinder.com/_pdp_/545219/1/';
 const result=await checkGallery(['ok','missing','blocked'].map(s=>base+s),async url=>new Response('',{status:url.endsWith('missing')?404:url.endsWith('blocked')?403:200,headers:{'content-type':'image/jpeg'}}));
 assert.deepEqual(result.images,[base+'ok',base+'blocked']);assert.equal(result.removed,1);assert.equal(result.unverified,1);
});
test('request-limit failures are never disguised as missing photos or blocked sources',async()=>{
 const fail=async()=>{throw Error('Too many subrequests by single Worker invocation');};
 await assert.rejects(checkSourcePage(url,fail),/Too many subrequests/);
 await assert.rejects(checkGallery(['https://www.furnishedfinder.com/_pdp_/545219/1/a.jpg'],fail),/Too many subrequests/);
});
