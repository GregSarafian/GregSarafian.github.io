let deleteConfirmationId=null;
import {openSheet,closeSheet} from './mobile-overlays.js?v=2';
import {setupCompare} from './compare.js?v=3';
import {noteEntries,listingUpdates} from './update-feed.js?v=4';
import {setupUpdateMenu} from './update-menu.js?v=2';
import {loadSession,saveSession} from './session.js';
import './browser-theme.js?v=2';
import './gallery-polish.js?v=4';
import {setupPhotoSwipe} from './photo-swipe.js';
import './segmented-motion.js';
import './text-fades.js?v=2';
import {rentDivisor} from './rent-split.js';
import {TextMorph} from './vendor/torph/index.mjs';
import {createOptimisticUpdates} from './optimistic.js?v=1';
import {setupNotifications} from './notifications.js?v=3';
import {beginLoading,endLoading,finishLoading,mapLoading,setupMediaLoading,showWorkspace,listingSample} from './loading.js?v=3';
import { titleCase } from './listing-title.js';
import {setupReview} from './review.js?v=22';
import { isAvailableNow } from './listing-status.js';
import { syncListingHighlights, resetListingHighlights } from './listing-highlights.js?v=4';
import { standardizedAttributes, notableAttribute } from './attributes.js?v=6';
import { resolveMapLocations, groupMapLocations, neighborhoodLocation, neighborhoodRadius } from './map-locations.js?v=2';
import { appleMaps, appleGeocode, appleMapOptions, neighborhoodOverlay } from './apple-maps.js?v=3';
import { budgetBounds, withinBudget, budgetHistogram } from './budget.js';
const uiIcon = name => `<svg class="ui-icon" width="20" height="20" aria-hidden="true" focusable="false"><use href="/units/icons/ui.svg?v=14#${name}"></use></svg>`;
const $ = s => document.querySelector(s);
const cities = ['San Diego', 'New York', 'San Francisco', 'Hawaii', 'Austin'];
const cityShortNames = { 'San Diego': 'SD', 'New York': 'NYC', 'San Francisco': 'SF', 'Mexico City': 'CDMX', 'Hawaii': 'HI', 'Austin': 'ATX' };
const cityIcons = { 'San Diego': 'san-diego', 'New York': 'new-york', 'San Francisco': 'san-francisco', 'Mexico City': 'mexico-city', 'Hawaii': 'hawaii', 'Austin': 'austin' };
const cityIcon = city => `<img class="city-art" src="/units/icons/${cityIcons[city]}.svg?v=3" alt="" width="32" height="32">`;
const state = { archived:false, units: [], guests: 'auto', city: 'San Diego', view: 'cards', reviewActivity: {}, connected: false, user: '', allowedCities: [], budget: {min: 0, max: null} };
let api = localStorage.getItem('units-api') || window.UNITS_API;
let token = loadSession();
let editing = null, viewing = null, map;
let importJobs=[],importPoll,editingImport=null;
let mapRenderVersion=0;
const listingLookups = new Map();
const money = n => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n);
const escape = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeLink = s => { try { const u = new URL(s); return ['http:', 'https:'].includes(u.protocol) ? u.href : ''; } catch { return ''; } };
async function request(path, options = {}, retried = false) {
  const res = await fetch(api + '/api' + path, { ...options, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...options.headers }, signal: options.signal || AbortSignal.timeout(20000) });
  const data = await res.json();
  if (!res.ok && data.code === 'database_unavailable' && (options.method || 'GET').toUpperCase() === 'GET' && !retried) {
    await new Promise(resolve => setTimeout(resolve, 600));
    return request(path, options, true);
  }
  if (!res.ok) {const error=new Error(data.error || 'The server could not complete this request.');error.status=res.status;throw error;}
  return data;
}
const refreshReview=setupReview(request,acceptReview,()=>state.city==='Austin'?'Austin':'San Diego',()=>state.connected,activity=>{state.reviewActivity=activity;updateCityBadges();});
const syncNotifications=setupNotifications(request,()=>state.connected);
function openNotificationReview(){
 if(!state.connected)return;
 const hash=location.hash;
 if(hash==='#review'||hash==='#review-Austin'||/^#unit=[\w-]+$/.test(hash)){
  history.replaceState(null,'',location.pathname+location.search);
  if(hash==='#review'||hash==='#review-Austin'){state.city=hash==='#review-Austin'&&state.allowedCities.includes('Austin')?'Austin':'San Diego';render();$('#review-button').click();}
  else {const unit=state.units.find(u=>u.id===hash.slice(6));if(unit){state.city=unit.city;state.archived=!!unit.archived;render();openDetails(unit.id);}else notice('This listing is no longer available.');}
 }
}
window.addEventListener('hashchange',openNotificationReview);
function notice(text,action) { $('#notice').textContent = text;if(action){const button=document.createElement('button');button.textContent='Restore draft';button.onclick=action;$('#notice').append(' ',button);} }
const updates=createOptimisticUpdates(error=>{if(!error.silent)notice('Could not save your change. '+error.message,error.recover);});
const optimistic={
 get revision(){return updates.revision;},get pending(){return updates.pending;},
 set(change){const session=token;return updates.set({...change,
  write:value=>{if(token===session)change.write(value);},
  save:async value=>{try{if(token!==session)throw new Error('Session changed.');return await change.save(value);}catch(error){if(token!==session)error.silent=true;throw error;}}
 });}
};
function settings() { $('#api-url').value = api; $('#signin-user').value=state.user||localStorage.getItem('units-user')||'Greg'; $('#signin-title').textContent=state.connected?'Signed in as '+state.user:'Sign in'; $('#logout').hidden=!state.connected; $('#settings-message').textContent = ''; $('#settings').showModal(); }
async function load() {
  try {
    if (!token) {state.connected=false;state.units=[];state.user='';render();return;}
    if(!state.connected){$('#results').hidden=false;$('#map').hidden=true;showWorkspace(true);beginLoading($('#results'),listingSample,'Loading saved units');}
    const revision=optimistic.revision;
    const data = await request('/workspace');
    if(state.connected&&(optimistic.pending||revision!==optimistic.revision))return;
    state.noteColors=data.noteColors||{};state.user=data.user;state.allowedCities=data.allowedCities||['San Diego'];if(!state.allowedCities.includes(state.city))state.city='San Diego'; state.units = data.units; state.guests = data.rentSplit==='auto'?'auto':data.guests ?? ((data.roommates ?? 0) + 1); state.connected = true;
    $('#connection').textContent = state.user; notice('');
  } catch (error) {
    if(state.connected&&error.status!==401){notice(error.message);return;}
    state.connected = false; state.units=[]; state.user=''; $('#connection').textContent = 'Not connected';
    if(error.status===401){token='';saveSession('');}
    $('#login-message').textContent=error.message==='Failed to fetch'?'Unable to connect. Please try signing in again.':error.message;
    notice('');
  }
  render();
  if(state.connected){void refreshImports();void refreshReview();void syncNotifications();openNotificationReview();}
  if (state.connected) void fillMissingListingFields();
}
async function fillMissingListingFields() {
  const snapshot = state.units;
  if(optimistic.pending)return;
  for (const unit of snapshot) {
    if (state.units !== snapshot || !state.connected) return;
    if ((unit.images?.length && unit.address) || !unit.url) continue;
    if (!listingLookups.has(unit.id)) {
      listingLookups.set(unit.id, request('/units/'+unit.id+'/enrich', {method:'POST'}).then(data=>data.fields).catch(()=>({})));
    }
    const fields = await listingLookups.get(unit.id);
    if (state.units !== snapshot || !state.connected) return;
    if (Object.keys(fields).length) { Object.assign(unit,fields); render(); }
  }
}
function filtered() {
  const query = $('#search').value.toLowerCase(), bed = $('#beds').value, likedBy = $('#liked-filter').value;
  const items = state.units.filter(u => !!u.archived===state.archived && (!state.city || u.city === state.city) && (!$('#neighborhood').value || u.neighborhood === $('#neighborhood').value) && (bed === '' || (bed === '5' ? u.beds >= 5 : u.beds === Number(bed))) && (!likedBy || (likedBy==='any' ? ['Greg','Annie','John','Mia'].some(name=>u.likedBy?.[name]) : !!u.likedBy?.[likedBy])) && withinBudget(u.price, state.budget) && (!$('#status').value || u.status === $('#status').value) && [u.title,u.address,u.neighborhood,u.city,u.notes].join(' ').toLowerCase().includes(query));
  return items.sort((a,b) => ({ 'price-asc': a.price-b.price, 'price-desc': b.price-a.price, beds: b.beds-a.beds, size: (b.sqft||0)-(a.sqft||0), recent: b.createdAt.localeCompare(a.createdAt) }[$('#sort').value]));
}
function updateCityBadges(){
 for(const tab of document.querySelectorAll('#cities [data-city]')){
  const {count=0,running=false}=state.reviewActivity[tab.dataset.city]||{};
  const badge=tab.querySelector('.city-review-badge');
  badge.classList.toggle('is-scanning',running);badge.textContent=running?'':String(count);badge.hidden=!running&&!count;
  const label=tab.dataset.city+(running?', scanning in progress':count?`, ${count} ${count===1?'listing':'listings'} to review`:'');
  tab.setAttribute('aria-label',label);tab.title=label;
 }
}
function updateCityIndicator() {
  const nav=$('.city-nav'), active=nav.querySelector('.nav.active');
  if(!active){nav.querySelector('.city-indicator')?.setAttribute('hidden','');return;}
  let indicator=nav.querySelector('.city-indicator');
  if(!indicator){indicator=document.createElement('span');indicator.className='city-indicator';indicator.setAttribute('aria-hidden','true');nav.append(indicator);}
  indicator.hidden=false;
  const tabRect=active.getBoundingClientRect(),navRect=nav.getBoundingClientRect();
  indicator.style.width=`${Math.max(0,tabRect.width-20)}px`;
  indicator.style.transform=`translateX(${tabRect.left-navRect.left+nav.scrollLeft+10}px)`;
  if(!indicator.hasAttribute('data-ready'))requestAnimationFrame(()=>indicator.setAttribute('data-ready',''));
}
function updateFilterLabels() {
  const sort=$('#sort'),style=getComputedStyle(sort),measure=document.createElement('canvas').getContext('2d');
  measure.font=style.font||`${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  sort.style.width=Math.ceil(measure.measureText(sort.selectedOptions[0].textContent).width+parseFloat(style.paddingLeft)+parseFloat(style.paddingRight)+4)+'px';
  const filters=[
    ['neighborhood','Neighborhoods','', 'All'],
    ['beds','Beds','', 'Any'],
    ['status','Status','', 'Any'],
    ['liked-filter','Liked by','', 'All'],
    ['guests-select','Divide Rent','auto', 'Auto']
  ];
  for(const [id,label,defaultValue,defaultText] of filters){
    const select=$('#'+id);
    let control=select.closest('.filter-control');
    if(!control){
      control=document.createElement('span');control.className='filter-control';
      select.before(control);control.append(select);
      const caption=document.createElement('span');caption.className='filter-caption';caption.setAttribute('aria-hidden','true');control.append(caption);
      control.closest('label').classList.add('filter-label');
    }
    const selected=select.value!==defaultValue;
    let value=select.selectedOptions[0]?.textContent||defaultText;
    if(id==='beds')value=select.value==='0'?'Studio':select.value==='5'?'5+':select.value;
    if(id==='liked-filter')value=select.value==='any'?'Anyone':select.value;
    if(id==='guests-select')value=select.value;
    const icon={neighborhood:'map',beds:'bed',status:'check','liked-filter':'heart','guests-select':'people'}[id];
    control.querySelector('.filter-caption').innerHTML=`${uiIcon(icon)}<span>${selected?`<span class="filter-prefix">${label}:</span> ${escape(value)}`:label}</span>`;
    select.setAttribute('aria-label',`${label}: ${selected?value:defaultText}`);
    control.classList.toggle('is-disabled',select.disabled);
  }
}
function noteColor(author){return state.noteColors?.[author]||(author==='Annie'?'pink':author==='John'?'blue':'yellow');}
function syncNoteColors(){
 document.documentElement.dataset.noteColor=noteColor(state.user);
 document.querySelectorAll('[data-note-author]').forEach(node=>node.dataset.noteColor=noteColor(node.dataset.noteAuthor));
 document.querySelectorAll('[data-choose-note-color]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.chooseNoteColor===noteColor(state.user))));
}
function render() {
  const updateScroll=new Map([...document.querySelectorAll('#results .card[data-open] .update-feed')].map(node=>[node.closest('.card').dataset.open,{left:node.scrollLeft,latest:node.dataset.latestUpdate}]));
  $('#archive-heading').hidden=!state.archived;
  $('#archive-button').removeAttribute('aria-pressed');$('#archive-button').setAttribute('aria-haspopup','dialog');$('#archive-button').setAttribute('aria-controls','archive-dialog');
  const archiveLabel='Archived listings'+(state.units.some(u=>u.archived)?' ('+state.units.filter(u=>u.archived).length+')':'');
  $('#archive-button').setAttribute('aria-label',archiveLabel);$('#archive-button').dataset.tooltip='Archived listings';$('#archive-button').removeAttribute('title');
 syncNoteColors();
  showWorkspace(state.connected);
  const resultsLoading=state.connected&&$('#results').getAttribute('aria-busy')==='true';
  if(!resultsLoading)endLoading($('#results'));
  const displayResults=html=>{if(resultsLoading)finishLoading($('#results'),html);else $('#results').innerHTML=html;};
  document.querySelectorAll('[data-switch-user]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.switchUser===state.user)));
  if(!state.connected)document.querySelectorAll('dialog[open]').forEach(dialog=>dialog.close());
  clearMiniMaps();
  const {min,max}=state.budget;
  const budgetLabel = min>0||max!==null ? `<span class="filter-prefix">Budget:</span> ${max!==null ? (min ? money(min)+' – '+money(max) : 'Up to '+money(max)) : money(min)+'+'}` : 'Budget';
  $('#budget-button').innerHTML=`${uiIcon('fee')}<span>${budgetLabel}</span>`;
  $('#budget-button').classList.toggle('is-filtered', min>0 || max!==null);
  $('#cities').innerHTML = cities.filter(city=>state.allowedCities.includes(city)).map(city => `<button class="nav ${state.city === city ? 'active' : ''}" data-city="${city}" aria-pressed="${state.city===city}" aria-label="${city}" title="${city}"><span class="city-label"><span class="city-icon-wrap">${cityIcon(city)}<span class="review-badge city-review-badge" hidden aria-hidden="true"></span></span><span class="city-name-full">${city}</span><span class="city-name-short" aria-hidden="true">${cityShortNames[city]}</span></span><span class="city-count">${state.units.filter(u=>u.city===city&&!!u.archived===state.archived).length}</span></button>`).join('');
  updateCityIndicator();updateCityBadges();
  const neighborhood = $('#neighborhood').value;
  $('#neighborhood').innerHTML = '<option value="">All neighborhoods</option>' + [...new Set(state.units.filter(u => !!u.archived===state.archived&&(!state.city || u.city === state.city)).map(u => u.neighborhood))].sort().map(n => `<option>${escape(n)}</option>`).join('');
  $('#neighborhood').value = [...$('#neighborhood').options].some(o=>o.value===neighborhood) ? neighborhood : '';
  const units = filtered();
  $('#guests-select').value = String(state.guests);
  $('#guests-select').disabled = !state.connected;
  updateFilterLabels();
  $('#results').className = state.view === 'list' ? 'list' : '';
  $('#results').hidden = state.view === 'map'; $('#map').hidden = state.view !== 'map'; $('#map-note').hidden = state.view !== 'map';
  document.querySelectorAll('[data-view]').forEach(b=>{b.classList.toggle('active',b.dataset.view===state.view);b.setAttribute('aria-pressed',String(b.dataset.view===state.view));});
  const jobs=state.connected&&!state.archived?importJobs.filter(job=>job.city===state.city):[];
  const jobHTML=jobs.map(importCard).join('');
  $('#map-imports').innerHTML=state.view==='map'?jobHTML:'';$('#map-imports').hidden=state.view!=='map'||!jobs.length;
  if (!units.length&&!jobs.length) {
    displayResults(`<div class="empty"><div class="empty-icon">${cityIcons[state.city]?cityIcon(state.city):uiIcon('building')}</div><h2>${state.archived?'No archived listings'+(state.city?' in '+state.city:''):!state.connected?'Sign in':state.units.length ? 'No units match these filters' : 'No units saved'}</h2><p>${state.archived?'Archived listings keep their notes and likes. Restore them at any time.':!state.connected?'Choose your name and enter your access code.':state.units.length ? 'Try a different city, neighborhood, or budget.' : 'Add a listing link or enter unit details manually.'}</p><button class="primary" id="empty-add">${state.archived?'Back to Listings':!state.connected?'Sign in':state.units.length ? 'Clear filters' : uiIcon('plus') + 'Add unit'}</button></div>`);
    $('#empty-add').onclick = () => { if(state.archived)return showArchive(false); if(!state.connected)return settings(); if (!state.units.length) return openEditor(); state.budget={min:0,max:null}; for (const id of ['neighborhood','beds','status','liked-filter','search']) $('#'+id).value=''; render(); };
  } else {
    displayResults(`<div class="cards">${jobHTML}${units.map(unit=>card(unit)).join('')}</div>`);
  }
  for(const node of document.querySelectorAll('#results .card[data-open] .update-feed')){const previous=updateScroll.get(node.closest('.card').dataset.open);node.dataset.updateScroll=previous&&previous.latest===node.dataset.latestUpdate?String(previous.left):'end';node.scrollLeft=node.dataset.updateScroll==='end'?node.scrollWidth:Number(node.dataset.updateScroll);}
  if (state.view === 'map') renderMap(units); else observeMiniMaps(units,$('#results'));
  if ($('#archive-dialog').open) renderArchive();
  if ($('#unit-detail').open && viewing) openDetails(viewing);
  syncListingHighlights();
}
const miniMaps=[];
const miniObservers=[];
let geocodeQueue=Promise.resolve();
const miniLocations=new Map();
function clearMiniMaps() { for(const observer of miniObservers)observer.disconnect();miniObservers.length=0; for(const map of miniMaps)map.destroy(); miniMaps.length=0; }
function mapPreview(u) {
  const exact=Number.isFinite(u.lat)&&Number.isFinite(u.lng);
  const query=exact?`${u.lat},${u.lng}`:[u.address||u.neighborhood,u.city].filter(Boolean).join(', ');
  return `<div class="photo-map"><div class="mini-map-canvas" data-map-unit="${escape(u.id)}" aria-label="Map of ${escape(query)}"><span class="mini-map-status" role="status" aria-label="Loading map"><span class="mini-map-spinner" aria-hidden="true"></span></span></div><a class="photo-map-link" href="https://maps.apple.com/?q=${encodeURIComponent(query)}" target="_blank" rel="noopener noreferrer" aria-label="Open map of ${escape(query)}"></a></div>`;
}
function previewLocation(u) {
  if(Number.isFinite(u.lat)&&Number.isFinite(u.lng))return Promise.resolve({lat:u.lat,lng:u.lng});
  const address=u.address||u.neighborhood||u.city, key=address+', '+u.city;
  if(!miniLocations.has(key)) {
    const lookup=geocodeQueue.then(()=>appleGeocode(request,address,u.city));
    geocodeQueue=lookup.catch(()=>{}).then(()=>new Promise(resolve=>setTimeout(resolve,2200)));
    miniLocations.set(key,lookup);
    lookup.catch(()=>miniLocations.delete(key));
  }
  return miniLocations.get(key);
}
function observeMiniMaps(units, root=document) {
  const observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){
    observer.unobserve(entry.target);
    const node=entry.target,u=units.find(unit=>unit.id===node.dataset.mapUnit);
    if(!u)continue;
    mapLoading(node);
    Promise.all([previewLocation(u),appleMaps(request)]).then(([point,kit])=>{
      const {lat,lng}=point, approximate=neighborhoodLocation(u);
      if(!node.isConnected)return;
      node.replaceChildren();
      const center=new kit.Coordinate(lat,lng);
      const preview=new kit.Map(node,{...appleMapOptions(kit,true),center,cameraDistance:u.address?1800:7000});
      miniMaps.push(preview);
      if(approximate){const area=neighborhoodOverlay(kit,point,neighborhoodRadius(point));preview.addOverlay(area);preview.showItems([area],{padding:new kit.Padding(12,12,12,12)});node.setAttribute('aria-label',`Approximate area of ${u.neighborhood||u.city}`);}
      else preview.addAnnotation(new kit.Annotation(center,()=>{const dot=document.createElement('span');dot.className='apple-location-dot';return dot;},{enabled:false}));

    }).catch(()=>{if(node.isConnected){const label=document.createElement('span');label.className='mini-map-status';label.textContent='Map unavailable';node.replaceChildren(label);}});
  }},{rootMargin:'100px'});
  miniObservers.push(observer);
  root.querySelectorAll('[data-map-unit]').forEach(node=>observer.observe(node));
}
function photoPages(count) {
  return `<span class="photo-pages" style="--page-slots:${Math.min(count,7)}"><span class="photo-page-track" aria-hidden="true">${Array.from({length:count},(_,index)=>`<span class="photo-dot${index===0?' active':''}" style="--dot-scale:${count>7&&index===6?.45:count>7&&index===5?.7:1}"></span>`).join('')}</span><span class="sr photo-page-status" aria-live="polite">Photo 1 of ${count}</span></span>`;
}
function updatePhotoPages(gallery,index,count) {
  const pages=gallery.querySelector('.photo-pages');if(!pages)return;
  const start=Math.max(0,Math.min(index-3,count-7)),end=Math.min(count-1,start+6);
  pages.querySelector('.photo-page-track').style.transform=`translateX(${-start*10}px)`;
  pages.querySelectorAll('.photo-dot').forEach((dot,i)=>{
    dot.classList.toggle('active',i===index);
    const edge=(start>0&&i===start)||(end<count-1&&i===end);
    const nearEdge=(start>0&&i===start+1)||(end<count-1&&i===end-1);
    dot.style.setProperty('--dot-scale',i===index?1:edge?.45:nearEdge?.7:1);
  });
  pages.querySelector('.photo-page-status').textContent=`Photo ${index+1} of ${count}`;
}
function photo(u, withMap=false, withListingLink=false) {
  const listingLink=withListingLink?safeLink(u.url):null;
  const images=(u.images?.length?u.images:[u.imageUrl]).map(safeLink).filter(Boolean),src=images[0];
  return `<div class="unit-photo" data-gallery="${escape(u.id)}" data-photo-index="0">${src ? `<img src="${escape(src)}" alt="${escape(titleCase(u.title))}" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : ''}<span class="photo-placeholder" ${src ? 'hidden' : ''}>${uiIcon('building')}<span>Photo unavailable</span></span>${images.length>1?`<button type="button" class="photo-prev photo-arrow" data-photo-step="-1" aria-label="Previous photo"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m14 6-6 6 6 6"/></svg></button><button type="button" class="photo-next photo-arrow" data-photo-step="1" aria-label="Next photo"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m10 6 6 6-6 6"/></svg></button>${photoPages(images.length)}`:''}${withMap?mapPreview(u):''}${withListingLink?photoLikeButton(u):''}${listingLink?`<a class="photo-listing-link" href="${escape(listingLink)}" target="_blank" rel="noopener noreferrer" aria-label="Open original listing" title="Original Listing"><span class="original-listing-label">Original Listing</span>${uiIcon('arrow-up-right')}</a>`:''}</div>`;
}
function selectPhoto(gallery, next) {
  const unit=state.units.find(u=>u.id===gallery.dataset.gallery);
  const images=(unit?.images?.length?unit.images:[unit?.imageUrl]).map(safeLink).filter(Boolean);if(!images.length)return;
  const index=(next+images.length)%images.length;
  gallery.dataset.photoIndex=index;
  const img=gallery.querySelector(':scope > img');img.hidden=false;img.src=images[index];img.alt=`${titleCase(unit.title)} — photo ${index+1}`;
  gallery.querySelector('.photo-placeholder').hidden=true;
  updatePhotoPages(gallery,index,images.length);
  if(gallery.closest('#photo-viewer')){
    $('#photo-viewer-count').textContent=`Photo ${index+1} of ${images.length}`;
    const original=$('#detail-content [data-gallery]');
    if(original?.dataset.gallery===gallery.dataset.gallery)selectPhoto(original,index);
  }
  const strip=gallery.nextElementSibling;
  if(strip?.matches('.photo-thumbnails')){
    strip.querySelectorAll('[data-photo-index]').forEach(button=>button.setAttribute('aria-pressed',String(Number(button.dataset.photoIndex)===index)));
    const active=strip.children[index];
    if(active.offsetLeft<strip.scrollLeft||active.offsetLeft+active.offsetWidth>strip.scrollLeft+strip.clientWidth)strip.scrollTo({left:active.offsetLeft-strip.clientWidth/2+active.offsetWidth/2,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  }
}
document.addEventListener('click',event=>{
  const button=event.target.closest('[data-photo-step],.photo-thumbnails button');if(!button)return;
  const gallery=button.closest('[data-gallery]')||button.closest('.photo-thumbnails').previousElementSibling;
  selectPhoto(gallery,button.hasAttribute('data-photo-step')?Number(gallery.dataset.photoIndex)+Number(button.dataset.photoStep):Number(button.dataset.photoIndex));
});
function openPhotoViewer(gallery) {
  const unit=state.units.find(u=>u.id===gallery.dataset.gallery);if(!unit)return;
  const images=(unit.images?.length?unit.images:[unit.imageUrl]).map(safeLink).filter(Boolean);if(!images.length)return;
  const viewer=$('#photo-viewer');
  $('#photo-viewer-body').innerHTML=photo(unit)+`<div class="photo-thumbnails" role="group" aria-label="Listing photos">${images.map((src,index)=>`<button type="button" data-photo-index="${index}" aria-label="Show photo ${index+1} of ${images.length}" aria-pressed="false"><img src="${escape(src)}" alt="" loading="lazy" referrerpolicy="no-referrer"></button>`).join('')}</div>`;
  viewer.showModal();
  selectPhoto($('#photo-viewer [data-gallery]'),Number(gallery.dataset.photoIndex)||0);
  $('#photo-viewer-close').focus({preventScroll:true});
}
$('#detail-content').addEventListener('click',event=>{
  const gallery=event.target.closest('.detail-gallery [data-gallery]');
  if(gallery&&!event.target.closest('button,a')&&gallery.querySelector(':scope > img'))openPhotoViewer(gallery);
});
$('#detail-content').addEventListener('keydown',event=>{
  if((event.key==='Enter'||event.key===' ')&&event.target.matches('.detail-gallery [data-gallery]')){
    event.preventDefault();openPhotoViewer(event.target);
  }
});
document.addEventListener('keydown',event=>{
  if(!['ArrowLeft','ArrowRight'].includes(event.key)||event.altKey||event.ctrlKey||event.metaKey||event.target.closest('input,textarea,select,[contenteditable="true"],.update-feed'))return;
  const active=[...document.querySelectorAll('dialog:modal')].at(-1);
  const viewer=$('#photo-viewer');
  const gallery=viewer.open?viewer.querySelector('[data-gallery]'):active?.id==='unit-detail'?$('#detail-content [data-gallery]'):!active?$(':is(#results,#archive-cards) .card:hover [data-gallery]'):active.id==='archive-dialog'?$('#archive-cards .card:hover [data-gallery]'):null;
  if(!gallery)return;
  event.preventDefault();
  selectPhoto(gallery,Number(gallery.dataset.photoIndex)+(event.key==='ArrowRight'?1:-1));
});
$('#photo-viewer-close').onclick=()=>$('#photo-viewer').close();
$('#photo-viewer').addEventListener('click',event=>{
  if(event.target.matches('#photo-viewer,#photo-viewer-body'))$('#photo-viewer').close();
});
const swipedPhotos=new WeakMap();
setupPhotoSwipe({selectPhoto,swipedPhotos,getImages:gallery=>{
 const unit=state.units.find(u=>u.id===gallery.dataset.gallery);
 return (unit?.images?.length?unit.images:[unit?.imageUrl]).map(safeLink).filter(Boolean);
}});
// A swipe must not also trigger the card's click-to-expand action.
document.addEventListener('click',event=>{const gallery=event.target.closest('[data-gallery]');if(gallery&&Date.now()<(swipedPhotos.get(gallery)||0)){event.preventDefault();event.stopImmediatePropagation();}},true);
document.addEventListener('error', event => {
  if (event.target.matches?.('.unit-photo > img:not(.swipe-neighbor)')) { event.target.hidden = true; event.target.nextElementSibling.hidden = false; }
}, true);
const likeTransitions=new Map(), unlikeTransitions=new Map();
function floatLikeHearts(button) {
  if(!button.isConnected||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const rect=button.getBoundingClientRect();
  const layer=document.createElement('div');
  layer.className='like-heart-burst';layer.setAttribute('aria-hidden','true');
  // Use the dialog's top layer when expanded, outside the photo's clipping box.
  (button.closest('dialog')||document.body).append(layer);
  const flights=[[-22,62,-18],[-7,80,10],[12,70,-8],[25,55,18]].map(([x,y,rotation],index)=>{
    const heart=document.createElement('span');heart.className='like-heart-particle';
    heart.style.left=(rect.left+rect.width/2)+'px';heart.style.top=(rect.top+rect.height/2)+'px';
    heart.style.color=index%2?'#ee8b95':'#e95769';heart.innerHTML=uiIcon('heart.fill');layer.append(heart);
    return heart.animate([
      {opacity:0,transform:'translate(-50%, -50%) scale(.35)'},
      {opacity:.9,transform:`translate(calc(-50% + ${x*.25}px), calc(-50% - 14px)) rotate(${rotation*.3}deg) scale(1)`,offset:.2},
      {opacity:0,transform:`translate(calc(-50% + ${x}px), calc(-50% - ${y}px)) rotate(${rotation}deg) scale(.7)`}
    ],{duration:780,delay:index*35,easing:'cubic-bezier(.2,.65,.35,1)',fill:'both'}).finished.catch(()=>{});
  });
  Promise.all(flights).finally(()=>layer.remove());
}
document.addEventListener('click',event=>{
 const button=event.target.closest('[data-like]');if(!button)return;
 const id=button.dataset.like,unit=state.units.find(u=>u.id===id),user=state.user;if(!unit)return;
 if(unit._pending){notice('This new listing is still saving.');return;}
 const liked=!unit.likedBy?.[user],updateId=crypto.randomUUID(),previousUpdates=unit.updates||noteEntries(unit);
 if(liked){unlikeTransitions.delete(id+':'+user);likeTransitions.set(id+':'+user,Date.now());floatLikeHearts(button);}
 else {
  likeTransitions.delete(id+':'+user);unlikeTransitions.set(id+':'+user,Date.now());
  setTimeout(()=>{
   const current=state.units.find(u=>u.id===id);if(state.user!==user||!current||current.likedBy?.[user])return;
   document.querySelectorAll('.photo-like-button[data-like]').forEach(b=>{if(b.dataset.like===id)b.innerHTML=photoLikeContent(current);});
  },520);
 }
 void optimistic.set({key:'like:'+id+':'+user,value:liked,read:()=>!!unit.likedBy?.[user],
  write:value=>{const current=state.units.find(u=>u.id===id);if(!current)return;current.likedBy={...current.likedBy,[user]:value};current.updates=value===liked?[...previousUpdates,{id:updateId,type:'like',author:user,liked:value,createdAt:new Date().toISOString()}]:previousUpdates;
   render();
   document.querySelectorAll('[data-like]').forEach(b=>{if(b.dataset.like!==id)return;b.setAttribute('aria-pressed',String(value));if(b.classList.contains('photo-like-button'))b.innerHTML=photoLikeContent(current);else b.querySelector('.ui-icon use')?.setAttribute('href','/units/icons/ui.svg?v=14#'+(value?'heart.fill':'heart'));});
   document.querySelectorAll('[data-liked-by]').forEach(node=>{if(node.dataset.likedBy===id)node.innerHTML=likedProfiles(current);});
   if($('#liked-filter').value)render();
  },save:async value=>{const result=await request('/units/'+id+'/like',{method:'PUT',body:JSON.stringify({liked:value,id:updateId})});const current=state.units.find(u=>u.id===id);if(current)current.updates=result.updates;return !!result.likedBy?.[user];}
 });
});
let noting=null, noteAnimation=null, noteClosePromise=null;
function openNoteDialog() {
  const dialog=$('#note-dialog');
  if(dialog.open)return;
  dialog.showModal();$('#note-text').focus({preventScroll:true});
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  dialog.classList.add('note-entering');
  const animation=dialog.animate([{transform:'scale(.94)',opacity:0},{transform:'scale(1)',opacity:1}],{duration:240,easing:'cubic-bezier(.2,.8,.25,1)',fill:'both'});
  noteAnimation=animation;
  animation.finished.then(()=>{if(noteAnimation===animation){dialog.classList.remove('note-entering');animation.cancel();noteAnimation=null;}}).catch(()=>{});
}
function closeNoteDialog() {
  const dialog=$('#note-dialog');
  if(!dialog.open)return Promise.resolve();
  if(noteClosePromise)return noteClosePromise;
  const current=getComputedStyle(dialog),transform=current.transform,opacity=current.opacity;
  noteAnimation?.cancel();dialog.classList.remove('note-entering');
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){dialog.close();return Promise.resolve();}
  dialog.classList.add('note-leaving');
  noteAnimation=dialog.animate([{transform,opacity},{transform:'scale(.94)',opacity:0}],{duration:180,easing:'cubic-bezier(.4,0,.8,.4)',fill:'both'});
  noteClosePromise=noteAnimation.finished.catch(()=>{}).then(()=>{if(dialog.open)dialog.close();noteClosePromise=null;});
  return noteClosePromise;
}
$('#note-dialog').addEventListener('cancel',event=>{event.preventDefault();void closeNoteDialog();});
$('#note-dialog').addEventListener('close',()=>{noteAnimation?.cancel();noteAnimation=null;$('#note-dialog').classList.remove('note-entering','note-leaving');});
function openNote(unit,draft) {
 openNoteReader(unit,state.user,true,draft,undefined,crypto.randomUUID());
}

document.addEventListener('click',event=>{
 const button=event.target.closest('[data-note]');if(!button)return;
 const unit=state.units.find(u=>u.id===button.dataset.note);if(!unit)return;
 if(unit._pending){notice('This new listing is still saving.');return;}
 openUpdateChooser({...unit,alreadyLiked:!!unit.likedBy?.[state.user]},event,button);
});
$('#note-form').onsubmit=event=>{
 event.preventDefault();if(noteClosePromise)return;
 const id=noting,user=state.user,unit=state.units.find(u=>u.id===id),note=$('#note-text').value;if(!unit)return;
 void closeNoteDialog();
 void optimistic.set({key:'note:'+id+':'+user,value:note,read:()=>unit.notesBy?.[user]||'',
  write:value=>{const current=state.units.find(u=>u.id===id);if(current){current.notesBy={...current.notesBy,[user]:value};render();}},
  save:async value=>{try{const result=await request('/units/'+id+'/notes',{method:'POST',body:JSON.stringify({note:value})});return result.notesBy?.[user]||'';}catch(error){error.recover=()=>{const current=state.units.find(u=>u.id===id);if(current)openNote(current,value);};throw error;}}
 });
};
function availabilityLabel(value) {
  if(!value)return 'Availability TBD';
  if(isAvailableNow(value))return 'Available Now';
  const date=new Date(`${value}T12:00:00Z`);
  return Number.isNaN(date.getTime())?'Availability TBD':`Available ${new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(date)}`;
}
function photoLikeAvatar(name) {
  return `<span class="photo-liked-avatar" title="Liked by ${name}"><span class="like-profile" role="img" aria-label="Liked by ${name}">${name==='Greg'?'<img src="/units/images/greg-avatar.png" alt="">':name==='Annie'?'<img src="/units/images/annie-avatar.png" alt="">':name[0]}</span><span class="avatar-heart">${uiIcon('heart.fill')}</span></span>`;
}
function otherPhotoLikes(unit) {
  return ['Greg','Annie','John','Mia'].filter(name=>name!==state.user&&unit.likedBy?.[name]).map(photoLikeAvatar).join('');
}
function photoLikeContent(unit) {
  if(!unit.likedBy?.[state.user]){
    const elapsed=Date.now()-(unlikeTransitions.get(unit.id+':'+state.user)||0);
    if(elapsed<500&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
      return photoLikeAvatar(state.user).replace(uiIcon('heart.fill'),uiIcon('heart')).replace('class="photo-liked-avatar"',`class="photo-liked-avatar like-hide" style="--unlike-delay:${-elapsed}ms"`);
    return uiIcon('heart');
  }
  const elapsed=Date.now()-(likeTransitions.get(unit.id+':'+state.user)||0);
  const avatar=photoLikeAvatar(state.user);
  if(elapsed>=2500||matchMedia('(prefers-reduced-motion: reduce)').matches)return avatar;
  return avatar.replace('class="photo-liked-avatar"',`class="photo-liked-avatar like-reveal" style="--like-delay:${2000-elapsed}ms"`);
}
function photoLikeButton(unit) {
  return `<div class="photo-like-controls"><span class="photo-other-likes" data-photo-liked-by="${escape(unit.id)}">${otherPhotoLikes(unit)}</span><button type="button" class="photo-like-button" data-like="${escape(unit.id)}" aria-label="Like ${escape(titleCase(unit.title))}" aria-pressed="${!!unit.likedBy?.[state.user]}">${photoLikeContent(unit)}</button></div>`;
}
function likedProfiles(unit) {
  return ['Greg','Annie','John','Mia'].filter(name=>unit.likedBy?.[name]).map(name=>`<span class="like-profile" role="img" aria-label="Liked by ${name}" title="Liked by ${name}">${name==='Greg'?'<img src="/units/images/greg-avatar.png" alt="">':name==='Annie'?'<img src="/units/images/annie-avatar.png" alt="">':name[0]}</span>`).join('');
}
function extraAttributes(unit,expanded) {
  const attributes=standardizedAttributes(unit);
  return attributes.filter(item=>expanded||item.key==='laundry').map(item=>{
    const notable=expanded&&notableAttribute(item,unit,state.units);
    const unavailable=item.specified&&/^(not available|not allowed|no)$/i.test(item.value);
    const nonSmoking=item.key==='smoking'&&unavailable;
    const value=nonSmoking?'':unavailable?'Not Available':/^(available|yes|allowed)$/i.test(item.value)?'':item.value;
    const badge=unavailable?'<svg class="attribute-unavailable-badge" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7"/><path d="m6 6 4 4m0-4-4 4"/></svg>':'';
    return `<span class="unit-attribute${notable?' attribute-notable':''}${item.specified?'':' attribute-unspecified'}${unavailable&&!nonSmoking?' attribute-unavailable':''}${nonSmoking?' attribute-no-smoking':''}"><span class="attribute-icon">${uiIcon(item.icon)}${badge}</span><span><span class="attribute-label">${escape(nonSmoking?'No smoking':item.label)}</span>${value?`<span class="attribute-value">${escape(value)}</span>`:''}</span></span>`;
  }).join('');
}
let readingNote=null,readerClosing=null,noteTitleMorph=null;
const noteActionMorphs=new Map();
const returningNoteSources=new WeakSet();
function hideReaderSource(){
 document.querySelectorAll('[data-open-note]').forEach(node=>{
  const active=node.dataset.openNote===readingNote?.id&&node.dataset.updateId===readingNote?.noteId;
  if(active&&returningNoteSources.has(node)){node.getAnimations().forEach(a=>a.cancel());for(const child of node.children)child.getAnimations().forEach(a=>a.cancel());node.classList.remove('note-returning');returningNoteSources.delete(node);}
  node.classList.toggle('note-in-flight',active);
 });
}
function restoreReaderSource(reveal=false){
 document.querySelectorAll('.note-in-flight').forEach(node=>{
  node.classList.remove('note-in-flight');
  if(reveal&&!returningNoteSources.has(node)&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
   for(const child of node.children)child.animate([{opacity:0,filter:'blur(1.5px)'},{opacity:1,filter:'blur(0px)'}],{duration:480,easing:'cubic-bezier(.25,.1,.25,1)'});
  }
 });
}
function animateNoteContents(opening){
 for(const node of document.querySelectorAll('.note-reader-heading,#note-reader-text,#note-reader-error')){
  const current=getComputedStyle(node),start={opacity:current.opacity,filter:current.filter};
  node.getAnimations().forEach(animation=>animation.cancel());
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)continue;
  node.animate(opening?[{opacity:0,filter:'blur(6px)'},{opacity:1,filter:'blur(0px)'}]:[start,{opacity:0,filter:'blur(6px)'}],{
   duration:opening?320:220,delay:opening?40:0,easing:'ease-out',fill:opening?'backwards':'forwards'
  });
 }
}
function updateNoteTitle(text,reset=false){
 const heading=$('#note-reader-title');
 if(reset){noteTitleMorph?.destroy();noteTitleMorph=null;heading.replaceChildren();}
 if(!noteTitleMorph)noteTitleMorph=new TextMorph({element:heading,duration:320,ease:'cubic-bezier(.2,.8,.25,1)',respectReducedMotion:true});
 noteTitleMorph.update(text);
}
$('#note-reader').addEventListener('close',()=>{
 restoreReaderSource();
 noteTitleMorph?.destroy();noteTitleMorph=null;
 for(const morph of noteActionMorphs.values())morph.destroy();noteActionMorphs.clear();
 $('#note-reader-photo').getAnimations().forEach(animation=>animation.cancel());
});
function updateNoteActions(editing,reset=false){
 for(const [id,text] of [['note-reader-edit',editing?'Cancel':'Edit'],['note-reader-close',editing?'Save':'×']]){
  const button=$('#'+id);
  if(reset){noteActionMorphs.get(id)?.destroy();noteActionMorphs.delete(id);button.replaceChildren();}
  if(!noteActionMorphs.has(id)){
   const label=document.createElement('span');label.className='note-action-label';button.append(label);
   if(id==='note-reader-close')button.insertAdjacentHTML('beforeend','<svg class="note-close-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>');
   noteActionMorphs.set(id,new TextMorph({element:label,duration:320,ease:'cubic-bezier(.2,.8,.25,1)',respectReducedMotion:true}));
  }
  noteActionMorphs.get(id).update(text);
 }
}
async function openNoteReader(unit,author,edit=false,draft,source,noteId){
 const entry=noteEntries(unit).find(e=>e.id===noteId);
 const origin=source?.getBoundingClientRect();
 const fontReady=document.fonts.load('22px Kalam').catch(()=>{});
 // Keep edit-mode focus in the click gesture so mobile browsers open the keyboard.
 if(!edit)await fontReady;
 if(!edit&&!entry)return;
 readingNote={id:unit.id,noteId:noteId||entry?.id||crypto.randomUUID(),author,editing:false,source,origin,sourceRoot:source?.closest('#detail-content')?'#detail-content':source?.closest('#archive-cards')?'#archive-cards':'#results'};
 const dialog=$('#note-reader'),photoURL=(unit.images?.length?unit.images:[unit.imageUrl]).map(safeLink).find(Boolean);
 dialog.dataset.noteAuthor=author;dialog.dataset.noteColor=noteColor(author);
 $('#note-reader-listing').textContent=titleCase(unit.title);
 $('#note-reader-author').innerHTML=`<span class="like-profile" aria-hidden="true">${author==='Greg'?'<img src="/units/images/greg-avatar.png" alt="">':author==='Annie'?'<img src="/units/images/annie-avatar.png" alt="">':escape(author[0])}</span>`;
 $('#note-reader-text').value=draft??entry?.text??'';
 $('#note-reader-edit').hidden=author!==state.user;
 const photoButton=$('#note-reader-photo');photoButton.getAnimations().forEach(a=>a.cancel());photoButton.hidden=!photoURL;
 photoButton.setAttribute('aria-label','Open listing: '+titleCase(unit.title));
 const image=photoButton.querySelector('img');if(photoURL)image.src=photoURL;else image.removeAttribute('src');
 image.onerror=()=>{photoButton.hidden=true;};
 const stack=$('#note-reader-stack');stack.getAnimations().forEach(a=>a.cancel());stack.style.visibility=edit?'':'hidden';
 if(!dialog.open){dialog.classList.remove('note-closing');dialog.style.removeProperty('--note-backdrop-from');dialog.showModal();}setNoteReaderEditing(edit,true);sizeNoteReader();
 dialog.scrollTop=0;
 if(edit)$('#note-reader-text').focus({preventScroll:true});else $('#note-reader-close').focus({preventScroll:true});
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
  if(!dialog.open||readerClosing){stack.style.visibility='';return;}
  sizeNoteReader();dialog.scrollTop=0;
  const target=stack.getBoundingClientRect();
  const start=origin?`translate(${origin.left-target.left}px,${origin.top-target.top}px) scale(${origin.width/target.width},${origin.height/target.height})`:'translateY(18px) scale(.96)';
  hideReaderSource();
  stack.style.visibility='';
  animateNoteContents(true);
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
   stack.animate([{opacity:1,transform:start},{opacity:1,transform:'translate(0,0) scale(1)'}],{duration:380,easing:'cubic-bezier(.22,.85,.25,1)'});
   if(!photoButton.hidden)photoButton.animate([
    {opacity:0,transform:'translate(60px,100px) rotate(5deg) skew(-8deg) scale(.8)'},
    {opacity:1,transform:'translate(0,0) rotate(-12deg) skew(0deg) scale(1)'}
   ],{duration:440,delay:100,easing:'cubic-bezier(.22,.85,.25,1)',fill:'backwards'});
  }
 }));
}
function closeNoteReader(){
 if(readerClosing)return readerClosing;
 const dialog=$('#note-reader'),stack=$('#note-reader-stack');if(!dialog.open)return Promise.resolve();
 const finish=()=>{
  // Remove the moving layer before restoring the original in the same frame.
  dialog.close();restoreReaderSource(true);
  stack.getAnimations().forEach(animation=>animation.cancel());
  document.querySelectorAll('.note-reader-heading,#note-reader-text,#note-reader-error').forEach(node=>node.getAnimations().forEach(animation=>animation.cancel()));
  dialog.classList.remove('note-closing');readerClosing=null;
 };
 if(matchMedia('(prefers-reduced-motion: reduce)').matches){finish();return Promise.resolve();}
 dialog.style.setProperty('--note-backdrop-from',getComputedStyle(dialog,'::backdrop').backgroundColor);dialog.classList.add('note-closing');
 const current=getComputedStyle(stack),start={opacity:current.opacity,transform:current.transform};
 stack.getAnimations().forEach(animation=>animation.cancel());
 animateNoteContents(false);
 const candidates=[...document.querySelectorAll(readingNote.sourceRoot+' [data-open-note]')];
 const source=readingNote.source?.isConnected?readingNote.source:candidates.find(node=>node.dataset.openNote===readingNote.id&&node.dataset.updateId===readingNote.noteId);
 const destination=source?.getBoundingClientRect(),rect=stack.getBoundingClientRect();
 const visible=destination&&destination.bottom>0&&destination.top<innerHeight;
 const end=visible?`translate(${destination.left-rect.left}px,${destination.top-rect.top}px) scale(${destination.width/rect.width},${destination.height/rect.height})`:'translateY(18px) scale(.96)';
 const photo=$('#note-reader-photo'),photoStyle=getComputedStyle(photo),photoStart={opacity:photoStyle.opacity,transform:photoStyle.transform};
 photo.getAnimations().forEach(a=>a.cancel());
 if(!photo.hidden)photo.animate([photoStart,{opacity:0,transform:'translate(60px,100px) rotate(5deg) skew(-8deg) scale(.8)'}],{duration:260,easing:'ease-in',fill:'forwards'});
 if(visible){
  returningNoteSources.add(source);
  // Keep the paper and its contents on one shared reveal timeline.
  source.classList.remove('note-in-flight');source.classList.add('note-returning');
  const paperReveal=source.animate([{opacity:.16},{opacity:1}],{delay:220,duration:480,easing:'cubic-bezier(.25,.1,.25,1)',fill:'both'});
  const reveals=[...source.children].map(child=>child.animate([
   {visibility:'visible',opacity:0,filter:'blur(1.5px)'},
   {visibility:'visible',opacity:1,filter:'blur(0px)'}
  ],{delay:220,duration:480,easing:'cubic-bezier(.25,.1,.25,1)',fill:'both'}));
  Promise.all([paperReveal,...reveals].map(a=>a.finished.catch(()=>{}))).then(()=>{paperReveal.cancel();reveals.forEach(a=>a.cancel());source.classList.remove('note-returning');returningNoteSources.delete(source);});
 }
 // Reveal the destination text during the final 140ms of travel, without restarting at landing.
 stack.animate([{opacity:start.opacity},{opacity:0}],{delay:visible?220:0,duration:visible?140:360,easing:'ease-in-out',fill:'forwards'});
 readerClosing=stack.animate([{transform:start.transform},{transform:end}],{duration:360,easing:'cubic-bezier(.4,0,.2,1)',fill:'both'}).finished.catch(()=>{}).then(finish);
 return readerClosing;
}
document.addEventListener('click',event=>{
 const note=event.target.closest('[data-open-note]');if(!note||event.target.closest('[data-note]'))return;
 const unit=state.units.find(u=>u.id===note.dataset.openNote);if(unit)openNoteReader(unit,note.dataset.noteAuthor,false,undefined,note,note.dataset.updateId);
});
$('#note-reader-close').onclick=()=>{if(readingNote?.editing)$('#note-reader-save').onclick();else void closeNoteReader();};
$('#note-reader').addEventListener('cancel',event=>{event.preventDefault();if(readingNote?.editing)cancelNoteReaderEdit();else void closeNoteReader();});
let noteBackdropPress=false;
$('#note-reader').addEventListener('pointerdown',event=>{noteBackdropPress=event.target===event.currentTarget;});
$('#note-reader').addEventListener('click',event=>{if(noteBackdropPress&&event.target===event.currentTarget)void closeNoteReader();noteBackdropPress=false;});
$('#note-reader-photo').onclick=async()=>{const id=readingNote?.id;await closeNoteReader();if(id)openDetails(id);};
function sizeNoteReader(){const text=$('#note-reader-text');text.style.height='auto';text.style.height=Math.max(180,text.scrollHeight)+'px';}
function setNoteReaderEditing(edit,resetTitle=false){
 if(!readingNote)return;readingNote.editing=edit&&readingNote.author===state.user;
 const editing=readingNote.editing;
 $('#note-reader').classList.toggle('is-editing',editing);
 updateNoteTitle(editing?'Editing Note':readingNote.author+"’s Note",resetTitle);
 $('#note-reader-text').readOnly=!editing;
 $('#note-reader-edit').hidden=readingNote.author!==state.user;
 $('#note-reader-edit').setAttribute('aria-label',editing?'Cancel editing':'Edit note');
 $('#note-reader-close').setAttribute('aria-label',editing?'Save note':'Close note');
 updateNoteActions(editing,resetTitle);
 $('#note-reader-save').hidden=true;$('#note-reader-error').textContent='';
 const deleteButton=$('#note-reader-delete');deleteButton.hidden=editing||readingNote.author!==state.user||!noteEntries(state.units.find(u=>u.id===readingNote.id)||{}).some(e=>e.id===readingNote.noteId);deleteButton.textContent='Delete Note';deleteButton.classList.remove('confirm-delete');
 if(editing&&$('#note-reader').open)$('#note-reader-text').focus({preventScroll:true});
}
function cancelNoteReaderEdit(){
 const unit=state.units.find(u=>u.id===readingNote?.id);
 const entry=noteEntries(unit||{}).find(e=>e.id===readingNote.noteId);
 if(!entry){void closeNoteReader();return;}
 $('#note-reader-text').value=entry.text;setNoteReaderEditing(false);sizeNoteReader();$('#note-reader-edit').focus({preventScroll:true});
}
$('#note-reader-text').addEventListener('input',sizeNoteReader);
$('#note-reader-edit').onclick=()=>{if(readingNote?.editing){cancelNoteReaderEdit();return;}setNoteReaderEditing(true);};
$('#note-reader-save').onclick=()=>{
 if(!readingNote?.editing||readingNote.author!==state.user)return;
 const id=readingNote.id,noteId=readingNote.noteId,unit=state.units.find(u=>u.id===id),text=$('#note-reader-text').value.trim();if(!unit)return;
 if(!text){$('#note-reader-error').textContent='Enter a note before saving.';return;}
 const existing=noteEntries(unit).find(e=>e.id===noteId);
 setNoteReaderEditing(false);
 void saveListingUpdate(unit,{id:noteId,type:'note',text},existing).catch(error=>{
  if($('#note-reader').open&&readingNote?.noteId===noteId){setNoteReaderEditing(true);$('#note-reader-text').value=text;sizeNoteReader();$('#note-reader-error').textContent='Could not save. '+error.message;}
 });
};
$('#note-reader-delete').onclick=async()=>{
 const unit=state.units.find(u=>u.id===readingNote?.id),noteId=readingNote?.noteId,user=state.user,button=$('#note-reader-delete');
 if(!unit||readingNote.author!==user)return;
 if(!button.classList.contains('confirm-delete')){button.classList.add('confirm-delete');button.textContent='Confirm Delete';return;}
 const before={updates:unit.updates||noteEntries(unit),status:unit.status,likedBy:unit.likedBy},after={...before,updates:before.updates.map(e=>e.id===noteId?{...e,deletedAt:new Date().toISOString()}:e)},id=unit.id;
 await closeNoteReader();
 void optimistic.set({key:'updates:'+id,value:after,read:()=>before,
  write:value=>{const current=state.units.find(u=>u.id===id);if(current){Object.assign(current,value);render();}},
  save:async()=>{const result=await request('/units/'+id+'/updates/'+noteId,{method:'DELETE'});return {updates:result.updates,status:result.status,likedBy:result.likedBy};}
 });
};
function updateAvatar(name){return `<span class="like-profile" aria-hidden="true">${name==='Greg'?'<img src="/units/images/greg-avatar.png" alt="">':name==='Annie'?'<img src="/units/images/annie-avatar.png" alt="">':escape(name[0])}</span>`;}
function updateTime(entry){return entry.createdAt?new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date(entry.createdAt)):'Earlier note';}
function cardNotes(unit) {
 const entries=listingUpdates(unit);if(!entries.length)return '';
 return `<div class="card-notes update-feed" data-latest-update="${escape(entries.at(-1).id)}" role="region" tabindex="0" aria-label="Listing updates, scroll horizontally for more">${entries.map(entry=>{
  const name=entry.author;
  if(entry.type==='note')return `<div class="card-note${$('#note-reader').open&&readingNote?.id===unit.id&&readingNote.noteId===entry.id?' note-in-flight':''}" data-open-note="${escape(unit.id)}" data-update-id="${escape(entry.id)}" data-note-author="${escape(name)}" data-note-color="${noteColor(name)}"><div class="card-note-header"><span class="card-note-author">${updateAvatar(name)}${escape(name)}</span><time>${escape(updateTime(entry))}${entry.editedAt?' · Edited':''}</time></div><button type="button" class="card-note-open" aria-label="Open ${escape(name)}’s note"><span class="card-note-text">${escape(entry.text)}</span></button></div>`;
  return `<div class="update-event"><div class="card-note-header"><span class="card-note-author">${updateAvatar(name)}${escape(name)}</span><time>${escape(updateTime(entry))}</time></div><p class="update-event-body">${uiIcon(entry.type==='like'?(entry.liked?'heart.fill':'heart'):'check')}<span>${entry.type==='status'?`Marked <strong>${escape(entry.status||'No status')}</strong>`:entry.liked?'Liked this listing':'Removed their like'}</span></p></div>`;
 }).join('')}</div>`;
}
async function saveListingUpdate(unit,input,existing){
 const user=state.user,id=unit.id,entry={...input,author:user,createdAt:existing?existing.createdAt:new Date().toISOString(),...(existing?{editedAt:new Date().toISOString()}:{})};
 const before={updates:unit.updates||noteEntries(unit),status:unit.status,likedBy:{...unit.likedBy}};
 const after={...before,updates:existing?before.updates.map(e=>e.id===entry.id?entry:e):[...before.updates,entry],...(input.type==='status'?{status:input.status}:{}),...(input.type==='like'?{likedBy:{...before.likedBy,[user]:input.liked}}:{})};
 let failed;
 await optimistic.set({key:'updates:'+id,value:after,read:()=>before,
  write:value=>{const current=state.units.find(u=>u.id===id);if(!current)return;Object.assign(current,value);render();},
  save:async()=>{try{const result=await request('/units/'+id+'/updates'+(existing?'/'+input.id:''),{method:existing?'PUT':'POST',body:JSON.stringify(input)});return {updates:result.updates,status:result.status,likedBy:result.likedBy};}catch(error){failed=error;throw error;}}
 });
 if(failed)throw failed;
}
const openUpdateChooser=setupUpdateMenu({
 onNote:unit=>openNote(unit),
 onLike:unit=>document.querySelector(`[data-like="${unit.id}"]`)?.click(),
 onStatus:(unit,status)=>{void saveListingUpdate(unit,{id:crypto.randomUUID(),type:'status',status}).catch(()=>{});}
});
function statusLockup(unit) {
  return ['Contacted','Applied'].includes(unit.status)
    ? `<span class="listing-status-lockup" aria-label="Status: ${escape(unit.status)}">${escape(unit.status)}</span>` : '';
}
function card(u,expanded=false) {
  const link = safeLink(u.url);
  return `<article class="card" data-open="${escape(u.id)}" tabindex="0" aria-label="View ${escape(titleCase(u.title))}">${photo(u,true,!expanded)}<div class="listing-heading">${u.sourceWarning?`<p class="source-warning">${escape(u.sourceWarning)}</p>`:''}${expanded?`<p class="listing-availability"><span class="listing-highlight"${isAvailableNow(u.available)?' data-listing-highlight="green"':''}>${escape(availabilityLabel(u.available))}</span></p>`:''}<div class="listing-title"><h3>${escape(titleCase(u.title))}</h3><p class="address listing-location-line">${statusLockup(u)}<span>${escape(u.address || u.neighborhood)}</span></p></div><div class="listing-rent"><strong aria-label="${escape(money(u.price))} per month">${money(u.price)}<span class="rent-period"> / mo</span></strong><span class="rent-share">${uiIcon('people')}<span>${money(u.price/rentDivisor(u,state.guests))} each</span></span></div></div>${expanded?`<div class="unit-details" aria-label="Unit attributes"><span class="unit-attribute${state.guests!=='auto' && state.guests > u.beds ? ' bedrooms-over-capacity' : ''}"${state.guests!=='auto'&&state.guests>u.beds?' data-listing-highlight="orange"':''}>${uiIcon('bed')}<span>${u.beds === 0 ? 'Studio' : `${u.beds} ${u.beds === 1 ? 'bedroom' : 'bedrooms'}`}</span></span><span class="unit-attribute${u.baths==null?' attribute-unspecified':''}">${uiIcon('bath')}<span>${u.baths!=null?`${u.baths} ${u.baths===1?'bathroom':'bathrooms'}`:'Bathrooms: Not specified'}</span></span><span class="unit-attribute${!u.sqft?' attribute-unspecified':''}">${uiIcon('area')}<span>${u.sqft?`${u.sqft.toLocaleString()} ft²`:'Area: Not specified'}</span></span>${extraAttributes(u,expanded)}</div>`:`<div class="unit-details compact-attributes" aria-label="Unit attributes"><span class="unit-attribute card-availability">${uiIcon('calendar')}<span class="listing-highlight"${isAvailableNow(u.available)?' data-listing-highlight="green"':''}>${escape(availabilityLabel(u.available))}</span></span><span class="unit-attribute${state.guests!=='auto'&&state.guests>u.beds?' bedrooms-over-capacity':''}"${state.guests!=='auto'&&state.guests>u.beds?' data-listing-highlight="orange"':''} aria-label="${u.beds===0?'Studio':`${u.beds} bedrooms`}" title="${u.beds===0?'Studio':`${u.beds} bedrooms`}">${uiIcon('bed')}<span>${u.beds}</span></span><span class="unit-attribute${u.baths==null?' attribute-unspecified':''}" aria-label="${u.baths==null?'Bathrooms not specified':`${u.baths} bathrooms`}" title="${u.baths==null?'Bathrooms not specified':`${u.baths} bathrooms`}">${uiIcon('bath')}<span>${u.baths??'—'}</span></span><span class="unit-attribute${!u.sqft?' attribute-unspecified':''}" aria-label="${u.sqft?`${u.sqft.toLocaleString()} square feet`:'Square footage not specified'}" title="${u.sqft?`${u.sqft.toLocaleString()} ft²`:'Square footage not specified'}">${uiIcon('area')}<span>${u.sqft?`${u.sqft.toLocaleString()} ft²`:'— ft²'}</span></span></div>`}<div class="card-bottom">${expanded?'':`<div class="updates-row${listingUpdates(u).length?'':' updates-empty'}">${cardNotes(u)}<button type="button" class="${listingUpdates(u).length?'add-update-circle':'add-update-empty'}" data-note="${escape(u.id)}" aria-label="Add update to ${escape(titleCase(u.title))}" title="Add Update" aria-haspopup="dialog" aria-controls="update-dialog">${uiIcon('plus')}${listingUpdates(u).length?'':'<span>Add Update</span>'}</button></div>`}${expanded?`<div class="listing-actions" role="group" aria-label="Listing actions">${expanded?`<button type="button" class="like-button" data-like="${escape(u.id)}" aria-label="Like ${escape(titleCase(u.title))}" aria-pressed="${!!u.likedBy?.[state.user]}">${uiIcon(u.likedBy?.[state.user]?'heart.fill':'heart')}<span class="liked-profiles" data-liked-by="${escape(u.id)}">${likedProfiles(u)}</span></button>`:''}${`<button type="button" class="note-button" data-note="${escape(u.id)}" aria-label="Add update to ${escape(titleCase(u.title))}">${uiIcon('note-plus')}<span>Add Update</span></button>`}${expanded?`<button type="button" class="edit" data-edit="${u.id}" aria-label="Edit ${escape(titleCase(u.title))}">${uiIcon('pencil')}</button>`:''}</div>`:''}${expanded&&link?`<a class="view-listing" href="${escape(link)}" target="_blank" rel="noopener noreferrer">Original Listing ${uiIcon('arrow-up-right')}</a>`:!link?'<span>Added manually</span>':''}</div></article>`;
}
async function renderMap(units) {
  const version=++mapRenderVersion;
  const skeleton=!map?mapLoading($('#map')):null;
  $('#map-note').textContent=units.length?'Locating listings…':'No listings to map.';
  try {
    const [kit,located]=await Promise.all([appleMaps(request),resolveMapLocations(units,previewLocation)]);
    if(version!==mapRenderVersion||state.view!=='map')return;
    if(!map)map=new kit.Map('map',appleMapOptions(kit));
    map.removeAnnotations(map.annotations);
    map.removeOverlays(map.overlays);
    const groups=groupMapLocations(located);
    const areas=groups.filter(group=>group[0].approximate).map(group=>neighborhoodOverlay(kit,group[0],Math.max(...group.map(u=>u.areaRadius))));
    map.addOverlays(areas);
    const annotations=groups.map(group=>{
      const u=group[0];
      return new kit.Annotation(new kit.Coordinate(u.lat,u.lng),()=>{
        const wrap=document.createElement('div');wrap.className='apple-map-pin'+(u.approximate?' approximate':'');
        for(const unit of group){const button=document.createElement('button');button.className='map-price';button.textContent=money(unit.price);button.setAttribute('aria-label',`${titleCase(unit.title)}${unit.approximate?', approximate neighborhood location':''}`);button.onclick=()=>openDetails(unit.id);wrap.append(button);}
        return wrap;
      },{title:group.length>1?`${group.length} listings`:titleCase(u.title),calloutEnabled:false});
    });
    map.addAnnotations(annotations);
    if(annotations.length)map.showItems([...annotations,...areas],{padding:new kit.Padding(50,50,50,50)});
    else {const center=({'San Diego':[32.82,-117.2],'New York':[40.73,-73.98],'San Francisco':[37.77,-122.43],'Mexico City':[19.43,-99.13],'Hawaii':[20.8,-157.3],'Austin':[30.2672,-97.7431]})[state.city]||[37.5,-98.5];map.region=new kit.CoordinateRegion(new kit.Coordinate(...center),new kit.CoordinateSpan(state.city==='Hawaii'?5:state.city?0.25:45,state.city==='Hawaii'?8:state.city?0.25:90));}
    const approximate=located.filter(u=>u.approximate).length;
    $('#map-note').textContent=`${located.length} of ${units.length} units mapped.${approximate?' '+approximate+' use shaded approximate areas, not exact property locations.':''}${located.length<units.length?' Some locations could not be found; add a street address or coordinates in Edit.':''}`;
  }catch(error){if(version===mapRenderVersion)$('#map-note').textContent=error.message;}finally{skeleton?.remove();}
}
function clearDetailMaps() {
  for(let i=miniMaps.length-1;i>=0;i--)if($('#detail-content').contains(miniMaps[i].element)){miniMaps[i].destroy();miniMaps.splice(i,1);}
}
let detailTransition=0, detailRefreshPending=false, detailClosePromise=null;
function updateDetailNav() {
  const scrolled=$('.detail-panel').scrollTop>48;
  $('.detail-toolbar').classList.toggle('is-scrolled',scrolled);
  $('#detail-nav-summary').setAttribute('aria-hidden',String(!scrolled));
}
$('.detail-panel').addEventListener('scroll',updateDetailNav,{passive:true});

