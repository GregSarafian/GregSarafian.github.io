import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from './worker.mjs';
function fixture(){
 const sqlite=new DatabaseSync(':memory:');sqlite.exec(readFileSync(new URL('./migrations/0001_workspace.sql',import.meta.url),'utf8'));
 sqlite.exec(readFileSync(new URL('./migrations/0002_named_sessions.sql',import.meta.url),'utf8'));
 sqlite.exec(readFileSync(new URL('./migrations/0003_daily_review.sql',import.meta.url),'utf8'));
 sqlite.exec(readFileSync(new URL('./migrations/0009_import_jobs.sql',import.meta.url),'utf8'));
 sqlite.exec(readFileSync(new URL('./migrations/0010_auto_rent_split.sql',import.meta.url),'utf8'));
 sqlite.exec(readFileSync(new URL('./migrations/0011_note_colors.sql',import.meta.url),'utf8'));
 sqlite.exec(readFileSync(new URL('./migrations/0012_blue_notes.sql',import.meta.url),'utf8'));
 sqlite.exec(readFileSync(new URL('./migrations/0013_listing_updates.sql',import.meta.url),'utf8'));
 sqlite.exec(readFileSync(new URL('./migrations/0014_contacted_applied_statuses.sql',import.meta.url),'utf8'));
 sqlite.exec(readFileSync(new URL('./migrations/0015_overserve_downloads.sql',import.meta.url),'utf8'));
 function prepare(sql,values=[]){return {bind(...v){return prepare(sql,v);},async first(){return sqlite.prepare(sql).get(...values);},async all(){return {results:sqlite.prepare(sql).all(...values)};},async run(){return sqlite.prepare(sql).run(...values);}};}
 const env={DB:{prepare,batch:async stmts=>Promise.all(stmts.map(s=>s.run()))},ACCESS_CODES:JSON.stringify({Greg:'greg-test-code',Annie:'annie-test-code',John:'john-test-code'}),ALLOWED_ORIGIN:'https://sarafian.me'};
 const pending=[];
 const call=async(path,method='GET',data,token='',origin='https://sarafian.me')=>worker.fetch(new Request('https://api.example.com/api'+path,{method,headers:{Origin:origin,'Content-Type':'application/json',Authorization:'Bearer '+token},body:data===undefined?undefined:JSON.stringify(data)}),env,{waitUntil(p){pending.push(p.catch(()=>{}));}});
 return {call,sqlite,env,pending};
}
const unit={imageUrl:'https://photos.example.com/unit.jpg',title:'Test',city:'San Diego',neighborhood:'Encinitas',price:4000,beds:2,status:'Saved'};
test('OverServe counts button clicks across visitors without a Units session',async t=>{
 const {call,sqlite,env}=fixture();
 t.after(()=>sqlite.close());
 delete env.ACCESS_CODES;
 const path='/overserve/downloads';
 const initial=await call(path);
 assert.deepEqual(await initial.json(),{count:0});
 assert.equal(initial.headers.get('Cache-Control'),'no-store');
 assert.equal(initial.headers.get('Access-Control-Allow-Origin'),'https://sarafian.me');
 assert.equal((await call(path,'OPTIONS')).status,204);
 assert.equal((await call(path,'DELETE')).status,405);
 assert.equal((await call(path,'POST',undefined,'','https://other.example')).status,403);
 assert.equal((await call(path,'POST',undefined,'','')).status,403);
 const clicks=await Promise.all([call(path,'POST'),call(path,'POST',{count:999})]);
 assert.deepEqual(await Promise.all(clicks.map(response=>response.json())),[{count:1},{count:2}]);
 assert.deepEqual(await (await call(path)).json(),{count:2});
 assert.deepEqual(await (await call(path)).json(),{count:2});
});
test('authenticated CRUD, persisted roommate settings, logout and CORS',async()=>{
 const {call,sqlite}=fixture();
 assert.equal((await call('/workspace')).status,401);
 assert.equal((await call('/login','POST',{user:'Greg',code:'wrong'})).status,401);
 assert.equal((await call('/login','POST',{user:'Greg',code:'greg-test-code'},'','https://evil.test')).status,403);
 const login=await call('/login','POST',{user:'Greg',code:'greg-test-code'});assert.equal(login.status,200);const {token}=await login.json();
 const created=await call('/units','POST',unit,token);assert.equal(created.status,201);const {id}=await created.json();
 assert.equal((await call('/settings','PUT',{roommates:2},token)).status,200);
 assert.equal((await call('/settings','PUT',{roommates:-1},token)).status,400);
 assert.equal((await call('/units/'+id,'PUT',{...unit,price:4500},token)).status,200);
 const snapshot=await (await call('/workspace','GET',undefined,token)).json();assert.equal(snapshot.roommates,2);assert.equal(snapshot.units[0].price,4500);assert.equal(snapshot.units[0].id,id);assert.equal(snapshot.units[0].imageUrl,unit.imageUrl);
 assert.equal((await call('/units/'+id,'DELETE',undefined,token)).status,200);
 assert.equal((await call('/units/'+id,'DELETE',undefined,token)).status,404);
 assert.equal((await (await call('/workspace','GET',undefined,token)).json()).units.length,0);
 assert.equal((await call('/logout','POST',undefined,token)).status,200);assert.equal((await call('/workspace','GET',undefined,token)).status,401);
 sqlite.close();
});
test('login attempts are rate limited',async()=>{const {call,sqlite}=fixture();for(let i=0;i<10;i++)assert.equal((await call('/login','POST',{user:'Greg',code:'bad'})).status,401);assert.equal((await call('/login','POST',{user:'Greg',code:'bad'})).status,429);sqlite.close();});
test('guest totals include the owner, enforce minimum one, and preserve legacy splits',async()=>{
 const {call,sqlite}=fixture();
 const {token}=await (await call('/login','POST',{user:'Greg',code:'greg-test-code'})).json();
 const snapshot=async()=> (await call('/workspace','GET',undefined,token)).json();
 assert.equal((await snapshot()).guests,1);
 for(const guests of [0,-1,1.5,5,21,'2'])assert.equal((await call('/settings','PUT',{guests},token)).status,400);
 assert.equal((await call('/settings','PUT',{guests:3},token)).status,200);
 assert.equal((await snapshot()).guests,3);
 assert.equal((await snapshot()).roommates,2);
 // An older tab uses roommate counts; the new UI reads the equivalent guest total.
 await call('/settings','PUT',{roommates:1},token);
 assert.equal((await snapshot()).guests,2);
 await call('/settings','PUT',{guests:1},token);
 assert.equal((await snapshot()).guests,1);
 assert.equal((await snapshot()).roommates,0);
 assert.equal((await call('/settings','PUT',{guests:4},token)).status,200);
 assert.equal((await snapshot()).guests,4);
 assert.equal((await call('/settings','PUT',{roommates:4},token)).status,400);
 sqlite.close();
});

