import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadSession,saveSession} from '../units/session.js';
const storage=()=>{const data=new Map();return {getItem:key=>data.get(key)||null,setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)};};
test('login survives a fresh tab and logout clears persistent and legacy sessions',()=>{
 const persistent=storage(),tab=storage();
 saveSession('test-token',persistent,tab);
 assert.equal(loadSession(persistent,storage()),'test-token');
 tab.setItem('units-token','legacy-token');
 saveSession('',persistent,tab);
 assert.equal(loadSession(persistent,tab),'');
});
test('an existing tab session migrates so reopening retains the login',()=>{
 const persistent=storage(),tab=storage();
 tab.setItem('units-token','legacy-token');
 assert.equal(loadSession(persistent,tab),'legacy-token');
 assert.equal(tab.getItem('units-token'),null);
 assert.equal(loadSession(persistent,storage()),'legacy-token');
});
