import {Reveal,createSkeletonBox,forgetShapes} from './vendor/skullet/index.mjs';
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const fragments=html=>{const template=document.createElement('template');template.innerHTML=html;return template.content;};
const pending=new WeakMap();
export function beginLoading(root,html,label='Loading content') {
  endLoading(root);
  const reveal=new Reveal(root,{reveal:'together',label});
  root.replaceChildren();
  reveal.load(fragments(html));
  pending.set(root,reveal);
}
export function endLoading(root) {
  const reveal=pending.get(root);
  if(!reveal)return;
  reveal.destroy();pending.delete(root);root.replaceChildren();root.removeAttribute('aria-busy');root.removeAttribute('skullet-reveal');
}
export function finishLoading(root,html) {
  const reveal=pending.get(root);
  if(!reveal){root.innerHTML=html;return;}
  // Keep the controller until the next refresh/close so image reveals can finish.
  reveal.show(fragments(html));
}
export function mapLoading(node) {
  node.classList.add('media-loading-host');
  const box=createSkeletonBox({width:'100%',height:'100%',radius:'inherit'});
  box.classList.add('media-skeleton');box.setAttribute('aria-hidden','true');
  node.append(box);return box;
}
const media=new WeakMap();
function prepareImage(img) {
  if(img.closest('[skullet-reveal]')||!img.getAttribute('src'))return;
  const src=img.getAttribute('src');
  if(media.get(img)?.src===src)return;
  media.get(img)?.finish();
  if(img.complete)return;
  const parent=img.parentElement;
  if(!parent)return;
  const box=createSkeletonBox({width:'100%',height:'100%',radius:'inherit'});
  box.classList.add('media-skeleton');box.setAttribute('aria-hidden','true');
  parent.classList.add('media-loading-host');parent.append(box);
  img.classList.add('media-loading');
  let timer;
  const finish=()=>{clearTimeout(timer);img.removeEventListener('load',loaded);img.removeEventListener('error',finish);box.remove();img.classList.remove('media-loading');};
  const loaded=async()=>{
    try{await img.decode();}catch{}
    if(media.get(img)?.src!==src)return;
    finish();
    if(img.isConnected&&!reduced())img.animate([{opacity:0},{opacity:1}],{duration:240,easing:'ease-out'});
  };
  media.set(img,{src,finish});
  img.addEventListener('load',loaded,{once:true});img.addEventListener('error',finish,{once:true});
  timer=setTimeout(finish,15000);
}
export function setupMediaLoading() {
  const selector='.unit-photo > img:not(.swipe-neighbor), .photo-thumbnails img, .detail-gallery-tiles img';
  const scan=node=>{if(!(node instanceof Element))return;if(node.matches(selector))prepareImage(node);node.querySelectorAll(selector).forEach(prepareImage);};
  scan(document.body);
  new MutationObserver(records=>{for(const record of records){if(record.type==='attributes')scan(record.target);else for(const node of record.addedNodes)scan(node);}}).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['src']});
}
let showingWorkspace=false,entry=0,animations=[];
export function showWorkspace(show) {
  const login=document.querySelector('#login-screen'),nav=document.querySelector('.top-nav'),workspace=document.querySelector('.workspace');
  if(show===showingWorkspace)return;
  showingWorkspace=show;const version=++entry;
  animations.forEach(animation=>animation.cancel());animations=[];
  document.body.classList.remove('workspace-entering');
  document.body.classList.toggle('signed-out',!show);
  login.inert=show;nav.inert=workspace.inert=!show;
  if(!show){login.hidden=false;forgetShapes();return;}
  if(reduced()){login.hidden=true;return;}
  document.body.classList.add('workspace-entering');login.hidden=false;
  animations.push(login.animate([{opacity:1,filter:'blur(0)'},{opacity:0,filter:'blur(8px)'}],{duration:360,easing:'ease',fill:'both'}));
  for(const node of [nav,workspace])animations.push(node.animate([
    {opacity:0,filter:'blur(6px)',transform:'scale(.98)'},
    {opacity:1,filter:'blur(0)',transform:'scale(1)'}
  ],{duration:500,easing:'cubic-bezier(.22,1,.36,1)',fill:'both'}));
  Promise.allSettled(animations.map(animation=>animation.finished)).then(()=>{
    if(version!==entry)return;
    login.hidden=true;document.body.classList.remove('workspace-entering');
    animations.forEach(animation=>animation.cancel());animations=[];
    window.dispatchEvent(new Event('resize'));
  });
}
export const listingSample=`<div class="cards">${Array.from({length:6},()=>`<article class="card"><div class="unit-photo skullet-block"></div><div class="listing-heading"><div class="listing-title"><h3>Rental listing details</h3><p class="address">Neighborhood and city</p></div><div class="listing-rent"><strong>$4,000 / mo</strong></div></div><div class="unit-details">Available date · Bedrooms · Bathrooms</div><div class="card-bottom"><button>Add Note</button></div></article>`).join('')}</div>`;