test('Apple Maps configuration requires authentication and reports missing setup',async()=>{
 const {call,sqlite,env}=fixture();
 assert.equal((await call('/maps-token')).status,401);
 const {token}=await (await call('/login','POST',{user:'Greg',code:'greg-test-code'})).json();
 assert.equal((await call('/maps-token','GET',undefined,token)).status,503);
 env.APPLE_MAPS_TOKEN='test-domain-restricted-token';
 const response=await call('/maps-token','GET',undefined,token);
 assert.equal(response.status,200);assert.equal((await response.json()).token,env.APPLE_MAPS_TOKEN);
 assert.match(response.headers.get('Cache-Control'),/no-store/);
 sqlite.close();
});

test('automatic enrichment persists missing address and preserves existing listing details',async()=>{
 const {call,sqlite}=fixture();
 const {token}=await (await call('/login','POST',{user:'Greg',code:'greg-test-code'})).json();
 const {id}=await (await call('/units','POST',{...unit,url:'https://www.furnishedfinder.com/property/123_1'},token)).json();
 const previousFetch=globalThis.fetch;
 globalThis.fetch=async()=>new Response('<script type="application/ld+json">'+JSON.stringify({'@type':'Apartment',name:'Source title',address:{streetAddress:'123 Coast St',addressLocality:'Encinitas',addressRegion:'CA'},geo:{latitude:33.04,longitude:-117.29},offers:{price:9999}})+'</script>',{headers:{'content-type':'text/html'}});
 try {
  assert.equal((await call('/units/'+id+'/enrich','POST')).status,401);
  const response=await call('/units/'+id+'/enrich','POST',undefined,token);
  assert.equal(response.status,200);assert.equal((await response.json()).fields.address,'123 Coast St, Encinitas, CA');
  const saved=(await (await call('/workspace','GET',undefined,token)).json()).units[0];
  assert.equal(saved.title,'Test');assert.equal(saved.price,4000);assert.equal(saved.lat,33.04);
  await call('/units/'+id,'PUT',{...saved,address:'456 Manual St',lat:33.1,lng:-117.2},token);
  const again=await (await call('/units/'+id+'/enrich','POST',undefined,token)).json();assert.deepEqual(again.fields,{});
 } finally {globalThis.fetch=previousFetch;sqlite.close();}
});

test('likes persist without changing listing data and survive edits from older forms',async()=>{
 const {call,sqlite}=fixture();
 const {token}=await (await call('/login','POST',{user:'Greg',code:'greg-test-code'})).json();
 const {id}=await (await call('/units','POST',unit,token)).json();
 const path='/units/'+id+'/like';
 assert.equal((await call(path,'PUT',{liked:true})).status,401);
 assert.equal((await call(path,'PUT',{liked:'yes'},token)).status,400);
 assert.equal((await call(path,'PUT',{liked:true},token)).status,200);
 await call('/units/'+id,'PUT',{...unit,price:4200},token);
 let saved=(await (await call('/workspace','GET',undefined,token)).json()).units[0];
 assert.equal(saved.likedBy.Greg,true);assert.equal(saved.price,4200);
 sqlite.prepare("UPDATE units SET data=json_set(data,'$.liked',0) WHERE id=?").run(id);
 assert.equal((await call('/units/'+id,'PUT',{images:['https://photos.example.com/gallery.jpg']},token)).status,200);
 saved=(await (await call('/workspace','GET',undefined,token)).json()).units[0];
 assert.equal(saved.likedBy.Greg,true);assert.equal(saved.price,4200);assert.equal(saved.images.length,1);
 await call(path,'PUT',{liked:false},token);
 saved=(await (await call('/workspace','GET',undefined,token)).json()).units[0];assert.equal(saved.likedBy.Greg,false);
 sqlite.close();
});

