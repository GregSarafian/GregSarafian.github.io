import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chicagoDate,isSearchTime,discoveredURLs,researchCandidate,SEARCH_TRACKS,discover,fairLeads,targetedURLs} from './cloud-search.mjs';
test('cloud schedule selects 9am Chicago across DST and keeps local dates',()=>{
 assert.equal(chicagoDate(new Date('2026-11-30T02:00:00Z')),'2026-11-29');
 assert.equal(isSearchTime(new Date('2026-11-30T15:00:00Z')),true);
 assert.equal(isSearchTime(new Date('2026-11-30T14:00:00Z')),false);
 assert.equal(isSearchTime(new Date('2026-07-01T14:00:00Z')),true);
 assert.equal(isSearchTime(new Date('2026-07-01T15:00:00Z')),false);
 assert.equal(SEARCH_TRACKS.length,22);
});
test('discovery only accepts exact property URLs actually observed by search',()=>{
 const url='https://www.furnishedfinder.com/property/123_1';
 const result=discoveredURLs({status:'completed',output:[{type:'web_search_call',action:{sources:[{url}]}},{type:'message',content:[{type:'output_text',text:JSON.stringify({urls:[url,url+'?x=1','https://www.furnishedfinder.com/property/999_1','https://evil.test/property/123_1'],notes:'Coverage'})}]}]});
 assert.deepEqual(result.urls,[url]);
 assert.throws(()=>discoveredURLs({status:'incomplete'}));
});
test('cloud verification requires opened pages and pet permission but tolerates missing photos',()=>{
 const url='https://www.furnishedfinder.com/property/123_1',now=new Date('2026-11-29T17:00:00Z');
 const result={pageStatus:'verified',exactPageOpened:true,galleryTotal:1,fields:{title:'Home',price:4000,beds:2,baths:1,neighborhood:'Encinitas',images:['https://www.furnishedfinder.com/_pdp_/123/1/a.jpg'],attributes:[{kind:'policy',label:'Pets',value:'Allowed'}]},evidence:['monthly rent','bedrooms','bathrooms','neighborhood','Pets'].map(field=>({field,text:'Verified fact'})),warnings:[]};
 assert.equal(researchCandidate(url,result,now).unit.images.length,1);
 assert.equal(researchCandidate(url,{...result,fields:{...result.fields,images:[]}},now).unit.images.length,0);
 assert.throws(()=>researchCandidate(url,{...result,disqualifications:['Seasonal rent exceeds budget']},now),/Seasonal rent/);
 assert.throws(()=>researchCandidate(url,{...result,exactPageOpened:false},now),/not opened/);
 assert.match(researchCandidate(url,{...result,galleryTotal:2},now).caveats.join(' '),/Partial photo gallery/);
 assert.match(researchCandidate(url,{...result,galleryTotal:null},now).caveats.join(' '),/completeness could not be verified/);
 result.fields.attributes[0].value='Not Allowed';assert.throws(()=>researchCandidate(url,result,now),/pets/);
});
test('discovery uses bounded paid calls and surfaces provider errors',async()=>{
 await assert.rejects(discover({OPENAI_API_KEY:'test'},SEARCH_TRACKS[0],[],async(url,options)=>{const body=JSON.parse(options.body);assert.equal(body.max_tool_calls,4);assert.equal(body.max_output_tokens,2200);assert.equal(body.store,false);return new Response('',{status:429});}),/HTTP 429/);
});

test('verification budget is shared across search areas instead of exhausted by first track',()=>{
 assert.deepEqual(fairLeads([['a','b','c'],['d','a'],['e','f']],5),['a','d','e','b','f']);
 assert.deepEqual(fairLeads([]),[]);
});

test('all requested sources receive a dedicated discovery track',()=>{
 for(const domain of ['facebook.com','craigslist.org','sabbaticalhomes.com','zillow.com','airbnb.com','hellolanding.com','outsite.co'])assert.ok(SEARCH_TRACKS.some(t=>t.domain===domain));
});
test('multi-source discovery rejects search pages and deduplicates booking variants',()=>{
 const urls=['https://www.airbnb.com/rooms/12345?check_in=2027-01-01','https://www.airbnb.com/rooms/12345?check_in=2027-02-01','https://www.facebook.com/marketplace/item/12345/','https://www.sabbaticalhomes.com/rental/12345','https://www.zillow.com/homedetails/Coastal-Home/12345_zpid/','https://sandiego.craigslist.org/nsd/apa/d/coastal-home/1234567890.html','https://www.hellolanding.com/apartments/coastal-home/unit-1','https://www.outsite.co/locations/san-diego-encinitas-grandview','https://www.facebook.com/marketplace/sandiego','https://www.airbnb.com/s/San-Diego/homes'];
 const result=discoveredURLs({status:'completed',output:[{type:'web_search_call',action:{sources:urls.map(url=>({url}))}},{type:'message',content:[{type:'output_text',text:JSON.stringify({urls,notes:''})}]}]});
 assert.equal(result.urls.length,7);
 assert.ok(!result.urls.some(url=>url.includes('check_in')||url.includes('/s/')));
});

test('targeted reruns are bounded, manual and restricted to exact supported listings',()=>{
 assert.equal(targetedURLs({}),null);
 assert.throws(()=>targetedURLs({urls:['https://www.airbnb.com/rooms/123']}),/manual/);
 assert.throws(()=>targetedURLs({manual:true,urls:['https://www.facebook.com/marketplace']}),/Unsupported/);
 assert.throws(()=>targetedURLs({manual:true,urls:Array(33).fill('https://www.airbnb.com/rooms/123')}),/1–32/);
 assert.deepEqual(targetedURLs({manual:true,urls:['https://www.furnishedfinder.com/property/1019479_1?x=1','https://www.furnishedfinder.com/property/1019479_1']}),['https://www.furnishedfinder.com/property/1019479_1']);
});
test('an attempted open or snippet-only evidence cannot qualify a scan candidate',()=>{
 const url='https://www.furnishedfinder.com/property/545219_1';
 assert.throws(()=>researchCandidate(url,{exactPageOpened:true,pageStatus:'unverified'}),/not verified/);
 assert.throws(()=>researchCandidate(url,{exactPageOpened:true,pageStatus:'verified',warnings:['Details verified from the search result because page open failed.']}),/conflicts/);
});
test('Austin searches broader unfurnished sources without altering San Diego tracks',async()=>{
 const {tracksFor}=await import('./cloud-search.mjs');const {searchProfiles}=await import('./search-profiles.mjs');
 const tracks=tracksFor(searchProfiles.Austin);assert.equal(tracks.length,12);
 assert.ok(tracks.some(t=>t.domain==='apartments.com'));assert.ok(!tracks.some(t=>t.domain==='furnishedfinder.com'));
 await discover({OPENAI_API_KEY:'test'},tracks[0],[],async(url,options)=>{
  const request=JSON.parse(options.body);assert.match(request.instructions,/whole unfurnished homes/);assert.doesNotMatch(request.instructions,/homes allowing tenant pets/);
  assert.equal(JSON.parse(request.input).criteria.maxLakeMiles,2);
  return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:'{"urls":[],"notes":""}'}]}]});
});
});

test('San Diego explicitly searches four- and five-bedroom homes in each coastal area',()=>{
 const furnished=SEARCH_TRACKS.filter(track=>track.domain==='furnishedfinder.com');
 for(const area of new Set(furnished.map(track=>track.area))){
  for(const beds of ['4 bedrooms','5 bedrooms'])assert.ok(furnished.some(track=>track.area===area&&track.beds===beds));
 }
});