function populateDetailContent(content,unit) {
  const existing=document.createElement('div');existing.innerHTML=card(unit,true);
  const images=(unit.images?.length?unit.images:[unit.imageUrl]).map(safeLink).filter(Boolean);
  const attrs=existing.querySelector('.unit-details');
  const core=[...attrs.children].slice(0,3).map(node=>node.outerHTML).join('');
  const amenities=[...attrs.children].slice(3).map(node=>node.outerHTML).join('');
  const link=safeLink(unit.url);
  content.innerHTML=`<header class="detail-heading"><div>${unit.sourceWarning?`<p class="source-warning">${escape(unit.sourceWarning)}</p>`:''}<p class="listing-availability"><span class="listing-highlight"${isAvailableNow(unit.available)?' data-listing-highlight="green"':''}>${escape(availabilityLabel(unit.available))}</span></p><h1>${escape(titleCase(unit.title))}</h1><p class="detail-location-label listing-location-line">${statusLockup(unit)}<span>${escape([unit.neighborhood,unit.city].filter(Boolean).join(', '))}</span></p></div></header>
    <div class="detail-columns"><div class="detail-gallery detail-gallery-simple"><div class="detail-gallery-main">${photo(unit)}${images.length>1?`<div class="photo-thumbnails" role="group" aria-label="Listing photos">${images.map((src,index)=>`<button type="button" data-photo-index="${index}" aria-label="Show photo ${index+1} of ${images.length}" aria-pressed="${index===0}"><img src="${escape(src)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer"></button>`).join('')}</div>`:''}</div></div>
    <div class="detail-body">
      <section class="detail-section detail-overview"><h2>${escape(unit.neighborhood||unit.city)}</h2><div class="unit-details detail-core">${core}</div></section>
      ${unit.notes||unit.sourceNotes?`<section class="detail-section detail-description"><h2>About this listing</h2><p class="detail-notes">${escape([unit.notes,unit.sourceNotes].filter((value,index,all)=>value&&all.indexOf(value)===index).join("\n\n"))}</p></section>`:''}
      <section class="detail-section"><h2>What this place offers</h2><div class="unit-details detail-amenities">${amenities}</div></section>
      <section class="detail-section detail-location"><h2>Location</h2><p>${escape([unit.address,unit.neighborhood,unit.city].filter(Boolean).join(', '))}</p>${mapPreview(unit)}${neighborhoodLocation(unit)?'<p class="detail-location-disclaimer">Approximate area. Exact address is not specified.</p>':''}</section>
    </div><aside class="detail-summary"><div class="detail-summary-box">${existing.querySelector('.listing-rent').outerHTML}<div class="detail-summary-row">${uiIcon('calendar')}<span>${escape(availabilityLabel(unit.available))}</span></div><div class="detail-summary-row">${uiIcon('people')}<span>${state.guests==='auto'?`Auto · ${unit.beds===0?'studio':`${rentDivisor(unit,'auto')} ${unit.beds===1?'bedroom':'bedrooms'}`}`:`Divided between ${state.guests} ${state.guests===1?'person':'people'}`}</span></div>${link?`<a class="view-listing" href="${escape(link)}" target="_blank" rel="noopener noreferrer">Original Listing ${uiIcon('arrow-up-right')}</a>`:'<p>Added manually</p>'}</div>
      <section class="detail-section detail-notes-section"><div class="detail-section-heading"><h2>Updates</h2><button type="button" data-note="${escape(unit.id)}">${uiIcon('note-plus')} Add Update</button></div>${cardNotes(unit)}</section>
    </aside></div>`;
  const gallery=content.querySelector('.detail-gallery [data-gallery]');
  if(images.length){gallery.tabIndex=0;gallery.setAttribute('role','button');gallery.setAttribute('aria-label','View photos full screen');}
}