test('one note per authenticated user replaces only their note and survives listing edits',async()=>{
 const {call,sqlite}=fixture();
 try {
  const tokens={};
  for(const name of ['Greg','Annie','John'])tokens[name]=(await (await call('/login','POST',{user:name,code:name.toLowerCase()+'-test-code'})).json()).token;
  const {id}=await (await call('/units','POST',{...unit,notes:'Existing shared note'},tokens.Greg)).json();
  const path='/units/'+id+'/notes';
  assert.equal((await call(path,'PUT',{note:'Unauthorized'})).status,401);
  for(const name of ['Greg','Annie','John']){
   assert.equal((await call(path,'PUT',{note:name+' note',user:'John'},tokens[name])).status,200);
  }
  const response=await call(path,'POST',{note:'Revised Greg note',notesBy:{Annie:'Overwrite attempt'}},tokens.Greg);
  assert.equal(response.status,200);
  assert.deepEqual((await response.json()).notesBy,{Greg:'Revised Greg note',Annie:'Annie note',John:'John note'});
  assert.equal((await call(path,'PUT',{note:'x'.repeat(5001)},tokens.Greg)).status,400);
  assert.equal((await call(path,'PUT',{note:42},tokens.Greg)).status,400);
  assert.equal((await call('/units/'+id,'PUT',{...unit,price:4500,notesBy:{John:'Overwrite attempt'}},tokens.Annie)).status,200);
  let saved=(await (await call('/workspace','GET',undefined,tokens.Greg)).json()).units[0];
  assert.equal(saved.price,4500);assert.equal(saved.notes,'Existing shared note');
  assert.deepEqual(saved.notesBy,{Greg:'Revised Greg note',Annie:'Annie note',John:'John note'});
  assert.equal((await call(path,'PUT',{note:'   '},tokens.Annie)).status,200);
  saved=(await (await call('/workspace','GET',undefined,tokens.John)).json()).units[0];
  assert.deepEqual(saved.notesBy,{Greg:'Revised Greg note',Annie:'',John:'John note'});
  assert.equal((await call('/units/missing/notes','PUT',{note:'Hello'},tokens.Greg)).status,404);
 } finally {sqlite.close();}
});

test('each named user has a distinct code and session identity; legacy login is rejected',async()=>{
 const {call,sqlite}=fixture();
 for(const [user,code] of [['Greg','greg-test-code'],['Annie','annie-test-code'],['John','john-test-code']]){
  const response=await call('/login','POST',{user,code});assert.equal(response.status,200);
  const login=await response.json();assert.equal(login.user,user);
  const workspace=await (await call('/workspace','GET',undefined,login.token)).json();assert.equal(workspace.user,user);
 }
 assert.equal((await call('/login','POST',{user:'Annie',code:'greg-test-code'})).status,401);
 assert.equal((await call('/login','POST',{user:'Unknown',code:'greg-test-code'})).status,401);
 assert.equal((await call('/login','POST',{password:'test-only-password-long'})).status,401);
 sqlite.close();
});

test('likes belong to the signed-in user and survive other users toggling and editing',async()=>{
 const {call,sqlite}=fixture();
 try {
  const greg=(await (await call('/login','POST',{user:'Greg',code:'greg-test-code'})).json()).token;
  const annie=(await (await call('/login','POST',{user:'Annie',code:'annie-test-code'})).json()).token;
  const {id}=await (await call('/units','POST',unit,greg)).json();
  const path='/units/'+id+'/like';
  await call(path,'PUT',{liked:true,user:'John',likedBy:{John:true}},greg);
  let result=await (await call(path,'PUT',{liked:true},annie)).json();
  assert.deepEqual(result.likedBy,{Greg:true,Annie:true});
  await call('/units/'+id,'PUT',{...unit,likedBy:{John:true}},annie);
  result=await (await call(path,'PUT',{liked:false},greg)).json();
  assert.deepEqual(result.likedBy,{Greg:false,Annie:true});
  const saved=(await (await call('/workspace','GET',undefined,annie)).json()).units[0];
  assert.deepEqual(saved.likedBy,{Greg:false,Annie:true});
 } finally {sqlite.close();}
});

test('URL research requires authentication and does not save units when unconfigured',async()=>{
 const {call,sqlite}=fixture();
 try {
  assert.equal((await call('/import/research','POST',{url:'https://www.furnishedfinder.com/property/1002917_1'})).status,401);
  const {token}=await (await call('/login','POST',{user:'Greg',code:'greg-test-code'})).json();
  const result=await call('/import/research','POST',{url:'https://www.furnishedfinder.com/property/1002917_1'},token);
  assert.match((await result.json()).error,/not configured/);
  assert.equal((await (await call('/workspace','GET',undefined,token)).json()).units.length,0);
 } finally {sqlite.close();}
});

test('saved listing research refresh preserves notes, likes and status while adding attributes',async()=>{
 const {call,sqlite,env}=fixture(),oldFetch=globalThis.fetch;
 try {
  env.OPENAI_API_KEY='test-key';
  const url='https://www.furnishedfinder.com/property/1002917_1';
  const {token}=await (await call('/login','POST',{user:'Greg',code:'greg-test-code'})).json();
  const {id}=await (await call('/units','POST',{...unit,url,notes:'Personal note',status:'Contacted'},token)).json();
  await call('/units/'+id+'/like','PUT',{liked:true},token);
  const result={pageStatus:'verified',listingUrl:url,fields:[{field:'price',value:'3300',sourceUrl:url,evidence:'$3,300 /month'},{field:'notes',value:'Source description',sourceUrl:url,evidence:'Description'}],images:[],attributes:[{kind:'amenity',label:'WiFi',value:'Included',sourceUrl:url,evidence:'WiFi'}],warnings:[]};
  globalThis.fetch=async()=>Response.json({status:'completed',output:[{type:'web_search_call',action:{url}},{type:'message',content:[{type:'output_text',text:JSON.stringify(result)}]}]});
  assert.equal((await call('/units/'+id+'/research','POST',{},token)).status,200);
  let saved=(await (await call('/workspace','GET',undefined,token)).json()).units[0];
  assert.equal(saved.price,3300);assert.equal(saved.notes,'Personal note');assert.equal(saved.status,'Contacted');assert.equal(saved.likedBy.Greg,true);assert.equal(saved.sourceNotes,'Source description');assert.equal(saved.attributes[0].label,'WiFi');
  await call('/units/'+id,'PUT',{...unit,price:3400},token);
  saved=(await (await call('/workspace','GET',undefined,token)).json()).units[0];
  assert.equal(saved.attributes[0].label,'WiFi');assert.equal(saved.sourceNotes,'Source description');assert.equal(saved.likedBy.Greg,true);
 }finally{globalThis.fetch=oldFetch;sqlite.close();}
});

