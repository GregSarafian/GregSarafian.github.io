import {test} from 'node:test';import assert from 'node:assert/strict';
import {lakeDistanceMiles} from './lake-distance.mjs';import {lake} from './lady-bird-lake.mjs';
test('distance uses the lake shoreline, not a single lake center',()=>{
 for(const [lng,lat]of lake.features[0].geometry.coordinates[0].filter((_,i)=>i%40===0))assert.ok(lakeDistanceMiles(lat,lng)<0.001);
 assert.ok(lakeDistanceMiles(30.2672,-97.7431)<2);
 assert.ok(lakeDistanceMiles(30.35,-97.75)>2);
 assert.equal(lakeDistanceMiles(null,null),Infinity);
});
