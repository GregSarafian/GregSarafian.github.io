const mobile=()=>matchMedia('(max-width:600px)').matches;
const reduced=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
const closing=new WeakMap();
export function openSheet(dialog){
 dialog.getAnimations().forEach(a=>a.cancel());dialog.showModal();dialog.scrollTop=0;
 if(mobile()&&!reduced())dialog.animate([{transform:'translateY(100%)'},{transform:'translateY(0)'}],{duration:360,easing:'cubic-bezier(.22,.85,.25,1)'});
}
export function closeSheet(dialog){
 if(closing.has(dialog))return closing.get(dialog);
 if(!dialog.open)return Promise.resolve();
 const from=getComputedStyle(dialog).transform;
 dialog.getAnimations().forEach(a=>a.cancel());
 if(!mobile()||reduced()){dialog.close();return Promise.resolve();}
 const animation=dialog.animate([{transform:from},{transform:'translateY(100%)'}],{duration:300,easing:'cubic-bezier(.4,0,.8,.3)',fill:'forwards'});
 const done=animation.finished.catch(()=>{}).then(()=>{dialog.close();animation.cancel();closing.delete(dialog);});closing.set(dialog,done);return done;
}
for(const id of ['mobile-filters-dialog','review-dialog'])document.getElementById(id)?.addEventListener('cancel',event=>{event.preventDefault();void closeSheet(event.currentTarget);});
// Fixed positioning also locks the document in iOS while the keyboard is open.
let saved=null;
function lockDocument(){
 const locked=mobile()&&!!document.querySelector('dialog:modal');
 if(locked){
  const duo=!!document.documentElement?.dataset.duoRail;
  if(!saved)saved={y:scrollY,style:document.body.getAttribute('style'),duo:null};
  if(saved.duo!==duo){
   if(saved.style===null)document.body.removeAttribute('style');else document.body.setAttribute('style',saved.style);
   // Duo uses the existing html scroll lock only. Locking both roots clips
   // the extension; a fixed body can also leave a stale color in Safari's rail.
   if(!duo)Object.assign(document.body.style,{position:'fixed',top:`-${saved.y}px`,width:'100%',overflow:'hidden'});
   saved.duo=duo;window.UnitsDuoRail?.pin();
  }
 }
 else if(!locked&&saved){const previous=saved;saved=null;if(previous.style===null)document.body.removeAttribute('style');else document.body.setAttribute('style',previous.style);window.scrollTo({top:previous.y,behavior:'instant'});}
}
new MutationObserver(lockDocument).observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']});
window.addEventListener('resize',lockDocument);

if(document.documentElement)new MutationObserver(lockDocument).observe(document.documentElement,{attributes:true,attributeFilter:['data-duo-rail']});