test('daily review routes require sign-in and report empty queue before first run',async()=>{
 const {call,sqlite}=fixture();
 assert.equal((await call('/review')).status,401);
 assert.equal((await call('/search-runs','POST',{})).status,401);
 const {token}=await (await call('/login','POST',{user:'Greg',code:'greg-test-code'})).json();
 const data=await (await call('/review','GET',undefined,token)).json();
 assert.deepEqual(data.candidates,[]);assert.equal(data.lastRun,null);assert.equal(data.profile.studioCap,2000);
 assert.equal((await call('/search-runs','POST',{date:'2026-11-29',candidates:[],summary:'No verified matches',sources:[],blindSpots:['Site blocked']},token)).status,200);
 assert.equal((await (await call('/review','GET',undefined,token)).json()).lastRun.summary,'No verified matches');
 sqlite.close();
});

test('review exposes cloud run failure without leaking internal report data',async()=>{
 const {call,sqlite,env}=fixture();env.RENTAL_SEARCH={};
 sqlite.exec(readFileSync(new URL('./migrations/0004_cloud_search.sql',import.meta.url),'utf8'));
 sqlite.exec(readFileSync(new URL('./migrations/0008_scan_cities.sql',import.meta.url),'utf8'));
 sqlite.prepare('INSERT INTO cloud_search_runs (date,instance_id,state,started_at,report) VALUES (?,?,?,?,?)').run('2026-11-29','run','failed','2026-11-29T15:00:00Z',JSON.stringify({summary:'API temporarily unavailable',internal:'private'}));
 const {token}=await (await call('/login','POST',{user:'Greg',code:'greg-test-code'})).json();
 const response=await call('/review','GET',undefined,token);assert.equal(response.status,200);
 const data=await response.json();assert.equal(data.cloudRun.state,'failed');assert.equal(data.cloudRun.message,'API temporarily unavailable');assert.equal(data.cloudRun.report,undefined);
 sqlite.close();
});

test('Annie supports her requested short code while other users retain the existing minimum',async()=>{
 const {call,sqlite,env}=fixture();
 const codes=JSON.parse(env.ACCESS_CODES);codes.Annie='four';env.ACCESS_CODES=JSON.stringify(codes);
 assert.equal((await call('/login','POST',{user:'Annie',code:'four'})).status,200);
 assert.equal((await call('/login','POST',{user:'Annie',code:'annie-test-code'})).status,401);
 assert.equal((await call('/login','POST',{user:'Greg',code:'greg-test-code'})).status,200);
 codes.John='four';env.ACCESS_CODES=JSON.stringify(codes);
 assert.equal((await call('/login','POST',{user:'John',code:'four'})).status,503);
 sqlite.close();
});

test('city permissions filter reads and enforce all listing writes for each user',async()=>{
 const {call,sqlite}=fixture();
 try {
  const tokens={};
  for(const name of ['Greg','Annie','John'])tokens[name]=(await (await call('/login','POST',{user:name,code:name.toLowerCase()+'-test-code'})).json()).token;
  const cities=['San Diego','New York','San Francisco','Hawaii','Austin','Mexico City'],ids={};
  for(const city of cities){
   const response=await call('/units','POST',{...unit,city},tokens.Greg);
   assert.equal(response.status,201);ids[city]=(await response.json()).id;
  }
  for(const [name,allowed] of [['Greg',cities],['Annie',cities.slice(0,4)],['John',['San Diego']]]){
   const snapshot=await (await call('/workspace','GET',undefined,tokens[name])).json();
   assert.deepEqual(snapshot.allowedCities.slice().sort(),allowed.slice().sort());
   assert.deepEqual(snapshot.units.map(u=>u.city).sort(),allowed.slice().sort());
   for(const city of cities.filter(c=>!allowed.includes(c))){
    assert.equal((await call('/units','POST',{...unit,city},tokens[name])).status,403);
    for(const [suffix,method,data] of [['','PUT',{...unit,city:'San Diego'}],['','DELETE',undefined],['/like','PUT',{liked:true}],['/notes','PUT',{note:'not allowed'}],['/notes','POST',{note:'not allowed'}],['/enrich','POST',{}],['/research','POST',{}]]){
     assert.equal((await call('/units/'+ids[city]+suffix,method,data,tokens[name])).status,404,name+' '+city+' '+method+suffix);
    }
    assert.equal((await call('/units/'+ids['San Diego'],'PUT',{city},tokens[name])).status,403);
   }
   assert.equal((await call('/units/'+ids['San Diego']+'/notes','PUT',{note:name+' note'},tokens[name])).status,200);
   assert.equal((await call('/units/'+ids['San Diego']+'/like','PUT',{liked:true},tokens[name])).status,200);
  }
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM units').get().n,6);
 } finally {sqlite.close();}
});

