export function updateMenuPosition(point,width,height){
 const gap=Math.min(112,Math.max(60,(width-128)/2));
 return {x:Math.max(gap+62,Math.min(width-gap-62,point.x)),y:Math.max(172,Math.min(height-30,point.y)),gap};
}

export function setupUpdateMenu({onNote,onLike,onStatus}){
 const dialog=document.querySelector('#update-dialog'),choices=document.querySelector('#update-choices'),statuses=document.querySelector('#update-status-options');
 const buttons=['like','note','status'].map(name=>document.querySelector('#update-'+name));
 let unit,origin,position,closing;
 const reduced=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
 function stop(){dialog.getAnimations().forEach(a=>a.cancel());for(const button of buttons)button.getAnimations().forEach(a=>a.cancel());}
 function close(immediate=false){
  if(!dialog.open)return;
  if(closing&&!immediate)return;
  stop();
  if(immediate||reduced()){closing=null;dialog.close();return;}
  const visible=choices.hidden?[statuses]:buttons;
  const animations=visible.map(node=>node.animate([{opacity:1,scale:1},{opacity:0,scale:.85}],{duration:130,easing:'ease-in',fill:'forwards'}));
  closing=Promise.all(animations.map(a=>a.finished.catch(()=>{}))).then(()=>{dialog.close();animations.forEach(a=>a.cancel());closing=null;});
 }
 function place(){
  position=updateMenuPosition(origin,innerWidth,innerHeight);
  dialog.style.setProperty('--update-x',position.x+'px');dialog.style.setProperty('--update-y',position.y+'px');
  const offsets=[[-position.gap,-64],[0,-122],[position.gap,-64]];
  buttons.forEach((button,index)=>{button.style.left=(position.x+offsets[index][0])+'px';button.style.top=(position.y+offsets[index][1])+'px';});
  statuses.style.left=Math.max(12,Math.min(innerWidth-256,position.x-122))+'px';
  statuses.style.top=Math.max(12,Math.min(innerHeight-310,position.y-294))+'px';
 }
 function choose(callback){close(true);callback(unit);}
 buttons[1].onclick=()=>choose(onNote);
 buttons[0].onclick=()=>choose(onLike);
 buttons[2].onclick=()=>{choices.hidden=true;statuses.hidden=false;statuses.querySelector('button')?.focus({preventScroll:true});if(!reduced())statuses.animate([{opacity:0,transform:'translateY(10px) scale(.95)'},{opacity:1,transform:'translateY(0) scale(1)'}],{duration:170,easing:'ease-out'});};
 statuses.onclick=event=>{const button=event.target.closest('[data-update-status]');if(button)choose(unit=>onStatus(unit,button.dataset.updateStatus));};
 dialog.querySelector('.update-close').onclick=()=>close();
 dialog.addEventListener('click',event=>{if(event.target===dialog||event.target===choices)close();});
 dialog.addEventListener('cancel',event=>{event.preventDefault();close();});
 dialog.addEventListener('keydown',event=>{
  const group=(choices.hidden?[...statuses.querySelectorAll('button')]:buttons).filter(button=>!button.disabled);
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
  event.preventDefault();const index=group.indexOf(document.activeElement),next=event.key==='Home'?0:event.key==='End'?group.length-1:(index+(['ArrowRight','ArrowDown'].includes(event.key)?1:-1)+group.length)%group.length;
  group[next]?.focus({preventScroll:true});
 });
 window.addEventListener('resize',()=>{if(dialog.open)place();});
 return (selected,event,trigger)=>{
  unit=selected;stop();closing=null;choices.hidden=false;statuses.hidden=true;
  const rect=trigger.getBoundingClientRect();origin=event?.detail?{x:event.clientX,y:event.clientY}:{x:rect.left+rect.width/2,y:rect.top+rect.height/2};
  const like=buttons[0];like.disabled=!!selected.alreadyLiked;like.querySelector('.update-action-label').textContent=like.disabled?'Liked':'Add Like';
  place();dialog.showModal();
  if(!reduced())buttons.forEach((button,index)=>{
   const dx=origin.x-parseFloat(button.style.left),dy=origin.y-parseFloat(button.style.top);
   button.animate([{opacity:0,transform:`translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(.65)`},{opacity:1,transform:'translate(-50%,-50%) scale(1)'}],{duration:260,delay:index*25,easing:'cubic-bezier(.22,.85,.25,1)',fill:'backwards'});
  });
  buttons[1].focus({preventScroll:true});
 };
}