function openDetails(id) {
  if(viewing!==id||!$('#unit-detail').open)resetDetailDelete();
  const unit=state.units.find(u=>u.id===id);if(!unit)return;
  const dialog=$('#unit-detail'),content=$('#detail-content');
  if(dialog.classList.contains('detail-closing'))return;
  // Background updates must not replace the moving panel's DOM.
  if(dialog.classList.contains('detail-opening')){detailRefreshPending=true;return;}
  viewing=id;
  const archiveLabel=unit.archived?'Restore listing':'Archive listing';
  $('#detail-archive').setAttribute('aria-label',archiveLabel);$('#detail-archive').dataset.tooltip=archiveLabel;
  $('#detail-like').dataset.like=unit.id;$('#detail-like').setAttribute('aria-pressed',String(!!unit.likedBy?.[state.user]));$('#detail-like').innerHTML=uiIcon(unit.likedBy?.[state.user]?'heart.fill':'heart');$('#detail-like').dataset.tooltip=unit.likedBy?.[state.user]?'Unlike listing':'Like listing';$('#detail-like').setAttribute('aria-label',$('#detail-like').dataset.tooltip);
  clearDetailMaps();
  populateDetailContent(content,unit);
  $('#detail-nav-title').textContent=titleCase(unit.title);
  $('#detail-nav-meta').textContent=[availabilityLabel(unit.available),unit.neighborhood||unit.city].filter(Boolean).join(' · ');
  updateDetailNav();

  dialog.setAttribute('aria-label',titleCase(unit.title));
  if(!dialog.open){
    const panel=$('.detail-panel');
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const version=++detailTransition;
    // Native dialog autofocus must run while the panel is at its final position.
    // Focusing a translated-offscreen child can scroll the dialog stage itself.
    dialog.showModal();
    $('#detail-edit').focus({preventScroll:true});
    dialog.scrollTop=0;
    panel.scrollTop=0;
    updateDetailNav();
    if(!reduced)dialog.classList.add('detail-opening');
    if(!reduced){
      // Let the top layer and its final dimensions settle before starting the
      // compositor-only motion. The opening class holds it below the viewport.
      requestAnimationFrame(()=>requestAnimationFrame(()=>{
        if(version!==detailTransition||!dialog.open)return;
        const distance=window.innerHeight;
        const animation=panel.animate([
          {transform:`translate3d(0, ${distance}px, 0)`},
          {transform:'translate3d(0, 0, 0)'}
        ],{duration:420,easing:'cubic-bezier(.22,.85,.25,1)',fill:'both'});
        animation.finished.then(()=>{
          if(version!==detailTransition||!dialog.open)return;
          dialog.classList.remove('detail-opening');
          animation.cancel();
          if(detailRefreshPending){detailRefreshPending=false;openDetails(viewing);}
          else {observeMiniMaps([unit],content);syncListingHighlights();}
        }).catch(()=>{});
      }));
      return;
    }
  }
  observeMiniMaps([unit],content);
  syncListingHighlights();
}
function closeDetails() {
  resetDetailDelete();
  const dialog=$('#unit-detail'),panel=$('.detail-panel');
  if(!dialog.open)return Promise.resolve();
  if(detailClosePromise)return detailClosePromise;
  const version=++detailTransition;
  detailRefreshPending=false;
  // Capture an interrupted entrance before canceling it, so dismissal never jumps.
  const current=getComputedStyle(panel),transform=current.transform,opacity=current.opacity;
  panel.getAnimations().forEach(animation=>animation.cancel());
  dialog.classList.remove('detail-opening');
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){dialog.close();return Promise.resolve();}
  dialog.classList.add('detail-closing');
  const animation=panel.animate([
    {transform,opacity},
    {transform:`translate3d(0, ${window.innerHeight}px, 0)`,opacity:0}
  ],{duration:280,easing:'cubic-bezier(.4,0,.65,1)',fill:'both'});
  detailClosePromise=animation.finished.catch(()=>{}).then(()=>{
    if(version===detailTransition&&dialog.open)dialog.close();
    detailClosePromise=null;
  });
  return detailClosePromise;
}
$('#unit-detail').addEventListener('cancel',event=>{event.preventDefault();void closeDetails();});
// Dismiss only gestures that start and end on the empty modal stage.
let detailBackdropPress=false;
$('#unit-detail').addEventListener('pointerdown',event=>{detailBackdropPress=event.target===event.currentTarget;});
$('#unit-detail').addEventListener('pointercancel',()=>{detailBackdropPress=false;});
$('#unit-detail').addEventListener('click',event=>{
  if(detailBackdropPress&&event.target===event.currentTarget)void closeDetails();
  detailBackdropPress=false;
});
$('#unit-detail').addEventListener('close',()=>{detailTransition++;detailRefreshPending=false;$('#unit-detail').classList.remove('detail-opening','detail-closing');$('.detail-panel').getAnimations().forEach(animation=>animation.cancel());clearDetailMaps();$('#detail-content').replaceChildren();viewing=null;syncListingHighlights();});
$('#detail-edit').onclick=async()=>{const id=viewing;await closeDetails();openEditor(id);};
$('#detail-archive').onclick=async()=>{
 const id=viewing,unit=state.units.find(u=>u.id===id);if(!unit)return;
 const next=!unit.archived;await closeDetails();
 void optimistic.set({key:'archive:'+id,value:next,read:()=>!!unit.archived,
  write:value=>{const current=state.units.find(u=>u.id===id);if(current)current.archived=value;render();},
  save:async()=>{await request('/units/'+id+'/archive',{method:'PUT',body:JSON.stringify({archived:next})});return next;}});
};
function showArchive(archived){
 state.archived=archived;setMenuOpen(false);state.budget={min:0,max:null};
 for(const id of ['neighborhood','beds','status','liked-filter','search'])$('#'+id).value='';
 render();window.scrollTo({top:0,behavior:'smooth'});
}
function renderArchive(){
 const root=$('#archive-cards');
 const scroll=new Map([...root.querySelectorAll('.card[data-open] .update-feed')].map(node=>[node.closest('.card').dataset.open,node.scrollLeft]));
 const archived=state.units.filter(unit=>unit.archived).sort((a,b)=>(b.createdAt||'').localeCompare(a.createdAt||''));
 root.innerHTML=archived.length?`<div class="cards">${archived.map(unit=>card(unit)).join('')}</div>`:'<div class="empty"><h3>No archived listings</h3><p>Archived listings keep their notes and likes.</p></div>';
 for(const node of root.querySelectorAll('.card[data-open] .update-feed'))node.dataset.updateScroll=String(scroll.get(node.closest('.card').dataset.open)??'end');
 observeMiniMaps(archived,root);syncListingHighlights();
}
$('#archive-button').onclick=()=>{setMenuOpen(false);closeNavSearch();renderArchive();openSheet($('#archive-dialog'));};
$('#archive-dialog').addEventListener('cancel',event=>{event.preventDefault();void closeSheet(event.currentTarget);});
$('#archive-dialog').addEventListener('click',event=>{if(event.target===event.currentTarget){const r=event.currentTarget.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)void closeSheet(event.currentTarget);}});
$('#archive-dialog').addEventListener('close',()=>{for(let i=miniMaps.length-1;i>=0;i--)if($('#archive-cards').contains(miniMaps[i].element)){miniMaps[i].destroy();miniMaps.splice(i,1);}$('#archive-cards').replaceChildren();});
$('#archive-back').onclick=()=>showArchive(false);