test('review access does not reveal or allow decisions on another city',async()=>{
 const {call,sqlite}=fixture();
 try {
  const {token}=await (await call('/login','POST',{user:'John',code:'john-test-code'})).json();
  const data={unit:{...unit,city:'New York',attributes:[{kind:'policy',label:'Pets',value:'Allowed'}]},evidence:{pets:'Pets allowed'}};
  sqlite.prepare("INSERT INTO review_candidates VALUES (?,?,?,'pending',?,?,?)").run('nyc-review','https://www.furnishedfinder.com/property/999_1',JSON.stringify(data),'run',new Date().toISOString(),new Date().toISOString());
  const review=await (await call('/review','GET',undefined,token)).json();
  assert.equal(review.candidates.length,0);assert.equal(review.seen.length,0);assert.equal(review.cityActivity.Austin,undefined);
  for(const action of ['accept','dismiss'])assert.equal((await call('/review/nyc-review/'+action,'POST',{},token)).status,404);
  assert.equal(sqlite.prepare('SELECT state FROM review_candidates').get().state,'pending');
 } finally {sqlite.close();}
});

test('manual scans require authentication, dispatch to Cloudflare, and reuse running scans',async()=>{
 const {call,sqlite,env}=fixture();
 sqlite.exec(readFileSync(new URL('./migrations/0004_cloud_search.sql',import.meta.url),'utf8'));
 sqlite.exec(readFileSync(new URL('./migrations/0008_scan_cities.sql',import.meta.url),'utf8'));
 const dispatched=[];env.RENTAL_SEARCH={create:async input=>{dispatched.push(input);return {id:input.id};}};
 assert.equal((await call('/review/scan','POST')).status,401);
 const {token}=await (await call('/login','POST',{user:'John',code:'john-test-code'})).json();
 const response=await call('/review/scan','POST',{},token);
 assert.equal(response.status,202);const result=await response.json();
 assert.equal(dispatched.length,1);assert.deepEqual(dispatched[0].params,{manual:true,city:'San Diego'});
 assert.equal((await call('/review/scan','POST',{},token)).status,429);
 sqlite.prepare('INSERT INTO cloud_search_runs(date,instance_id,state,started_at) VALUES (?,?,?,?)').run('manual-test',result.id,'running',new Date().toISOString());
 const reused=await (await call('/review/scan','POST',{},token)).json();
 assert.equal(reused.existing,true);assert.equal(reused.id,result.id);assert.equal(dispatched.length,1);
 sqlite.close();
});

test('notification settings are authenticated and scoped to the current profile',async()=>{
 const {call,sqlite,env}=fixture();sqlite.exec(readFileSync(new URL('./migrations/0007_push_notifications.sql',import.meta.url),'utf8'));
 env.VAPID_KEYS=JSON.stringify({publicKey:'public-test-key',privateKey:'private-test-key'});
 assert.equal((await call('/notifications/key')).status,401);
 const greg=(await (await call('/login','POST',{user:'Greg',code:'greg-test-code'})).json()).token;
 const john=(await (await call('/login','POST',{user:'John',code:'john-test-code'})).json()).token;
 assert.deepEqual(await (await call('/notifications/key','GET',undefined,greg)).json(),{publicKey:'public-test-key'});
 const pair=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);
 const sub={endpoint:'https://fcm.googleapis.com/fcm/send/test',keys:{p256dh:Buffer.from(await crypto.subtle.exportKey('raw',pair.publicKey)).toString('base64url'),auth:Buffer.alloc(16,1).toString('base64url')}};
 assert.equal((await call('/notifications','PUT',sub,greg)).status,200);
 assert.equal((await (await call('/notifications/status','POST',{endpoint:sub.endpoint},greg)).json()).enabled,true);
 assert.equal((await (await call('/notifications/status','POST',{endpoint:sub.endpoint},john)).json()).enabled,false);
 await call('/notifications','DELETE',{endpoint:sub.endpoint},john);
 assert.equal(sqlite.prepare('SELECT count(*) AS n FROM push_subscriptions').get().n,1);
 await call('/notifications','DELETE',{endpoint:sub.endpoint},greg);
 assert.equal(sqlite.prepare('SELECT count(*) AS n FROM push_subscriptions').get().n,0);sqlite.close();
});

