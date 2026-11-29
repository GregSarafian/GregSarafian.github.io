import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {standardizedAttributes} from '../units/attributes.js';
const attr=(label,value)=>({kind:'amenity',label,value});
const row=(attributes,key)=>standardizedAttributes({attributes}).find(a=>a.key===key);
test('missing attributes are unspecified rather than inferred negative',()=>{
 for(const item of standardizedAttributes({})) {assert.equal(item.value,'Not specified');assert.equal(item.specified,false);}
 assert.equal(row([attr('Air conditioning','No')],'ac').value,'Not available');
 assert.equal(row([attr('Pets','No')],'pets').value,'Not allowed');
 assert.equal(row([attr('No smoking','Required')],'smoking').value,'Not allowed');
});
test('laundry preserves location uncertainty and does not confuse hair dryers or dishwashers',()=>{
 assert.equal(row([attr('Washer and dryer','Included')],'laundry').value,'Available · location not specified');
 assert.equal(row([attr('Washer/Dryer','On premises')],'laundry').value,'On premises');
 assert.equal(row([attr('Hair dryer','Included'),attr('Dishwasher','Included')],'laundry').specified,false);
});
test('related but distinct source facts do not imply AC, furnishings or pet permission',()=>{
 const attributes=[attr('Heating/cooling','Portable fans'),attr('Pets live on property','Yes'),attr('Kitchen, bath & linen essentials','Included')];
 assert.equal(row(attributes,'ac').specified,false);assert.equal(row(attributes,'pets').specified,false);assert.equal(row(attributes,'furnished').specified,false);
 assert.equal(row(attributes,'fans').value,'Portable');
});
test('synonyms collapse and specific source details are retained',()=>{
 const result=standardizedAttributes({attributes:[attr('Fridge','Included'),attr('Full-size fridge','Included'),attr('No smoking','Required'),attr('Smoking','Not allowed')]});
 assert.equal(result.filter(a=>a.key==='fridge').length,1);assert.equal(result.find(a=>a.key==='fridge').value,'Full-size');
 assert.equal(result.filter(a=>a.key==='smoking').length,1);
});
test('standard attribute symbols exist in the SVG sprite',()=>{
 const sprite=readFileSync(new URL('../units/icons/ui.svg',import.meta.url),'utf8');
 const attributes=['Hair dryer','Portable fans','Pet deposit','Smoke detector','Carbon monoxide detector','First aid kit','Dedicated workspace','Stairs','Security alarm'].map(label=>attr(label,'Yes'));
 for(const item of standardizedAttributes({attributes}))assert.ok(sprite.includes(`id="${item.icon}"`),item.icon);
 assert.notEqual(row([],'ac').icon,row([],'heating').icon);assert.equal(row([],'smoking').icon,'smoking');
});

test('equivalent source values use the same wording and money format',()=>{
 for(const value of ['Free parking on premises','Free Parking on Premises','Free on premises','Free on-site'])assert.equal(row([attr('Parking',value)],'parking').value,'Free on premises');
 for(const value of ['3000','$3000','$3,000','USD 3000'])assert.equal(row([attr('Deposit',value)],'deposit').value,'$3,000');
 for(const value of ['Fully furnished','furnished','Yes'])assert.equal(row([attr('Furnishings',value)],'furnished').value,'Yes');
 for(const value of ['Full-Size Fridge','Full-size fridge','Full-size refrigerator'])assert.equal(row([attr('Fridge',value)],'fridge').value,'Full-size');
 for(const value of ['WiFi included','internet available','Yes'])assert.equal(row([attr('WiFi',value)],'wifi').value,'Available');
 assert.equal(row([attr('Max occupancy','Max 6')],'occupancy').value,'6 people');
 assert.equal(row([attr('Cleaning fee','$100 (refundable)')],'cleaningFee').value,'$100 (refundable)');
});
test('normalization preserves material distinctions and moves misclassified facts',()=>{
 assert.equal(row([attr('Laundry','In-unit washer and dryer')],'laundry').value,'In-unit');
 assert.equal(row([attr('Laundry','Shared laundry')],'laundry').value,'Shared');
 assert.equal(row([attr('Laundry','On premises')],'laundry').value,'On premises');
 assert.equal(row([attr('Utilities','Paid separately')],'utilities').value,'Not included');
 assert.equal(row([attr('Minimum stay','30 days')],'minimumStay').value,'30 days');
 assert.equal(row([attr('Furnishings','Kitchen, bath & linen essentials')],'furnished').specified,false);
 assert.equal(row([attr('Accessibility','Stairs at entrance and/or inside')],'accessibility'),undefined);
 assert.equal(row([attr('Pets','Allowed with approval')],'pets').value,'Allowed with approval');
});

test('requested attribute order and exclusions apply even when source provides them',()=>{
 const attributes=['Kitchen','Gated property','Public transport','Ironing board','Room-darkening shades','Accessibility'].map(label=>attr(label,'Yes'));
 const result=standardizedAttributes({attributes});
 assert.deepEqual(result.slice(0,13).map(item=>item.key),['laundry','ac','heating','wifi','parking','minimumStay','deposit','cleaningFee','pets','petDeposit','smoking','utilities','dishwasher']);
 for(const label of attributes.map(item=>item.label))assert.ok(!result.some(item=>item.label===label),label);
});
test('Furnished Finder defaults to furnished without overriding explicit detail or other hosts',()=>{
 for(const url of ['https://www.furnishedfinder.com/property/123_1','https://furnishedfinder.com/property/123_1'])
  assert.equal(standardizedAttributes({url}).find(item=>item.key==='furnished').value,'Yes');
 for(const url of ['https://example.com','https://furnishedfinder.com.example.com','invalid'])
  assert.equal(standardizedAttributes({url}).find(item=>item.key==='furnished').specified,false);
 assert.equal(standardizedAttributes({url:'https://www.furnishedfinder.com/property/123_1',attributes:[attr('Furnished','Partially furnished')]}).find(item=>item.key==='furnished').value,'Partially furnished');
});