function resetDetailDelete(){
 deleteConfirmationId=null;
 const button=$('#detail-delete');button.innerHTML=uiIcon('trash');button.dataset.tooltip='Delete listing';button.classList.remove('confirm-delete');button.setAttribute('aria-label','Delete listing');
 $('#detail-delete-status').textContent='';
}
$('#detail-delete').onclick=async()=>{
 const id=viewing;if(!id||!state.units.some(u=>u.id===id))return;
 if(deleteConfirmationId!==id){
  deleteConfirmationId=id;const button=$('#detail-delete');button.innerHTML=uiIcon('trash');button.dataset.tooltip='Click again to delete';button.classList.add('confirm-delete');button.setAttribute('aria-label','Confirm delete listing');
  $('#detail-delete-status').textContent='Click Confirm Delete again to permanently remove this listing.';return;
 }
 const previous=state.units.find(u=>u.id===id);
 await closeDetails();
 deleteSavedUnit(id,previous);
};
$('#detail-delete').addEventListener('blur',resetDetailDelete);
$('#unit-detail').addEventListener('close',resetDetailDelete);

function syncCountOptions() {
  for(const name of ['beds','baths']) {
    const group=document.querySelector(`[data-count-group="${name}"]`),value=$('#unit-form').elements[name].value;
    group.querySelector('[data-existing-count]')?.remove();
    if(value!=='' && ![...group.querySelectorAll('[data-count]')].some(button=>button.dataset.value===value)) {
      const button=document.createElement('button');button.type='button';button.dataset.count=name;button.dataset.value=value;button.dataset.existingCount='';button.textContent=value;group.querySelector('.count-buttons').append(button);
    }
    group.querySelectorAll('[data-count]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.value===value)));
  }
}
document.addEventListener('click',event=>{const button=event.target.closest('[data-count]');if(!button)return;const input=$('#unit-form').elements[button.dataset.count];input.value=button.dataset.count==='baths'&&input.value===button.dataset.value?'':button.dataset.value;syncCountOptions();});
let importVersion=0,editorAttributes=[];
function setEditorFields(visible) {
 $('#editor-fields').hidden=!visible;
 $('#manual-entry').hidden=visible;
 $('#editor').classList.toggle('link-first',!visible);
 $('#unit-form').noValidate=!visible;
}
$('#manual-entry').onclick=()=>{setEditorFields(true);$('#import-message').textContent='Enter listing details below.';$('#unit-form').elements.title.focus();};
function openEditor(id) {
  editingImport=null;
  if(state.units.find(u=>u.id===id)?._pending){notice('This new listing is still saving.');return;}
  importVersion++;editorAttributes=id?(state.units.find(u=>u.id===id)?.attributes||[]):[];
  if (!state.connected) { settings(); return; }
  editing = id || null; const form = $('#unit-form');form.elements.city.innerHTML=state.allowedCities.map(city=>`<option>${escape(city)}</option>`).join(''); form.reset();
  if(id) { const unit=state.units.find(u=>u.id===id); for(const [key,value] of Object.entries(unit)) if(form.elements.namedItem(key)) form.elements.namedItem(key).value=key==='images'?(value||[]).join('\n'):value??''; }
  if(id){const unit=state.units.find(u=>u.id===id);form.elements.images.value=(unit.images?.length?unit.images:[unit.imageUrl]).filter(Boolean).join('\n');}
  else if(state.city) form.elements.city.value=state.city;
  syncCountOptions();
  $('#import').disabled=false;$('#import-evidence').replaceChildren();
  setEditorFields(!!id);
  $('#editor-title').textContent=id?'Edit unit':'Add a unit'; $('#delete').hidden=!id; $('#form-error').textContent=''; $('#import-message').textContent=id?'Update the details below or refresh from the listing.':'Paste a link to import this listing.'; $('#editor').showModal();
  if(!id)form.elements.url.focus({preventScroll:true});
}
document.addEventListener('keydown',event=>{
 const group=event.target.closest('#cities');
 if(group&&['ArrowLeft','ArrowRight','ArrowDown','ArrowUp','Home','End'].includes(event.key)){
  event.preventDefault();const buttons=[...group.querySelectorAll('button')],index=buttons.indexOf(document.activeElement);
  const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(['ArrowRight','ArrowDown'].includes(event.key)?1:-1)+buttons.length)%buttons.length;
  buttons[next]?.focus();
 }
});
document.addEventListener('click', async e=>{ const city=e.target.closest('[data-city]'), edit=e.target.closest('[data-edit]'), view=e.target.closest('[data-view]'); if(city&&state.allowedCities.includes(city.dataset.city)){state.city=city.dataset.city;$('#neighborhood').value='';render();void refreshReview();} if(edit){if($('#unit-detail').open)await closeDetails();openEditor(edit.dataset.edit);} const listing=e.target.closest('[data-open]'); if(listing&&!e.target.closest('a,button,input,select,.photo-map,.card-note,.update-feed'))openDetails(listing.dataset.open,listing); if(view){state.view=view.dataset.view;render();} if(e.target.closest('.close')){const dialog=e.target.closest('dialog');if(dialog.id==='unit-detail')void closeDetails();else if(dialog.id==='note-dialog')void closeNoteDialog();else if(['mobile-filters-dialog','review-dialog','archive-dialog'].includes(dialog.id))void closeSheet(dialog);else dialog.close();} });
document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-open]')){e.preventDefault();openDetails(e.target.dataset.open,e.target);}});
for(const id of ['neighborhood','beds','status','liked-filter','search','sort']) $('#'+id).addEventListener('input',render);
let budgetCeiling=10000;
function paintBudget() {
  const min=Number($('#budget-min').value)||0, max=$('#budget-max').value===''?null:Number($('#budget-max').value);
  budgetCeiling=budgetBounds(state.units,Math.max(min,max||0));
  for(const id of ['budget-low','budget-high'])$('#'+id).max=budgetCeiling;
  $('#budget-low').value=Math.min(min,budgetCeiling); $('#budget-high').value=max??budgetCeiling;
  $('#budget-low').setAttribute('aria-valuetext',money(min));
  $('#budget-high').setAttribute('aria-valuetext',max===null?'No maximum':money(max));
  $('#budget-low-value').textContent=money(min); $('#budget-high-value').textContent=max===null?'No maximum':money(max);
  const track=$('.budget-track');track.style.setProperty('--low',`${min/budgetCeiling*100}%`);track.style.setProperty('--high',`${(max??budgetCeiling)/budgetCeiling*100}%`);
  const units=state.units.filter(u=>!!u.archived===state.archived&&(!state.city||u.city===state.city)), counts=budgetHistogram(units,budgetCeiling), peak=Math.max(1,...counts);
  $('#budget-histogram').innerHTML=counts.map((count,i)=>`<span style="height:${count/peak*100}%" class="${(i+1)*budgetCeiling/counts.length>=min && i*budgetCeiling/counts.length<=(max??budgetCeiling)?'in-range':''}"></span>`).join('');
  $('#budget-caption').textContent=units.length?'Rent distribution of saved units':'Add units to see their rent distribution';
}
function positionBudget() {
  const popup=$('#budget-dialog');if(!popup.open)return;
  const anchor=$('#budget-button').getBoundingClientRect();
  const width=popup.getBoundingClientRect().width;
  popup.style.left=`${Math.max(12,Math.min(anchor.left,window.innerWidth-width-12))}px`;
  const viewport=window.visualViewport;
  const top=(viewport?.offsetTop||0)+12,bottom=(viewport?.offsetTop||0)+(viewport?.height||innerHeight)-12;
  const desired=Math.min(popup.scrollHeight,bottom-top);
  const y=Math.max(top,Math.min(anchor.bottom+8,bottom-desired));
  popup.style.top=`${y}px`;
  popup.style.maxHeight=`${Math.max(0,bottom-y)}px`;
}
$('#budget-dialog').addEventListener('close',()=>$('#budget-button').setAttribute('aria-expanded','false'));
document.addEventListener('pointerdown',event=>{if($('#budget-dialog').open&&!event.target.closest('#budget-dialog, #budget-button'))$('#budget-dialog').close();});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&$('#budget-dialog').open){event.preventDefault();$('#budget-dialog').close();$('#budget-button').focus();}});
window.addEventListener('resize',positionBudget);
window.visualViewport?.addEventListener('resize',positionBudget);
window.visualViewport?.addEventListener('scroll',positionBudget);
window.addEventListener('scroll',positionBudget,true);
$('#budget-button').onclick=()=>{ if($('#budget-dialog').open){$('#budget-dialog').close();return;} $('#budget-min').value=state.budget.min||''; $('#budget-max').value=state.budget.max??''; $('#budget-error').textContent=''; paintBudget(); $('#mobile-filters-dialog').open?$('#budget-dialog').showModal():$('#budget-dialog').show(); $('#budget-button').setAttribute('aria-expanded','true'); positionBudget(); };
$('#budget-low').oninput=()=>{const upper=$('#budget-max').value===''?budgetCeiling:Number($('#budget-max').value);$('#budget-min').value=Math.min(Number($('#budget-low').value),upper);paintBudget();};
$('#budget-high').oninput=()=>{const value=Math.max(Number($('#budget-high').value),Number($('#budget-min').value)||0);$('#budget-max').value=value===budgetCeiling?'':value;paintBudget();};
for(const id of ['budget-min','budget-max'])$('#'+id).addEventListener('input',paintBudget);
$('#budget-reset').onclick=()=>{$('#budget-min').value='';$('#budget-max').value='';$('#budget-error').textContent='';paintBudget();};
$('#budget-form').onsubmit=e=>{e.preventDefault();const min=Number($('#budget-min').value)||0,max=$('#budget-max').value===''?null:Number($('#budget-max').value);if(max!==null&&min>max){$('#budget-error').textContent='Minimum price must be no greater than maximum price.';return;}state.budget={min,max};$('#budget-dialog').close();render();};
$('#add').onclick=()=>openEditor(); $('#settings-button').onclick=()=>$('#logout').onclick();
$('#guests-select').onchange=()=>{
 const user=state.user;
 void optimistic.set({key:'guests:'+user,value:$('#guests-select').value==='auto'?'auto':Number($('#guests-select').value),read:()=>state.guests,
  write:value=>{if(state.user===user){state.guests=value;render();}},save:async value=>{await request('/settings',{method:'PUT',body:JSON.stringify({guests:value})});}
 });
};
setupMediaLoading();
let loginBusy=false;
document.querySelectorAll('[data-login-user]').forEach(button=>button.addEventListener('click',()=>{
  if(loginBusy)return;
  const user=button.dataset.loginUser;
  document.querySelectorAll('[data-login-user]').forEach(profile=>profile.setAttribute('aria-pressed',String(profile===button)));
  $('#login-user').value=user;$('#login-password').value='';$('#login-message').textContent='';
  $('#login-form').hidden=false;
  requestAnimationFrame(()=>{if(!$('#login-form').hidden&&$('#login-user').value===user)$('#login-password').focus({preventScroll:true});});
}));
$('#login-form').onsubmit=async event=>{
  event.preventDefault();if(loginBusy)return;
  loginBusy=true;const button=event.submitter;button.disabled=true;button.textContent='Signing in…';
  document.querySelectorAll('[data-login-user]').forEach(profile=>profile.disabled=true);
  $('#login-message').textContent='';
  try {
    const data=await request('/login',{method:'POST',body:JSON.stringify({user:$('#login-user').value,code:$('#login-password').value})});
    token=data.token;saveSession(token);localStorage.setItem('units-user',data.user);
    $('#login-password').value='';await load();
    if(state.connected){$('#login-form').hidden=true;document.querySelectorAll('[data-login-user]').forEach(profile=>profile.setAttribute('aria-pressed','false'));$('#add').focus();}
  }catch(error){$('#login-message').textContent=error.message;$('#login-password').select();}
  finally{loginBusy=false;button.disabled=false;button.textContent='Sign In';document.querySelectorAll('[data-login-user]').forEach(profile=>profile.disabled=false);}
};
$('#settings-form').onsubmit=async e=>{e.preventDefault();const button=e.submitter;button.disabled=true;try{const proposed=new URL($('#api-url').value);if(proposed.protocol!=='https:'&&!['localhost','127.0.0.1'].includes(proposed.hostname))throw new Error('Use HTTPS for your server.');api=proposed.origin;const data=await request('/login',{method:'POST',body:JSON.stringify({user:$('#signin-user').value,code:$('#password').value})});token=data.token;state.user=data.user;localStorage.setItem('units-user',data.user);saveSession(token);localStorage.setItem('units-api',api);$('#password').value='';$('#settings').close();await load();}catch(error){$('#settings-message').textContent=error.message;}finally{button.disabled=false;}};
$('#logout').onclick=async()=>{void request('/logout',{method:'POST'}).catch(()=>{});token='';clearTimeout(importPoll);importJobs=[];saveSession('');state.units=[];state.archived=false;state.guests='auto';state.connected=false;state.user='';setMenuOpen(false);$('#settings').close();await load();};
document.querySelectorAll('[data-switch-user]').forEach(button=>button.onclick=async()=>{
  if(button.dataset.switchUser===state.user)return;
  await $('#logout').onclick();
  document.querySelector(`[data-login-user="${button.dataset.switchUser}"]`).click();
});