test('manual adds, new notes, and new likes notify once without alerting for edits or unlikes',async()=>{
 const {call,sqlite,env,pending}=fixture();
 sqlite.exec(readFileSync(new URL('./migrations/0007_push_notifications.sql',import.meta.url),'utf8'));
 const b64=x=>Buffer.from(x).toString('base64url');
 const pair=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);
 const publicKey=b64(await crypto.subtle.exportKey('raw',pair.publicKey));
 env.VAPID_KEYS=JSON.stringify({publicKey,privateKey:(await crypto.subtle.exportKey('jwk',pair.privateKey)).d,subject:'https://sarafian.me/units/'});
 const sub={endpoint:'https://fcm.googleapis.com/fcm/send/annie',keys:{p256dh:publicKey,auth:b64(crypto.getRandomValues(new Uint8Array(16)))}};
 sqlite.prepare('INSERT INTO push_subscriptions VALUES (?,?,?,?)').run(sub.endpoint,'Annie',JSON.stringify(sub),new Date().toISOString());
 const originalFetch=globalThis.fetch;let sent=0;
 globalThis.fetch=async()=>{sent++;return new Response(null,{status:201});};
 try{
  const {token}=await (await call('/login','POST',{user:'Greg',code:'greg-test-code'})).json();
  const {id}=await (await call('/units','POST',unit,token)).json();await Promise.all(pending);assert.equal(sent,1);
  await call('/units/'+id+'/notes','PUT',{note:'Looks great'},token);await Promise.all(pending);assert.equal(sent,2);
  await call('/units/'+id+'/notes','PUT',{note:'Edited note'},token);await Promise.all(pending);assert.equal(sent,2);
  await call('/units/'+id+'/like','PUT',{liked:true},token);await Promise.all(pending);assert.equal(sent,3);
  await call('/units/'+id+'/like','PUT',{liked:true},token);await Promise.all(pending);assert.equal(sent,3);
  await call('/units/'+id+'/like','PUT',{liked:false},token);await Promise.all(pending);assert.equal(sent,3);
  await call('/units/'+id+'/notes','PUT',{note:''},token);await Promise.all(pending);assert.equal(sent,3);
 }finally{globalThis.fetch=originalFetch;sqlite.close();}
});
test('only Greg can view and start Austin scans, independently of a running San Diego scan',async()=>{
 const {call,sqlite,env}=fixture();sqlite.exec(readFileSync(new URL('./migrations/0004_cloud_search.sql',import.meta.url),'utf8'));sqlite.exec(readFileSync(new URL('./migrations/0008_scan_cities.sql',import.meta.url),'utf8'));
 const dispatched=[];env.RENTAL_SEARCH={async create(input){dispatched.push(input);}};
 sqlite.prepare("INSERT INTO cloud_search_runs(date,instance_id,state,started_at) VALUES ('2026-11-29','sd-running','running',?)").run(new Date().toISOString());
 for(const user of ['Annie','John']){const {token}=await(await call('/login','POST',{user,code:user.toLowerCase()+'-test-code'})).json();assert.equal((await call('/review?city=Austin','GET',undefined,token)).status,403);assert.equal((await call('/review/scan','POST',{city:'Austin'},token)).status,403);}
 const {token}=await(await call('/login','POST',{user:'Greg',code:'greg-test-code'})).json();
 const review=await(await call('/review?city=Austin','GET',undefined,token)).json();assert.equal(review.profile.furnished,false);assert.equal(review.profile.petsRequired,false);assert.equal(review.cloudRun,null);assert.equal(review.cityActivity['San Diego'].running,true);assert.equal(review.cityActivity.Austin.running,false);
 const scan=await call('/review/scan','POST',{city:'Austin'},token);assert.equal(scan.status,202);assert.equal(dispatched[0].params.city,'Austin');assert.equal((await scan.json()).existing,false);sqlite.close();
});
test('review recovers a hard request-limit failure even if the job could not save its status',async()=>{
 const {call,sqlite,env}=fixture();env.RENTAL_SEARCH={async get(){return {async status(){return {status:'errored',error:{message:'Too many subrequests by single Worker invocation'}};}};}};
 sqlite.exec(readFileSync(new URL('./migrations/0004_cloud_search.sql',import.meta.url),'utf8'));
 sqlite.exec(readFileSync(new URL('./migrations/0008_scan_cities.sql',import.meta.url),'utf8'));
 sqlite.prepare('INSERT INTO cloud_search_runs (date,instance_id,state,started_at) VALUES (?,?,?,?)').run('2026-12-01','run','running','2026-12-01T15:00:00Z');
 const {token}=await(await call('/login','POST',{user:'Greg',code:'greg-test-code'})).json();
 const data=await(await call('/review','GET',undefined,token)).json();
 assert.equal(data.cloudRun.state,'failed');assert.equal(data.cloudRun.failureCode,'request_limit');assert.match(data.cloudRun.message,/Failed — request limit/);
 assert.equal(data.cityActivity['San Diego'].running,false);assert.equal(sqlite.prepare('SELECT state FROM cloud_search_runs').get().state,'failed');sqlite.close();
});

 test('database failures return a service error without exposing internal details',async()=>{
 const {call,sqlite,env}=fixture();
 env.DB.prepare=()=>{throw new Error('D1_ERROR: internal-reference');};
 const response=await call('/workspace');
 assert.equal(response.status,503);
 const data=await response.json();assert.equal(data.code,'database_unavailable');
 assert.doesNotMatch(data.error,/D1_ERROR|internal-reference/);
 sqlite.close();
 });

test('background imports persist, deduplicate, isolate users, and reconcile stopped jobs',async()=>{
 const {call,sqlite,env}=fixture();let starts=0;
 env.LISTING_IMPORT={create:async()=>{starts++;},get:async()=>({status:async()=>({status:'running'})})};
 const greg=(await (await call('/login','POST',{user:'Greg',code:'greg-test-code'})).json()).token;
 const annie=(await (await call('/login','POST',{user:'Annie',code:'annie-test-code'})).json()).token;
 const input={url:'https://www.furnishedfinder.com/property/123_1',city:'San Diego'};
 const start=await call('/imports','POST',input,greg);assert.equal(start.status,202);const {id}=await start.json();
 assert.equal((await (await call('/imports','POST',input,greg)).json()).id,id);assert.equal(starts,1);
 assert.equal((await (await call('/imports','GET',undefined,greg)).json()).jobs[0].state,'processing');
 assert.equal((await (await call('/imports','GET',undefined,annie)).json()).jobs.length,0);
 await call('/imports/'+id,'DELETE',undefined,annie);
 assert.equal((await (await call('/imports','GET',undefined,greg)).json()).jobs.length,1);
 env.LISTING_IMPORT.get=async()=>({status:async()=>({status:'errored'})});
 assert.equal((await (await call('/imports','GET',undefined,greg)).json()).jobs[0].state,'failed');
 await call('/imports/'+id,'DELETE',undefined,greg);
 assert.equal((await (await call('/imports','GET',undefined,greg)).json()).jobs.length,0);sqlite.close();
});

test('Mia can use a separate access code with SD-only access without changing existing accounts',async()=>{
 const {call,sqlite,env}=fixture();env.MIA_ACCESS_CODE='mia-test-code';
 const response=await call('/login','POST',{user:'Mia',code:'mia-test-code'});assert.equal(response.status,200);
 const {token}=await response.json();const workspace=await (await call('/workspace','GET',undefined,token)).json();
 assert.equal(workspace.user,'Mia');assert.deepEqual(workspace.allowedCities,['San Diego']);
 assert.equal((await call('/login','POST',{user:'Mia',code:'wrong'})).status,401);
 assert.equal((await call('/login','POST',{user:'Greg',code:'greg-test-code'})).status,200);
 assert.equal((await call('/login','POST',{user:'John',code:'john-test-code'})).status,200);
 sqlite.close();
});

