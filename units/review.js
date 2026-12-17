import {openSheet} from './mobile-overlays.js?v=2';
import {beginLoading,finishLoading,endLoading} from './loading.js?v=2';
import { titleCase } from './listing-title.js';
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=value=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(value);
export function setupReview(request,onSaved,getCity=()=> 'San Diego',isSignedIn=()=>true,onActivity=()=>{}) {
 const dialog=document.querySelector('#review-dialog'),body=document.querySelector('#review-body'),status=document.querySelector('#review-status'),button=document.querySelector('#review-button');
 const badge=button.querySelector('.review-badge'),scanButton=document.querySelector('#scan-now');
 let poll,starting=false,running=false,count=0,revision=0,activity={},candidates=[];
 const pending=new Set();
 function paintBadge(){
  const busy=running||starting;
  badge.classList.toggle('is-scanning',busy);badge.textContent=busy?'':String(count);badge.hidden=!busy&&count===0;
  button.setAttribute('aria-label',busy?'Auto Scan, scanning in progress':`Auto Scan, ${count} ${count===1?'listing':'listings'} to review`);
  button.title=busy?'Scanning…':'Auto Scan';
  onActivity({...activity,[getCity()]:{count,running:busy}});
 }
 function schedulePoll(){clearTimeout(poll);if(isSignedIn())poll=setTimeout(()=>refresh(dialog.open).catch(error=>{if(dialog.open)status.textContent=error.message;schedulePoll();}),running||starting||Object.values(activity).some(city=>city.running)?15000:60000);}

 scanButton.onclick=async()=>{
  if(starting||scanButton.disabled)return;
  starting=true;paintBadge();scanButton.disabled=true;scanButton.textContent='Scanning…';status.textContent='Scanning for new units… You can close this window; the scan continues in the cloud.';
  try{await request('/review/scan',{method:'POST',body:JSON.stringify({city:getCity()})});running=true;paintBadge();scanButton.textContent='Scanning…';status.textContent='Scanning for new units… You can close this window; the scan continues in the cloud.';schedulePoll();}
  catch(error){status.textContent=error.message;scanButton.disabled=false;scanButton.textContent='Scan Now';}
  finally{starting=false;paintBadge();schedulePoll();}
 };

 async function refresh(open=false){
  if(!isSignedIn()){clearTimeout(poll);running=false;count=0;activity={};paintBadge();return;}
  if(pending.size){schedulePoll();return;}
  const city=getCity(),current=++revision;
  const data=await request('/review?city='+encodeURIComponent(city));
  if(current!==revision||city!==getCity()||!isSignedIn()||pending.size)return;
  candidates=data.candidates;
  activity=data.cityActivity||{};count=data.candidates.length;running=data.cloudRun?.state==='running';paintBadge();schedulePoll();
  if(!open||!dialog.open)return;
  const profile=data.profile;
  const criteria=[['map','Location',profile.city==='Austin'?'Austin · Within 2 miles of Lady Bird Lake':'Mission Beach to Carlsbad'],['fee','Monthly budget',profile.city==='Austin'?'Studios & 1 bed: $1,500 · 2 beds: $3,000':'$2,000 per bedroom · Studios up to $2,000'],['sofa',profile.furnished?'Furnished homes':'Unfurnished or unspecified',profile.city==='Austin'?'Studios, 1 or 2 bedrooms · At least 1 bathroom':'Any bedrooms, including 4 and 5 · At least 1 bathroom'],['pets','Pets',profile.petsRequired?'Pets must be allowed':'No pet requirement'],['calendar','Move-in window','January–February 2027'],['calendar','Length of stay',profile.city==='Austin'?'3 months preferred · Up to 12-month minimums in review':'About 3 months · May stay longer'],['building','Sources',profile.sources.map(domain=>domain.replace(/\.com$|\.org$/,'')).join(', ')]];
  dialog.querySelector('.scan-criteria').innerHTML=criteria.map(([icon,title,text])=>`<div class="scan-criterion"><svg class="ui-icon" width="28" height="28" aria-hidden="true"><use href="/units/icons/ui.svg?v=9#${icon}"></use></svg><div><h3>${escape(title)}</h3><p>${escape(text)}</p></div></div>`).join('');
  scanButton.disabled=running||starting;scanButton.textContent=running?'Scanning…':'Scan Now';
  status.textContent=data.cloudRun?.state==='running'?'Scanning for new units…':data.cloudRun?.state==='failed'?(data.cloudRun.failureCode==='request_limit'?'Failed — request limit. The scan could not finish.':('Scan failed. '+(data.cloudRun.message||'Check workflow logs for details.'))):data.lastRun?`Last scan: ${new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date(data.lastRun.at))}`:'New units from automatic scans will appear here.';
  document.querySelector('#review-empty').hidden=data.candidates.length>0;
  const html=data.candidates.length?data.candidates.map(c=>{
   const u=c.unit;
   return `<article class="review-card"><div class="review-heading"><h3>${escape(titleCase(u.title))}</h3><strong>${money(u.price)} / mo</strong></div><p class="muted">${escape(new URL(u.url).hostname.replace(/^www\./,''))}</p><p>${escape(u.neighborhood)} · ${u.beds===0?'Studio':u.beds+' bedrooms'} · ${u.baths} ${u.baths===1?'bathroom':'bathrooms'}${u.sqft?' · '+u.sqft.toLocaleString()+' ft²':''}</p>${u.imageUrl?`<img class="review-photo" src="${escape(u.imageUrl)}" alt="${escape(titleCase(u.title))}" loading="lazy" referrerpolicy="no-referrer">`:''}<p>${u.available?'Available '+escape(u.available):'Availability not specified'} · ${profile.furnished?'Furnished · Pets allowed':((c.furnishingStatus==='unfurnished'||(!c.furnishingStatus&&c.evidence?.furnished))?'Unfurnished':'Furnishing not specified — confirm')}</p>${c.caveats.length?`<ul>${c.caveats.map(text=>`<li>${escape(text)}</li>`).join('')}</ul>`:''}${c.stayEvidence?`<p>Stay terms: ${escape(c.stayEvidence)}</p>`:''}<details><summary>Listing details and verification</summary><p>${escape(u.sourceNotes)}</p><dl>${(u.attributes||[]).map(a=>`<dt>${escape(a.label)}</dt><dd>${escape(a.value)}</dd>`).join('')}</dl><p>Checked ${escape(new Date(c.verifiedAt).toLocaleString())}</p>${Object.entries(c.evidence).map(([key,value])=>`<p><strong>${escape(key)}:</strong> ${escape(value)}</p>`).join('')}</details><div class="review-actions"><a class="view-listing" href="${escape(u.url)}" target="_blank" rel="noopener noreferrer">Original Listing ↗</a><button data-review-action="dismiss" data-review-id="${escape(c.id)}">Dismiss</button><button class="primary" data-review-action="accept" data-review-id="${escape(c.id)}">Save unit</button></div></article>`;
  }).join(''):'';
  finishLoading(body,html+(data.lastRun?`<details class="scan-report"><summary>Scan details</summary><p>${escape(data.lastRun.summary)}</p>${(data.lastRun.blindSpots||[]).map(s=>`<p>${escape(s)}</p>`).join('')}</details>`:''));
 }
 button.onclick=async()=>{openSheet(dialog);beginLoading(body,'<article class="review-card"><h3>Listing to review</h3><p>Neighborhood · Bedrooms · Bathrooms</p><div class="review-photo skullet-block" style="height:220px"></div><p>Availability and listing details</p></article>','Loading listings to review');status.textContent='Loading…';try{await refresh(true);}catch(error){endLoading(body);status.textContent=error.message;}};
 body.addEventListener('click',async event=>{
  const target=event.target.closest('[data-review-action]');if(!target)return;
  const id=target.dataset.reviewId,action=target.dataset.reviewAction,candidate=candidates.find(c=>c.id===id);if(!candidate||pending.has(id))return;
  let failed=false;
  const city=getCity(),card=target.closest('.review-card'),placeholder=document.createComment('pending review');
  pending.add(id);revision++;card.replaceWith(placeholder);count=Math.max(0,count-1);paintBadge();
  const save=()=>request(`/review/${id}/${action}`,{method:'POST'});
  try{if(action==='accept')await onSaved(candidate,save);else await save();candidates=candidates.filter(c=>c.id!==id);placeholder.remove();}
  catch(error){failed=true;if(city===getCity()&&placeholder.isConnected){placeholder.replaceWith(card);count++;paintBadge();}status.textContent='Could not '+(action==='accept'?'save':'dismiss')+' listing. '+error.message;}
  finally{pending.delete(id);if(!pending.size&&!failed)void refresh(dialog.open).catch(error=>{status.textContent=error.message;});}

 });
 dialog.addEventListener('close',()=>{endLoading(body);schedulePoll();});
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&isSignedIn())void refresh(dialog.open).catch(schedulePoll);});
 return ()=>refresh().catch(()=>{schedulePoll();});
}
