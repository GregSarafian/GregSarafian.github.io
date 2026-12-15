import {standardizedAttributes} from './attributes.js?v=6';
import {noteEntries} from './update-feed.js?v=4';
import {rentDivisor} from './rent-split.js';

const unknown='Not specified';
const money=value=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(value);
export function comparisonRows(left,right,{guests='auto',availability=value=>value||unknown}={}) {
 const units=[left,right];
 const row=(key,label,icon,value)=>({key,label,icon,values:units.map(value)});
 const rows=[
  row('rent','Monthly rent','fee',u=>u.price>0?money(u.price):unknown),
  row('share','Rent per person','people',u=>u.price>0?`${money(u.price/rentDivisor(u,guests))} each`+(guests==='auto'?` · Auto (${rentDivisor(u,guests)})`:''):unknown),
  row('beds','Bedrooms','bed',u=>u.beds==null?unknown:u.beds===0?'Studio':String(u.beds)),
  row('baths','Bathrooms','bath',u=>u.baths==null?unknown:String(u.baths)),
  row('sqft','Area','area',u=>u.sqft>0?`${u.sqft.toLocaleString()} ft²`:unknown),
  row('available','Availability','calendar',u=>availability(u.available)),
  row('neighborhood','Neighborhood','map',u=>u.neighborhood||unknown),
  row('address','Address','building',u=>u.address||unknown),
  row('status','Status','check',u=>u.status&&u.status!=='Saved'?u.status:'No status')
 ];
 const attributes=units.map(u=>new Map(standardizedAttributes(u).map(a=>[a.key,a])));
 const keys=new Set(attributes.flatMap(a=>[...a.keys()]));
 for(const key of keys){
  const item=attributes[0].get(key)||attributes[1].get(key);
  rows.push({key:'attribute:'+key,label:item.label,icon:item.icon,values:attributes.map(a=>a.get(key)?.value||unknown)});
 }
 rows.push(row('likes','Liked by','heart',u=>Object.keys(u.likedBy||{}).filter(name=>u.likedBy[name]).join(', ')||'No likes'));
 rows.push(row('notes','Notes','note-plus',u=>noteEntries(u).map(entry=>`${entry.author}: ${entry.text}`).join('\n\n')||'No notes'));
 return rows;
}
