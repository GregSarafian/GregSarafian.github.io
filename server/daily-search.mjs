import {SEARCH_SOURCES,searchSource} from './search-sources.mjs';
import {validateUnit} from './listings.mjs';
import {canonicalListing} from './research-import.mjs';
import {searchProfile,searchProfiles,profileFor} from './search-profiles.mjs';
import {lakeDistanceMiles} from './lake-distance.mjs';
export {searchProfile};
const text=(value,max)=>typeof value==='string'?value.trim().slice(0,max):'';
export function petPermission(unit) {
 const policies=(unit.attributes||[]).filter(a=>/^(pets|pets allowed|pet policy)$/i.test(a.label));
 if(policies.some(a=>/^(no|false)$|not allowed|not permitted|prohibited|no pets/i.test(a.value)))return false;
 return policies.some(a=>/^(yes|true)$|\b(allowed|permitted|welcome|friendly)\b/i.test(a.value));
}
export async function removeIneligibleCandidates(db) {
 const {results}=await db.prepare("SELECT id,data FROM review_candidates WHERE state='pending'").all();
 let removed=0;
 for(const row of results) {
  const data=JSON.parse(row.data);
  if(!(searchProfiles[data.unit.city]||searchProfile).petsRequired||(petPermission(data.unit)&&data.evidence?.pets))continue;
  const result=await db.prepare("UPDATE review_candidates SET state='dismissed',updated_at=? WHERE id=? AND state='pending'").bind(new Date().toISOString(),row.id).run();
  removed+=result.meta?.changes??result.changes??0;
 }
 return removed;
}
export function candidate(input,now=new Date()) {
 const profile=profileFor(input?.unit?.city||'San Diego');
 const url=canonicalListing(input?.unit?.url);
 const source=searchSource(url);if(!source)throw new Error('Use an exact listing from a supported daily-search source.');
 const furnishedFinder=source.domain==='furnishedfinder.com';
 const unit=validateUnit({...input.unit,url,city:profile.city,status:'',notes:'',liked:false,lat:profile.city==='Austin'?input.unit.lat:null,lng:profile.city==='Austin'?input.unit.lng:null});
 const gallery={total:input.gallery?.total??null};
 if(gallery.total!==null&&(!Number.isInteger(gallery.total)||gallery.total<0||gallery.total>10000))throw new Error('Invalid source gallery count.');
 const [propertyId,subunitId]=new URL(url).pathname.split('/').pop().split('_');
 if(furnishedFinder&&unit.images.some(src=>{const photo=new URL(src);return photo.hostname!=='www.furnishedfinder.com'||!photo.pathname.startsWith(`/_pdp_/${propertyId}/${subunitId}/`);}))throw new Error('Gallery photos must belong to this exact Furnished Finder property and subunit.');
 if(unit.baths===null||unit.baths<profile.minBaths)throw new Error('At least one verified bathroom is required.');
 if(unit.price>(unit.beds===0?profile.studioCap:profile.monthlyPerBedroom*unit.beds))throw new Error('Monthly rent exceeds the per-bedroom budget.');
 if(profile.maxBeds!==undefined&&unit.beds>profile.maxBeds)throw new Error('Austin searches include studios, one-bedrooms and two-bedrooms only.');
 if(profile.city==='Austin'){
  if(!input.evidence?.location)throw new Error('Exact listing coordinates need source evidence.');
  const miles=lakeDistanceMiles(unit.lat,unit.lng);
  if(miles>profile.maxLakeMiles)throw new Error('Listing is not verified within two miles of Lady Bird Lake.');
 }
 if(profile.city==='San Diego'&&!profile.neighborhoods.some(n=>n.toLowerCase()===unit.neighborhood.toLowerCase()))throw new Error('Listing is outside the coastal search area.');
 if(unit.available&&unit.available>profile.moveInEnd)throw new Error('Listing becomes available after the move-in window.');
 if(now.toISOString().slice(0,10)>profile.moveInEnd)throw new Error('Search move-in window has ended. Update the profile before searching again.');
 if(profile.furnished&&(unit.attributes||[]).some(a=>/^(furnished|furnishings)$/i.test(a.label)&&/^(no|unfurnished|not furnished)$/i.test(a.value)))throw new Error('Listing must be furnished.');
 if(profile.petsRequired&&!petPermission(unit))throw new Error('Explicit permission for tenant pets is required; unknown policies and resident pets do not qualify.');
 if(!profile.furnished&&(unit.attributes||[]).some(a=>/^(furnished|furnishings)$/i.test(a.label)&&/^(yes|fully furnished|furnished)$/i.test(a.value)))throw new Error('Austin requires unfurnished units.');
 if(!profile.furnished&&furnishedFinder)throw new Error('Austin requires unfurnished units.');
 if(!furnishedFinder) {
  const attributes=unit.attributes||[];
  if(!profile.allowUnknownFurnishings&&!attributes.some(a=>/^(furnished|furnishings)$/i.test(a.label)&&(profile.furnished?/^(yes|fully furnished|furnished)$/i:/^(no|unfurnished|not furnished)$/i).test(a.value)))throw new Error('Explicit '+(profile.furnished?'furnished':'unfurnished')+' evidence is required.');
  if(attributes.some(a=>/^(rental type|property type|unit type)$/i.test(a.label)&&/private room|shared room|room only|room in/i.test(a.value)))throw new Error('Private rooms do not qualify; an entire home is required.');
  if(!attributes.some(a=>/^(rental type|property type|unit type)$/i.test(a.label)&&/^(entire home|entire apartment|entire house|entire unit|whole home|apartment|studio apartment|house|single family home|single-family home|condo|condominium|townhouse|townhome|duplex)$/i.test(a.value)))throw new Error('Verify this is an entire home, not a private room.');
 }
 const evidence={};
 for(const key of ['price','beds','baths',...(profile.city==='San Diego'?['neighborhood']:[]),...(profile.petsRequired?['pets']:[]),...(profile.city==='Austin'?['location']:[]),...(!furnishedFinder?[...(profile.allowUnknownFurnishings?[]:['furnished']),'rentalType']:[])]) {
  evidence[key]=text(input.evidence?.[key],700);
  if(!evidence[key])throw new Error('Live-page evidence required for '+key+'.');
 }
 if(input.evidence?.furnished)evidence.furnished=text(input.evidence.furnished,700);
 const timestamp=Date.parse(text(input.verifiedAt,40));
 if(!Number.isFinite(timestamp)||timestamp>now.getTime()+300000||now.getTime()-timestamp>36*3600000)throw new Error('Listing must have been verified within the last 36 hours.');
 const verifiedAt=new Date(timestamp).toISOString();
 const caveats=Array.isArray(input.caveats)?input.caveats.slice(0,10).map(x=>text(x,400)).filter(Boolean):[];
 const furnishingConfirmed=profile.furnished||Boolean(evidence.furnished&&(unit.attributes||[]).some(a=>/^(furnished|furnishings)$/i.test(a.label)&&/^(no|unfurnished|not furnished)$/i.test(a.value)));
 if(profile.allowUnknownFurnishings&&!furnishingConfirmed)caveats.push('Furnishing not specified—confirm the unit is unfurnished.');
 if(gallery.total===null)caveats.push('Photo gallery completeness could not be verified; '+unit.images.length+' photos imported.');
 else if(unit.images.length<gallery.total)caveats.push('Partial photo gallery: '+unit.images.length+' of '+gallery.total+' source photos imported. View the original listing for the rest.');
 else if(unit.images.length>gallery.total)caveats.push('Source photo count differs from imported gallery; confirm photos on the original listing.');
 if(!unit.images.length)caveats.push('No listing photos could be imported; view the original listing.');
 if(!unit.available)caveats.push('Move-in availability not specified; confirm January–February dates.');
 else if(unit.available<profile.moveInStart)caveats.push('Advertised available earlier; confirm it can be held for a January–February move-in.');
 const stayEvidence=text(input.stayEvidence,700);
 if(!stayEvidence)caveats.push('Three-month stay and extension terms need confirmation.');
 const minStay=(unit.attributes||[]).find(a=>/^(minimum stay|lease length)$/i.test(a.label));
 if(minStay&&/^(\d+)\s*(months?|days?)/i.test(minStay.value)) {
  const [,count,period]=minStay.value.match(/^(\d+)\s*(months?|days?)/i);
  const months=profile.maxLeaseMonths||3;
  if(Number(count)>(/^month/i.test(period)?months:months===3?92:366))throw new Error('Minimum stay exceeds the search limit of '+months+' months.');
  if(Number(count)>(/^month/i.test(period)?3:92))caveats.push('Longer lease required: '+minStay.value+'. Confirm you can commit beyond the planned three-month stay.');
 }
 return {unit,gallery:{total:gallery.total},evidence,verifiedAt,stayEvidence,furnishingStatus:profile.furnished?'furnished':furnishingConfirmed?'unfurnished':'unspecified',caveats:[...new Set(caveats)],furnishedBasis:furnishedFinder?'Furnished Finder listing':evidence.furnished};
}
export async function ingestRun(db,input,now=new Date()) {
 if(!input||!/^\d{4}-\d{2}-\d{2}$/.test(input.date)||!Array.isArray(input.candidates)||input.candidates.length>15)throw new Error('Provide a run date and up to 15 candidates.');
 const profile=profileFor(input.city||'San Diego');
 const runId=profile.key+':'+input.date;
 const {results:saved}=await db.prepare('SELECT data FROM units').all();
 const savedURLs=new Set(saved.flatMap(row=>{try{return [canonicalListing(JSON.parse(row.data).url)];}catch{return [];}}));
 const result={added:0,updated:0,skipped:0,removed:await removeIneligibleCandidates(db),rejected:[]};
 for(const [index,raw] of input.candidates.entries()) {
  try {
   if(raw.unit?.city&&raw.unit.city!==profile.city)throw new Error('Candidate city does not match scan profile.');
   const data=candidate({...raw,unit:{...raw.unit,city:profile.city}},now),url=data.unit.url;
   if(savedURLs.has(url)){result.skipped++;continue;}
   const existing=await db.prepare('SELECT id,state FROM review_candidates WHERE source_url=?').bind(url).first();
   if(existing&&existing.state!=='pending'){result.skipped++;continue;}
   const timestamp=now.toISOString();
   if(existing){await db.prepare("UPDATE review_candidates SET data=?,run_id=?,updated_at=? WHERE id=? AND state='pending'").bind(JSON.stringify(data),runId,timestamp,existing.id).run();result.updated++;}
   else {const inserted=await db.prepare("INSERT OR IGNORE INTO review_candidates (id,source_url,data,run_id,created_at,updated_at) VALUES (?,?,?,?,?,?)").bind(crypto.randomUUID(),url,JSON.stringify(data),runId,timestamp,timestamp).run();if(inserted.meta?.changes??inserted.changes)result.added++;else result.skipped++;}
  } catch(error){result.rejected.push({index,reason:error.message});}
 }
 const report={...result,city:profile.city,date:input.date,summary:text(input.summary,2000),sources:(Array.isArray(input.sources)?input.sources:[]).slice(0,64).map(s=>text(s,1000)),blindSpots:(Array.isArray(input.blindSpots)?input.blindSpots:[]).slice(0,80).map(s=>text(s,1000))};
 await db.prepare('INSERT INTO search_runs (id,data,created_at) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,created_at=excluded.created_at').bind(runId,JSON.stringify(report),now.toISOString()).run();
 return report;
}
export async function decideCandidate(db,id,action) {
 if(!['accept','dismiss'].includes(action))throw new Error('Choose accept or dismiss.');
 const row=await db.prepare('SELECT data,source_url,state FROM review_candidates WHERE id=?').bind(id).first();
 if(!row)throw new Error('Candidate not found.');
 if(row.state!=='pending')return {state:row.state};
 const timestamp=new Date().toISOString();
 if(action==='dismiss'){await db.prepare("UPDATE review_candidates SET state='dismissed',updated_at=? WHERE id=? AND state='pending'").bind(timestamp,id).run();return {state:'dismissed'};}
 const {results}=await db.prepare('SELECT id,data FROM units').all();
 const existing=results.find(r=>{try{return canonicalListing(JSON.parse(r.data).url)===row.source_url;}catch{return false;}});
 const data=JSON.parse(row.data);
 const unit=validateUnit(data.unit);
 if(profileFor(unit.city).petsRequired&&(!petPermission(unit)||!data.evidence?.pets))throw new Error('This candidate does not have verified permission for pets.');
 // Both statements run atomically in D1; deterministic ID makes repeated acceptance idempotent.
 const writes=await db.batch([
  db.prepare("INSERT OR IGNORE INTO units (id,data,created_at) SELECT ?,?,? WHERE EXISTS (SELECT 1 FROM review_candidates WHERE id=? AND state='pending')").bind(existing?.id||id,JSON.stringify(unit),timestamp,id),
  db.prepare("UPDATE review_candidates SET state='accepted',updated_at=? WHERE id=? AND state='pending'").bind(timestamp,id)
 ]);
 return {state:'accepted',id:existing?.id||id,created:!existing&&!!(writes[0].meta?.changes??writes[0].changes)};
}
