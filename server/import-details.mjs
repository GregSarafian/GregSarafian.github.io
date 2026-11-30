const plain = value => String(value || '').replace(/<[^>]*>/g,' ').replace(/&nbsp;|\u00a0/g,' ').replace(/&amp;/g,'&').replace(/&#39;|&apos;/g,"'").replace(/&quot;/g,'"').replace(/\s+/g,' ').trim();
const numeric = value => { if(value==null || value==='')return null; const n=Number(String(value).replace(/[$,]/g,''));return Number.isFinite(n)?n:null; };
export function locationFields(locality) {
  const name=String(locality||'').trim();
  const cities=['San Diego','New York','San Francisco','Mexico City','Hawaii','Austin'];
  const groups={'San Diego':['Encinitas','La Jolla','Pacific Beach','North Park','Little Italy','Ocean Beach','Leucadia','Cardiff-by-the-Sea','Del Mar','Solana Beach','Carlsbad'],'Mexico City':['Ciudad de México','Ciudad de Mexico','CDMX','Roma Norte','Roma Sur','Condesa','Polanco','Coyoacán'],'Hawaii':['Honolulu','Waikiki','Waikīkī','Kailua','Kihei','Lahaina','Hilo','Kailua-Kona','Maui','Oahu','Oʻahu','Kauai','Kauaʻi'],'New York':['Manhattan','Brooklyn','Queens','Bronx','Staten Island']};
  const city=cities.find(c=>c.toLowerCase()===name.toLowerCase()) || Object.keys(groups).find(c=>groups[c].some(n=>n.toLowerCase()===name.toLowerCase()));
  return city ? {city,...(city.toLowerCase()!==name.toLowerCase()?{neighborhood:name}:{})} : {};
}
// A locality alone is not a street address and must not become an exact pin.
export function propertyLocation(item) {
  const address=item.address||item;
  const street=typeof address==='string'?address:address.streetAddress||address.addressLine1||'';
  const fields={};
  if(typeof street==='string' && /\d/.test(street)) fields.address=typeof address==='string'?street:[street,address.addressLocality||address.city,address.addressRegion||address.state,address.postalCode||address.zipcode].filter(Boolean).join(', ');
  const geo=item.geo||item.location||item;
  const lat=numeric(geo.latitude??geo.lat),lng=numeric(geo.longitude??geo.lng??geo.lon);
  if(lat!==null&&lng!==null&&Math.abs(lat)<=90&&Math.abs(lng)<=180){fields.lat=lat;fields.lng=lng;}
  return fields;
}
function dateOnly(value) {
  if(!value)return null;
  const text=String(value).trim();
  if(!/^(\d{4}-\d{2}-\d{2}|[A-Za-z]{3,9}\.?\s+\d{1,2},\s+\d{4})$/.test(text))return null;
  const time=Date.parse(text);return Number.isFinite(time)?new Date(time).toISOString().slice(0,10):null;
}
export function detailedFields(html, sourceURL='') {
  const fields={};
  const clean=html.replace(/<(script|style|nav|footer)\b[^>]*>[\s\S]*?<\/\1>/gi,'');
  const heading=/<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(clean);
  if(heading) {
    const body=clean.slice(heading.index).split(/<(?:h[1-6])\b[^>]*>\s*(?:Similar|Related|Recommended|Nearby)\b/i)[0];
    const text=plain(body).split(/Property availability|Similar rentals|House rules|About the landlord/i)[0];
    fields.title=plain(heading[1]).slice(0,200);
    fields.price=numeric(text.match(/\$\s*([\d,]+(?:\.\d+)?)\s*(?:\/\s*(?:month|mo)\b|per month\b)/i)?.[1]);
    fields.beds=numeric(text.match(/\b(\d+)\s*(?:Bedrooms?|beds?|bdr|bd)\b/i)?.[1]);
    if(fields.beds==null && /\bstudio\b/i.test(plain(heading[1])))fields.beds=0;
    fields.baths=numeric(text.match(/\b(\d+(?:\.\d+)?)\s*(?:(?:Private|Shared|Full)\s+)?(?:Bathrooms?|baths?|ba)\b/i)?.[1]);
    fields.sqft=numeric(text.match(/\b([\d,]+)\s*(?:Sq\.?\s*Ft\.?|sqft|square feet)\b/i)?.[1]);
    const locality=text.match(/\b(?:Apartment|House|Condo|Room|Townhouse|Cottage|Studio)\s+in\s+([^,]{2,60}),\s*(?:California|New York|Texas|CA|NY|TX)\b/i)?.[1];
    Object.assign(fields,locationFields(locality));
    fields.available=dateOnly(text.match(/\bAvailable(?: from)?\s*:\s*(\d{4}-\d{2}-\d{2}|[A-Za-z]{3,9}\.?\s+\d{1,2},\s+\d{4})/i)?.[1]);
    const notes=[];
    for(const regex of [/\bUtilities:\s*(included|not included)/i,/\bMinimum stay:\s*\d+\s*(?:months?|days?)/i,/\bDeposit \(Refundable\)\s*\$[\d,]+/i,/\bPet Deposit \(Refundable\)\s*\$[\d,]+/i,/\bCleaning Fee\s*\$[\d,]+/i]){const value=text.match(regex)?.[0];if(value)notes.push(value);}
    const amenities=plain(body).split(/Similar rentals|Related properties/i)[0];
    const section=amenities.split(/\bAmenities\b/i).slice(1).join(' ').split(/House rules/i)[0];
    const known=['Pets Allowed','WiFi','Free Parking on Premises','Full-Size Fridge','Microwave','Heating','Smart TV','Wheelchair Accessible','Washer','Dryer','Air Conditioning','Dishwasher','Kitchen, Bath & Linen Essentials','Quiet Environment','Storage','Room Darkening Shades','Portable Fans','No Smoking','Security Alarm','Smoke Detector','Carbon Monoxide Detector','First Aid Kit','Fire Extinguisher','Hair Dryer','Ironing Board','Pets Live on This Property','Disabled Parking Available','Starter Toiletries'];
    const found=known.filter(name=>new RegExp('(?:^|\\W)'+name+'(?:$|\\W)','i').test(section));
    if(found.length)notes.push('Amenities: '+found.join(', '));
    if(notes.length)fields.notes=notes.join('\n');
  }
  // Read embedded application JSON without executing scripts, and avoid related listings.
  const candidates=[];let visited=0;
  const sourceId=sourceURL.match(/\/(?:property|homedetails)\/([^/?]+)/)?.[1];
  if(sourceId && /furnishedfinder\.com\//.test(sourceURL)) {
    for(const image of html.matchAll(/<img\b[^>]*>/gi)) {
      const attrs={};for(const match of image[0].matchAll(/([\w:-]+)\s*=\s*(["'])(.*?)\2/g))attrs[match[1].toLowerCase()]=match[3].replace(/&amp;/g,'&');
      if(attrs.alt?.includes('property '+sourceId+' photo ') && (attrs.src||attrs['data-src'])) {(fields.images ||= []).push(attrs['data-src']||attrs.src);}
    }
  }

  function visit(value,depth=0) {
    if(!value||typeof value!=='object'||depth>18||++visited>5000)return;
    if(Array.isArray(value)){for(const item of value)visit(item,depth+1);return;}
    if((value.address||value.streetAddress) && (value.bedrooms!=null||value.bedroomCount!=null||value.numberOfBedrooms!=null))candidates.push(value);
    for(const [key,item]of Object.entries(value))if(!/similar|related|recommend|searchResults|nearby|comparables/i.test(key))visit(item,depth+1);
  }
  for(const script of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/json["'][^>]*>([\s\S]*?)<\/script>/gi)){try{visit(JSON.parse(script[1]));}catch{}}
  const matches=candidates.filter(n=>sourceId && [n.propertyId,n.id,n.listingId].some(id=>String(id)===sourceId));
  const item=matches.length===1?matches[0]:candidates.length===1&&!candidates[0].propertyId&&!candidates[0].id&&!candidates[0].listingId?candidates[0]:null;
  if(item) {
    const address=item.address||item;
    const data={title:item.name||item.title,address:typeof address==='string'?address:[address.streetAddress,address.city||address.addressLocality,address.state||address.addressRegion,address.zipcode||address.postalCode].filter(Boolean).join(', '),beds:numeric(item.bedrooms??item.bedroomCount??item.numberOfBedrooms),baths:numeric(item.bathrooms??item.bathroomCount??item.numberOfBathroomsTotal),sqft:numeric(item.livingArea??item.squareFeet??item.sqft),price:numeric(item.monthlyRent??item.rent),lat:numeric(item.latitude),lng:numeric(item.longitude),available:dateOnly(item.availableDate),imageUrl:item.imgSrc||item.photoUrl};
    delete data.address;delete data.lat;delete data.lng;
    if(Array.isArray(item.photos||item.images))fields.images=item.photos||item.images;
    Object.assign(data,propertyLocation(item),locationFields(address.city||address.addressLocality));
    for(const [key,value]of Object.entries(data))if(value!=null&&value!=='')fields[key]=value;
  }
  return Object.fromEntries(Object.entries(fields).filter(([,value])=>value!=null&&value!==''));
}
