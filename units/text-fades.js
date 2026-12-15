// Fade only overflowing text, preserving full content for assistive technology.
function setupTextFades() {
 const selector=':is(#results,#archive-cards) .listing-title h3, .card-note-text, #detail-nav-title, #detail-nav-meta, .filter-caption';
 const watched=new Set();
 let frame=0;
 function update(){
  frame=0;
  for(const node of watched)if(!node.isConnected){resize.unobserve(node);watched.delete(node);}
  for(const node of document.querySelectorAll(selector)){
   if(!watched.has(node)){watched.add(node);resize.observe(node);}
   const overflowing=node.clientWidth>0&&(node.scrollHeight>node.clientHeight+1||node.scrollWidth>node.clientWidth+1);
   node.classList.toggle('text-edge-fade',overflowing);
  }
 }
 function schedule(){if(!frame)frame=requestAnimationFrame(update);}
 const resize=new ResizeObserver(schedule);
 new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true,characterData:true});
 document.fonts.ready.then(schedule);
 schedule();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setupTextFades,{once:true});
else setupTextFades();
