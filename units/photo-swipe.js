export function setupPhotoSwipe({getImages,selectPhoto,swipedPhotos}) {
 let gesture=null;
 const timers=new WeakMap(),settling=new WeakMap();
 const showDots=gallery=>{clearTimeout(timers.get(gallery));gallery.classList.add('swipe-dots-visible');};
 const hideDotsLater=gallery=>{clearTimeout(timers.get(gallery));timers.set(gallery,setTimeout(()=>gallery.classList.remove('swipe-dots-visible'),2000));};
 function cleanup(g){
  g.img.style.transform='';g.before.remove();g.after.remove();
  g.gallery.classList.remove('photo-dragging');
 }
 function finish(g,cancelled=false){
  if(!g)return;
  if(!g.dragging){cleanup(g);return;}
  swipedPhotos.set(g.gallery,Date.now()+600);
  const advance=!cancelled&&(Math.abs(g.dx)>Math.min(80,g.width*.2)||(Math.abs(g.dx)>16&&Math.abs(g.dx)/(performance.now()-g.time)>.45));
  const step=advance?(g.dx<0?1:-1):0,target=-step*g.width;
  const nodes=[g.before,g.img,g.after],offsets=[-g.width,0,g.width];
  const animations=nodes.map((node,i)=>node.animate([
   {transform:`translate3d(${g.dx+offsets[i]}px,0,0)`},
   {transform:`translate3d(${target+offsets[i]}px,0,0)`}
  ],{duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:220,easing:'cubic-bezier(.22,.85,.25,1)',fill:'both'}));
  let done=false;
  const complete=()=>{
   if(done)return;done=true;
   if(step&&g.gallery.isConnected)selectPhoto(g.gallery,g.index+step);
   animations.forEach(a=>a.cancel());cleanup(g);settling.delete(g.gallery);hideDotsLater(g.gallery);
  };
  settling.set(g.gallery,complete);
  Promise.all(animations.map(a=>a.finished.catch(()=>{}))).then(complete);
 }
 document.addEventListener('pointerdown',event=>{
  if(!event.isPrimary){if(gesture){finish(gesture,true);gesture=null;}return;}
  if(event.pointerType==='mouse'||event.target.closest('button,a,.photo-map'))return;
  const gallery=event.target.closest('[data-gallery]');if(!gallery)return;
  settling.get(gallery)?.();
  const images=getImages(gallery),img=gallery.querySelector(':scope > img:not(.swipe-neighbor)');
  if(images.length<2||!img||img.hidden)return;
  const index=Number(gallery.dataset.photoIndex)||0,width=gallery.clientWidth,scale=gallery.getBoundingClientRect().width/width;
  const neighbor=(src,x)=>{
   const node=img.cloneNode(false);node.classList.add('swipe-neighbor');node.classList.remove('media-loading');node.removeAttribute('id');
   node.alt='';node.setAttribute('aria-hidden','true');node.loading='eager';node.src=src;
   node.style.transform=`translate3d(${x}px,0,0)`;gallery.append(node);return node;
  };
  gesture={gallery,img,index,width,scale,id:event.pointerId,x:event.clientX,y:event.clientY,dx:0,time:performance.now(),dragging:false,
   before:neighbor(images[(index-1+images.length)%images.length],-width),after:neighbor(images[(index+1)%images.length],width)};
 });
 document.addEventListener('pointermove',event=>{
  const g=gesture;if(!g||event.pointerId!==g.id)return;
  const dx=event.clientX-g.x,dy=event.clientY-g.y;
  if(!g.dragging){
   if(Math.max(Math.abs(dx),Math.abs(dy))<8)return;
   if(Math.abs(dy)>Math.abs(dx)){cleanup(g);gesture=null;return;}
   g.dragging=true;g.gallery.setPointerCapture(event.pointerId);g.gallery.classList.add('photo-dragging');
  }
  showDots(g.gallery);g.dx=Math.max(-g.width,Math.min(g.width,dx/g.scale));
  g.img.style.transform=`translate3d(${g.dx}px,0,0)`;
  g.before.style.transform=`translate3d(${g.dx-g.width}px,0,0)`;
  g.after.style.transform=`translate3d(${g.dx+g.width}px,0,0)`;
 });
 document.addEventListener('pointerup',event=>{if(gesture?.id===event.pointerId){const g=gesture;gesture=null;finish(g);}});
 document.addEventListener('pointercancel',event=>{if(gesture?.id===event.pointerId){const g=gesture;gesture=null;finish(g,true);}});
}
