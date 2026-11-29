export const cities = ['San Diego', 'New York', 'San Francisco'];
export const statuses = ['Saved', 'Contacted', 'Tour scheduled', 'Applied', 'Passed'];
export function validateUnit(input) {
  if (!input || typeof input !== 'object') throw new Error('A listing is required.');
  const out = {};
  for (const [key, max] of Object.entries({ title:200, city:100, neighborhood:100, address:300, url:2000, imageUrl:2000, status:30, notes:5000, available:10 })) {
    if (input[key] != null && typeof input[key] !== 'string') throw new Error(`Invalid ${key}.`);
    out[key] = (input[key] || '').trim();
    if (out[key].length > max) throw new Error(`${key} is too long.`);
  }
  if (!out.title || !out.neighborhood || !cities.includes(out.city) || !statuses.includes(out.status)) throw new Error('Enter a name, neighborhood, supported city, and status.');
  if (out.url) { const url = new URL(out.url); if (!['http:','https:'].includes(url.protocol) || url.username || url.password) throw new Error('Use a public http or https listing link.'); }
  if (out.imageUrl && !photoURL(out.imageUrl)) throw new Error('Use a public HTTPS photo URL.');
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
const hosts = ['zillow.com','apartments.com','realtor.com','redfin.com','trulia.com','hotpads.com','streeteasy.com','rent.com','rentals.com','zumper.com','padmapper.com','craigslist.org','compass.com','furnishedfinder.com'];
export function listingURL(raw) {
  const url = new URL(raw);
  if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443') || !hosts.some(host => url.hostname === host || url.hostname.endsWith('.'+host))) throw new Error('Auto-fill supports Zillow, Apartments.com, Realtor, Redfin, Trulia, HotPads, StreetEasy, Rent, Rentals, Zumper, PadMapper, Craigslist, Compass, and Furnished Finder. Other links can be saved manually.');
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
  if (value && typeof value === 'object') return imageCandidates(value.contentUrl || value.url || value['@id']);
  return typeof value === 'string' ? [value] : [];
}
export function extractListing(html, sourceURL = '') {
  const nodes=[];
  function walk(x,depth=0) {if(!x||typeof x!=='object'||depth>12||nodes.length>2000)return;if(Array.isArray(x)){for(const item of x)walk(item,depth+1);return;}nodes.push(x);for(const value of Object.values(x))walk(value,depth+1);}
  for (const match of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {try{walk(JSON.parse(match[1]));}catch{}}
  const property = nodes.find(n=>n.address && (n.numberOfBedrooms!=null || /Apartment|House|Residence|Accommodation/i.test([n['@type']].flat().join(' ')))) || nodes.find(n=>n.address) || {};
  const offer = [property.offers].flat().find(n=>n?.price || n?.priceSpecification) || nodes.find(n=>n['@type']==='Offer') || {};
  const meta={};
  for(const match of html.matchAll(/<meta\b[^>]*>/gi)){const attrs={};for(const a of match[0].matchAll(/([\w:-]+)\s*=\s*(["'])(.*?)\2/g))attrs[a[1].toLowerCase()]=decode(a[3]);if(attrs.property||attrs.name)meta[attrs.property||attrs.name]=attrs.content;}
  const imageUrl = [...imageCandidates(property.image), ...imageCandidates(property.photo), meta['og:image:secure_url'], meta['og:image'], meta['twitter:image'], meta['twitter:image:src']].map(value=>photoURL(value,sourceURL)).find(Boolean) || '';
  const title=property.name||meta['og:title']||decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1])||'';
  const address=property.address||{};
  const addressText=typeof address==='string'?address:[address.streetAddress,address.addressLocality,address.addressRegion,address.postalCode].filter(Boolean).join(', ');
  const locality=typeof address==='object'?address.addressLocality:'';
  const city = cities.find(c=>c===locality) || (['Encinitas','La Jolla','Pacific Beach'].includes(locality)?'San Diego':null) || (['Manhattan','Brooklyn','Queens','Bronx','Staten Island'].includes(locality)?'New York':null);
  const fields={imageUrl,title:String(title).slice(0,200),address:addressText,city,neighborhood:locality&&locality!==city?locality:null,price:number(offer.price??offer.priceSpecification?.price),beds:number(property.numberOfBedrooms),baths:number(property.numberOfBathroomsTotal),sqft: /^(FTK|SQF|ft2|sqft)$/i.test(property.floorSize?.unitCode||property.floorSize?.unitText||'')?number(property.floorSize):null,lat:number(property.geo?.latitude),lng:number(property.geo?.longitude)};
  const result = Object.fromEntries(Object.entries(fields).filter(([,v])=>v!==null&&v!==''));
  // Furnished Finder also renders labeled property facts outside JSON-LD.
  // Scope to the main listing, excluding navigation and related rentals.
  if (sourceURL && /(^|\.)furnishedfinder\.com$/.test(new URL(sourceURL).hostname)) {
    const clean = html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
    const heading = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(clean);
    if (heading) {
      const plain = value => decode(value.replace(/<[^>]*>/g, ' ')).replace(/&nbsp;|\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
      const text = plain(clean.slice(heading.index + heading[0].length)).split(/Property availability|Similar rentals|House rules/i)[0];
      const facts = {
        title: plain(heading[1]).slice(0, 200),
        price: number(text.match(/\$\s*([\d,]+(?:\.\d+)?)\s*\/\s*month\b/i)?.[1]),
        beds: number(text.match(/\b(\d+)\s+Bedrooms?\b/i)?.[1]),
        baths: number(text.match(/\b(\d+(?:\.\d+)?)\s+Bathrooms?\b/i)?.[1]),
        sqft: number(text.match(/\b([\d,]+)\s+Sq\.\s*Ft\.?/i)?.[1]),
        city: text.match(/\bin\s+(San Diego|San Francisco|New York),\s*(?:CA|NY)\b/i)?.[1]
      };
      for (const [key, value] of Object.entries(facts)) if (result[key] == null && value != null && value !== '') result[key] = value;
    }
  }
  return result;
}
export async function fetchListing(raw, fetcher=fetch) {
  let url=listingURL(raw);
  for(let redirects=0;redirects<4;redirects++) {
    const response=await fetcher(url.href,{redirect:'manual',headers:{Accept:'text/html','User-Agent':'UnitsTracker/1.0'},signal:AbortSignal.timeout(10000)});
    if([301,302,303,307,308].includes(response.status)){url=listingURL(new URL(response.headers.get('location'),url).href);continue;}
    if(!response.ok)throw new Error('This listing site blocked automatic import.');
    if(!response.headers.get('content-type')?.includes('text/html'))throw new Error('The link did not return a listing page.');
    const reader=response.body.getReader();let size=0;const chunks=[];
    try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>2000000)throw new Error('Listing page is too large to import.');chunks.push(value);}}finally{await reader.cancel();}
    const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
    const fields=extractListing(new TextDecoder().decode(bytes), url.href);
    return {fields,message:Object.keys(fields).length?'Imported available public metadata. Review every field before saving; missing fields need manual entry.':'No listing metadata was available. Enter the details manually.'};
  }
  throw new Error('The listing redirected too many times.');
}
