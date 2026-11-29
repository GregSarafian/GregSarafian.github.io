// Stable display vocabulary; absence is never treated as a negative fact.
const definitions = [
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
 ['iron','Ironing board','iron',/^ironing board$/i],
 ['storage','Storage','storage',/^storage$/i],
 ['dresser','Dresser','dresser',/^dresser(?:\(s\)|s)?$/i],
 ['table','Dining table','table',/^dining table$/i],
 ['shades','Room-darkening shades','shades',/^room darkening shades$/i],
 ['curtains','Window coverings','curtains',/^window coverings$/i],
 ['yard','Yard','yard',/^(fenced yard|yard)$/i],
 ['grill','Grill','grill',/^(outdoor grill|grill)$/i],
 ['fireplace','Fireplace','fireplace',/^fireplace$/i],
 ['gym','Exercise equipment','gym',/^exercise equipment$/i],
 ['quiet','Quiet environment','quiet',/^quiet environment$/i],
 ['transit','Public transport','transit',/^(close to public transportation|public transportation)$/i],
 ['stairs','Stairs','stairs',/^stairs(?: at entrance and\/or inside)?$/i],
 ['gate','Gated property','gate',/^gated$/i],
 ['alarm','Security alarm','alarm',/^security alarm$/i],
 ['smoke','Smoke detector','smoke-detector',/^smoke detector$/i],
 ['co','CO detector','co-detector',/^carbon monoxide detector$/i],
 ['extinguisher','Fire extinguisher','extinguisher',/^fire extinguisher$/i],
 ['firstAid','First aid kit','first-aid',/^first aid kit$/i],
 ['occupancy','Maximum occupants','people',/^(max occupancy|occupancy)$/i],
 ['vehicles','Maximum vehicles','vehicles',/^(max vehicles|vehicles)$/i],
 ['rules','House rules','rules',/^house rules$/i]
];
const unknown=/^(unknown|not specified|not listed|unverified|n\/?a)?$/i;
function normalize(def,item) {
 const label=item.label.trim(),value=item.value.trim(),key=def[0];
 if(unknown.test(value))return null;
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
  if(/^(no|none|not available|unavailable)$/i.test(value))return 'Not available';
  if(/in[- ]unit|private/.test(value.toLowerCase()))return value;
  if(/^(yes|included|available|washer and dryer|washer\/dryer)$/i.test(value))return /^washer$/i.test(label)?'Washer available; dryer not specified':'Available · location not specified';
 }
 if(/^(yes|included|available)$/i.test(value)) {
  if(/^free parking/i.test(label))return /premises/i.test(label)?'Free on premises':'Free';
  if(/^full[- ]size fridge/i.test(label))return 'Full-size';
  if(/^smart tv$/i.test(label))return 'Smart TV';
  if(/^fenced yard$/i.test(label))return 'Fenced';
  if(key==='utilities')return value.toLowerCase()==='included'?'Included':'Available · costs not specified';
  if(key==='furnished')return 'Yes';
  return 'Available';
 }
 if(/^(no|none|not available|unavailable)$/i.test(value))return 'Not available';
 return value;
}
export function standardizedAttributes(unit) {
 const rows=new Map(definitions.filter(d=>d[4]).map(d=>[d[0],{key:d[0],label:d[1],icon:d[2],value:'Not specified',specified:false}]));
 for(const item of unit.attributes||[]) {
  if(typeof item.label!=='string'||typeof item.value!=='string')continue;
  let def=definitions.find(d=>d[3].test(item.label.trim()));
  if(def?.[0]==='climate'&&/fans?/i.test(item.value))def=definitions.find(d=>d[0]==='fans');
  // Preserve source-specific extras without inventing a known category.
  def ||= ['other:'+item.label.toLowerCase(),item.label,item.kind==='fee'?'fee':'detail',/.^/];
  const value=normalize(def,item);if(value===null)continue;
  const previous=rows.get(def[0]);
  if(previous?.specified) {
   if(previous.value===value||value==='Available')continue;
   if(previous.value==='Available'){previous.value=value;continue;}
   if(!previous.value.split(' · ').includes(value))previous.value+=' · '+value;
  }else rows.set(def[0],{key:def[0],label:def[1],icon:def[2],value,specified:true});
 }
 return [...rows.values()];
}
