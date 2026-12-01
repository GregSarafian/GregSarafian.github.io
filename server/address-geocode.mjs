import {isRequestLimit} from './scan-failures.mjs';
// Resolve only a source-verified numbered Austin street address, never a locality centroid.
export async function geocodeAustin(result,fetcher=fetch){
 const address=result.fields?.address;
 const evidence=result.evidence?.find(e=>e.field==='street address');
 if(!address||!/^\d+\s/.test(address)||!evidence?.text)return result;
 if(Number.isFinite(result.fields.lat)&&Number.isFinite(result.fields.lng))return result;
 const url=new URL('https://geocoding.geo.census.gov/geocoder/locations/onelineaddress');
 url.search=new URLSearchParams({address:address+', Austin, TX',benchmark:'Public_AR_Current',format:'json'}).toString();
 try{
  const response=await fetcher(url,{signal:AbortSignal.timeout(12000)});
  if(!response.ok)return result;
  const matches=(await response.json()).result?.addressMatches||[];
  const match=matches.length===1?matches[0]:null;
  if(!match||match.addressComponents?.city!=='AUSTIN'||match.addressComponents?.state!=='TX'||!match.matchedAddress?.startsWith(address.match(/^\d+/)[0]+' '))return result;
  const {x:lng,y:lat}=match.coordinates||{};
  if(!Number.isFinite(lat)||!Number.isFinite(lng))return result;
  result.fields.lat=lat;result.fields.lng=lng;
  const text='US Census address geocoder: '+match.matchedAddress+'; listing evidence: '+evidence.text;
  result.evidence.push({field:'latitude',text},{field:'longitude',text});
  result.warnings.push('Map location is geocoded from the advertised street address; confirm the exact unit location.');
 }catch(error){if(isRequestLimit(error))throw error;/* Missing geocoding remains unverified and cannot pass the distance rule. */}
 return result;
}
