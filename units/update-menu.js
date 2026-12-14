export function updateMenuPosition(rect,width,height,menuHeight=164){
 const menuWidth=Math.min(224,width-24),below=rect.bottom+8;
 return {x:Math.max(12,Math.min(width-menuWidth-12,rect.right-menuWidth)),y:Math.max(12,Math.min(height-menuHeight-12,below+menuHeight<=height-12?below:rect.top-menuHeight-8))};
}
export function setupUpdateMenu({onNote,onLike,onStatus}){
 const dialog=document.querySelector('#update-dialog'),panel=document.querySelector('#update-menu-panel'),choices=document.querySelector('#update-choices'),statuses=document.querySelector('#update-status-options');
 const buttons=['note','status','like'].map(name=>document.querySelector('#update-'+name));
 let unit,trigger,closing=null,generation=0;
 const reduced=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
 function stop(){panel.getAnimations().forEach(a=>a.cancel());}
 function place(){const pos=updateMenuPosition(trigger.getBoundingClientRect(),innerWidth,innerHeight,choices.hidden?304:164);panel.style.left=pos.x+'px';panel.style.top=pos.y+'px';}
 function close(immediate=false){
  if(!dialog.open)return;
  if(closing&&!immediate)return;
  const version=++generation;stop();
  if(immediate||reduced()){closing=null;dialog.close();return;}
  const animation=panel.animate([{opacity:1,transform:'translateY(0) scale(1)',filter:'blur(0px)'},{opacity:0,transform:'translateY(-4px) scale(.96)',filter:'blur(2px)'}],{duration:140,easing:'ease-in',fill:'forwards'});
  closing=animation.finished.catch(()=>{}).then(()=>{if(version===generation){dialog.close();closing=null;trigger?.focus({preventScroll:true});}animation.cancel();});
 }
 function choose(callback){close(true);callback(unit);}
 buttons[0].onclick=()=>choose(onNote);
 buttons[2].onclick=()=>choose(onLike);
 buttons[1].onclick=()=>{choices.hidden=true;statuses.hidden=false;place();statuses.querySelector('[data-update-status]')?.focus({preventScroll:true});};
 document.querySelector('#update-back').onclick=()=>{choices.hidden=false;statuses.hidden=true;place();buttons[1].focus({preventScroll:true});};
 statuses.addEventListener('click',event=>{const button=event.target.closest('[data-update-status]');if(button)choose(unit=>onStatus(unit,button.dataset.updateStatus));});
 dialog.addEventListener('click',event=>{if(event.target===dialog)close();});
 dialog.addEventListener('cancel',event=>{event.preventDefault();close();});
 dialog.addEventListener('keydown',event=>{
  const group=(choices.hidden?[...statuses.querySelectorAll('button')]:buttons).filter(button=>!button.disabled);
  if(!['ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
  event.preventDefault();const index=group.indexOf(document.activeElement),next=event.key==='Home'?0:event.key==='End'?group.length-1:(index+(event.key==='ArrowDown'?1:-1)+group.length)%group.length;group[next]?.focus({preventScroll:true});
 });
 window.addEventListener('resize',()=>{if(dialog.open)place();});
 return(selected,_event,source)=>{
  unit=selected;trigger=source;++generation;stop();closing=null;choices.hidden=false;statuses.hidden=true;
  buttons[2].disabled=!!selected.alreadyLiked;buttons[2].querySelector('.update-action-label').textContent=selected.alreadyLiked?'Liked':'Add Like';
  for(const button of statuses.querySelectorAll('[data-update-status]'))button.setAttribute('aria-pressed',String(button.dataset.updateStatus===(selected.status||'')));
  place();dialog.showModal();
  if(!reduced())panel.animate([{opacity:0,transform:'translateY(-4px) scale(.96)',filter:'blur(2px)'},{opacity:1,transform:'translateY(0) scale(1)',filter:'blur(0px)'}],{duration:180,easing:'cubic-bezier(.2,.8,.25,1)'});
  buttons[0].focus({preventScroll:true});
 };
}
