import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {candidate,ingestRun,decideCandidate,petPermission,removeIneligibleCandidates} from './daily-search.mjs';
const now=new Date('2026-11-29T15:00:00Z');
const sample=()=>({gallery:{total:0},unit:{url:'https://www.furnishedfinder.com/property/123_1?budget=4000',title:'Coastal home',neighborhood:'Encinitas',price:4000,beds:2,baths:1,available:'2027-01-15',attributes:[{kind:'policy',label:'Pets',value:'Allowed'}]},evidence:{price:'$4000 monthly',beds:'2 bedrooms',baths:'1 bathroom',neighborhood:'Encinitas',pets:'Pets Allowed'},verifiedAt:now.toISOString(),stayEvidence:'3 month minimum'});
function fixture(){
 const sql=new DatabaseSync(':memory:');
 for(const name of ['0001_workspace','0003_daily_review'])sql.exec(readFileSync(new URL('./migrations/'+name+'.sql',import.meta.url),'utf8'));
 function prepare(query,args=[]){return {bind(...v){return prepare(query,v);},async first(){return sql.prepare(query).get(...args);},async all(){return {results:sql.prepare(query).all(...args)};},async run(){return sql.prepare(query).run(...args);}};}
 return {sql,db:{prepare,batch:async statements=>{sql.exec('BEGIN');try{const results=[];for(const s of statements)results.push(await s.run());sql.exec('COMMIT');return results;}catch(e){sql.exec('ROLLBACK');throw e;}}}};
}
test('daily criteria enforce rent, baths, locality, freshness and date window',()=>{
 assert.equal(candidate(sample(),now).unit.url,'https://www.furnishedfinder.com/property/123_1');
 for(const update of [{price:4001},{baths:null},{baths:0},{neighborhood:'Oceanside'},{available:'2027-03-01'},{attributes:[{kind:'policy',label:'Pets',value:'Allowed'},{kind:'policy',label:'Minimum stay',value:'6 months'}]}]){
  const input=sample();Object.assign(input.unit,update);assert.throws(()=>candidate(input,now));
 }
 const studio=sample();Object.assign(studio.unit,{beds:0,price:2000});assert.equal(candidate(studio,now).unit.beds,0);
 studio.unit.price=2001;assert.throws(()=>candidate(studio,now));
 const precise=sample();precise.verifiedAt='2026-11-29T15:00:00.000000+00:00';assert.equal(candidate(precise,now).verifiedAt,now.toISOString());
 const stale=sample();stale.verifiedAt='2026-11-01';assert.throws(()=>candidate(stale,now));
 const unverified=sample();delete unverified.evidence.price;assert.throws(()=>candidate(unverified,now));
 assert.throws(()=>candidate(sample(),new Date('2027-03-01')));
});
test('unknown dates and stay terms are explicit review caveats',()=>{
 const input=sample();delete input.unit.available;delete input.stayEvidence;
 const warnings=candidate(input,now).caveats.join(' ');assert.match(warnings,/Move-in availability not specified/);assert.match(warnings,/Three-month stay/);
});
test('queue deduplicates, remembers dismissals and accepts only once without changing saved data',async()=>{
 const {sql,db}=fixture();const run={date:'2026-11-29',candidates:[sample()]};
 assert.equal((await ingestRun(db,run,now)).added,1);
 assert.equal((await ingestRun(db,run,now)).updated,1);
 const {id}=sql.prepare('SELECT id FROM review_candidates').get();
 await decideCandidate(db,id,'accept');await decideCandidate(db,id,'accept');
 assert.equal(sql.prepare('SELECT count(*) AS n FROM units').get().n,1);
 assert.equal((await ingestRun(db,run,now)).skipped,1);
 const next=sample();next.unit.url='https://www.furnishedfinder.com/property/456_1';
 await ingestRun(db,{...run,candidates:[next]},now);
 const dismissed=sql.prepare("SELECT id FROM review_candidates WHERE state='pending'").get().id;
 await decideCandidate(db,dismissed,'dismiss');await decideCandidate(db,dismissed,'accept');
 assert.equal((await ingestRun(db,{...run,candidates:[next]},now)).skipped,1);
 assert.equal(sql.prepare('SELECT count(*) AS n FROM units').get().n,1);
 sql.close();
});

