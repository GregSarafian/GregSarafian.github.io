import {canonicalListing} from './research-import.mjs';
import {searchSource} from './search-sources.mjs';
import {sameListing} from './listing-identity.mjs';

export const CRAIGSLIST_SD_SEARCH='https://www.craigslist.org/search/area/sandiego?hub=furnished-apartment&is_furnished=1&pets_dog=1';
export const CRAIGSLIST_AREAS=[
 ['Mission Beach','Pacific Beach','Bird Rock','La Jolla'],
 ['Del Mar','Solana Beach','Cardiff'],
 ['Encinitas','Leucadia','Carlsbad']
];
export function craigslistSearchURL(areas){
 const url=new URL(CRAIGSLIST_SD_SEARCH);
 url.searchParams.set('query',areas.map(area=>'"'+area+'"').join('|'));
 return url.href;
}
const decode=text=>text.replace(/&(?:amp|quot|apos|lt|gt|#39|#x[\da-f]+|#\d+);/gi,entity=>{
 const named={'&amp;':'&','&quot;':'"','&apos;':"'",'&#39;':"'",'&lt;':'<','&gt;':'>'};
 if(named[entity.toLowerCase()])return named[entity.toLowerCase()];
 const value=parseInt(entity.slice(entity[2]?.toLowerCase()==='x'?3:2,-1),entity[2]?.toLowerCase()==='x'?16:10);
 return value>0&&value<=0x10ffff?String.fromCodePoint(value):'';
});
const plain=text=>decode(text.replace(/<[^>]*>/g,' ')).replace(/\s+/g,' ').trim();
// Read public, no-JavaScript result cards. Results are leads only; exact-page
// verification still decides rent, furnishing, tenant pets and stay eligibility.
export function craigslistLeads(html,areas,seen=[]){
 if(!/<ol\b[^>]*class=["'][^"']*\bcl-static-search-results\b/i.test(html))throw new Error('Craigslist search results could not be read; page may be blocked or changed.');
 const leads=new Map();
 for(const match of html.matchAll(/<li\b[^>]*class=["'][^"']*\bcl-static-search-result\b[^"']*["'][^>]*>([\s\S]*?)<\/li>/gi)){
  const block=match[1],href=block.match(/<a\b[^>]*href=["']([^"']+)["']/i)?.[1];
  let url;try{url=canonicalListing(decode(href||''));}catch{continue;}
  if(searchSource(url)?.domain!=='craigslist.org'||seen.some(saved=>sameListing(url,saved)))continue;
  const title=plain(block.match(/<div\b[^>]*class=["']title["'][^>]*>([\s\S]*?)<\/div>/i)?.[1]||'');
  const location=plain(block.match(/<div\b[^>]*class=["']location["'][^>]*>([\s\S]*?)<\/div>/i)?.[1]||'');
  const text=title+' '+location+' '+new URL(url).pathname.replace(/-/g,' ');
  // Search text can match a passing mention; require the locality in the
  // displayed title/location or listing slug, and do not reintroduce the rejected inland areas.
  if(!areas.some(area=>text.toLowerCase().includes(area.toLowerCase())))continue;
  if(/\bla costa\b|\brancho carrillo\b|\broom(?:mate|s? for rent)\b|\bshared (?:room|house)\b/i.test(text))continue;
  leads.set(url,{url,title,location});
 }
 return [...leads.values()];
}
export async function discoverCraigslist(track,seen,fetcher=fetch){
 const url=craigslistSearchURL(track.localities);
 // Workers requires an opt-in compatibility flag for redirect:'error'. Manual
 // handling keeps the single-request boundary and rejects redirects explicitly.
 const response=await fetcher(url,{headers:{Accept:'text/html'},redirect:'manual',signal:AbortSignal.timeout(20000)});
 if(!response.ok){await response.body?.cancel();throw new Error('Craigslist search failed (HTTP '+response.status+').');}
 const html=await response.text();
 if(html.length>2000000)throw new Error('Craigslist search response exceeded the size limit.');
 const leads=craigslistLeads(html,track.localities,seen);
 return {urls:leads.slice(0,12).map(lead=>lead.url),sources:[url],notes:leads.length>12?`${leads.length-12} additional Craigslist leads deferred by the per-track limit.`:''};
}