async function acceptReview(candidate,save) {
 const existing=state.units.find(u=>u.url===candidate.unit.url),id=existing?.id||'pending-'+crypto.randomUUID();let failure;
 const value=existing||{...candidate.unit,id,createdAt:new Date().toISOString(),_pending:true};
 await optimistic.set({key:'unit:'+id,value,read:()=>existing||null,write:next=>writeUnit(id,next),
  save:async()=>{try{const result=await save();return {...value,id:result.id,_pending:false};}catch(error){failure=error;throw error;}}
 });
 if(failure)throw failure;
}
function restoreUnitDraft(id,unit) {
 openEditor(state.units.some(u=>u.id===id)?id:undefined);
 setEditorFields(true);
 const form=$('#unit-form');editorAttributes=unit.attributes||[];
 for(const [key,value] of Object.entries(unit)){const field=form.elements.namedItem(key);if(field)field.value=key==='images'?(value||[]).join('\n'):value??'';}
 syncCountOptions();
}
function writeUnit(id,value) {
 const index=state.units.findIndex(u=>u.id===id);
 if(value===null){if(index>=0)state.units.splice(index,1);if(viewing===id)void closeDetails();}
 else if(index<0)state.units.unshift(value);
 else {const current=state.units[index];state.units[index]={...value,updates:value.updates||current.updates,notesBy:current.notesBy,likedBy:current.likedBy};}
 if(viewing===id&&value?.id&&value.id!==id)viewing=value.id;
 render();
}
$('#unit-form').onsubmit=e=>{
 e.preventDefault();if($('#editor').classList.contains('link-first')){$('#import').click();return;}let unit;
 try{unit=Object.fromEntries(new FormData(e.target));unit.title=titleCase(unit.title);unit.attributes=editorAttributes;unit.images=unit.images.split(/\n/).map(s=>s.trim()).filter(Boolean);unit.imageUrl=unit.images[0]||'';if(unit.beds==='')throw new Error('Select the number of bedrooms.');for(const key of ['price','beds','baths','sqft','lat','lng'])unit[key]=unit[key]===''?null:Number(unit[key]);}
 catch(error){$('#form-error').textContent=error.message;return;}
 const importId=editingImport,existing=editing,id=existing||'pending-'+crypto.randomUUID(),previous=state.units.find(u=>u.id===id)||null;
 const value={...previous,...unit,id,createdAt:previous?.createdAt||new Date().toISOString(),_pending:!existing};
 $('#editor').close();
 void optimistic.set({key:'unit:'+id,value,read:()=>previous,write:next=>writeUnit(id,next),
  save:async()=>{try{const result=await request(existing?'/units/'+id:'/units',{method:existing?'PUT':'POST',body:JSON.stringify(unit)});if(importId)void dismissImport(importId);return existing?(await request('/workspace')).units.find(u=>u.id===id)||{...value,_pending:false}:result;}
   catch(error){error.recover=()=>restoreUnitDraft(existing,unit);throw error;}}
 });
};
$('#delete').onclick=()=>{
 if(!confirm('Delete this unit? This cannot be undone.'))return;
 const id=editing,previous=state.units.find(u=>u.id===id);$('#editor').close();
 if(viewing===id)void closeDetails();
 deleteSavedUnit(id,previous);
};
function deleteSavedUnit(id,previous){
 if(!previous)return;
 void optimistic.set({key:'unit:'+id,value:null,read:()=>previous,write:value=>writeUnit(id,value),save:async()=>{await request('/units/'+id,{method:'DELETE'});return null;}});
}
function importCard(job) {
 const processing=job.state==='processing',ready=job.state==='ready';
 const title=processing?'Importing listing…':ready?'Ready to review':'Import unsuccessful';
 let host='Listing';try{host=new URL(job.url).hostname.replace(/^www\./,'');}catch{}
 return `<article class="card import-card ${processing?'is-processing':''}" aria-label="${title}">
 <div class="import-skeleton-photo" aria-hidden="true">${uiIcon(processing?'building':ready?'check':'close')}</div>
 <div class="import-card-content"><h3>${title}</h3><p class="muted">${escape(job.result?.fields?.title||host)}</p>
 ${processing?'<div class="import-skeleton-line" aria-hidden="true"></div><div class="import-skeleton-line short" aria-hidden="true"></div><p class="muted">You can close this window. The import continues in the background.</p>':`<p class="muted">${escape(ready?'Review the imported details before saving.':job.error||'Please try again.')}</p>`}
 <div class="import-card-actions">${ready?`<button data-import-review="${escape(job.id)}">Review listing</button>`:!processing?`<button data-import-retry="${escape(job.id)}">Try again</button>`:''}<button data-import-dismiss="${escape(job.id)}" aria-label="Dismiss import">${processing?'Hide':'Dismiss'}</button></div></div></article>`;
}
async function refreshImports(){
 clearTimeout(importPoll);if(!state.connected)return;
 const session=token;
 try{const {jobs}=await request('/imports');if(session!==token)return;
  const local=importJobs.filter(job=>job.local);const next=[...local,...jobs];
  if(JSON.stringify(next)!==JSON.stringify(importJobs)){importJobs=next;render();}
 }catch(error){if(session===token)notice('Could not refresh imports. '+error.message);}
 if(session===token&&state.connected)importPoll=setTimeout(refreshImports,importJobs.some(job=>job.state==='processing')?4000:30000);
}
async function dismissImport(id){
 const job=importJobs.find(job=>job.id===id);if(!job)return;
 const session=token;importJobs=importJobs.filter(job=>job.id!==id);render();
 if(job.local)return;
 try{await request('/imports/'+id,{method:'DELETE'});}catch(error){if(session===token){importJobs.unshift(job);render();notice('Could not dismiss the import. '+error.message);}}
}
async function startImport(url,city){
 try{const parsed=new URL(url);if(!['http:','https:'].includes(parsed.protocol))throw new Error();}catch{$('#import-message').textContent='Enter a valid listing URL.';return;}
 const session=token,id='local-'+crypto.randomUUID();
 const job={id,url,city,state:'processing',local:true};importJobs.unshift(job);
 $('#editor').close();state.city=city;render();
 try{const result=await request('/imports',{method:'POST',body:JSON.stringify({url,city})});if(session!==token)return;
  importJobs=importJobs.filter(item=>item.id!==id);await refreshImports();
 }catch(error){if(session===token){job.state='failed';job.error=error.message;render();}}
}
document.addEventListener('click',event=>{
 const review=event.target.closest('[data-import-review]'),retry=event.target.closest('[data-import-retry]'),dismiss=event.target.closest('[data-import-dismiss]');
 if(review){const job=importJobs.find(job=>job.id===review.dataset.importReview);if(!job)return;
  restoreUnitDraft(null,{city:job.city,...job.result.fields});editingImport=job.id;
  $('#import-message').textContent=job.result.message;$('#import-evidence').textContent=(job.result.warnings||[]).join(' ');
 }
 if(dismiss)void dismissImport(dismiss.dataset.importDismiss);
 if(retry){const job=importJobs.find(job=>job.id===retry.dataset.importRetry);if(job)void dismissImport(job.id).then(()=>startImport(job.url,job.city));}
});
$('#editor').addEventListener('close',()=>{importVersion++;});
$('#import').onclick=async()=>{
  const version=++importVersion,form=$('#unit-form'),b=$('#import'),url=form.elements.url.value,text=$('#import-text').value.trim();
  if(!editing&&!text){void startImport(url,form.elements.city.value);return;}
  const initial=Object.fromEntries([...new FormData(form)]);
  const current=()=>version===importVersion&&$('#editor').open&&form.elements.url.value===url;
  const apply=data=>{
    if(data.fields.attributes?.length)editorAttributes=data.fields.attributes;
    for(const [key,value] of Object.entries(data.fields)) {
      const input=form.elements.namedItem(key);
      if(input&&value!=null&&value!==''&&input.value===initial[key]) {input.value=key==='images'?value.join('\n'):value;initial[key]=input.value;}
    }
    if(!data.fields.images?.length&&data.fields.imageUrl&&form.elements.images.value===initial.images){form.elements.images.value=data.fields.imageUrl;initial.images=data.fields.imageUrl;}
    syncCountOptions();
  };
  b.disabled=true;$('#import-message').textContent='Reading listing details…';$('#import-evidence').replaceChildren();
  let direct=null,directError='';
  try {
    try {direct=await request('/import',{method:'POST',body:JSON.stringify({url,text})});}catch(error){directError=error.message;}
    if(!current())return;
    if(direct)apply(direct);
    const incomplete=!direct||['title','price','beds','baths','sqft','city','neighborhood','available','images'].some(key=>direct.fields[key]==null);
    if(!text&&incomplete){
      $('#import-message').textContent='Researching the listing and checking photos…';
      try {
        const data=await request('/import/research',{method:'POST',body:JSON.stringify({url}),signal:AbortSignal.timeout(100000)});
        if(!current())return;
        // Preserve direct extraction when research cannot verify a field.
        apply(data);$('#import-message').textContent=data.message;
        const evidence=$('#import-evidence');
        if(data.warnings?.length){const p=document.createElement('p');p.textContent=data.warnings.join(' ');evidence.append(p);}
        if(data.evidence?.length){const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='Review source evidence';details.append(summary);
          for(const item of data.evidence){const p=document.createElement('p'),a=document.createElement('a');a.href=safeLink(item.url);a.target='_blank';a.rel='noopener noreferrer';a.textContent=item.field;p.append(a,document.createTextNode(': '+item.text));details.append(p);}evidence.append(details);}
      }catch(error){if(current())$('#import-message').textContent=(direct?'Imported the available page details. ':'')+error.message+' Paste the listing text below to fill remaining fields.';}
    }else $('#import-message').textContent=direct?.message||directError;
  }finally{if(version===importVersion)b.disabled=false;}
};
$('#geocode').onclick=async()=>{const b=$('#geocode');b.disabled=true;try{const f=$('#unit-form');if(!f.elements.address.value.trim())throw new Error('Enter a street address first.');const data=await appleGeocode(request,f.elements.address.value,f.elements.city.value);f.elements.lat.value=data.lat;f.elements.lng.value=data.lng;$('#form-error').textContent='Map location found. Verify the address and coordinates before saving.';}catch(e){$('#form-error').textContent=e.message;}finally{b.disabled=false;}};
new ResizeObserver(updateCityIndicator).observe($('.city-nav'));
window.addEventListener('resize',updateCityIndicator);
document.fonts.ready.then(()=>{updateCityIndicator();resetListingHighlights();});
await load();
const themeMedia = matchMedia('(prefers-color-scheme: dark)');
function applyTheme(preference) {
  resetListingHighlights();
  localStorage.setItem('units-theme', preference);
  document.documentElement.dataset.theme = preference === 'system' ? (themeMedia.matches ? 'dark' : 'light') : preference;
  if(window.mapkit){const scheme=document.documentElement.dataset.theme==='dark'?mapkit.ColorScheme.Dark:mapkit.ColorScheme.Light;if(map)map.colorScheme=scheme;for(const preview of miniMaps)preview.colorScheme=scheme;}
  document.querySelectorAll('[data-theme]').forEach(b=>{if(b.tagName==='BUTTON'){b.classList.toggle('active', b.dataset.theme===preference);b.setAttribute('aria-pressed',String(b.dataset.theme===preference));}});
}
let menuMotion=null,menuIsOpen=false;
function setMenuOpen(open){
 const menu=$('#menu');menuIsOpen=open;
 if(!open&&menu.hidden){$('#menu-button').setAttribute('aria-expanded','false');return;}
 $('#menu-button').setAttribute('aria-expanded',String(open));
 const current=menu.hidden?null:getComputedStyle(menu);
 const from=current?{transform:current.transform,opacity:current.opacity,filter:current.filter}:null;
 menuMotion?.cancel();
 if(matchMedia('(prefers-reduced-motion: reduce)').matches){menu.hidden=!open;return;}
 menu.hidden=false;
 const shown={transform:'scale(1)',opacity:1,filter:'blur(0px)'};
 const opening={transform:'translateY(-8px) scale(.94)',opacity:0,filter:'blur(8px)'};
 const closing={transform:'translateY(-8px) scale(.94)',opacity:0,filter:'blur(8px)'};
 const motion=menu.animate([from||opening,open?shown:closing],{duration:200,easing:'cubic-bezier(.2,.8,.25,1)',fill:'both'});
 menuMotion=motion;
 motion.finished.then(()=>{if(menuMotion!==motion)return;menu.hidden=!menuIsOpen;motion.cancel();menuMotion=null;}).catch(()=>{});
}
$('#menu-button').onclick=()=>{setMenuOpen(!menuIsOpen);if(menuIsOpen)void syncNotifications();};
document.querySelectorAll('button[data-theme]').forEach(b=>b.onclick=()=>applyTheme(b.dataset.theme));
document.addEventListener('click',e=>{if(!e.target.closest('.menu-wrap')&&menuIsOpen)setMenuOpen(false);});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&menuIsOpen)setMenuOpen(false);});
themeMedia.addEventListener('change',()=>applyTheme(localStorage.getItem('units-theme')||'system'));
applyTheme(localStorage.getItem('units-theme')||'system');