test('rent split defaults to Auto and persists switching to a manual split and back',async()=>{
 const {call,sqlite}=fixture();const {token}=await (await call('/login','POST',{user:'Greg',code:'greg-test-code'})).json();
 const snapshot=async()=> (await call('/workspace','GET',undefined,token)).json();
 assert.equal((await snapshot()).rentSplit,'auto');
 await call('/settings','PUT',{guests:3},token);assert.equal((await snapshot()).rentSplit,'manual');assert.equal((await snapshot()).guests,3);
 assert.equal((await call('/settings','PUT',{guests:'auto'},token)).status,200);assert.equal((await snapshot()).rentSplit,'auto');
 sqlite.close();
});

test('note colors are validated and saved only for the signed-in user',async()=>{
 const {call,sqlite}=fixture();
 const {token}=await (await call('/login','POST',{user:'Greg',code:'greg-test-code'})).json();
 assert.equal((await call('/settings','PUT',{noteColor:'orange',user:'Annie'},token)).status,200);
 const workspace=await (await call('/workspace','GET',undefined,token)).json();
 assert.deepEqual(workspace.noteColors,{Greg:'orange'});
 assert.equal((await call('/settings','PUT',{noteColor:'blue'},token)).status,200);
 assert.deepEqual((await (await call('/workspace','GET',undefined,token)).json()).noteColors,{Greg:'blue'});
 assert.equal((await call('/settings','PUT',{noteColor:'invalid'},token)).status,400);
 sqlite.close();
});

test('sessions persist for ninety days and renew on return without reviving expired sessions',async()=>{
 const {call,sqlite}=fixture();
 try {
  const {token}=await (await call('/login','POST',{user:'Greg',code:'greg-test-code'})).json();
  const expiry=()=>sqlite.prepare('SELECT expires_at FROM sessions').get().expires_at;
  assert.ok(expiry()>Date.now()+89*86400000);
  sqlite.prepare('UPDATE sessions SET expires_at=?').run(Date.now()+7*86400000);
  assert.equal((await call('/workspace','GET',undefined,token)).status,200);
  assert.ok(expiry()>Date.now()+89*86400000);
  const renewed=expiry();
  assert.equal((await call('/workspace','GET',undefined,token)).status,200);
  assert.equal(expiry(),renewed);
  sqlite.prepare('UPDATE sessions SET expires_at=?').run(Date.now()-1000);
  assert.equal((await call('/workspace','GET',undefined,token)).status,401);
  assert.ok(expiry()<Date.now());
 } finally {sqlite.close();}
});

test('archive and restore retain the listing, notes, likes and edits, with city access enforced',async()=>{
 const {call,sqlite}=fixture();
 try{
  const {token}=await(await call('/login','POST',{user:'Greg',code:'greg-test-code'})).json();
  const {id}=await(await call('/units','POST',unit,token)).json();
  sqlite.prepare("UPDATE units SET data=json_set(data,'$.notesBy',json(?),'$.likedBy',json(?)) WHERE id=?").run(JSON.stringify({Greg:'Keep this note'}),JSON.stringify({Annie:true}),id);
  assert.equal((await call('/units/'+id+'/archive','PUT',{archived:'yes'},token)).status,400);
  assert.equal((await call('/units/'+id+'/archive','PUT',{archived:true},token)).status,200);
  const read=async()=> (await(await call('/workspace','GET',undefined,token)).json()).units.find(u=>u.id===id);
  let saved=await read();assert.equal(saved.archived,true);assert.equal(saved.notesBy.Greg,'Keep this note');assert.equal(saved.likedBy.Annie,true);
  assert.equal((await call('/units/'+id,'PUT',{title:'Updated title'},token)).status,200);
  assert.equal((await read()).archived,true);
  assert.equal((await call('/units/'+id+'/archive','PUT',{archived:false},token)).status,200);
  saved=await read();assert.equal(saved.archived,false);assert.equal(saved.notesBy.Greg,'Keep this note');assert.equal(saved.likedBy.Annie,true);
  const austin=await(await call('/units','POST',{...unit,city:'Austin'},token)).json();
  const annie=await(await call('/login','POST',{user:'Annie',code:'annie-test-code'})).json();
  assert.equal((await call('/units/'+austin.id+'/archive','PUT',{archived:true},annie.token)).status,404);
 }finally{sqlite.close();}
});

