import {isRequestLimit} from './scan-failures.mjs';
import {sameListing} from './listing-identity.mjs';
import {listingURL} from './listings.mjs';
// A failed request is not proof of removal; only definitive responses or redirects are.
export async function checkSourcePage(raw,fetcher=fetch){
 const original=listingURL(raw);let url=original;
 for(let i=0;i<4;i++){
  let response;
  try{response=await fetcher(url.href,{redirect:'manual',headers:{Accept:'text/html'},signal:AbortSignal.timeout(12000)});}catch(error){if(isRequestLimit(error))throw error;return {status:'unverified',reason:'Source request failed.'};}
  await response.body?.cancel();
  if([404,410].includes(response.status))return {status:'unavailable',reason:`Original listing returned HTTP ${response.status}.`};
  if([301,302,303,307,308].includes(response.status)){
   const location=response.headers.get('location');if(!location)return {status:'unverified',reason:'Source redirect has no destination.'};
   const next=listingURL(new URL(location,url).href);
   if(!sameListing(next.href,original.href))return {status:'unavailable',reason:'Original URL redirects away from this listing.'};
   url=next;continue;
  }
  return {status:response.ok?'reachable':'unverified',reason:response.ok?'':'Source access could not be verified (HTTP '+response.status+').'};
 }
 return {status:'unverified',reason:'Too many source redirects.'};
}

export async function checkGallery(images,fetcher=fetch){
 const checked=[],deadline=Date.now()+20000;let probes=0;
 for(let offset=0;offset<Math.min(images.length,100);offset+=6)checked.push(...await Promise.all(images.slice(offset,offset+6).map(async src=>{
  if(Date.now()>=deadline||probes>=8)return {src,status:'unverified'};
  const host=new URL(src).hostname;
  // Only probe known listing image hosts; never follow an image redirect server-side.
  if(!['furnishedfinder.com','muscache.com','azurefd.net'].some(domain=>host===domain||host.endsWith('.'+domain)))return {src,status:'unverified'};
  probes++;
  try{const response=await fetcher(src,{method:'GET',redirect:'manual',headers:{Range:'bytes=0-0'},signal:AbortSignal.timeout(5000)});await response.body?.cancel();return {src,status:[404,410].includes(response.status)||(response.ok&&!response.headers.get('content-type')?.startsWith('image/'))?'unavailable':response.ok?'verified':'unverified'};}catch(error){if(isRequestLimit(error))throw error;return {src,status:'unverified'};}
 })));
 return {images:checked.filter(x=>x.status!=='unavailable').map(x=>x.src),removed:checked.filter(x=>x.status==='unavailable').length,unverified:checked.filter(x=>x.status==='unverified').length};
}
