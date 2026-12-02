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
 if(locked&&!saved){saved={y:scrollY,style:document.body.getAttribute('style')};Object.assign(document.body.style,{position:'fixed',top:`-${saved.y}px`,width:'100%',overflow:'hidden'});}
 else if(!locked&&saved){const previous=saved;saved=null;if(previous.style===null)document.body.removeAttribute('style');else document.body.setAttribute('style',previous.style);window.scrollTo({top:previous.y,behavior:'instant'});}
}
new MutationObserver(lockDocument).observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']});
window.addEventListener('resize',lockDocument);
