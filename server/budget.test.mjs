import {test} from 'node:test';
import assert from 'node:assert/strict';
import {withinBudget,budgetBounds,budgetHistogram} from '../units/budget.js';
test('budget includes both endpoints, supports unlimited max, and respects zero max',()=>{
 assert.equal(withinBudget(2000,{min:2000,max:4000}),true);
 assert.equal(withinBudget(4000,{min:2000,max:4000}),true);
 assert.equal(withinBudget(1999,{min:2000,max:4000}),false);
 assert.equal(withinBudget(4001,{min:2000,max:4000}),false);
 assert.equal(withinBudget(20000,{min:2000,max:null}),true);
 assert.equal(withinBudget(100,{min:0,max:0}),false);
});
test('histogram uses saved rents and includes highest priced unit',()=>{
 const units=[{price:1000},{price:1000},{price:12000}];
 const ceiling=budgetBounds(units);assert.equal(ceiling,12000);
 const counts=budgetHistogram(units,ceiling);assert.equal(counts.reduce((a,b)=>a+b),3);assert.equal(counts.at(-1),1);
 assert.equal(budgetBounds([],15500),16000);
});
