import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rentDivisor} from '../units/rent-split.js';
test('automatic split follows each listing including five bedrooms and studios',()=>{
 for(const beds of [1,2,3,4,5])assert.equal(rentDivisor({beds},'auto'),beds);
 for(const beds of [0,null,undefined])assert.equal(rentDivisor({beds},'auto'),1);
 assert.equal(rentDivisor({beds:5},4),4);
 assert.equal(7500/rentDivisor({beds:4},'auto'),1875);
});
