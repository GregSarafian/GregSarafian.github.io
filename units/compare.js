import {comparisonRows} from './comparison-data.js?v=2';
import {titleCase} from './listing-title.js';
import {openSheet,closeSheet} from './mobile-overlays.js?v=2';

const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=name=>`<svg class="ui-icon" width="20" height="20" aria-hidden="true"><use href="/units/icons/ui.svg?v=12#${escape(name)}"></use></svg>`;
const safeURL=value=>{try{const url=new URL(value);return ['https:','http:'].includes(url.protocol)?url.href:'';}catch{return '';}};

export function setupCompare({getUnits,getCity,getGuests,availability,onView,beforeOpen}) {
 const dialog=document.querySelector('#compare-dialog');
 const selectors=[...dialog.querySelectorAll('select')];
 const previews=[...dialog.querySelectorAll('.compare-preview')];
 const body=dialog.querySelector('#compare-rows');
 const message=dialog.querySelector('#compare-message');
 let units=[];
 const close=()=>closeSheet(dialog);
 function draw(){
  const selected=selectors.map(s=>units.find(u=>u.id===s.value));
  selectors.forEach((select,index)=>{
   for(const option of select.options)option.disabled=!!option.value&&option.value===selectors[1-index].value;
   const unit=selected[index],preview=previews[index];
   if(!unit){preview.innerHTML=`<div class="compare-photo-placeholder">${icon('building')}</div><p class="muted">Choose a listing above</p>`;return;}
   const image=(unit.images?.length?unit.images:[unit.imageUrl]).map(safeURL).find(Boolean);
   preview.innerHTML=`<div class="compare-photo-placeholder">${image?`<img src="${escape(image)}" alt="${escape(titleCase(unit.title))}" loading="lazy" referrerpolicy="no-referrer">`:icon('building')}</div><h3>${escape(titleCase(unit.title))}</h3><button type="button" data-compare-view="${escape(unit.id)}">View listing ${icon('arrow-up-right')}</button>`;
   preview.querySelector('img')?.addEventListener('error',event=>{event.target.parentElement.innerHTML=icon('building');},{once:true});
  });
  const ready=selected.every(Boolean);
  dialog.querySelector('.compare-table').hidden=!ready;
  message.textContent=units.length<2?`Add at least two listings in ${getCity()} to compare.`:ready?'':`Choose ${selected.filter(Boolean).length?'one more listing':'two listings'} in ${getCity()}.`;
  body.hidden=!ready;
  body.innerHTML=ready?comparisonRows(...selected,{guests:getGuests(),availability}).map(row=>`<div class="compare-row" role="row"><div class="compare-label" role="rowheader">${icon(row.icon)}<span>${escape(row.label)}</span></div>${row.values.map(value=>`<div class="compare-value${value==='Not specified'?' is-unspecified':''}" role="cell">${escape(value)}</div>`).join('')}</div>`).join(''):'';
  const headers=dialog.querySelectorAll('.compare-column-heading');
  headers.forEach((heading,index)=>heading.textContent=selected[index]?titleCase(selected[index].title):`Listing ${index+1}`);
 }
 function open(initialId){
  beforeOpen();
  units=getUnits(initialId).filter(u=>!u._pending).sort((a,b)=>titleCase(a.title).localeCompare(titleCase(b.title)));
  selectors.forEach((select,index)=>{
   const previous=index===0&&initialId?initialId:select.value;
   select.innerHTML='<option value="">Choose a listing</option>'+units.map(u=>`<option value="${escape(u.id)}">${escape(titleCase(u.title))}${u.neighborhood?' · '+escape(u.neighborhood):''}</option>`).join('');
   select.value=units.some(u=>u.id===previous)&&!(index===1&&previous===initialId)?previous:'';
   select.disabled=units.length<2;
  });
  draw();openSheet(dialog);
 };
 document.querySelector('#compare-button').onclick=()=>open();
 selectors.forEach(select=>select.addEventListener('change',draw));
 dialog.querySelector('[data-compare-close]').onclick=close;
 dialog.addEventListener('cancel',event=>{event.preventDefault();void close();});
 dialog.addEventListener('click',event=>{
  const view=event.target.closest('[data-compare-view]');
  if(view)void close().then(()=>onView(view.dataset.compareView));
  if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)void close();}
 });
 return open;
}