test('pets require explicit tenant permission, not resident animals or a deposit',()=>{
 for(const attributes of [[],[{label:'Pets Live on This Property',value:'Yes'}],[{label:'Pet deposit',value:'$500'}],[{label:'Pets',value:'Not specified'}],[{label:'Pets',value:'Not allowed'}],[{label:'Pets',value:'Allowed'},{label:'Pet policy',value:'No pets'}]])assert.equal(petPermission({attributes}),false);
 for(const value of ['Allowed','Allowed with approval','Dogs welcome','Pet friendly'])assert.equal(petPermission({attributes:[{label:'Pets',value}]}),true);
 const missing=sample();delete missing.evidence.pets;assert.throws(()=>candidate(missing,now));
});
test('old no-pet queue entries are removed and cannot be accepted',async()=>{
 const {sql,db}=fixture();const raw=sample();raw.unit.attributes=[{kind:'policy',label:'Pets',value:'Not allowed'}];
 sql.prepare("INSERT INTO review_candidates VALUES (?,?,?,'pending',?,?,?)").run('old','https://www.furnishedfinder.com/property/999_1',JSON.stringify(raw),'run',now.toISOString(),now.toISOString());
 await assert.rejects(()=>decideCandidate(db,'old','accept'));
 assert.equal(await removeIneligibleCandidates(db),1);
 assert.equal(sql.prepare("SELECT state FROM review_candidates WHERE id='old'").get().state,'dismissed');
 assert.equal(sql.prepare('SELECT count(*) AS n FROM units').get().n,0);sql.close();
});

test('daily imports accept partial galleries but require photos from the exact property and subunit',()=>{
 const input=sample();delete input.gallery;assert.equal(candidate(input,now).gallery.total,null);
 input.gallery={total:3};input.unit.images=['https://www.furnishedfinder.com/_pdp_/123/1/a.jpg','https://www.furnishedfinder.com/_pdp_/123/1/b.jpg'];
 assert.match(candidate(input,now).caveats.join(' '),/Partial photo gallery/);
 input.unit.images.push('https://www.furnishedfinder.com/_pdp_/123/2/c.jpg');assert.throws(()=>candidate(input,now),/exact Furnished Finder/);
 input.unit.images[2]='https://www.furnishedfinder.com/_pdp_/123/1/c.jpg';assert.equal(candidate(input,now).unit.images.length,3);
 input.unit.images=Array.from({length:25},(_,i)=>`https://www.furnishedfinder.com/_pdp_/123/1/${i}.jpg`);input.gallery.total=25;assert.equal(candidate(input,now).unit.images.length,25);
 input.unit.images[24]=input.unit.images[0];assert.match(candidate(input,now).caveats.join(' '),/Partial photo gallery/);
});

test('new sources require exact listings, furnished and whole-home evidence',()=>{
 const input=sample();
 input.unit.url='https://www.airbnb.com/rooms/12345?check_in=2027-01-01';
 assert.throws(()=>candidate(input,now),/furnished evidence/);
 input.unit.attributes.push({kind:'feature',label:'Furnished',value:'Yes'},{kind:'policy',label:'Rental type',value:'Entire home'});
 input.evidence.furnished='Fully furnished';input.evidence.rentalType='Entire home';
 assert.equal(candidate(input,now).unit.url,'https://www.airbnb.com/rooms/12345');
 input.unit.attributes.find(a=>a.label==='Rental type').value='Private room';
 assert.throws(()=>candidate(input,now),/entire home/);
 input.unit.url='https://www.facebook.com/marketplace/sandiego';
 assert.throws(()=>candidate(input,now),/exact listing/);
});

test('February 28 move-in and missing photos do not reject an otherwise eligible listing',()=>{
 const input=sample();input.unit.available='2027-02-28';input.gallery={total:11};
 const result=candidate(input,now);
 assert.equal(result.unit.available,'2027-02-28');assert.equal(result.unit.images.length,0);
 assert.match(result.caveats.join(' '),/0 of 11/);
 input.unit.price=4001;assert.throws(()=>candidate(input,now),/budget/);
});

