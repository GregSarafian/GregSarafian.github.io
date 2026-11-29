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
 assert.equal(row(attributes,'fans').value,'Portable fans');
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
