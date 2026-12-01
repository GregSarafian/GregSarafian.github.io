import {test} from 'node:test';
import assert from 'node:assert/strict';
import {standardizedAttributes,notableAttribute} from '../units/attributes.js';
test('distinctive amenities have dedicated icons and only confirmed positives are highlighted',()=>{
 for(const [label,icon] of [['Hot tub','hot-tub'],['Pool','pool'],['Sauna','sauna'],['Ocean view','view'],['Rooftop deck','rooftop'],['Beach access','beach']]){
  const unit={city:'San Diego',attributes:[{kind:'amenity',label,value:'Yes'}]};
  const row=standardizedAttributes(unit).find(x=>x.icon===icon);
  assert.ok(row,label);assert.equal(notableAttribute(row,unit),true);
  const unavailable=standardizedAttributes({...unit,attributes:[{kind:'amenity',label,value:'No'}]}).find(x=>x.icon===icon);
  assert.equal(notableAttribute(unavailable,unit),false);
 }
});
test('source-specific unusual features can be highlighted without highlighting unknown basics',()=>{
 const unit={city:'Austin',attributes:[{kind:'feature',label:'Recording studio',value:'Private'}]};
 const row=standardizedAttributes(unit).find(x=>x.label==='Recording studio');
 assert.equal(notableAttribute(row,unit,[unit,{city:'Austin',attributes:[]}]),true);
 assert.equal(notableAttribute(standardizedAttributes(unit).find(x=>x.key==='wifi'),unit,[unit]),false);
});