const austinSample=()=>({...sample(),unit:{...sample().unit,city:'Austin',url:'https://www.zillow.com/homedetails/test/123_zpid',title:'Austin apartment',neighborhood:'Downtown',beds:1,price:1500,lat:30.2672,lng:-97.7431,attributes:[{kind:'amenity',label:'Furnished',value:'No'},{kind:'policy',label:'Rental type',value:'Entire apartment'},{kind:'policy',label:'Pets',value:'Not allowed'}]},evidence:{...sample().evidence,furnished:'Unfurnished',rentalType:'Entire apartment',location:'Exact map coordinates',neighborhood:'Downtown Austin'}});
test('Austin has independent unfurnished, no-pet-requirement, bedroom, budget and lake-distance rules',()=>{
 assert.equal(candidate(austinSample(),now).unit.city,'Austin');
 for(const [beds,price]of [[0,1500],[1,1500],[2,3000]])assert.equal(candidate({...austinSample(),unit:{...austinSample().unit,beds,price}},now).unit.beds,beds);
 for(const update of [{beds:3,price:3000},{beds:0,price:1501},{beds:1,price:1501},{beds:2,price:3001},{lat:30.35,lng:-97.75},{lat:null,lng:null},{attributes:[{kind:'amenity',label:'Furnished',value:'Yes'}]}])assert.throws(()=>candidate({...austinSample(),unit:{...austinSample().unit,...update}},now));
 const unknown=austinSample();delete unknown.evidence.location;assert.throws(()=>candidate(unknown,now),/coordinates/);
});
test('Austin queue survives pet cleanup and acceptance; scan reports remain separate from San Diego',async()=>{
 const {sql,db}=fixture();
 await ingestRun(db,{city:'Austin',date:'2026-11-29',candidates:[austinSample()]},now);
 await ingestRun(db,{date:'2026-11-29',candidates:[sample()]},now);
 assert.equal(sql.prepare('SELECT count(*) AS n FROM search_runs').get().n,2);
 assert.equal(await removeIneligibleCandidates(db),0);
 const {id}=sql.prepare("SELECT id FROM review_candidates WHERE json_extract(data,'$.unit.city')='Austin'").get();
 await decideCandidate(db,id,'accept');assert.equal(JSON.parse(sql.prepare('SELECT data FROM units WHERE id=?').get(id).data).city,'Austin');sql.close();
});
test('Austin allows unknown furnishings and longer leases only with explicit review warnings',()=>{
 const input=austinSample();input.unit.attributes=input.unit.attributes.filter(a=>a.label!=='Furnished');delete input.evidence.furnished;
 assert.ok(candidate(input,now).caveats.some(c=>c.includes('Furnishing not specified')));
 for(const months of [6,12]){
  const next=austinSample();next.unit.attributes.push({kind:'policy',label:'Minimum stay',value:months+' months'});
  assert.ok(candidate(next,now).caveats.some(c=>c.includes('Longer lease required')));
 }
 const tooLong=austinSample();tooLong.unit.attributes.push({kind:'policy',label:'Minimum stay',value:'13 months'});assert.throws(()=>candidate(tooLong,now),/12 months/);
 const sd=sample();sd.unit.attributes.push({kind:'policy',label:'Minimum stay',value:'6 months'});assert.throws(()=>candidate(sd,now),/3 months/);
});
test('Austin exact location does not require a named neighborhood; apartment synonyms are whole units',()=>{
 const input=austinSample();input.unit.neighborhood='Not specified';delete input.evidence.neighborhood;input.unit.attributes.find(a=>a.label==='Rental type').value='Apartment';
 assert.equal(candidate(input,now).unit.city,'Austin');
 input.unit.attributes.push({kind:'policy',label:'Unit type',value:'Private room in apartment'});assert.throws(()=>candidate(input,now),/Private rooms/);
});

test('San Diego accepts four and five bedrooms at their rent caps and rejects over-budget units',()=>{
 for(const beds of [4,5]){
  const input=sample();input.unit.beds=beds;input.unit.price=beds*2000;input.evidence.beds=`${beds} bedrooms`;input.evidence.price=`$${beds*2000} monthly`;
  assert.equal(candidate(input,now).unit.price,beds*2000);
  input.unit.price++;assert.throws(()=>candidate(input,now),/budget/);
 }
});
