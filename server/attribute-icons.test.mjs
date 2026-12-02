import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {attributeIcon,standardizedAttributes} from '../units/attributes.js';
test('source-specific attributes use relevant symbols that exist in the sprite',()=>{
 const sprite=readFileSync(new URL('../units/icons/ui.svg',import.meta.url),'utf8');
 const cases={'BBQ grill':'grill','Books and reading material':'books','Rain Shower':'shower','Exterior security cameras':'camera','Pool table':'pool-table','Sound system':'sound','Hangers':'hanger','Fire pit':'fire-pit'};
 for(const [label,expected] of Object.entries(cases)){
  assert.equal(attributeIcon(label),expected);
  assert.ok(sprite.includes(`id="${expected}"`));
 }
 const rows=standardizedAttributes({attributes:[{label:'Special amenity',value:'Yes'}]});
 assert.equal(rows.find(r=>r.label==='Special amenity').icon,'feature');
 assert.ok(rows.every(r=>sprite.includes(`id="${r.icon}"`)));
});