// Search stays available in the nav while filtering the current view live.
const searchPanel=$('#nav-search-panel'),searchButton=$('#search-button');
const searchNav=$('.top-nav'),searchCities=$('.city-nav'),searchActions=$('.nav-actions');
searchNav.append(searchPanel);
const searchClose=document.createElement('button');
searchClose.id='nav-search-close';searchClose.type='button';searchClose.setAttribute('aria-label','Close search');searchClose.innerHTML=uiIcon('close');searchPanel.append(searchClose);
let searchOpen=false,searchMotion=0;
function positionNavSearch(){
 const brand=searchNav.querySelector('.brand').getBoundingClientRect(),nav=searchNav.getBoundingClientRect();
 searchPanel.style.left=matchMedia('(max-width:600px)').matches?'12px':(brand.right-nav.left+24)+'px';
}
function setNavSearch(open){
 const version=++searchMotion;searchOpen=open;searchButton.setAttribute('aria-expanded',String(open));
 searchPanel.getAnimations().forEach(a=>a.cancel());
 for(const node of [searchCities,searchActions])node.getAnimations().forEach(a=>a.cancel());
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 searchPanel.hidden=false;positionNavSearch();
 searchPanel.inert=!open;searchCities.inert=open;searchActions.inert=open;
 searchNav.classList.toggle('nav-search-active',open);
 for(const node of [searchCities,searchActions])node.animate([{opacity:open?1:0},{opacity:open?0:1}],{duration:reduced?0:200,fill:'forwards',easing:'ease'});
 const motion=searchPanel.animate([{opacity:open?0:1,transform:open?'translateY(-4px)':'translateY(0)'},{opacity:open?1:0,transform:open?'translateY(0)':'translateY(-4px)'}],{duration:reduced?0:220,fill:'forwards',easing:'ease'});
 if(open){$('#search').focus({preventScroll:true});$('#search').select();}
 motion.finished.then(()=>{if(version===searchMotion&&!searchOpen)searchPanel.hidden=true;}).catch(()=>{});
}
function closeNavSearch(){if(searchOpen)setNavSearch(false);}
searchButton.onclick=()=>{setMenuOpen(false);setNavSearch(true);};
searchClose.onclick=()=>{closeNavSearch();searchButton.focus({preventScroll:true});};
document.addEventListener('click',event=>{if(searchOpen&&!event.target.closest('#nav-search-panel,#search-button'))closeNavSearch();});
$('#search').addEventListener('keydown',event=>{if(event.key==='Escape'||event.key==='Enter'){event.preventDefault();closeNavSearch();searchButton.focus({preventScroll:true});}});
$('#search').addEventListener('input',()=>{searchButton.classList.toggle('has-query',!!$('#search').value);searchButton.setAttribute('aria-label',$('#search').value?'Search units, filter active':'Search units');});
window.addEventListener('resize',positionNavSearch);