test('chronological updates support multiple notes, independent edits, status and like history',async()=>{
 const {call,sqlite}=fixture();
 try{
  const greg=(await(await call('/login','POST',{user:'Greg',code:'greg-test-code'})).json()).token;
  const annie=(await(await call('/login','POST',{user:'Annie',code:'annie-test-code'})).json()).token;
  const {id}=await(await call('/units','POST',unit,greg)).json(),path='/units/'+id+'/updates';
  for(const [noteId,text]of [['note-one','Monday note'],['note-two','Tuesday note']])assert.equal((await call(path,'POST',{id:noteId,type:'note',text,author:'Annie'},greg)).status,200);
  await call(path,'POST',{id:'note-two',type:'note',text:'Duplicate retry'},greg);
  assert.equal((await call(path+'/note-one','PUT',{text:'Monday revised'},annie)).status,404);
  assert.equal((await call(path+'/note-one','PUT',{text:'Monday revised'},greg)).status,200);
  await call(path,'POST',{id:'contacted',type:'status',status:'Contacted'},greg);
  await call('/units/'+id+'/like','PUT',{liked:true,id:'like-one'},annie);
  await call('/units/'+id+'/like','PUT',{liked:true,id:'like-one'},annie);
  await call('/units/'+id+'/like','PUT',{liked:false,id:'unlike-one'},annie);
  let saved=(await(await call('/workspace','GET',undefined,greg)).json()).units[0];
  assert.equal(saved.updates.length,5);assert.equal(saved.status,'Contacted');
  assert.deepEqual(saved.updates.filter(e=>e.type==='note').map(e=>[e.author,e.text]),[['Greg','Monday revised'],['Greg','Tuesday note']]);
  assert.deepEqual(saved.updates.filter(e=>e.type==='like').map(e=>e.liked),[true,false]);
  assert.equal((await call(path,'POST',{type:'note',text:''},greg)).status,400);
  assert.equal((await call(path,'POST',{type:'status',status:'Bogus'},greg)).status,400);
  await call('/units/'+id,'PUT',{...unit,status:'Applied',updates:[]},greg);
  saved=(await(await call('/workspace','GET',undefined,greg)).json()).units[0];assert.equal(saved.updates.length,6);assert.equal(saved.updates.at(-1).status,'Applied');
  const ny=await(await call('/units','POST',{...unit,city:'New York'},greg)).json();
  const john=(await(await call('/login','POST',{user:'John',code:'john-test-code'})).json()).token;
  assert.equal((await call('/units/'+ny.id+'/updates','POST',{type:'note',text:'No access'},john)).status,404);
 }finally{sqlite.close();}
});

test('updates migration preserves legacy notes without inventing dates and can run again safely',()=>{
 const sqlite=new DatabaseSync(':memory:');
 try{
  sqlite.exec('CREATE TABLE units(id TEXT PRIMARY KEY,data TEXT,created_at TEXT)');
  sqlite.prepare('INSERT INTO units VALUES (?,?,?)').run('u',JSON.stringify({notesBy:{Greg:'Earlier note',Annie:'Pink note',John:''},likedBy:{John:true}}),'2026-01-01');
  const migration=readFileSync(new URL('./migrations/0013_listing_updates.sql',import.meta.url),'utf8');sqlite.exec(migration);sqlite.exec(migration);
  const saved=JSON.parse(sqlite.prepare('SELECT data FROM units').get().data);
  assert.equal(saved.updates.length,2);assert.equal(saved.updates[0].createdAt,null);assert.equal(saved.updates[0].text,'Earlier note');assert.equal(saved.notesBy.Annie,'Pink note');assert.equal(saved.likedBy.John,true);
 }finally{sqlite.close();}
});

test('only a note author can delete it; remaining notes and other update history survive',async()=>{
 const {call,sqlite}=fixture();
 try{
  const greg=(await(await call('/login','POST',{user:'Greg',code:'greg-test-code'})).json()).token;
  const annie=(await(await call('/login','POST',{user:'Annie',code:'annie-test-code'})).json()).token;
  const {id}=await(await call('/units','POST',unit,greg)).json(),path='/units/'+id+'/updates';
  for(const noteId of ['first','second'])await call(path,'POST',{id:noteId,type:'note',text:noteId},greg);
  await call(path,'POST',{id:'like',type:'like',liked:true},annie);
  await call(path,'POST',{id:'contacted',type:'status',status:'Contacted'},greg);
  assert.equal((await call(path+'/first','DELETE',undefined,annie)).status,404);
  assert.equal((await call(path+'/like','DELETE',undefined,annie)).status,404);
  assert.equal((await call(path+'/second','DELETE',undefined,greg)).status,200);
  assert.equal((await call(path+'/second','PUT',{text:'Resurrect'},greg)).status,404);
  const saved=(await(await call('/workspace','GET',undefined,greg)).json()).units[0];
  assert.equal(saved.notesBy.Greg,'first');assert.equal(saved.status,'Contacted');assert.equal(saved.likedBy.Annie,true);
  const {noteEntries,listingUpdates}=await import('../units/update-feed.js');assert.deepEqual(noteEntries(saved).map(e=>e.text),['first']);assert.equal(listingUpdates(saved).length,3);
 }finally{sqlite.close();}
});

test('retired statuses clear without losing notes, likes or update history',async()=>{
 const {call,sqlite}=fixture();
 const updates=[{id:'past',type:'status',author:'Greg',status:'Passed'},{id:'memo',type:'note',author:'Greg',text:'Keep this'}];
 for(const status of ['Toured','Passed'])sqlite.prepare('INSERT INTO units (id,data,created_at) VALUES (?,?,?)').run(status,JSON.stringify({...unit,id:status,status,updates,notesBy:{Greg:'Keep this'},likedBy:{Annie:true}}),'2026-12-01');
 sqlite.exec(readFileSync(new URL('./migrations/0014_contacted_applied_statuses.sql',import.meta.url),'utf8'));
 for(const {data} of sqlite.prepare('SELECT data FROM units').all()){
  const saved=JSON.parse(data);assert.equal(saved.status,'');assert.deepEqual(saved.updates,updates);assert.equal(saved.notesBy.Greg,'Keep this');assert.equal(saved.likedBy.Annie,true);
 }
 const {token}=await (await call('/login','POST',{user:'Greg',code:'greg-test-code'})).json();
 for(const status of ['Toured','Passed'])assert.equal((await call('/units/Passed/updates','POST',{type:'status',status},token)).status,400);
 assert.equal((await call('/units/Passed/updates','POST',{type:'status',status:'Applied'},token)).status,200);
 sqlite.close();
});
