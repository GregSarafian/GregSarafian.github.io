// Stable display vocabulary; absence is never treated as a negative fact.
const definitions = [
 ['hotTub','Hot tub','hot-tub',/^(?:private |shared )?(?:hot tub|jacuzzi|spa tub)$/i],
 ['pool','Pool','pool',/^(?:private |shared |swimming )?pool$/i],
 ['sauna','Sauna','sauna',/^(?:private |shared )?sauna$/i],
 ['view','Scenic view','view',/^(?:ocean|sea|lake|mountain|water|city|scenic) views?$/i],
 ['rooftop','Rooftop','rooftop',/^rooftop(?: deck| terrace| lounge)?$/i],
 ['beach','Beach access','beach',/^(?:beach access|beachfront|oceanfront)$/i],

 ['laundry','Washer / dryer','laundry',/^(laundry|washer(?:\s*(?:and|\/)\s*dryer)?)$/i,true],
 ['ac','Air conditioning','ac',/^(air conditioning|a\/?c)$/i,true],
 ['heating','Heating','heating',/^heating$/i,true],
 ['wifi','Wi-Fi','wifi',/^(wi-?fi|internet)$/i,true],
 ['parking','Parking','parking',/^(parking|free parking(?: on premises)?)$/i,true],
 ['pets','Pets','pets',/^(pets|pets allowed|pet policy)$/i,true],
 ['smoking','Smoking','smoking',/^(smoking|no smoking|smoking policy)$/i,true],
 ['furnished','Furnished','sofa',/^(furnishings|furnished)$/i,true],
 ['utilities','Utilities','utilities',/^utilities$/i,true],
 ['kitchen','Kitchen','kitchen',/^kitchen$/i,true],
 ['fridge','Refrigerator','fridge',/^(fridge|full[- ]size fridge|refrigerator)$/i,true],
 ['dishwasher','Dishwasher','dishwasher',/^dishwasher$/i,true],
 ['microwave','Microwave','microwave',/^microwave$/i,true],
 ['stove','Stovetop','stove',/^(stovetop|stove)$/i,true],
 ['outdoor','Outdoor space','outdoor',/^(outdoor space|patio|deck|balcony)$/i,true],
 ['workspace','Workspace','workspace',/^dedicated workspace(?: for laptops)?$|^workspace$/i,true],
 ['tv','TV','tv',/^(smart tv|tv|television)$/i,true],
 ['accessibility','Accessibility','accessibility',/^(accessibility|wheelchair accessible)$/i,true],
 ['minimumStay','Minimum stay','calendar',/^(minimum stay|lease length)$/i,true],
 ['deposit','Security deposit','deposit',/^(deposit|security deposit|refundable deposit)$/i,true],
 ['petDeposit','Pet deposit','pet-deposit',/^pet deposit$/i,true],
 ['cleaningFee','Cleaning fee','cleaning-fee',/^cleaning fee$/i,true],
 ['applicationFee','Application fee','application-fee',/^application fee$/i,true],
 ['fans','Fans','fan',/^(portable fans|fans)$/i],
 ['climate','Heating / cooling','climate',/^heating\/cooling$/i],
 ['internetSpeed','Internet speed','speed',/^internet speed$/i],
 ['residentPets','Pets on property','resident-pets',/^pets live on (?:this )?property$/i],
 ['accessibleParking','Accessible parking','accessible-parking',/^(accessible parking|disabled parking available)$/i],
 ['ev','EV charging','ev',/^ev charg(?:er|ing)$/i],
 ['gasElectric','Gas / electric','meter',/^gas\s*\/\s*electric$/i],
 ['sleeping','Sleeping arrangement','bed',/^(bed arrangement|sleeping arrangement)$/i],
 ['bedroom','Bedroom','bedroom',/^bedroom$/i],
 ['bathroom','Bathroom','bath',/^bathroom$/i],
 ['linens','Bath / linen essentials','linens',/^bath and linen essentials$/i],
 ['essentials','Kitchen / bath / linen essentials','essentials',/^kitchen,? bath (?:and|&) linen essentials$/i],
 ['kitchenEssentials','Kitchen essentials','kitchen-essentials',/^(starter )?kitchen essentials$/i],
 ['cleaning','Cleaning supplies','cleaning',/^cleaning products$|^bathroom cleaning products$|^cleaning products for bathroom$/i],
 ['toiletries','Toiletries','toiletries',/^starter toiletries$/i],
 ['hairDryer','Hair dryer','hair-dryer',/^hair dryer$/i],
 ['iron','Ironing board','iron',/^(iron|ironing board)$/i],
 ['storage','Storage','storage',/^storage$/i],
 ['dresser','Dresser','dresser',/^dresser(?:\(s\)|s)?$/i],
 ['table','Dining table','table',/^dining table$/i],
 ['shades','Room-darkening shades','shades',/^room[- ]darkening shades$/i],
 ['curtains','Window coverings','curtains',/^window coverings$/i],
 ['yard','Yard','yard',/^(fenced yard|yard)$/i],
 ['grill','Grill','grill',/^(outdoor grill|grill)$/i],
 ['fireplace','Fireplace','fireplace',/^fireplace$/i],
 ['gym','Gym / fitness','gym',/^(exercise equipment|gym|fitness center|fitness centre)$/i],
 ['quiet','Quiet environment','quiet',/^quiet environment$/i],
 ['transit','Public transport','transit',/^(close to public transportation|public transportation|public transport)$/i],
 ['stairs','Stairs','stairs',/^stairs(?: at entrance and\/or inside)?$/i],
 ['gate','Gated property','gate',/^(gated|gated property)$/i],
 ['alarm','Security alarm','alarm',/^security alarm$/i],
 ['smoke','Smoke detector','smoke-detector',/^smoke detector$/i],
 ['co','CO detector','co-detector',/^carbon monoxide detector$/i],
 ['extinguisher','Fire extinguisher','extinguisher',/^fire extinguisher$/i],
 ['firstAid','First aid kit','first-aid',/^first aid kit$/i],
 ['occupancy','Maximum occupants','people',/^(max occupancy|occupancy)$/i],
 ['vehicles','Maximum vehicles','vehicles',/^(max vehicles|vehicles)$/i],
 ['rules','House rules','rules',/^house rules$/i]
];
// Source-specific labels keep their wording, but receive a meaningful symbol.
const extraIcons=[
 [/bbq|barbecue|grill/i,'grill'],[/bathtub/i,'bath'],[/shower|rain shower/i,'shower'],
 [/linen|pillow|blanket|comfort/i,'linens'],[/soap|conditioner|shampoo|toiletr/i,'toiletries'],
 [/book|reading/i,'books'],[/cable tv|entertainment/i,'tv'],[/carbon monoxide/i,'co-detector'],
 [/clothing|storage/i,'storage'],[/cooling/i,'ac'],[/parking/i,'parking'],[/dryer|washer/i,'laundry'],
 [/essentials/i,'essentials'],[/camera/i,'camera'],[/fire pit/i,'fire-pit'],[/hanger/i,'hanger'],
 [/hot water/i,'hot-water'],[/housekeeping|cleaning/i,'cleaning'],[/kitchen|appliance/i,'kitchen'],
 [/lease|minimum stay/i,'calendar'],[/occupant/i,'people'],[/vehicle/i,'vehicles'],[/payment/i,'fee'],
 [/dining/i,'table'],[/pool table/i,'pool-table'],[/property type|rental type/i,'building'],
 [/safety/i,'shield'],[/check-in/i,'key'],[/service/i,'service'],[/sleeping/i,'bed'],
 [/smoke alarm/i,'smoke-detector'],[/sound|speaker/i,'sound']
];
export function attributeIcon(label,kind){return extraIcons.find(([pattern])=>pattern.test(label))?.[1]||(kind==='fee'?'fee':'feature');}
const unknown=/^(unknown|not specified|not listed|unverified|n\/?a)?$/i;
function normalize(def,item) {
 const label=item.label.trim(),value=item.value.trim(),key=def[0];
 if(unknown.test(value))return null;
 const clean=value.replace(/\s+/g,' ').replace(/[.!]+$/,'').trim();
 const positive=/^(yes|true|included|available|provided|present)$/i.test(clean);
 const negative=/^(no|false|none|not available|unavailable|not provided)$/i.test(clean);
 if(['deposit','petDeposit','cleaningFee','applicationFee'].includes(key)) {
  const amount=clean.match(/^(?:USD\s*)?\$?\s*([\d,]+(?:\.\d{1,2})?)(?:\s*(?:USD|dollars))?(.*)$/i);
  if(amount&&(!amount[2]||/^\s*(?:\(|refundable|non[- ]refundable|per |\/|one[- ]time)/i.test(amount[2]))) {
   const formatted=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2}).format(Number(amount[1].replace(/,/g,''))).replace(/\.00$/,'');
   return formatted+amount[2].replace(/non refundable/ig,'non-refundable');
  }
  if(/^(none|no fee|free|waived)$/i.test(clean))return 'No fee';
 }
 if(key==='parking') {
  const free=/\bfree\b|no charge|complimentary/i.test(label+' '+clean),site=/premises|on[- ]site/i.test(clean+' '+label);
  if(/^(free(?: parking)?(?: on premises| on[- ]site)?|(?:parking )?on premises|on[- ]site(?: parking)?|complimentary parking|no charge)$/i.test(clean)||positive)
   return free?(site?'Free on premises':'Free'):(site?'On premises':'Available · cost not specified');
 }
 if(key==='laundry'&&!negative) {
  if(/^(?:washer(?: and |\/)dryer |washer and dryer |laundry )?(?:in[- ]unit|in the unit)(?: washer(?: and |\/)dryer| laundry)?$/i.test(clean))return 'In-unit';
  if(/^(?:shared|communal)(?: laundry| washer and dryer| facilities)?$/i.test(clean))return 'Shared';
  if(/^(?:washer(?: and |\/)dryer |washer and dryer |laundry )?(?:on[- ]site|on premises|in building)(?: laundry| washer and dryer)?$/i.test(clean))return 'On premises';
 }
 if(key==='furnished') {
  if(positive||/^(fully )?furnished$/i.test(clean))return 'Yes';
  if(negative||/^unfurnished$/i.test(clean))return 'No';
  if(/^(partially furnished|semi[- ]furnished)$/i.test(clean))return 'Partially furnished';
 }
 if(key==='utilities') {
  if(/^(included|utilities included|included in (?:the )?rent|all utilities included)$/i.test(clean))return 'Included';
  if(/^(not included|utilities not included|paid separately|tenant pays)$/i.test(clean))return 'Not included';
 }
 if(key==='wifi'&&/^(wi-?fi|internet)(?: (?:included|available|provided))?$/i.test(clean))return 'Available';
 if(key==='ac'&&/^(central (?:air|air conditioning|ac)|central)$/i.test(clean))return 'Central';
 if(key==='heating'&&/^central(?: heating| heat)?$/i.test(clean))return 'Central';
 if(key==='fridge'&&/^full[- ]size(?: fridge| refrigerator)?$/i.test(clean))return 'Full-size';
 if(key==='fans'&&(/^portable fans?$/i.test(clean)||(positive&&/portable/i.test(label))))return 'Portable';
 if(key==='tv'&&/^smart tv$/i.test(clean))return 'Smart TV';
 if(key==='accessibility'&&/^wheelchair accessible$/i.test(clean))return 'Wheelchair accessible';
 if(key==='transit'&&(/^(close|nearby|close to public transportation)$/i.test(clean)||positive))return 'Nearby';
 if(key==='workspace'&&/^(for laptops|dedicated workspace(?: for laptops)?)$/i.test(clean))return 'Available';
 if(key==='stairs'&&/^at entrance and\/or inside$/i.test(clean))return 'Entrance and/or interior';
 if(key==='bathroom'&&/^private (?:bath|bathroom)$/i.test(clean))return 'Private';
 if(key==='residentPets'&&(positive||negative))return positive?'Yes':'No';
 if(['occupancy','vehicles'].includes(key)) {
  const count=clean.match(/^(?:max(?:imum)?\s*)?(\d+)(?:\s*(?:people|persons?|guests?|occupants?|vehicles?|cars?))?$/i);
  if(count)return count[1]+' '+(key==='occupancy'?(count[1]==='1'?'person':'people'):(count[1]==='1'?'vehicle':'vehicles'));
 }
 if(key==='minimumStay') {
  const duration=clean.match(/^(\d+)\s*(days?|weeks?|months?|mos?)(?:\s*(?:minimum|min))?$/i);
  if(duration){const unit=/^mo/i.test(duration[2])?'month':duration[2].replace(/s$/i,'').toLowerCase();return `${Number(duration[1])} ${unit}${Number(duration[1])===1?'':'s'}`;}
 }
 if(key==='sleeping') {
  const bed=clean.match(/^(?:bedroom 1\s+)?(king|queen|full|double|twin)(?:[- ]size)?(?: bed)?$/i);
  if(bed)return bed[1][0].toUpperCase()+bed[1].slice(1).toLowerCase()+' bed';
 }
 if(key==='gasElectric'&&/^\$?[\d,]+\s+credit$/i.test(clean))return '$'+Number(clean.replace(/[^\d]/g,'')).toLocaleString('en-US')+' credit';
 if(key==='kitchenEssentials'&&/^starter kitchen essentials$/i.test(clean))return 'Starter supplies';
 if(key==='accessibleParking'&&/^disabled parking available$/i.test(clean))return 'Available';
 if(key==='internetSpeed')return clean.replace(/\s*(mbps|gbps)$/i,(_,unit)=>' '+(unit.toLowerCase()==='mbps'?'Mbps':'Gbps'));

 if(['essentials','shades'].includes(key)&&/^(kitchen,? bath (?:&|and) linen essentials|room darkening shades)$/i.test(clean))return 'Available';
 if(key==='stairs'&&/^stairs at entrance and\/or inside$/i.test(clean))return 'Entrance and/or interior';
 if(key==='smoking') {
  if(/^no smoking$/i.test(label)&&/^(yes|required|included|not allowed)$/i.test(value))return 'Not allowed';
  if(/^(not allowed|prohibited|no smoking|no)$/i.test(value))return 'Not allowed';
  if(/^(allowed|yes|permitted)$/i.test(value)&&!/^no smoking$/i.test(label))return 'Allowed';
 }
 if(key==='pets') {
  if(/^(yes|allowed|pets allowed|permitted)$/i.test(value))return 'Allowed';
  if(/^(no|not allowed|no pets|prohibited)$/i.test(value))return 'Not allowed';
 }
 if(key==='laundry') {
  if(negative)return 'Not available';
  if(/in[- ]unit|private/.test(value.toLowerCase()))return value;
  if(/^(yes|included|available|washer and dryer|washer\/dryer)$/i.test(value))return /^washer$/i.test(label)?'Washer available; dryer not specified':'Available · location not specified';
 }
 if(positive) {
  if(/^free parking/i.test(label))return /premises/i.test(label)?'Free on premises':'Free';
  if(/^full[- ]size fridge/i.test(label))return 'Full-size';
  if(/^smart tv$/i.test(label))return 'Smart TV';
  if(/^fenced yard$/i.test(label))return 'Fenced';
  if(key==='utilities')return value.toLowerCase()==='included'?'Included':'Available · costs not specified';
  if(key==='furnished')return 'Yes';
  return 'Available';
 }
 if(negative)return 'Not available';
 return value;
}
const hiddenAttributes=new Set(['kitchen','gate','transit','iron','shades','accessibility']);
const priorityAttributes=['laundry','ac','heating','wifi','parking','minimumStay','deposit','cleaningFee','pets','petDeposit','smoking','utilities','dishwasher'];
export function standardizedAttributes(unit) {
 const rows=new Map(definitions.filter(d=>d[4]).map(d=>[d[0],{key:d[0],label:d[1],icon:d[2],value:'Not specified',specified:false}]));
 for(const item of unit.attributes||[]) {
  if(typeof item.label!=='string'||typeof item.value!=='string')continue;
  let def=definitions.find(d=>d[3].test(item.label.trim()));
  if(def?.[0]==='climate'&&/fans?/i.test(item.value))def=definitions.find(d=>d[0]==='fans');
  if(['furnished','kitchen'].includes(def?.[0])&&/^kitchen,? bath (?:&|and) linen essentials$/i.test(item.value))def=definitions.find(d=>d[0]==='essentials');
  if(def?.[0]==='accessibility'&&/^stairs at entrance and\/or inside$/i.test(item.value))def=definitions.find(d=>d[0]==='stairs');
  if(def?.[0]==='curtains'&&/^room[- ]darkening shades$/i.test(item.value))def=definitions.find(d=>d[0]==='shades');
  // Preserve source-specific extras without inventing a known category.
  def ||= ['other:'+item.label.toLowerCase(),item.label,attributeIcon(item.label,item.kind),/.^/];
  const value=normalize(def,item);if(value===null)continue;
  const previous=rows.get(def[0]);
  if(previous?.specified) {
   const generic=['Available','Available · location not specified','Available · cost not specified'];
   if(previous.value===value||generic.includes(value))continue;
   if(generic.includes(previous.value)){previous.value=value;continue;}
   if(!previous.value.split(' · ').includes(value))previous.value+=' · '+value;
  }else rows.set(def[0],{key:def[0],label:def[1],icon:def[2],value,specified:true,kind:item.kind});
 }
 // Furnished Finder is furnished by default; keep any explicit source detail.
 try {
  const host=new URL(unit.url).hostname.toLowerCase();
  if((host==='furnishedfinder.com'||host.endsWith('.furnishedfinder.com'))&&!rows.get('furnished').specified)
   rows.set('furnished',{key:'furnished',label:'Furnished',icon:'sofa',value:'Yes',specified:true});
 }catch{}
 const rank=key=>{const index=priorityAttributes.indexOf(key);return index<0?priorityAttributes.length:index;};
 return [...rows.values()].filter(item=>!hiddenAttributes.has(item.key)).sort((a,b)=>rank(a.key)-rank(b.key));
}

export function notableAttribute(item,unit,units=[]) {
 if(!item.specified||/^(not |no\b|none\b|unavailable|unknown)/i.test(item.value))return false;
 const standout=new Set(['hotTub','pool','sauna','view','rooftop','beach','ev','yard','fireplace','gym']);
 if(standout.has(item.key))return true;
 if(!item.key.startsWith('other:')||!['amenity','feature'].includes(item.kind))return false;
 const peers=units.filter(other=>other.city===unit.city);
 const count=peers.filter(other=>(other.attributes||[]).some(a=>'other:'+a.label.toLowerCase()===item.key)).length;
 return peers.length>1&&count<=Math.max(1,Math.floor(peers.length*.2));
}
