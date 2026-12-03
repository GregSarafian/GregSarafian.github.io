import {validateAttributes} from './listing-attributes.mjs';
import { detailedFields, locationFields, propertyLocation } from './import-details.mjs';
export const cities = ['San Diego', 'New York', 'San Francisco', 'Mexico City', 'Hawaii', 'Austin'];
export const statuses = ['Contacted', 'Toured', 'Applied', 'Passed'];
export function validateUnit(input) {
  if (!input || typeof input !== 'object') throw new Error('A listing is required.');
  const out = {};
  out.attributes=validateAttributes(input.attributes);
  if(input.lastResearchedAt)out.lastResearchedAt=String(input.lastResearchedAt).slice(0,30);
  if(input.liked!==undefined&&typeof input.liked!=='boolean')throw new Error('Invalid liked value.');
  out.liked=input.liked??false;
  if(input.archived!==undefined&&typeof input.archived!=='boolean')throw new Error('Invalid archived value.');
  out.archived=input.archived??false;
  for (const [key, max] of Object.entries({ title:200, city:100, neighborhood:100, address:300, url:2000, imageUrl:2000, status:30, notes:5000, sourceNotes:5000, sourceWarning:500, available:10 })) {
    if (input[key] != null && typeof input[key] !== 'string') throw new Error(`Invalid ${key}.`);
    out[key] = (input[key] || '').trim();
    if (out[key].length > max) throw new Error(`${key} is too long.`);
  }
  if(out.city==='San Diego'&&/^cardiff(?:[\s-]+by[\s-]+the[\s-]+sea)?$/i.test(out.neighborhood))out.neighborhood='Cardiff by the Sea';
  // Accept legacy clients while persisting only current statuses.
  if(out.status==='Saved')out.status='';
  if(out.status==='Tour scheduled')out.status='Toured';
  if (!out.title || !out.neighborhood || !cities.includes(out.city) || (out.status!==''&&!statuses.includes(out.status))) throw new Error('Enter a name, neighborhood, supported city, and status.');
  if (out.url) { const url = new URL(out.url); if (!['http:','https:'].includes(url.protocol) || url.username || url.password) throw new Error('Use a public http or https listing link.'); }
  if (out.imageUrl && !photoURL(out.imageUrl)) throw new Error('Use a public HTTPS photo URL.');
  if(input.images!==undefined && (!Array.isArray(input.images)||input.images.length>100||input.images.some(url=>!photoURL(url))))throw new Error('Use up to 100 public HTTPS photo URLs.');
  out.images=[...new Set(input.images||[])];
  if(out.images.length)out.imageUrl=out.images[0];
  for (const [key,min,max,required] of [['price',1,1000000,true],['beds',0,30,true],['baths',0,30,false],['sqft',1,100000,false],['lat',-90,90,false],['lng',-180,180,false]]) {
    const n = input[key];
    if (n == null && !required) {out[key]=null;continue;}
    if (typeof n !== 'number' || !Number.isFinite(n) || n < min || n > max) throw new Error(`Enter a valid ${key}.`);
    out[key]=n;
  }
  if (!Number.isInteger(out.beds) || !Number.isInteger(out.price) || (out.sqft!==null&&!Number.isInteger(out.sqft)) || (out.baths!==null&&!Number.isInteger(out.baths*2))) throw new Error('Use whole bedrooms, dollars, and square feet; half bathrooms are allowed.');
  if ((out.lat === null) !== (out.lng === null)) throw new Error('Provide both latitude and longitude, or leave both blank.');
  if (out.available && (!/^\d{4}-\d{2}-\d{2}$/.test(out.available) || Number.isNaN(Date.parse(out.available)) || new Date(out.available).toISOString().slice(0,10)!==out.available)) throw new Error('Enter a valid availability date.');
  return out;
}
const hosts = ['zillow.com','apartments.com','realtor.com','redfin.com','trulia.com','hotpads.com','streeteasy.com','rent.com','rentals.com','zumper.com','padmapper.com','craigslist.org','compass.com','furnishedfinder.com','facebook.com','sabbaticalhomes.com','airbnb.com','hellolanding.com','outsite.co'];
export function listingURL(raw) {
  const url = new URL(raw);
  if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443') || !hosts.some(host => url.hostname === host || url.hostname.endsWith('.'+host))) throw new Error('Auto-fill supports Zillow, Apartments.com, Realtor, Redfin, Trulia, HotPads, StreetEasy, Rent, Rentals, Zumper, PadMapper, Craigslist, Compass, Furnished Finder, Facebook Marketplace, SabbaticalHomes, Airbnb, Landing, and Outsite. Other links can be saved manually.');
  return url;
}
const decode = s => String(s || '').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Math.min(Number(n),0x10ffff)));
const number = value => { const raw = typeof value === 'object' && value !== null ? value.value : value; if(raw==null||raw==='')return null; const n=Number(String(raw).replace(/[$,]/g,'')); return Number.isFinite(n)?n:null; };
export function photoURL(value, base) {
  if (typeof value !== 'string' || !value.trim()) return '';
  try {
    const url = new URL(value, base || undefined);
    if (url.protocol !== 'https:' || url.username || url.password || url.href.length > 2000) return '';
    if (url.hostname === 'localhost' || url.hostname.endsWith('.localhost') || url.hostname.endsWith('.local') || !url.hostname.includes('.') || /^[\d.]+$/.test(url.hostname) || url.hostname.includes(':')) return '';
    return url.href;
  } catch { return ''; }
}
function imageCandidates(value) {
  if (Array.isArray(value)) return value.flatMap(imageCandidates);
  if (value && typeof value === 'object') return imageCandidates(value.contentUrl || value.url || value.src || value.photoUrl || value['@id']);
  return typeof value === 'string' ? [value] : [];
}
export function extractListing(html, sourceURL = '') {
  const nodes=[];
  function walk(x,depth=0) {if(!x||typeof x!=='object'||depth>12||nodes.length>2000)return;if(Array.isArray(x)){for(const item of x)walk(item,depth+1);return;}nodes.push(x);for(const [key,value] of Object.entries(x))if(!/itemListElement|similar|related|recommend/i.test(key))walk(value,depth+1);}
  for (const match of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {try{walk(JSON.parse(match[1]));}catch{}}
  const propertyNodes=nodes.filter(n=> !/Organization|Person|LocalBusiness/i.test([n['@type']].flat().join(' ')));
  const property = propertyNodes.find(n=>n.address && (n.numberOfBedrooms!=null || /Apartment|House|Residence|Accommodation/i.test([n['@type']].flat().join(' ')))) || propertyNodes.find(n=>n.address) || {};
  const offer = [property.offers].flat().find(n=>n?.price || n?.priceSpecification) || {};
  const meta={};
  for(const match of html.matchAll(/<meta\b[^>]*>/gi)){const attrs={};for(const a of match[0].matchAll(/([\w:-]+)\s*=\s*(["'])(.*?)\2/g))attrs[a[1].toLowerCase()]=decode(a[3]);if(attrs.property||attrs.name)meta[attrs.property||attrs.name]=attrs.content;}
  const imageUrl = [...imageCandidates(property.image), ...imageCandidates(property.photo), meta['og:image:secure_url'], meta['og:image'], meta['twitter:image'], meta['twitter:image:src']].map(value=>photoURL(value,sourceURL)).find(Boolean) || '';
  const title=property.name||meta['og:title']||decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1])||'';
  const address=property.address||{};
  const addressText=typeof address==='string'?address:[address.streetAddress,address.addressLocality,address.addressRegion,address.postalCode].filter(Boolean).join(', ');
  const locality=typeof address==='object'?address.addressLocality:'';
  const city = cities.find(c=>c===locality) || (['Encinitas','La Jolla','Pacific Beach'].includes(locality)?'San Diego':null) || (['Manhattan','Brooklyn','Queens','Bronx','Staten Island'].includes(locality)?'New York':null);
  const fields={imageUrl,title:String(title).slice(0,200),address:addressText,city,neighborhood:locality&&locality!==city?locality:null,price:number(offer.price??offer.priceSpecification?.price),beds:number(property.numberOfBedrooms),baths:number(property.numberOfBathroomsTotal),sqft: /^(FTK|SQF|ft2|sqft)$/i.test(property.floorSize?.unitCode||property.floorSize?.unitText||'')?number(property.floorSize):null,lat:number(property.geo?.latitude),lng:number(property.geo?.longitude)};
  delete fields.address;delete fields.lat;delete fields.lng;
  Object.assign(fields,propertyLocation(property));
  const result = Object.fromEntries(Object.entries(fields).filter(([,v])=>v!==null&&v!==''));
  const details=detailedFields(html,sourceURL);
  for(const [key,value] of Object.entries(details)) if(result[key]==null) result[key]=value;
  const gallery=[...new Set((details.images?.length ? imageCandidates(details.images) : [...imageCandidates(property.image),...imageCandidates(property.photo)]).map(value=>photoURL(value,sourceURL)).filter(Boolean))].slice(0,100);
  delete result.images;
  if(gallery.length){result.images=gallery;result.imageUrl=gallery[0];}
  if(locality) Object.assign(result,locationFields(locality));
  if(result.imageUrl) { result.imageUrl=photoURL(result.imageUrl,sourceURL); if(!result.imageUrl)delete result.imageUrl; }
  const limits={price:[1,1000000],beds:[0,30],baths:[0,30],sqft:[1,100000],lat:[-90,90],lng:[-180,180]};
  for(const [key,[min,max]]of Object.entries(limits))if(result[key]!=null && (result[key]<min||result[key]>max))delete result[key];
  if((result.lat==null)!==(result.lng==null)){delete result.lat;delete result.lng;}
  return result;
}
export function importListingText(text, sourceURL) {
  listingURL(sourceURL);
  if(typeof text!=='string'||text.length>14000||text.trim().length<20)throw new Error('Paste 20–14,000 characters of listing text.');
  const lines=text.split(/\n/).map(s=>s.trim()).filter(Boolean);
  const location=lines.findIndex(s=>/^(?:Apartment|House|Condo|Room|Townhouse|Cottage|Studio) in /i.test(s));
  const start=location>0?location-1:0;
  const escape=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const html='<h1>'+escape(lines[start])+'</h1><p>'+escape(lines.slice(start+1).join(' '))+'</p>';
  const fields=extractListing(html,sourceURL);
  return {fields,message:'Imported pasted listing text. Review the details and add a photo URL if needed.'};
}
export async function fetchListing(raw, fetcher=fetch) {
  let url=listingURL(raw);const original=url;
  for(let redirects=0;redirects<4;redirects++) {
    const response=await fetcher(url.href,{redirect:'manual',headers:{Accept:'text/html','User-Agent':'UnitsTracker/1.0'},signal:AbortSignal.timeout(10000)});
    if([301,302,303,307,308].includes(response.status)){url=listingURL(new URL(response.headers.get('location'),url).href);if(url.hostname.replace(/^www\./,'')!==original.hostname.replace(/^www\./,'')||url.pathname.replace(/\/$/,'')!==original.pathname.replace(/\/$/,''))throw new Error('The original URL redirects away from this listing.');continue;}
    if([404,410].includes(response.status))throw new Error('The original listing is no longer available.');
    if(!response.ok)throw new Error('This listing site blocked automatic import.');
    if(!response.headers.get('content-type')?.includes('text/html'))throw new Error('The link did not return a listing page.');
    const reader=response.body.getReader();let size=0;const chunks=[];
    try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>2000000)throw new Error('Listing page is too large to import.');chunks.push(value);}}finally{await reader.cancel();}
    const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
    const html=new TextDecoder().decode(bytes);
    if(/<title[^>]*>[^<]*(?:Just a moment|Attention Required|Access Denied|Robot Check)/i.test(html) || /id=["'](?:challenge-form|cf-challenge)/i.test(html))throw new Error('The listing site blocked access. Open the listing and enter missing details manually.');
    const fields=extractListing(html, url.href);
    const labels={price:'monthly rent',beds:'bedrooms',baths:'bathrooms',sqft:'square footage',city:'city',neighborhood:'neighborhood',address:'street address',imageUrl:'photo',available:'availability'};
    const missing=Object.keys(labels).filter(key=>fields[key]==null||fields[key]==='').map(key=>labels[key]);
    return {fields,missing,message:Object.keys(fields).length?`Imported available listing details.${missing.length?' Not found: '+missing.join(', ')+'.':''} Review before saving.`:'No listing details were available. Enter the details manually.'};
  }
  throw new Error('The listing redirected too many times.');
}

export function missingListingFields(unit, fields) {
  const patch={};
  if(!unit.images?.length && fields.images?.length){patch.images=fields.images;patch.imageUrl=fields.images[0];}
  else if(!unit.imageUrl && fields.imageUrl)patch.imageUrl=fields.imageUrl;
  if(!unit.address && fields.address)patch.address=fields.address;
  // Keep manually entered locations. Coordinates without an address may be obfuscated.
  if(!unit.address && fields.address && unit.lat==null && unit.lng==null && fields.lat!=null && fields.lng!=null){patch.lat=fields.lat;patch.lng=fields.lng;}
  return patch;
}
