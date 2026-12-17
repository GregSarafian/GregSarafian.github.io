// OverServe's solid-background approach: Safari can extend the root color
// beneath its side toolbar without moving content into the controls' area.
function composite(background,overlay){
 if(!overlay||overlay==='transparent')return background;
 const slash=overlay.match(/\/\s*([\d.]+)(%)?\s*\)$/);
 const rgba=overlay.match(/^rgba\((.+),\s*([\d.]+)\)$/);
 if(!slash&&!rgba)return overlay;
 const alpha=slash?Number(slash[1])/(slash[2]?100:1):Number(rgba[2]);
 if(alpha===0)return background;
 const opaque=slash?overlay.replace(/\/[^/]+\)$/,')'):`rgb(${rgba[1]})`;
 if(alpha===1)return opaque;
 const percent=alpha*100;
 return `color-mix(in srgb, ${background} ${100-percent}%, ${opaque} ${percent}%)`;
}
function setup(){
 const root=document.documentElement;
 let meta=document.querySelector('meta[name="theme-color"]');
 if(!meta){meta=document.createElement('meta');meta.name='theme-color';document.head.append(meta);}
 function update(){
  let background=getComputedStyle(root).getPropertyValue('--canvas').trim()||'#fafafa';
  for(const dialog of document.querySelectorAll('dialog:modal')){
   const surface=dialog.id==='unit-detail'?dialog.querySelector('.detail-panel'):dialog;
   const color=getComputedStyle(surface).backgroundColor,rect=surface.getBoundingClientRect();
   // Full-screen sheets carry their own surface into Safari's toolbar area.
   // Smaller dialogs extend the backdrop shade instead of their card color.
   const fullScreen=rect.width>=innerWidth-1&&rect.height>=innerHeight-24;
   if(fullScreen&&!['transparent','rgba(0, 0, 0, 0)'].includes(color))background=composite(background,color);
   else {
    // The note backdrop animates from transparent, so use its resting shade.
    const shade=dialog.id==='note-reader'?'rgba(0, 0, 0, 0.4)':getComputedStyle(dialog,'::backdrop').backgroundColor;
    background=composite(background,shade);
   }
  }
  root.style.setProperty('--browser-background',background);
  meta.content=getComputedStyle(root).backgroundColor;
 }
 new MutationObserver(update).observe(document.body,{attributes:true,subtree:true,attributeFilter:['open']});
 new MutationObserver(update).observe(root,{attributes:true,attributeFilter:['data-theme']});
 addEventListener('resize',update,{passive:true});
 addEventListener('pageshow',update);
 update();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup,{once:true});else setup();
