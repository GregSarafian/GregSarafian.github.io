const uiIcon = name => `<svg class="ui-icon" width="20" height="20" aria-hidden="true" focusable="false"><use href="/units/icons/ui.svg?v=4#${name}"></use></svg>`;
const $ = s => document.querySelector(s);
const cities = ['San Diego', 'New York', 'San Francisco'];
const cityIcons = { 'San Diego': 'san-diego', 'New York': 'new-york', 'San Francisco': 'san-francisco' };
const cityIcon = city => `<img class="city-art" src="/units/icons/${cityIcons[city]}.svg?v=3" alt="" width="32" height="32">`;
const state = { units: [], guests: 1, city: '', view: 'cards', connected: false };
let api = localStorage.getItem('units-api') || window.UNITS_API;
let token = sessionStorage.getItem('units-token') || '';
let editing = null, map, markers;
const photoLookups = new Map();
const money = n => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n);
const escape = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeLink = s => { try { const u = new URL(s); return ['http:', 'https:'].includes(u.protocol) ? u.href : ''; } catch { return ''; } };
async function request(path, options = {}) {
  const res = await fetch(api + '/api' + path, { ...options, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...options.headers }, signal: AbortSignal.timeout(20000) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'The server could not complete this request.');
  return data;
}
function notice(text) { $('#notice').textContent = text; }
function settings() { $('#api-url').value = api; $('#settings-message').textContent = ''; $('#settings').showModal(); }
async function load() {
  try {
    if (!token) throw new Error('Connect your server to start saving units.');
    const data = await request('/workspace');
    state.units = data.units; state.guests = data.guests ?? ((data.roommates ?? 0) + 1); state.connected = true;
    $('#connection').textContent = 'Synced'; notice('');
  } catch (error) {
    state.connected = false; $('#connection').textContent = 'Not connected';
    notice(error.message === 'Failed to fetch' ? 'Server unavailable. Open settings to connect your rental workspace.' : error.message);
  }
  render();
  if (state.connected) void fillMissingPhotos();
}
async function fillMissingPhotos() {
  const snapshot = state.units;
  for (const unit of snapshot) {
    if (state.units !== snapshot || !state.connected) return;
    if (unit.imageUrl || !unit.url) continue;
    if (!photoLookups.has(unit.url)) {
      photoLookups.set(unit.url, request('/import', {method:'POST',body:JSON.stringify({url:unit.url})}).then(data=>data.fields.imageUrl || '').catch(()=>''));
    }
    const imageUrl = await photoLookups.get(unit.url);
    if (state.units !== snapshot || !state.connected) return;
    if (imageUrl) { unit.imageUrl = imageUrl; render(); }
  }
}
function filtered() {
  const query = $('#search').value.toLowerCase(), bed = $('#beds').value, max = Number($('#max-price').value);
  const items = state.units.filter(u => (!state.city || u.city === state.city) && (!$('#neighborhood').value || u.neighborhood === $('#neighborhood').value) && (bed === '' || (bed === '4' ? u.beds >= 4 : u.beds === Number(bed))) && (!max || u.price <= max) && (!$('#status').value || u.status === $('#status').value) && [u.title,u.address,u.neighborhood,u.city,u.notes].join(' ').toLowerCase().includes(query));
  return items.sort((a,b) => ({ 'price-asc': a.price-b.price, 'price-desc': b.price-a.price, beds: b.beds-a.beds, size: (b.sqft||0)-(a.sqft||0), recent: b.createdAt.localeCompare(a.createdAt) }[$('#sort').value]));
}
function render() {
  $('#cities').innerHTML = cities.map(city => `<button class="nav ${state.city === city ? 'active' : ''}" data-city="${city}"><span class="city-label">${cityIcon(city)}${city}</span><span class="city-count">${state.units.filter(u=>u.city===city).length}</span></button>`).join('');
  $('[data-city=""]').classList.toggle('active', !state.city); $('#all-count').textContent = state.units.length;
  const neighborhood = $('#neighborhood').value;
  $('#neighborhood').innerHTML = '<option value="">All neighborhoods</option>' + [...new Set(state.units.filter(u => !state.city || u.city === state.city).map(u => u.neighborhood))].sort().map(n => `<option>${escape(n)}</option>`).join('');
  $('#neighborhood').value = [...$('#neighborhood').options].some(o=>o.value===neighborhood) ? neighborhood : '';
  const units = filtered();
  $('#guests-select').value = String(state.guests);
  $('#guests-select').disabled = !state.connected;
  $('#results').className = state.view === 'list' ? 'list' : '';
  $('#results').hidden = state.view === 'map'; $('#map').hidden = state.view !== 'map'; $('#map-note').hidden = state.view !== 'map';
  document.querySelectorAll('[data-view]').forEach(b=>{b.classList.toggle('active',b.dataset.view===state.view);b.setAttribute('aria-pressed',String(b.dataset.view===state.view));});
  if (!units.length) {
    $('#results').innerHTML = `<div class="empty"><div class="empty-icon">${uiIcon('building')}</div><h2>${state.units.length ? 'No units match these filters' : 'No units saved'}</h2><p>${state.units.length ? 'Try a different city, neighborhood, or budget.' : 'Add a listing link or enter unit details manually.'}</p><button class="primary" id="empty-add">${state.units.length ? 'Clear filters' : uiIcon('plus') + 'Add unit'}</button></div>`;
    $('#empty-add').onclick = () => { if (!state.units.length) return openEditor(); state.city=''; for (const id of ['neighborhood','beds','max-price','status','search']) $('#'+id).value=''; render(); };
  } else {
    $('#results').innerHTML = `<div class="cards">${units.map(card).join('')}</div>`;
  }
  if (state.view === 'map') renderMap(units);
}
function photo(u) {
  const src = safeLink(u.imageUrl);
  return `<div class="unit-photo">${src ? `<img src="${escape(src)}" alt="${escape(u.title)}" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : ''}<span class="photo-placeholder" ${src ? 'hidden' : ''}>${uiIcon('building')}<span>Photo unavailable</span></span></div>`;
}
document.addEventListener('error', event => {
  if (event.target.matches?.('.unit-photo img')) { event.target.hidden = true; event.target.nextElementSibling.hidden = false; }
}, true);
function card(u) {
  const link = safeLink(u.url);
  return `<article class="card">${photo(u)}<div class="card-top"><span class="badge">${escape(u.status)}</span><button class="edit" data-edit="${u.id}" aria-label="Edit ${escape(u.title)}">${uiIcon('more')}</button></div><div class="listing-heading"><div class="listing-title"><h3>${escape(u.title)}</h3><p class="address">${escape(u.address || u.neighborhood)}</p></div><div class="listing-rent"><strong aria-label="${escape(money(u.price))} per month">${money(u.price)}<span class="rent-period"> / mo</span></strong><span class="rent-share">${uiIcon('people')}<span>${money(u.price/state.guests)} each</span></span></div></div><div class="unit-details" aria-label="Unit attributes"><span class="unit-attribute">${uiIcon('bed')}<span>${u.beds === 0 ? 'Studio' : `${u.beds} ${u.beds === 1 ? 'bedroom' : 'bedrooms'}`}</span></span>${u.baths!=null?`<span class="unit-attribute">${uiIcon('bath')}<span>${u.baths} ${u.baths === 1 ? 'bathroom' : 'bathrooms'}</span></span>`:''}${u.sqft?`<span class="unit-attribute">${uiIcon('area')}<span>${u.sqft.toLocaleString()} sq ft</span></span>`:''}</div><div class="card-bottom">${link?`<a href="${escape(link)}" target="_blank" rel="noopener noreferrer">View listing</a>`:'<span>Added manually</span>'}<span>${u.available?escape(u.available):'Availability TBD'}</span></div></article>`;
}
function renderMap(units) {
  if (!window.L) { $('#map-note').textContent = 'Map could not load. Check your connection and reload.'; return; }
  if (!map) { map = L.map('map', {zoomControl:false}).setView([37.5,-98.5],4); L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19, attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map); L.control.zoom({zoomInText:uiIcon('plus'),zoomOutText:uiIcon('minus')}).addTo(map); markers = L.featureGroup().addTo(map); }
  markers.clearLayers();
  const located = units.filter(u=>u.lat!==null&&u.lng!==null);
  for (const u of located) {
    const popup = document.createElement('div'), title = document.createElement('strong'), detail = document.createElement('p'), edit = document.createElement('button');
    title.textContent=u.title; detail.textContent=`${money(u.price)} / month · ${money(u.price/state.guests)} each`; edit.textContent='View / edit unit'; edit.onclick=()=>openEditor(u.id); const preview=document.createElement('div'); preview.innerHTML=photo(u); popup.append(preview,title,detail,edit);
    L.marker([u.lat,u.lng],{icon:L.divIcon({className:'map-price',html:money(u.price),iconSize:null})}).bindPopup(popup).addTo(markers);
  }
  requestAnimationFrame(()=>{map.invalidateSize(); if(located.length) map.fitBounds(markers.getBounds(),{padding:[50,50],maxZoom:14}); else map.setView(({ 'San Diego':[32.82,-117.2], 'New York':[40.73,-73.98], 'San Francisco':[37.77,-122.43] })[state.city]||[37.5,-98.5],state.city?11:4);});
  $('#map-note').textContent = `${located.length} of ${units.length} units mapped. ${units.length-located.length ? 'Edit units and use “Find address on map” to add missing locations.' : 'Map labels show total monthly rent.'}`;
}
function openEditor(id) {
  if (!state.connected) { settings(); return; }
  editing = id || null; const form = $('#unit-form'); form.reset();
  if(id) { const unit=state.units.find(u=>u.id===id); for(const [key,value] of Object.entries(unit)) if(form.elements.namedItem(key)) form.elements.namedItem(key).value=value??''; }
  else if(state.city) form.elements.city.value=state.city;
  $('#editor-title').textContent=id?'Edit unit':'Add a unit'; $('#delete').hidden=!id; $('#form-error').textContent=''; $('#import-message').textContent='Paste a listing to import details, or enter everything below.'; $('#editor').showModal();
}
document.addEventListener('click', e=>{ const city=e.target.closest('[data-city]'), edit=e.target.closest('[data-edit]'), view=e.target.closest('[data-view]'); if(city){state.city=city.dataset.city;$('#neighborhood').value='';render();} if(edit)openEditor(edit.dataset.edit); if(view){state.view=view.dataset.view;render();} if(e.target.closest('.close')) e.target.closest('dialog').close(); });
for(const id of ['neighborhood','beds','max-price','status','search','sort']) $('#'+id).addEventListener('input',render);
$('#add').onclick=()=>openEditor(); $('#settings-button').onclick=settings;
$('#guests-select').onchange=async()=>{
  const select=$('#guests-select'), next=Number(select.value);
  select.disabled=true;
  try { await request('/settings',{method:'PUT',body:JSON.stringify({guests:next})}); state.guests=next; notice(''); }
  catch(error) { notice(error.message); }
  render();
};
$('#settings-form').onsubmit=async e=>{e.preventDefault();const button=e.submitter;button.disabled=true;try{const proposed=new URL($('#api-url').value);if(proposed.protocol!=='https:'&&!['localhost','127.0.0.1'].includes(proposed.hostname))throw new Error('Use HTTPS for your server.');api=proposed.origin;const data=await request('/login',{method:'POST',body:JSON.stringify({password:$('#password').value})});token=data.token;sessionStorage.setItem('units-token',token);localStorage.setItem('units-api',api);$('#password').value='';$('#settings').close();await load();}catch(error){$('#settings-message').textContent=error.message;}finally{button.disabled=false;}};
$('#logout').onclick=async()=>{try{await request('/logout',{method:'POST'});}catch{}token='';sessionStorage.removeItem('units-token');state.units=[];state.guests=1;state.connected=false;$('#settings').close();await load();};
$('#unit-form').onsubmit=async e=>{e.preventDefault();const button=e.submitter;button.disabled=true;try{const unit=Object.fromEntries(new FormData(e.target));for(const key of ['price','beds','baths','sqft','lat','lng'])unit[key]=unit[key]===''?null:Number(unit[key]);await request(editing?'/units/'+editing:'/units',{method:editing?'PUT':'POST',body:JSON.stringify(unit)});$('#editor').close();await load();}catch(error){$('#form-error').textContent=error.message;}finally{button.disabled=false;}};
$('#delete').onclick=async()=>{if(!confirm('Delete this unit? This cannot be undone.'))return;try{await request('/units/'+editing,{method:'DELETE'});$('#editor').close();await load();}catch(e){$('#form-error').textContent=e.message;}};
$('#import').onclick=async()=>{const b=$('#import');b.disabled=true;$('#import-message').textContent='Reading listing details…';try{const data=await request('/import',{method:'POST',body:JSON.stringify({url:$('#unit-form').elements.url.value,text:$('#import-text').value.trim()})});for(const [k,v]of Object.entries(data.fields))if(v!==null&&v!==''&&$('#unit-form').elements.namedItem(k))$('#unit-form').elements.namedItem(k).value=v;$('#import-message').textContent=data.message;}catch(e){$('#import-message').textContent=e.message+' You can paste the listing text below and retry Auto-fill, or enter details manually.';}finally{b.disabled=false;}};
$('#geocode').onclick=async()=>{const b=$('#geocode');b.disabled=true;try{const f=$('#unit-form');if(!f.elements.address.value.trim())throw new Error('Enter a street address first.');const data=await request('/geocode',{method:'POST',body:JSON.stringify({address:f.elements.address.value,city:f.elements.city.value})});f.elements.lat.value=data.lat;f.elements.lng.value=data.lng;$('#form-error').textContent='Map location found. Verify the address and coordinates before saving.';}catch(e){$('#form-error').textContent=e.message;}finally{b.disabled=false;}};
await load();
const themeMedia = matchMedia('(prefers-color-scheme: dark)');
function applyTheme(preference) {
  localStorage.setItem('units-theme', preference);
  document.documentElement.dataset.theme = preference === 'system' ? (themeMedia.matches ? 'dark' : 'light') : preference;
  document.querySelectorAll('[data-theme]').forEach(b=>{if(b.tagName==='BUTTON'){b.classList.toggle('active', b.dataset.theme===preference);b.setAttribute('aria-pressed',String(b.dataset.theme===preference));}});
}
$('#menu-button').onclick=()=>{const menu=$('#menu');menu.hidden=!menu.hidden;$('#menu-button').setAttribute('aria-expanded',String(!menu.hidden));};
document.querySelectorAll('button[data-theme]').forEach(b=>b.onclick=()=>applyTheme(b.dataset.theme));
document.addEventListener('click',e=>{if(!e.target.closest('.menu-wrap')){$('#menu').hidden=true;$('#menu-button').setAttribute('aria-expanded','false');}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){$('#menu').hidden=true;$('#menu-button').setAttribute('aria-expanded','false');}});
themeMedia.addEventListener('change',()=>applyTheme(localStorage.getItem('units-theme')||'system'));
applyTheme(localStorage.getItem('units-theme')||'system');