// Move the existing controls rather than duplicating their state or event handlers.
const mobileFiltersMedia=matchMedia('(max-width: 600px)');
const filterToolbar=$('#listing-toolbar'),filterFields=filterToolbar.querySelector('.filters'),sortFields=filterToolbar.querySelector('.results-bar');
const mobileFilters=$('#mobile-filters-dialog'),mobileControls=$('#mobile-filter-controls');
function arrangeFilters(){
 $('#budget-dialog').close();
 if(mobileFiltersMedia.matches){mobileControls.append(filterFields,sortFields);}
 else {mobileFilters.close();filterToolbar.insertBefore(filterFields,filterToolbar.querySelector('.views'));filterToolbar.insertBefore(sortFields,filterToolbar.querySelector('.views'));}
}
$('#mobile-filters-button').onclick=()=>{
 closeNavSearch();openSheet(mobileFilters);
};
mobileFilters.addEventListener('click',event=>{if(event.target===mobileFilters){const r=mobileFilters.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)void closeSheet(mobileFilters);}});
mobileFilters.addEventListener('close',()=>{$('#budget-dialog').close();});
mobileFiltersMedia.addEventListener('change',arrangeFilters);
arrangeFilters();

const responsiveNav=$('.top-nav');
let navLayoutFrame=0;
function layoutNav(){
 cancelAnimationFrame(navLayoutFrame);
 navLayoutFrame=requestAnimationFrame(()=>{
  if(!responsiveNav.clientWidth)return;
  const style=getComputedStyle(responsiveNav);
  const available=responsiveNav.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
  const needed=responsiveNav.querySelector('.brand').getBoundingClientRect().width+$('#cities').scrollWidth+responsiveNav.querySelector('.nav-actions').getBoundingClientRect().width+32;
  responsiveNav.classList.toggle('nav-wrap',innerWidth<=1100&&needed>available);
  document.documentElement.style.setProperty('--top-nav-height',responsiveNav.getBoundingClientRect().height+'px');
  scheduleFilterMask();updateCityIndicator();
 });
}
const navLayoutObserver=new ResizeObserver(layoutNav);
for(const element of [responsiveNav,$('#cities'),responsiveNav.querySelector('.nav-actions')])navLayoutObserver.observe(element);
window.addEventListener('resize',layoutNav);
document.fonts.ready.then(layoutNav);

