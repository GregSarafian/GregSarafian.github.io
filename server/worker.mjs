import {addUpdate,editUpdate,deleteNoteUpdate} from './updates.mjs';
import {canonicalListing} from './research-import.mjs';
import {isRequestLimit,scanFailure} from './scan-failures.mjs';
import {profileFor,searchProfiles} from './search-profiles.mjs';
import {checkSourcePage} from './source-check.mjs';
import {pushKeys,validateEndpoint,validateSubscription,notifyNewListings,notifyActivity} from './notifications.mjs';
import {allowedCities} from './access.mjs';
import {searchProfile,ingestRun,decideCandidate,removeIneligibleCandidates} from './daily-search.mjs';
import {mergeResearch} from './listing-attributes.mjs';
import { researchListing } from './research-import.mjs';
import { validateUnit, fetchListing, importListingText, missingListingFields } from './listings.mjs';
const hash = async value => [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))].map(b=>b.toString(16).padStart(2,'0')).join('');
const error = (message,status=400) => Object.assign(new Error(message),{status});
async function body(request) {
  if(Number(request.headers.get('content-length'))>60000)throw error('Request too large.',413);
  const reader=request.body?.getReader();if(!reader)return {};
  let text='',size=0;const decoder=new TextDecoder();
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>60000)throw error('Request too large.',413);text+=decoder.decode(value,{stream:true});}text+=decoder.decode();return JSON.parse(text);}catch(e){if(e.status)throw e;throw error('Invalid JSON request.');}finally{await reader.cancel();}
}
async function rateLimit(db,key,limit,seconds) {
  const now=Math.floor(Date.now()/1000),bucket=Math.floor(now/seconds),id=`${key}:${bucket}`;
  const row=await db.prepare('INSERT INTO rate_limits (key,count,expires_at) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1 RETURNING count').bind(id,now+seconds).first();
  if(row.count>limit)throw error('Too many attempts. Please try again later.',429);
}
export default { async fetch(request,env,ctx) {
  const origin=request.headers.get('Origin');
  const allowed=(env.ALLOWED_ORIGIN||'https://sarafian.me').split(',');
  const headers={'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow','Vary':'Origin'};
  if(origin&&allowed.includes(origin))headers['Access-Control-Allow-Origin']=origin;
  const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
  try{
    if(origin&&!allowed.includes(origin))throw error('Origin not allowed.',403);
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'GET,POST,PUT,DELETE,OPTIONS','Access-Control-Allow-Headers':'Content-Type,Authorization','Access-Control-Max-Age':'600'}});
    const path=new URL(request.url).pathname;
    if(path==='/api/health')return json({ok:true});
    if(path==='/api/overserve/downloads'){
      if(request.method==='GET'){
        return json(await env.DB.prepare("SELECT count FROM download_counts WHERE page='overserve'").first());
      }
      if(request.method!=='POST')throw error('Method not allowed.',405);
      if(!origin)throw error('Origin required.',403);
      return json(await env.DB.prepare("UPDATE download_counts SET count=count+1 WHERE page='overserve' RETURNING count").first());
    }
    let accessCodes;try{accessCodes=JSON.parse(env.ACCESS_CODES||'{}');}catch{throw error('Sign-in is not configured.',503);}
    // Keep the existing shared secret intact when adding a new profile.
    if(env.MIA_ACCESS_CODE)accessCodes.Mia=env.MIA_ACCESS_CODE;
    const users=['Greg','Annie','John',...(accessCodes.Mia?['Mia']:[])];
    if(users.some(name=>typeof accessCodes[name]!=='string'||accessCodes[name].length<(['Annie','Mia'].includes(name)?4:8)))throw error('Sign-in is not configured.',503);
    if(path==='/api/login'&&request.method==='POST'){
      await rateLimit(env.DB,`login:${request.headers.get('CF-Connecting-IP')||'local'}`,10,900);
      const input=await body(request);
      const user=users.find(name=>name===input.user);
      const expected=await hash(user?accessCodes[user]:'invalid-user-placeholder'),actual=await hash(String(input.code||''));
      let diff=0;for(let i=0;i<expected.length;i++)diff|=expected.charCodeAt(i)^actual.charCodeAt(i);
      if(diff||!user)throw error('Incorrect name or access code.',401);
      const token=crypto.randomUUID()+crypto.randomUUID();
      await env.DB.prepare('INSERT INTO sessions (token_hash,expires_at,user_name) VALUES (?,?,?)').bind(await hash(token),Date.now()+90*86400000,user).run();
      ctx.waitUntil(env.DB.batch([env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(Date.now()),env.DB.prepare('DELETE FROM rate_limits WHERE expires_at < ?').bind(Math.floor(Date.now()/1000))]));
      return json({token,user});
    }
    const token=request.headers.get('Authorization')?.replace(/^Bearer /,'')||'';
    const tokenHash=await hash(token);
    const session=await env.DB.prepare('SELECT token_hash,user_name,expires_at FROM sessions WHERE token_hash=? AND expires_at>?').bind(tokenHash,Date.now()).first();
    if(!session||!users.includes(session.user_name))throw error('Sign in with your name and access code to continue.',401);
    const cityAccess=allowedCities(session.user_name),cityAccessJSON=JSON.stringify(cityAccess);
    const canAccess=city=>cityAccess.includes(city);
    const assertCity=city=>{if(!canAccess(city))throw error('You do not have access to this city.',403);};
    const unitRoute=path.match(/^\/api\/units\/([\w-]+)(?:\/|$)/);
    if(unitRoute){
      const row=await env.DB.prepare('SELECT data FROM units WHERE id=?').bind(unitRoute[1]).first();
      if(!row||!canAccess(JSON.parse(row.data).city))throw error('Unit not found.',404);
    }
    if(path==='/api/logout'&&request.method==='POST'){await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(tokenHash).run();return json({ok:true});}
    if(path==='/api/notifications/key'&&request.method==='GET'){
      const keys=pushKeys(env);return json({publicKey:keys?.publicKey||null});
    }
    if(path==='/api/notifications/status'&&request.method==='POST'){
      let endpoint;try{endpoint=validateEndpoint((await body(request)).endpoint);}catch{throw error('Invalid notification subscription.');}
      const row=await env.DB.prepare('SELECT user_name FROM push_subscriptions WHERE endpoint=? AND user_name=?').bind(endpoint,session.user_name).first();
      return json({enabled:!!row});
    }
    if(path==='/api/notifications'&&['PUT','DELETE'].includes(request.method)){
      await rateLimit(env.DB,'push:'+session.user_name,30,3600);
      const input=await body(request);
      if(request.method==='DELETE'){
        let endpoint;try{endpoint=validateEndpoint(input.endpoint);}catch{throw error('Invalid notification subscription.');}
        await env.DB.prepare('DELETE FROM push_subscriptions WHERE endpoint=? AND user_name=?').bind(endpoint,session.user_name).run();return json({enabled:false});
      }
      if(!pushKeys(env))throw error('Notifications are not configured.',503);
      let subscription;try{subscription=await validateSubscription(input);}catch{throw error('Invalid notification subscription.');}
      await env.DB.prepare('INSERT INTO push_subscriptions(endpoint,user_name,subscription,created_at) VALUES (?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET user_name=excluded.user_name,subscription=excluded.subscription,created_at=excluded.created_at').bind(subscription.endpoint,session.user_name,JSON.stringify(subscription),new Date().toISOString()).run();
      return json({enabled:true});
    }
    if(path==='/api/imports'&&request.method==='POST'){
      if(!env.LISTING_IMPORT)throw error('Background imports are not configured.',503);
      const input=await body(request),url=canonicalListing(input.url),city=input.city||'San Diego';assertCity(city);
      const existing=await env.DB.prepare("SELECT id FROM import_jobs WHERE user_name=? AND url=? AND state IN ('processing','ready')").bind(session.user_name,url).first();
      if(existing)return json({id:existing.id},202);
      await rateLimit(env.DB,'background-import:'+session.user_name,20,3600);
      const id=crypto.randomUUID(),now=new Date().toISOString();
      await env.DB.prepare('INSERT INTO import_jobs(id,user_name,city,url,created_at,updated_at) VALUES(?,?,?,?,?,?)').bind(id,session.user_name,city,url,now,now).run();
      try{await env.LISTING_IMPORT.create({id,params:{id,url}});}
      catch(e){await env.DB.prepare("UPDATE import_jobs SET state='failed',error=? WHERE id=?").bind('Could not start the import. Please try again.',id).run();throw e;}
      return json({id},202);
    }
    if(path==='/api/imports'&&request.method==='GET'){
      const {results}=await env.DB.prepare("SELECT * FROM import_jobs WHERE user_name=? AND state!='dismissed' ORDER BY created_at DESC").bind(session.user_name).all();
      for(const job of results){
        if(job.state==='processing'&&env.LISTING_IMPORT){try{
          const status=await(await env.LISTING_IMPORT.get(job.id)).status();
          if(['errored','terminated'].includes(status.status)){
            job.state='failed';job.error='The import stopped before finishing. Please try again.';
            await env.DB.prepare("UPDATE import_jobs SET state='failed',error=? WHERE id=? AND state='processing'").bind(job.error,job.id).run();
          }
        }catch{/* A temporary status failure should not discard a running import. */}}
      }
      return json({jobs:results.filter(job=>canAccess(job.city)).map(({user_name,...job})=>({...job,result:job.result?JSON.parse(job.result):null}))});
    }
    const importJob=path.match(/^\/api\/imports\/([\w-]+)$/);
    if(importJob&&request.method==='DELETE'){
      await env.DB.prepare("UPDATE import_jobs SET state='dismissed',updated_at=? WHERE id=? AND user_name=?").bind(new Date().toISOString(),importJob[1],session.user_name).run();return json({ok:true});
    }
    if(path==='/api/workspace'&&request.method==='GET'){
      if(session.expires_at<Date.now()+30*86400000)
        await env.DB.prepare('UPDATE sessions SET expires_at=? WHERE token_hash=?').bind(Date.now()+90*86400000,tokenHash).run();
      const {results}=await env.DB.prepare('SELECT id,data,created_at FROM units ORDER BY created_at DESC').all();
      const settings=await env.DB.prepare('SELECT roommates,rent_split FROM settings WHERE id=1').first();
      const guests=Math.min(4,Math.max(1,(settings?.roommates ?? 0)+1));
      const colors=await env.DB.prepare('SELECT user_name,color FROM note_colors').all();
      const noteColors=Object.fromEntries(colors.results.map(row=>[row.user_name,row.color]));
      return json({user:session.user_name,noteColors,allowedCities:cityAccess,units:results.filter(row=>canAccess(JSON.parse(row.data).city)).map(row=>({...JSON.parse(row.data),id:row.id,createdAt:row.created_at})),guests,roommates:guests-1,rentSplit:settings?.rent_split||'auto'});
    }
    if(path==='/api/review'&&request.method==='GET'){
      const scanCity=new URL(request.url).searchParams.get('city')||'San Diego';assertCity(scanCity);const profile=profileFor(scanCity);
      await removeIneligibleCandidates(env.DB);
      const {results}=await env.DB.prepare("SELECT id,data,created_at FROM review_candidates WHERE state='pending' ORDER BY created_at DESC").all();
      const latest=await env.DB.prepare("SELECT data,created_at FROM search_runs WHERE coalesce(json_extract(data,'$.city'),'San Diego')=? ORDER BY created_at DESC LIMIT 1").bind(scanCity).first();
      const seen=await env.DB.prepare('SELECT source_url,state,data FROM review_candidates').all();
      const cloudRun=env.RENTAL_SEARCH?await env.DB.prepare('SELECT date,instance_id,state,started_at,finished_at,report FROM cloud_search_runs WHERE city=? ORDER BY started_at DESC LIMIT 1').bind(scanCity).first():null;
      if(cloudRun?.state==='running'){
        // A hard platform limit may prevent the Workflow from persisting its own failure.
        try{const execution=await(await env.RENTAL_SEARCH.get(cloudRun.instance_id)).status();
          if(['errored','terminated'].includes(execution.status)){
            const report=scanFailure(execution.error?.message||'Scan stopped before completion.');
            cloudRun.state='failed';cloudRun.finished_at=new Date().toISOString();cloudRun.report=JSON.stringify(report);
            await env.DB.prepare("UPDATE cloud_search_runs SET state='failed',finished_at=?,report=? WHERE date=? AND state='running'").bind(cloudRun.finished_at,cloudRun.report,cloudRun.date).run();
          }
        }catch{/* Keep existing results available during a temporary status API failure. */}
      }
      if(cloudRun){const report=cloudRun.report?JSON.parse(cloudRun.report):{};cloudRun.message=report.summary||null;cloudRun.failureCode=report.failureCode||(isRequestLimit(report.summary)?'request_limit':null);delete cloudRun.report;}
      const cityActivity=Object.fromEntries(cityAccess.map(city=>[city,{count:results.filter(row=>JSON.parse(row.data).unit?.city===city).length,running:false}]));
      if(env.RENTAL_SEARCH){const runs=await env.DB.prepare('SELECT city,state FROM cloud_search_runs ORDER BY started_at DESC').all();const checked=new Set();for(const run of runs.results){if(checked.has(run.city))continue;checked.add(run.city);if(cityActivity[run.city])cityActivity[run.city].running=run.state==='running';}}
      return json({cityActivity,cloudRun:cloudRun||null,seen:seen.results.filter(row=>canAccess(JSON.parse(row.data).unit?.city)).map(({source_url,state})=>({source_url,state})),profile,profiles:Object.values(searchProfiles).filter(p=>canAccess(p.city)),candidates:results.filter(row=>JSON.parse(row.data).unit?.city===scanCity&&canAccess(scanCity)).map(row=>({...JSON.parse(row.data),id:row.id,createdAt:row.created_at})),lastRun:latest?{...JSON.parse(latest.data),at:latest.created_at}:null});
    }
    if(path==='/api/review/scan'&&request.method==='POST'){
      const input=await body(request),scanCity=input.city||'San Diego';assertCity(scanCity);profileFor(scanCity);
      if(!env.RENTAL_SEARCH)throw error('Auto Scan is not configured.',503);
      const running=await env.DB.prepare("SELECT instance_id FROM cloud_search_runs WHERE state='running' AND city=? ORDER BY started_at DESC LIMIT 1").bind(scanCity).first();
      if(running)return json({id:running.instance_id,state:'running',existing:true},202);
      // Atomic rate limit also closes the gap before a new workflow claims its run.
      await rateLimit(env.DB,'manual-scan:'+scanCity,1,60);
      const id='rentals-manual-'+crypto.randomUUID();
      await env.RENTAL_SEARCH.create({id,params:{manual:true,city:scanCity}});
      return json({id,state:'running',existing:false},202);
    }
    if(path==='/api/search-runs'&&request.method==='POST'){
      await rateLimit(env.DB,'search-run',10,3600);
      const input=await body(request);assertCity(input.city||'San Diego');const report=await ingestRun(env.DB,input);
      ctx.waitUntil(notifyNewListings(env,report,'import-'+crypto.randomUUID()).catch(()=>{}));
      return json(report);
    }
    const reviewAction=path.match(/^\/api\/review\/([\w-]+)\/(accept|dismiss)$/);
    if(reviewAction&&request.method==='POST'){
      const row=await env.DB.prepare('SELECT data FROM review_candidates WHERE id=?').bind(reviewAction[1]).first();
      if(!row||!canAccess(JSON.parse(row.data).unit?.city))throw error('Candidate not found.',404);
      if(reviewAction[2]==='accept'){const source=await checkSourcePage(JSON.parse(row.data).unit.url);if(source.status==='unavailable')throw error(source.reason+' This candidate cannot be accepted.',409);}
      const decision=await decideCandidate(env.DB,reviewAction[1],reviewAction[2]);
      if(decision.created)ctx.waitUntil(notifyActivity(env,'listing',session.user_name,{...JSON.parse(row.data).unit,id:decision.id},'listing-'+decision.id).catch(()=>console.warn('Activity notification delivery failed.')));
      return json(decision);
    }
    if(path==='/api/maps-token'&&request.method==='GET'){
      if(!env.APPLE_MAPS_TOKEN)throw error('Apple Maps is not configured yet.',503);
      return json({token:env.APPLE_MAPS_TOKEN});
    }
    if(path==='/api/settings'&&request.method==='PUT'){
      const input=await body(request);
      if(input.noteColor!==undefined){
        if(!['yellow','pink','orange','green','blue'].includes(input.noteColor))throw error('Choose a valid note color.');
        await env.DB.prepare('INSERT INTO note_colors(user_name,color) VALUES (?,?) ON CONFLICT(user_name) DO UPDATE SET color=excluded.color').bind(session.user_name,input.noteColor).run();
        return json({noteColor:input.noteColor});
      }
      // Keep the existing storage and legacy API compatible with already-open tabs.
      if(input.guests==='auto'){await env.DB.prepare("UPDATE settings SET rent_split='auto' WHERE id=1").run();return json({rentSplit:'auto'});}
      const guests=input.guests ?? (typeof input.roommates==='number' ? input.roommates+1 : undefined);
      if(!Number.isInteger(guests)||guests<1||guests>4)throw error('Guests must be a whole number from 1 to 4, including you.');
      const roommates=guests-1;
      await env.DB.prepare("UPDATE settings SET roommates=?,rent_split='manual' WHERE id=1").bind(roommates).run();return json({guests,roommates,rentSplit:'manual'});
    }
    if(path==='/api/units'&&request.method==='POST'){
      const unit=validateUnit(await body(request)),id=crypto.randomUUID(),createdAt=new Date().toISOString();
      assertCity(unit.city);
      await env.DB.prepare('INSERT INTO units (id,data,created_at) VALUES (?,?,?)').bind(id,JSON.stringify(unit),createdAt).run();
      ctx.waitUntil(notifyActivity(env,'listing',session.user_name,{...unit,id},'listing-'+id).catch(()=>console.warn('Activity notification delivery failed.')));
      return json({...unit,id,createdAt},201);
    }
    const researchRefresh=path.match(/^\/api\/units\/([\w-]+)\/research$/);
    if(researchRefresh&&request.method==='POST') {
      const row=await env.DB.prepare('SELECT data FROM units WHERE id=?').bind(researchRefresh[1]).first();
      if(!row)throw error('Unit not found.',404);
      const original=JSON.parse(row.data);assertCity(original.city);
      if(!original.url)throw error('This listing has no source URL.');
      await rateLimit(env.DB,'research-minute',2,60);
      await rateLimit(env.DB,'research-day',30,86400);
      const result=await researchListing(original.url,env);
      if(!Object.keys(result.fields).length)throw error('No verified listing details were found.');
      // Re-read after research so notes and likes added during the request survive.
      const latest=await env.DB.prepare('SELECT data FROM units WHERE id=?').bind(researchRefresh[1]).first();
      if(!latest)throw error('Unit was deleted during research.',409);
      const current=JSON.parse(latest.data);assertCity(current.city);
      if(current.url!==original.url)throw error('Listing URL changed during research. Retry.',409);
      for(const key of Object.keys(result.fields))if(JSON.stringify(current[key])!==JSON.stringify(original[key]))delete result.fields[key];
      const merged=mergeResearch(current,result);
      const saved={...merged,...validateUnit(merged)};assertCity(saved.city);
      const update=await env.DB.prepare('UPDATE units SET data=? WHERE id=? AND data=?').bind(JSON.stringify(saved),researchRefresh[1],latest.data).run();
      if(!(update.meta?.changes??update.changes))throw error('Listing changed while saving. Retry.',409);
      return json({fields:result.fields,missing:result.missing,attributeCount:saved.attributes.length,photoCount:saved.images.length});
    }
    const refresh=path.match(/^\/api\/units\/([\w-]+)\/enrich$/);
    if(refresh&&request.method==='POST'){
      const row=await env.DB.prepare('SELECT data FROM units WHERE id=?').bind(refresh[1]).first();
      if(!row)throw error('Unit not found.',404);
      const unit=JSON.parse(row.data);assertCity(unit.city);
      if(!unit.url)return json({fields:{}});
      await rateLimit(env.DB,'import',30,3600);
      const imported=await fetchListing(unit.url);
      const fields=missingListingFields(unit,imported.fields);
      if(Object.keys(fields).length){
        const merged={...unit,...validateUnit({...unit,...fields})};assertCity(merged.city);
        // Compare-and-swap avoids overwriting edits made while the source was loading.
        const result=await env.DB.prepare('UPDATE units SET data=? WHERE id=? AND data=?').bind(JSON.stringify(merged),refresh[1],row.data).run();
        if(!(result.meta?.changes??result.changes))return json({fields:{}});
      }
      return json({fields});
    }
    const noteMatch=path.match(/^\/api\/units\/([\w-]+)\/notes$/);
    if(noteMatch&&['POST','PUT'].includes(request.method)){
      const {note}=await body(request);if(typeof note!=='string'||note.length>5000)throw error('Enter a note of up to 5,000 characters.');
      // The session owns this slot; clients cannot choose another author.
      const userPath='$.notesBy.'+session.user_name;
      const fresh=note.trim()?await env.DB.prepare("UPDATE units SET data=json_set(data,?,?) WHERE id=? AND json_extract(data,'$.city') IN (SELECT value FROM json_each(?)) AND coalesce(json_extract(data,?),'')=''").bind(userPath,note.trim(),noteMatch[1],cityAccessJSON,userPath).run():null;
      const result=await env.DB.prepare("UPDATE units SET data=json_set(data,?,?) WHERE id=? AND json_extract(data,'$.city') IN (SELECT value FROM json_each(?))").bind(userPath,note.trim(),noteMatch[1],cityAccessJSON).run();
      if(!(result.meta?.changes??result.changes))throw error('Unit not found.',404);
      const row=await env.DB.prepare('SELECT data FROM units WHERE id=?').bind(noteMatch[1]).first();
      const unit=JSON.parse(row.data);assertCity(unit.city);
      if(fresh&&(fresh.meta?.changes??fresh.changes))ctx.waitUntil(notifyActivity(env,'note',session.user_name,{...unit,id:noteMatch[1]}).catch(()=>console.warn('Activity notification delivery failed.')));
      return json({notesBy:unit.notesBy});
    }
    const updateMatch=path.match(/^\/api\/units\/([\w-]+)\/updates(?:\/([\w-]+))?$/);
    const like=path.match(/^\/api\/units\/([\w-]+)\/like$/);
    if((updateMatch&&['POST','PUT','DELETE'].includes(request.method))||(like&&request.method==='PUT')){
      const input=await body(request),id=(updateMatch||like)[1];
      if(request.method==='DELETE'&&!updateMatch?.[2])throw error('Choose a note to delete.');
      const result=updateMatch?.[2]
        ?(request.method==='DELETE'?await deleteNoteUpdate(env.DB,id,session.user_name,cityAccess,updateMatch[2]):await editUpdate(env.DB,id,session.user_name,cityAccess,updateMatch[2],input.text))
        :await addUpdate(env.DB,id,session.user_name,cityAccess,like?{id:input.id,type:'like',liked:input.liked}:input);
      const unit=result.unit;
      if(result.changed&&((input.type==='note')||((like||input.type==='like')&&input.liked)))ctx.waitUntil(notifyActivity(env,input.type==='note'?'note':'like',session.user_name,{...unit,id}).catch(()=>console.warn('Activity notification delivery failed.')));
      return json({updates:unit.updates||[],status:unit.status,likedBy:unit.likedBy||{},notesBy:unit.notesBy||{},liked:!!unit.likedBy?.[session.user_name]});
    }
    const archive=path.match(/^\/api\/units\/([\w-]+)\/archive$/);
    if(archive&&request.method==='PUT'){
      const {archived}=await body(request);if(typeof archived!=='boolean')throw error('Invalid archived value.');
      const result=await env.DB.prepare("UPDATE units SET data=json_set(data,'$.archived',json(?)) WHERE id=? AND json_extract(data,'$.city') IN (SELECT value FROM json_each(?))").bind(JSON.stringify(archived),archive[1],cityAccessJSON).run();
      if(!(result.meta?.changes??result.changes))throw error('Unit not found.',404);
      return json({archived});
    }
    const match=path.match(/^\/api\/units\/([\w-]+)$/);
    if(match&&['PUT','DELETE'].includes(request.method)){
      const row=await env.DB.prepare('SELECT id,data FROM units WHERE id=?').bind(match[1]).first();if(!row)throw error('Unit not found.',404);assertCity(JSON.parse(row.data).city);
      if(request.method==='PUT'){const input=await body(request);const unit=validateUnit({...JSON.parse(row.data),...input,liked:input.liked??Boolean(JSON.parse(row.data).liked)});assertCity(unit.city);if(unit.status!==(JSON.parse(row.data).status||''))await addUpdate(env.DB,match[1],session.user_name,cityAccess,{type:'status',status:unit.status});await env.DB.prepare("UPDATE units SET data=json_set(?,'$.updates',json(coalesce(json_extract(data,'$.updates'),'[]')),'$.notesBy',json(coalesce(json_extract(data,'$.notesBy'),'{}')),'$.likedBy',json(coalesce(json_extract(data,'$.likedBy'),'{}')),'$.liked',json(coalesce(json_extract(data,'$.liked'),'false'))) WHERE id=? AND json_extract(data,'$.city') IN (SELECT value FROM json_each(?))").bind(JSON.stringify(unit),match[1],cityAccessJSON).run();}
      else await env.DB.prepare("DELETE FROM units WHERE id=? AND json_extract(data,'$.city') IN (SELECT value FROM json_each(?))").bind(match[1],cityAccessJSON).run();
      return json({ok:true});
    }
    if(path==='/api/import/research'&&request.method==='POST'){
      const input=await body(request);
      await rateLimit(env.DB,'research-minute',2,60);
      await rateLimit(env.DB,'research-day',30,86400);
      return json(await researchListing(input.url,env));
    }
    if(path==='/api/import'&&request.method==='POST'){
      await rateLimit(env.DB,'import',30,3600);const input=await body(request);return json(input.text ? importListingText(input.text,input.url) : await fetchListing(input.url));
    }
    if(path==='/api/geocode'&&request.method==='POST'){
      await rateLimit(env.DB,'geocode-second',1,2);await rateLimit(env.DB,'geocode-hour',60,3600);
      const {address,city}=await body(request);if(typeof address!=='string'||address.length>300||typeof city!=='string'||city.length>100)throw error('Enter a valid street address and city.');
      assertCity(city);
      const url=new URL('https://nominatim.openstreetmap.org/search');url.search=new URLSearchParams({q:`${address}, ${city}, ${city==='Mexico City'?'Mexico':'USA'}`,format:'json',limit:'1',countrycodes:city==='Mexico City'?'mx':'us'});
      const res=await fetch(url,{headers:{'User-Agent':'SarafianUnits/1.0 (https://sarafian.me/units)','Referer':'https://sarafian.me/units'},signal:AbortSignal.timeout(10000)});
      if(!res.ok)throw error('Address lookup is unavailable. You can enter coordinates manually.',502);
      const [place]=await res.json();if(!place)throw error('Address not found. Try a complete street address or enter coordinates manually.');return json({lat:Number(place.lat),lng:Number(place.lon)});
    }
    throw error('Not found.',404);
  }catch(e){
    if(/^D1_ERROR\b/.test(e.message||'')){
      console.error('Database request failed',JSON.stringify({path:new URL(request.url).pathname,message:e.message}));
      return json({error:'The database is temporarily unavailable. Please try again in a moment.',code:'database_unavailable'},503);
    }
    return json({error:e.status?e.message:e instanceof TypeError?'Invalid request or external service unavailable.':e.message||'Request failed.'},e.status||400);}
}};
