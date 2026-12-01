import {highlight} from './vendor/highlighters/index.js';
const marks=new Map();
let frame;
export function syncListingHighlights() {
 cancelAnimationFrame(frame);
 frame=requestAnimationFrame(()=>{
  for(const [element,handle] of marks)if(!element.isConnected||!element.getClientRects().length){handle.remove();marks.delete(element);}
  for(const element of document.querySelectorAll('[data-listing-highlight]')) {
   if(marks.has(element)||element.closest('.detail-opening')||!element.getClientRects().length)continue;
   const dark=document.documentElement.dataset.theme==='dark';
   marks.set(element,highlight(element,{
    color:element.dataset.listingHighlight==='orange'?'#ffb568':dark?'#65dc82':{palette:'mild',swatch:'green'},
    opacity:dark?0.6:0.8,blendMode:dark?'screen':'multiply',renderer:'svg',tip:{overshoot:6,overshootJitter:0},seed:42,animation:{draw:false},
   },element));
  }
 });
}
export function resetListingHighlights() {
 for(const handle of marks.values())handle.remove();marks.clear();syncListingHighlights();
}
