import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateUnit, extractListing, listingURL, fetchListing, importListingText } from './listings.mjs';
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
  assert.deepEqual(result,{title:'Coastal apartment',price:5800,beds:3,baths:2,sqft:1200,city:'San Diego',notes:'Deposit (Refundable) $5,800\nCleaning Fee $450'});
  assert.equal(extractListing(html,'https://www.zillow.com/a').price,5800);
});
test('Furnished Finder fallback does not invent absent rent or consume related listing facts',()=>{
  const html='<h1>Studio</h1><div>Apartment in San Francisco, CA</div><h2>Property availability</h2><div>$4,000/month 2 Bedrooms</div>';
  assert.deepEqual(extractListing(html,'https://www.furnishedfinder.com/property/123456_1'),{title:'Studio',beds:0,city:'San Francisco'});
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
test('Encinitas listing imports private bathroom, full state, date, utilities and amenities',()=>{
 const html='<h1>Private coastal apartment</h1><p>Apartment in Encinitas, California</p><p>500 Sq. Ft.. 1 Bedroom. 1 Private Bathroom</p><p>$3,300 /month Utilities: included Minimum stay: 1 month Available: Nov. 30, 2026</p><p>Deposit (Refundable) $1,500 Cleaning Fee $100</p><h2>Property availability</h2><h2>Amenities</h2><p>WiFi Pets Allowed Free Parking on Premises Smart TV</p><h2>Similar rentals</h2><p>$1,000/month 5 beds 3 baths</p>';
 const fields=extractListing(html,'https://www.furnishedfinder.com/property/1002917_1?budget=4000');
 assert.equal(fields.price,3300);assert.equal(fields.beds,1);assert.equal(fields.baths,1);assert.equal(fields.sqft,500);assert.equal(fields.city,'San Diego');assert.equal(fields.neighborhood,'Encinitas');assert.equal(fields.available,'2026-11-30');assert.match(fields.notes,/Utilities: included/);assert.match(fields.notes,/WiFi/);assert.match(fields.notes,/Free Parking/);
});
test('embedded application data ignores recommendations and preserves studio zero',()=>{
 const html='<script type="application/json">'+JSON.stringify({props:{pageProps:{property:{id:'1002917_1',address:{city:'Encinitas',state:'CA',streetAddress:'123 Example St'},bedrooms:0,bathrooms:1,livingArea:500,monthlyRent:3300},recommendations:[{address:'Wrong',bedrooms:5,monthlyRent:9000}]}}})+'</script>';
 const fields=extractListing(html,'https://www.furnishedfinder.com/property/1002917_1');assert.equal(fields.beds,0);assert.equal(fields.price,3300);assert.equal(fields.neighborhood,'Encinitas');
});
test('successful HTTP challenge page is rejected and partial imports list missing fields',async()=>{
 await assert.rejects(fetchListing('https://www.furnishedfinder.com/property/1',async()=>new Response('<title>Just a moment...</title>',{headers:{'content-type':'text/html'}})),/blocked/);
 const result=await fetchListing('https://www.furnishedfinder.com/property/1',async()=>new Response('<h1>Home</h1><p>$3300/month</p>',{headers:{'content-type':'text/html'}}));assert.ok(result.missing.includes('bathrooms'));assert.match(result.message,/Not found/);
});

test('copied listing text can import without fetching a blocked site',()=>{
 const result=importListingText('Navigation\nCoastal apartment\nApartment in Encinitas, California\n500 Sq. Ft. 1 Bedroom 1 Private Bathroom\n$3,300 /month\nAvailable: Nov. 30, 2026','https://www.furnishedfinder.com/property/1002917_1');
 assert.equal(result.fields.title,'Coastal apartment');assert.equal(result.fields.baths,1);assert.equal(result.fields.price,3300);assert.equal(result.fields.neighborhood,'Encinitas');
});
test('unrelated structured offers do not fill listing rent',()=>{
 const html='<script type="application/ld+json">'+JSON.stringify([{'@type':'Apartment',address:'Example',numberOfBedrooms:1},{'@type':'Offer',price:99}])+'</script>';
 assert.equal(extractListing(html).price,undefined);
});

test('Furnished Finder gallery photo must match the requested property',()=>{
 const html='<img alt="Furnished Finder property other photo 1" src="https://photos.example.com/wrong.jpg"><img alt="Furnished Finder property 1002917_1 photo 1" src="https://photos.example.com/right.jpg">';
 assert.equal(extractListing(html,'https://www.furnishedfinder.com/property/1002917_1').imageUrl,'https://photos.example.com/right.jpg');
});

test('locality-only metadata is not a street address; publisher addresses are ignored',()=>{
 const html='<script type="application/ld+json">'+JSON.stringify([{'@type':'Organization',address:{streetAddress:'900 Publisher St'}},{'@type':'Apartment',address:{addressLocality:'Encinitas',addressRegion:'CA'}}])+'</script>';
 const result=extractListing(html);
 assert.equal(result.address,undefined);assert.equal(result.neighborhood,'Encinitas');
});
test('application address and nested coordinates belong to the selected property',()=>{
 const html='<script type="application/json">'+JSON.stringify({property:{id:'123_1',bedrooms:1,address:{addressLine1:'123 Coast St',city:'Encinitas',state:'CA'},location:{lat:33.04,lng:-117.29}}})+'</script>';
 const fields=extractListing(html,'https://www.furnishedfinder.com/property/123_1');
 assert.equal(fields.address,'123 Coast St, Encinitas, CA');assert.equal(fields.lat,33.04);assert.equal(fields.lng,-117.29);
});

test('gallery images take priority over share previews and exclude other properties',()=>{
 const html='<meta property="og:image" content="https://photos.example.com/share.jpg"><img alt="Furnished Finder property 123_1 photo 1" src="/one.jpg"><img alt="Furnished Finder property 123_1 photo 2" src="/two.jpg"><img alt="Furnished Finder property 123_1 photo 2" src="/two.jpg"><img alt="Furnished Finder property 456_1 photo 1" src="/wrong.jpg">';
 const fields=extractListing(html,'https://www.furnishedfinder.com/property/123_1');
 assert.deepEqual(fields.images,['https://www.furnishedfinder.com/one.jpg','https://www.furnishedfinder.com/two.jpg']);assert.equal(fields.imageUrl,fields.images[0]);
});
test('multiple photos round-trip validation and reject invalid arrays',()=>{
 const images=['https://photos.example.com/1.jpg','https://photos.example.com/2.jpg'];
 assert.deepEqual(validateUnit({...valid,images}).images,images);assert.equal(validateUnit({...valid,images}).imageUrl,images[0]);
 for(const bad of ['url',[null],['javascript:alert(1)'],Array(101).fill(images[0])])assert.throws(()=>validateUnit({...valid,images:bad}));
});

test('Mexico City and Hawaii can be saved and recognized from listing localities',()=>{
 for(const city of ['Mexico City','Hawaii'])assert.equal(validateUnit({...valid,city}).city,city);
 for(const [locality,city] of [['Ciudad de México','Mexico City'],['Honolulu','Hawaii']]){
  const fields=extractListing('<script type="application/ld+json">'+JSON.stringify({'@type':'Apartment',address:{addressLocality:locality}})+'</script>');assert.equal(fields.city,city);
 }
});

test('embedded application data with a different explicit property ID never fills the current rental',()=>{
 const html='<h1>Actual listing</h1><script type="application/json">'+JSON.stringify({property:{propertyId:'999_1',address:{city:'Encinitas'},bedrooms:3,monthlyRent:9000}})+'</script>';
 const fields=extractListing(html,'https://www.furnishedfinder.com/property/1002917_1');
 assert.equal(fields.price,undefined);assert.equal(fields.beds,undefined);assert.equal(fields.title,'Actual listing');
});

test('statuses allow unassigned listings and normalize legacy values',()=>{
  for(const status of ['', 'Contacted','Applied'])assert.equal(validateUnit({...valid,status}).status,status);
  assert.equal(validateUnit({...valid,status:'Saved'}).status,'');
  for(const status of ['Tour scheduled','Toured','Passed'])assert.equal(validateUnit({...valid,status}).status,'');
  assert.throws(()=>validateUnit({...valid,status:'Other'}));
});

test('Cardiff neighborhood variants share one canonical name',()=>{
  for(const neighborhood of ['Cardiff By The Sea','Cardiff by the Sea','Cardiff-by-the-Sea','Cardiff',' CARDIFF BY THE SEA ']) {
    assert.equal(validateUnit({...valid,neighborhood}).neighborhood,'Cardiff by the Sea');
  }
});
