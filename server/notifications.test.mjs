import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {validateSubscription,notifyNewListings} from './notifications.mjs';
const b64=bytes=>Buffer.from(bytes).toString('base64url');
async function keys(){const pair=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);const jwk=await crypto.subtle.exportKey('jwk',pair.privateKey);return {publicKey:b64(await crypto.subtle.exportKey('raw',pair.publicKey)),privateKey:jwk.d,subject:'https://sarafian.me/units/'};}
async function subscription(){return {endpoint:'https://fcm.googleapis.com/fcm/send/test',keys:{p256dh:(await keys()).publicKey,auth:b64(crypto.getRandomValues(new Uint8Array(16)))}};}
function fixture(){const sql=new DatabaseSync(':memory:');sql.exec(readFileSync(new URL('./migrations/0007_push_notifications.sql',import.meta.url),'utf8'));function prepare(query,values=[]){return {bind(...v){return prepare(query,v);},async first(){return sql.prepare(query).get(...values);},async all(){return {results:sql.prepare(query).all(...values)};},async run(){return sql.prepare(query).run(...values);}};}return {sql,env:{DB:{prepare}}};}
test('push subscriptions reject arbitrary destinations and malformed keys',async()=>{
 const sub=await subscription();assert.equal((await validateSubscription(sub)).endpoint,sub.endpoint);
 for(const endpoint of ['http://fcm.googleapis.com/x','https://127.0.0.1/x','https://fcm.googleapis.com.evil.test/x','https://user:pass@fcm.googleapis.com/x'])await assert.rejects(validateSubscription({...sub,endpoint}));
 await assert.rejects(validateSubscription({...sub,keys:{...sub.keys,auth:'bad'}}));
});
test('new-listing push is encrypted, deduplicated, and expired subscriptions are removed',async()=>{
 const {sql,env}=fixture();env.VAPID_KEYS=JSON.stringify(await keys());const sub=await subscription();
 sql.prepare('INSERT INTO push_subscriptions VALUES (?,?,?,?)').run(sub.endpoint,'Greg',JSON.stringify(sub),new Date().toISOString());
 let calls=0;const send=async(url,payload)=>{calls++;assert.equal(url,sub.endpoint);assert.equal(payload.method.toUpperCase(),'POST');assert.equal(payload.redirect,'manual');assert.equal(new Headers(payload.headers).get('Content-Encoding'),'aes128gcm');assert.ok(payload.body.byteLength>0);return new Response(null,{status:201});};
 assert.equal((await notifyNewListings(env,{added:0},'zero',send)).sent,0);assert.equal(calls,0);
 assert.equal((await notifyNewListings(env,{added:2},'one',send)).sent,1);
 assert.equal((await notifyNewListings(env,{added:2},'one',send)).sent,0);assert.equal(calls,1);
 await notifyNewListings(env,{added:1},'two',async()=>new Response(null,{status:410}));
 assert.equal(sql.prepare('SELECT count(*) AS n FROM push_subscriptions').get().n,0);sql.close();
});

test('activity alerts describe the event, link to the listing, and exclude actors and inaccessible cities',async()=>{
 const {notifyActivity,activityMessage}=await import('./notifications.mjs');
 const {sql,env}=fixture();env.VAPID_KEYS=JSON.stringify(await keys());
 for(const user of ['Greg','Annie','John']){const sub=await subscription();sub.endpoint+='-'+user;sql.prepare('INSERT INTO push_subscriptions VALUES (?,?,?,?)').run(sub.endpoint,user,JSON.stringify(sub),new Date().toISOString());}
 const unit={id:'test-unit',title:'Beach House',city:'New York'};
 for(const kind of ['listing','note','like']){
  const message=activityMessage(kind,'Greg',unit);assert.match(message.body,/Greg.*Beach House/);assert.equal(message.url,'/units/#unit=test-unit');
  const recipients=[];const sent=await notifyActivity(env,kind,'Greg',unit,kind,async url=>{recipients.push(url);return new Response(null,{status:201});});
  assert.equal(sent.sent,1);assert.match(recipients[0],/-Annie$/);
 }
 sql.close();
});
test('Austin scan notifications go only to Greg',async()=>{
 const {sql,env}=fixture();env.VAPID_KEYS=JSON.stringify(await keys());
 for(const user of ['Greg','Annie','John']){const sub=await subscription();sub.endpoint+='-'+user;sql.prepare('INSERT INTO push_subscriptions VALUES (?,?,?,?)').run(sub.endpoint,user,JSON.stringify(sub),new Date().toISOString());}
 const recipients=[];const result=await notifyNewListings(env,{added:1,city:'Austin'},'austin-scan',async url=>{recipients.push(url);return new Response(null,{status:201});});assert.equal(result.sent,1);assert.match(recipients[0],/-Greg$/);sql.close();
});

test('redirected push responses are not recorded as delivered',async()=>{
 const {sql,env}=fixture();env.VAPID_KEYS=JSON.stringify(await keys());const sub=await subscription();
 sql.prepare('INSERT INTO push_subscriptions VALUES (?,?,?,?)').run(sub.endpoint,'Greg',JSON.stringify(sub),new Date().toISOString());
 let calls=0;
 await assert.rejects(notifyNewListings(env,{added:1},'redirect',async(_url,payload)=>{calls++;assert.equal(payload.redirect,'manual');return new Response(null,{status:302,headers:{Location:'https://example.com'}});}),/could not be delivered/);
 assert.equal(calls,1);assert.equal(sql.prepare('SELECT count(*) AS n FROM push_deliveries').get().n,0);sql.close();
});
