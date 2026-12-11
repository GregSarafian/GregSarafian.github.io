import {buildPushPayload} from '@block65/webcrypto-web-push';
import {allowedCities} from './access.mjs';
export function pushKeys(env){try{const keys=JSON.parse(env.VAPID_KEYS||'null');return keys?.publicKey&&keys?.privateKey?keys:null;}catch{return null;}}
export function validateEndpoint(value){
 const url=new URL(String(value));
 const host=url.hostname;
 const trusted=host==='fcm.googleapis.com'||host==='web.push.apple.com'||host==='updates.push.services.mozilla.com'||host.endsWith('.push.services.mozilla.com')||host.endsWith('.notify.windows.com');
 if(url.protocol!=='https:'||!trusted||url.port||url.username||url.password||url.hash||url.href.length>2048)throw new Error('Unsupported notification endpoint.');
 return url.href;
}
function bytes(value,length){
 if(typeof value!=='string'||!/^[A-Za-z0-9_-]+$/.test(value))throw new Error('Invalid notification key.');
 const data=Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
 if(data.length!==length)throw new Error('Invalid notification key.');return data;
}
export async function validateSubscription(input){
 const endpoint=validateEndpoint(input?.endpoint);
 const point=bytes(input?.keys?.p256dh,65);bytes(input?.keys?.auth,16);
 await crypto.subtle.importKey('raw',point,{name:'ECDH',namedCurve:'P-256'},false,[]);
 return {endpoint,expirationTime:null,keys:{p256dh:input.keys.p256dh,auth:input.keys.auth}};
}
export async function notifyNewListings(env,report,runId,fetcher=fetch){
 if(!report.added)return {sent:0};
 return sendNotification(env,{title:'Auto Scan',body:`${report.added} new ${report.added===1?'listing is':'listings are'} ready to review.`,tag:'units-scan-'+runId,url:report.city==='Austin'?'/units/#review-Austin':'/units/#review'},runId,report.city||'San Diego',null,fetcher);
}
export function activityMessage(kind,actor,unit){
 const titles={listing:'New Listing',note:'New Note',like:'New Like'};
 const verbs={listing:'added',note:'left a note on',like:'liked'};
 return {title:titles[kind],body:`${actor} ${verbs[kind]} ${String(unit.title||'a listing').slice(0,160)}.`,url:'/units/#unit='+encodeURIComponent(unit.id)};
}
export function notifyActivity(env,kind,actor,unit,eventId=crypto.randomUUID(),fetcher=fetch){
 return sendNotification(env,{...activityMessage(kind,actor,unit),tag:'units-activity-'+eventId},eventId,unit.city,actor,fetcher);
}
async function sendNotification(env,message,runId,city,actor,fetcher){
 const keys=pushKeys(env);if(!keys)return {sent:0,unconfigured:true};
 const {results}=await env.DB.prepare('SELECT endpoint,user_name,subscription FROM push_subscriptions').all();
 let sent=0,failed=0;
 for(const row of results){
  if(row.user_name===actor||!allowedCities(row.user_name).includes(city))continue;
  if(await env.DB.prepare('SELECT sent_at FROM push_deliveries WHERE run_id=? AND endpoint=?').bind(runId,row.endpoint).first())continue;
  try{
   const subscription=await validateSubscription(JSON.parse(row.subscription));
   const data=JSON.stringify(message);
   const payload=await buildPushPayload({data,options:{ttl:86400}},subscription,keys);
   const response=await fetcher(subscription.endpoint,{...payload,redirect:'manual',signal:AbortSignal.timeout(15000)});
   if(response.status===404||response.status===410){await env.DB.prepare('DELETE FROM push_subscriptions WHERE endpoint=?').bind(row.endpoint).run();continue;}
   if(!response.ok){failed++;continue;}
   await env.DB.prepare('INSERT OR IGNORE INTO push_deliveries(run_id,endpoint,sent_at) VALUES (?,?,?)').bind(runId,row.endpoint,new Date().toISOString()).run();sent++;
  }catch{failed++;}
 }
 await env.DB.prepare('DELETE FROM push_deliveries WHERE sent_at < ?').bind(new Date(Date.now()-30*86400000).toISOString()).run();
 if(failed)throw new Error('Some browser notifications could not be delivered.');
 return {sent};
}