document.fonts.ready.then(()=>updateFilterLabels());

document.querySelectorAll('[data-choose-note-color]').forEach(button=>button.onclick=()=>{
 const user=state.user;if(!user)return;
 void optimistic.set({key:'note-color:'+user,value:button.dataset.chooseNoteColor,read:()=>noteColor(user),
 write:value=>{state.noteColors={...state.noteColors,[user]:value};syncNoteColors();},
 save:async value=>{await request('/settings',{method:'PUT',body:JSON.stringify({noteColor:value})});}});
});

const openComparison=setupCompare({
 getUnits:id=>{const city=state.units.find(u=>u.id===id)?.city||state.city;return state.units.filter(u=>u.city===city&&(!u.archived||u.id===id));},
 getCity:()=>state.city,getGuests:()=>state.guests,availability:availabilityLabel,
 onView:openDetails,beforeOpen:()=>{setMenuOpen(false);closeNavSearch();}
});

$('#detail-compare').onclick=()=>openComparison(viewing);

for(const [id,label] of Object.entries({'compare-button':'Compare','review-button':'Auto Scan','search-button':'Search','menu-button':'Settings','archive-button':'Archived listings','add':'Add Unit'})){const button=$('#'+id);button.dataset.tooltip=label;button.removeAttribute('title');}

let filterMaskFrame=0;
function scheduleFilterMask(){if(!filterMaskFrame)filterMaskFrame=requestAnimationFrame(()=>{
 filterMaskFrame=0;
 const desktop=matchMedia('(min-width:601px)').matches,bottom=$('#listing-toolbar').getBoundingClientRect().bottom;
 for(const node of [$('#results'),$('#map'),$('#map-imports')]){
  if(desktop)node.style.setProperty('--filter-mask-y',(bottom-node.getBoundingClientRect().top)+'px');
  else node.style.removeProperty('--filter-mask-y');
 }
});}
window.addEventListener('scroll',scheduleFilterMask,{passive:true});
window.addEventListener('resize',scheduleFilterMask);scheduleFilterMask();
