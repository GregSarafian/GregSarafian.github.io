import {test} from 'node:test';
import assert from 'node:assert/strict';
import {isAvailableNow} from '../units/listing-status.js';
test('available-now uses advertised calendar date including today, and rejects missing or invalid dates',()=>{
 const today=new Date(2026,10,29,8,30);
 for(const value of ['2026-11-28','2026-11-29','2025-12-31'])assert.equal(isAvailableNow(value,today),true);
 for(const value of ['2026-11-30','2027-01-01','','2026-02-30','bad',null])assert.equal(isAvailableNow(value,today),false);
});
