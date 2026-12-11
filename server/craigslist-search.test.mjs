import {test} from 'node:test';
import assert from 'node:assert/strict';
import {craigslistSearchURL,craigslistLeads,discoverCraigslist,CRAIGSLIST_AREAS} from './craigslist-search.mjs';
import {discover,SEARCH_TRACKS} from './cloud-search.mjs';
import {canonicalListing} from './research-import.mjs';
const current='https://www.craigslist.org/view/d/san-diego-furnished-cottage/kPWanh8vbW4WEtwFPy95xV';
const old='https://sandiego.craigslist.org/nsd/apa/d/encinitas-cottage/1234567890.html';
const row=(url,title,location)=>`<li class="cl-static-search-result"><a href="${url}"><div class="title">${title}</div><div class="details"><div class="price">$2,800</div><div class="location">${location}</div></div></a></li>`;
const page=rows=>`<ol class="cl-static-search-results">${rows.join('')}</ol>`;
test('Craigslist direct tracks preserve furnished and dog filters and cover the coast',()=>{
 const tracks=SEARCH_TRACKS.filter(t=>t.mode==='craigslist-public');assert.equal(tracks.length,3);
 assert.deepEqual(tracks.flatMap(t=>t.localities),CRAIGSLIST_AREAS.flat());
 for(const track of tracks){const url=new URL(craigslistSearchURL(track.localities));assert.equal(url.hostname,'www.craigslist.org');assert.equal(url.searchParams.get('is_furnished'),'1');assert.equal(url.searchParams.get('pets_dog'),'1');assert.equal(url.hash,'');assert.equal(url.searchParams.get('query'),track.localities.map(a=>'"'+a+'"').join('|'));}
});
test('public search parser accepts current and legacy listings, deduplicates and excludes irrelevant locations',()=>{
 const html=page([row(current+'?utm_source=x','Cottage','Pacific Beach'),row(current,'Cottage','Pacific Beach'),row(old,'Beach Cottage','Encinitas'),row('https://evil.test/view/d/foo/id','Cottage','Pacific Beach'),row('https://www.craigslist.org/search/area/sandiego','Search','Pacific Beach'),row('https://www.craigslist.org/view/d/home/second','Furnished home','La Costa, Carlsbad'),row('https://www.craigslist.org/view/d/home/third','Home','Otay Mesa'),row('https://www.craigslist.org/view/d/home/fourth','Room for rent','Pacific Beach')]);
 assert.deepEqual(craigslistLeads(html,['Pacific Beach','Carlsbad','Encinitas']).map(x=>x.url),[current,old]);
 assert.deepEqual(craigslistLeads(html,['Pacific Beach'],[current+'?utm_source=x']),[]);
 assert.equal(canonicalListing(current+'?foo=bar#photos'),current);
});
test('a blocked page or changed markup does not masquerade as zero matches',async()=>{
 assert.throws(()=>craigslistLeads('<html>Please verify you are human</html>',[]),/could not be read/);
 assert.deepEqual(craigslistLeads(page([]),[]),[]);
 await assert.rejects(discoverCraigslist({localities:['Pacific Beach']},[],async()=>new Response('',{status:403})),/HTTP 403/);
 await assert.rejects(discoverCraigslist({localities:['Pacific Beach']},[],async()=>{throw Error('Too many subrequests')}),/Too many subrequests/);
});
test('direct discovery is one public request, capped at twelve unseen leads and does not call OpenAI',async()=>{
 const track=SEARCH_TRACKS.find(t=>t.mode==='craigslist-public');let calls=0;
 const result=await discover({},track,[],async(url,options)=>{calls++;assert.ok(url.startsWith('https://www.craigslist.org/search/'));assert.equal(options.redirect,'manual');assert.ok(options.signal);return new Response(page(Array.from({length:15},(_,i)=>row(`https://www.craigslist.org/view/d/home/id${i}`,'Home','Pacific Beach'))));});
 assert.equal(calls,1);assert.equal(result.urls.length,12);assert.match(result.notes,/3 additional/);assert.equal(result.sources[0],craigslistSearchURL(track.localities));
});

test('Craigslist redirects are reported without following another destination',async()=>{
 let calls=0;
 await assert.rejects(discoverCraigslist({localities:['Pacific Beach']},[],async(_url,options)=>{
  calls++;assert.equal(options.redirect,'manual');
  return new Response('',{status:302,headers:{Location:'https://example.com/challenge'}});
 }),/HTTP 302/);
 assert.equal(calls,1);
});

test('locality in an observed listing slug retains leads with generic location labels',()=>{
 const url='https://www.craigslist.org/view/d/encinitas-sublet-available-fully/bmU8Mx6trSWbgM5RGBDLFx';
 assert.equal(craigslistLeads(page([row(url,'Fully furnished sublet','north san diego county')]),['Encinitas'])[0].url,url);
});
