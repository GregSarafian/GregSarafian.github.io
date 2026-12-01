function setupSegmentedMotion(){
 const groups=[...document.querySelectorAll('.views')];
 let frame=0;
 const initialized=new WeakSet();
 function sync(){
  frame=0;
  for(const group of groups){
   const active=group.querySelector(':scope > button.active');
   if(!active||!group.offsetWidth)continue;
   group.style.setProperty('--segment-x',active.offsetLeft+'px');
   group.style.setProperty('--segment-y',active.offsetTop+'px');
   group.style.setProperty('--segment-width',active.offsetWidth+'px');
   group.style.setProperty('--segment-height',active.offsetHeight+'px');
   if(!initialized.has(group)){
    initialized.add(group);
    requestAnimationFrame(()=>group.classList.add('segment-motion-ready'));
   }
  }
 }
 function schedule(){if(!frame)frame=requestAnimationFrame(sync);}
 const resize=new ResizeObserver(schedule);
 const mutations=new MutationObserver(schedule);
 for(const group of groups){
  group.classList.add('segment-motion');
  const indicator=document.createElement('span');
  indicator.className='segment-selection';indicator.setAttribute('aria-hidden','true');
  group.prepend(indicator);resize.observe(group);
  for(const button of group.querySelectorAll(':scope > button'))resize.observe(button);
  mutations.observe(group,{subtree:true,attributes:true,attributeFilter:['class','aria-pressed']});
 }
 document.fonts.ready.then(schedule);
 schedule();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setupSegmentedMotion,{once:true});
else setupSegmentedMotion();
