function setup(){
 const strips=new WeakSet(),resize=new ResizeObserver(schedule);
 let frame=0;
 function schedule(){if(!frame)frame=requestAnimationFrame(update);}
 function update(){
  frame=0;
  document.querySelectorAll('.photo-thumbnails,:is(#results,#archive-cards) .update-feed').forEach(strip=>{
   if(!strips.has(strip)){strips.add(strip);strip.addEventListener('scroll',schedule,{passive:true});resize.observe(strip);}
   if(strip.dataset.updateScroll&&strip.clientWidth){strip.scrollLeft=strip.dataset.updateScroll==='end'?strip.scrollWidth:Number(strip.dataset.updateScroll);delete strip.dataset.updateScroll;}
   strip.style.setProperty('--strip-left',strip.scrollLeft>2?'transparent':'#000');
   strip.style.setProperty('--strip-right',strip.scrollLeft+strip.clientWidth<strip.scrollWidth-2?'transparent':'#000');
  });
  document.querySelectorAll('.detail-gallery .unit-photo,#photo-viewer .unit-photo').forEach(gallery=>{
   const img=gallery.querySelector(':scope > img:not(.swipe-neighbor)');
   if(img?.src)gallery.style.setProperty('--photo-backdrop','url('+JSON.stringify(img.src)+')');
  });
 }
 new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['src']});
 schedule();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup,{once:true});else setup();
