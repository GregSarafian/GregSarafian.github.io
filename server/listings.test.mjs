import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateUnit, extractListing, listingURL, fetchListing } from './listings.mjs';
const valid = {title:'Ocean apartment',city:'San Diego',neighborhood:'La Jolla',price:4200,beds:2,baths:1.5,sqft:1000,lat:32.83,lng:-117.27,status:'Saved'};
test('validation preserves studio and optional values',()=>{const u=validateUnit({...valid,beds:0,lat:null,lng:null});assert.equal(u.beds,0);assert.equal(u.notes,'');assert.equal(u.lat,null);});
test('reject invalid numeric, city, date, URL, and partial coordinate inputs',()=>{for(const patch of [{price:-1},{price:'4200'},{beds:null},{beds:1.5},{baths:1.2},{lat:null},{lat:91},{city:'unknown'},{url:'javascript:alert(1)'},{available:'2026-02-30'}])assert.throws(()=>validateUnit({...valid,...patch}));});
test('structured metadata extraction handles nested offers and address',()=>{const html=`<script type="application/ld+json">${JSON.stringify({'@graph':[{'@type':'Apartment',name:'Ocean view',numberOfBedrooms:2,numberOfBathroomsTotal:1.5,floorSize:{value:1100,unitCode:'FTK'},address:{streetAddress:'123 Coast Blvd',addressLocality:'La Jolla',addressRegion:'CA'},geo:{latitude:32.83,longitude:-117.27},offers:{'@type':'Offer',price:'4,200'}}]})}</script>`;const fields=extractListing(html);assert.equal(fields.price,4200);assert.equal(fields.city,'San Diego');assert.equal(fields.neighborhood,'La Jolla');assert.equal(fields.sqft,1100);assert.equal(fields.baths,1.5);});
test('does not invent price or treat square meters as square feet',()=>{assert.deepEqual(extractListing('<meta property="og:title" content="Great &amp; sunny">'),{title:'Great & sunny'});assert.equal(extractListing('<script type="application/ld+json">{"address":"x","floorSize":{"value":90,"unitCode":"MTK"}}</script>').sqft,undefined);});
test('reject SSRF destinations, credentials, ports, and lookalike hosts',()=>{for(const url of ['https://localhost/','https://127.0.0.1/','https://169.254.169.254/','https://zillow.com.evil.test/','http://zillow.com/','https://user:pass@zillow.com/','https://zillow.com:444/'])assert.throws(()=>listingURL(url));assert.equal(listingURL('https://www.zillow.com/a').hostname,'www.zillow.com');});
test('redirects cannot leave approved listing domains',async()=>{let count=0;await assert.rejects(fetchListing('https://www.zillow.com/a',async()=>{count++;return new Response(null,{status:302,headers:{Location:'https://localhost/admin'}});}));assert.equal(count,1);});
test('blocked and oversized listing pages fail with manual fallback',async()=>{await assert.rejects(fetchListing('https://www.zillow.com/a',async()=>new Response('',{status:403})),/blocked/);await assert.rejects(fetchListing('https://www.zillow.com/a',async()=>new Response('x'.repeat(2000001),{headers:{'content-type':'text/html'}})),/too large/);});
test('Furnished Finder domains are accepted without accepting lookalikes',()=>{
  for(const host of ['furnishedfinder.com','www.furnishedfinder.com'])assert.equal(listingURL(`https://${host}/property/123456_1`).hostname,host);
  assert.throws(()=>listingURL('https://furnishedfinder.com.evil.test/property/123456_1'));
});
test('Furnished Finder visible facts fill missing metadata, not fees or similar rentals',()=>{
  const html='<nav>About Monthly Rentals</nav><h1>Coastal apartment</h1><div>Apartment in San Diego, CA</div><span>1,200 Sq. Ft..</span><span>3 Bedroom.</span><span>2 Bathroom</span><div>$5,800</div><span>/month</span><div>Deposit (Refundable) $5,800 Cleaning Fee $450</div><h2>Property availability</h2><div>Related apartment $2,000/month 1 Bedroom 1 Bathroom</div>';
  const result=extractListing(html,'https://www.furnishedfinder.com/property/123456_1');
  assert.deepEqual(result,{title:'Coastal apartment',price:5800,beds:3,baths:2,sqft:1200,city:'San Diego'});
  assert.deepEqual(extractListing(html,'https://www.zillow.com/a'),{});
});
test('Furnished Finder fallback does not invent absent rent or consume related listing facts',()=>{
  const html='<h1>Studio</h1><div>Apartment in San Francisco, CA</div><h2>Property availability</h2><div>$4,000/month 2 Bedrooms</div>';
  assert.deepEqual(extractListing(html,'https://www.furnishedfinder.com/property/123456_1'),{title:'Studio',city:'San Francisco'});
});
test('Furnished Finder fetch passes source context to the extractor',async()=>{
  const result=await fetchListing('https://www.furnishedfinder.com/property/123456_1',async()=>new Response('<h1>Test home</h1><p>House in San Diego, CA</p><div>$3,000 /month</div>',{headers:{'content-type':'text/html'}}));
  assert.equal(result.fields.price,3000);assert.equal(result.fields.city,'San Diego');
});
test('listing photos support structured image objects, arrays, and relative metadata',()=>{
 const html='<script type="application/ld+json">'+JSON.stringify({'@type':'Apartment',address:'123 Coast',image:[{contentUrl:'https://photos.example.com/unit.jpg'}]})+'</script><meta property="og:image" content="https://photos.example.com/fallback.jpg">';
 assert.equal(extractListing(html).imageUrl,'https://photos.example.com/unit.jpg');
 assert.equal(extractListing('<meta property="og:image" content="/unit.jpg?a=1&amp;b=2">','https://www.furnishedfinder.com/property/123').imageUrl,'https://www.furnishedfinder.com/unit.jpg?a=1&b=2');
 assert.equal(extractListing('<meta name="twitter:image" content="https://photos.example.com/unit.jpg">').imageUrl,'https://photos.example.com/unit.jpg');
 assert.equal(extractListing('<meta property="og:image" content="javascript:alert(1)">').imageUrl,undefined);
});
test('photo validation preserves optional image links and rejects unsafe schemes',()=>{
 assert.equal(validateUnit(valid).imageUrl,'');
 assert.equal(validateUnit({...valid,imageUrl:'https://photos.example.com/unit.jpg'}).imageUrl,'https://photos.example.com/unit.jpg');
 for(const imageUrl of ['javascript:alert(1)','data:image/svg+xml,test','https://user:pass@example.com/a','https://127.0.0.1/a','https://localhost/a']) assert.throws(()=>validateUnit({...valid,imageUrl}));
});
