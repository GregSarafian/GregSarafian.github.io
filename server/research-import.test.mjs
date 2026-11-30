import {test} from 'node:test';
import assert from 'node:assert/strict';
import {canonicalListing,parseResearch,researchListing} from './research-import.mjs';
const url='https://www.furnishedfinder.com/property/1002917_1';
const field=(field,value,sourceUrl=url)=>({field,value,sourceUrl,evidence:'Listing evidence'});
function response(fields,images=[],source=url){return {status:'completed',output:[{type:'web_search_call',action:{type:'open_page',url:source}},{type:'message',content:[{type:'output_text',text:JSON.stringify({pageStatus:'verified',listingUrl:url,fields,images,warnings:[]})}]}]};}
test('Furnished Finder canonical URL drops requested dates and budget without changing the property',()=>{
 assert.equal(canonicalListing(url+'?moveDate=x&budget=4000#photos'),url);
 assert.throws(()=>canonicalListing('https://www.furnishedfinder.com/search'));
 assert.throws(()=>canonicalListing('https://furnishedfinder.com.evil.test/property/1002917_1'));
});
test('research accepts supported evidence, studio zero and only photos for the specific FF unit',()=>{
 const data=parseResearch(response([field('price','3300'),field('beds','0'),field('city','San Diego'),field('address','Encinitas'),field('available','2026-02-30'),field('baths','1.3'),field('notes','Utilities included')],[url.replace('/property/1002917_1','/_pdp_/1002917/1/photo.jpg'),'https://www.furnishedfinder.com/_pdp_/1002917/2/photo.jpg','https://evil.test/_pdp_/1002917/1/photo.jpg']),url);
 assert.equal(data.fields.price,3300);assert.equal(data.fields.beds,0);assert.equal(data.fields.notes,'Utilities included');assert.equal(data.fields.address,undefined);assert.equal(data.fields.available,undefined);assert.equal(data.fields.baths,undefined);assert.equal(data.fields.images.length,1);
});
test('research rejects unverified pages and ignores other-property field evidence',()=>{
 assert.throws(()=>parseResearch(response([],[],url.replace('1002917','999')),url),/could not be verified/);
 assert.deepEqual(parseResearch(response([field('price','2000',url.replace('1002917','999'))]),url).fields,{});
 assert.throws(()=>parseResearch({status:'incomplete'},url),/did not finish/);
});
test('research keeps API secret server-side and bounds tools and output',async()=>{
 let calls=0;
 const data=await researchListing(url,{OPENAI_API_KEY:'test-secret'},async(endpoint,options)=>{
  if(endpoint===url)return new Response('',{headers:{'content-type':'text/html'}});
  calls++;assert.equal(endpoint,'https://api.openai.com/v1/responses');assert.equal(options.headers.Authorization,'Bearer test-secret');
  const payload=JSON.parse(options.body);assert.equal(payload.store,false);assert.equal(payload.max_tool_calls,4);assert.equal(payload.text.format.strict,true);assert.equal(payload.tools[0].filters.allowed_domains[0],'furnishedfinder.com');
  return Response.json(response([field('price','3300')]));
 });
 assert.equal(calls,1);assert.equal(data.fields.price,3300);
 await assert.rejects(researchListing(url,{}),/not configured/);
 await assert.rejects(researchListing(url,{OPENAI_API_KEY:'x'},async()=>new Response('',{status:429})),/usage limit/);
});

test('research normalizes observed monthly price and written availability dates',()=>{
 const data=parseResearch(response([field('price','$3,300/month'),field('available','Nov. 30, 2026')]),url);
 assert.equal(data.fields.price,3300);assert.equal(data.fields.available,'2026-11-30');
});

test('structured amenities require evidence for the exact source property',()=>{
 const input=response([]);
 const message=input.output[1].content[0],data=JSON.parse(message.text);
 data.attributes=[{kind:'amenity',label:'WiFi',value:'Included',sourceUrl:url,evidence:'WiFi'}, {kind:'fee',label:'Deposit',value:'$500',sourceUrl:url.replace('1002917','999'),evidence:'Deposit $500'}];
 message.text=JSON.stringify(data);
 assert.deepEqual(parseResearch(input,url).fields.attributes,[{kind:'amenity',label:'WiFi',value:'Included'}]);
});
test('research keeps exact location coordinates without rounding and validates geographic bounds',()=>{
 const parsed=parseResearch(response([field('lat','30.2672'),field('lng','-97.7431')]),url);
 assert.equal(parsed.fields.lat,30.2672);assert.equal(parsed.fields.lng,-97.7431);
 const invalid=parseResearch(response([field('lat','91'),field('lng','181')]),url);assert.equal(invalid.fields.lat,undefined);assert.equal(invalid.fields.lng,undefined);
});
