function setup(){
 let meta=document.querySelector('meta[name="theme-color"]');
 if(!meta){meta=document.createElement('meta');meta.name='theme-color';document.head.append(meta);}
 function update(){
  const dialog=[...document.querySelectorAll('dialog[open]')].at(-1);
  const surface=dialog?.id==='unit-detail'?dialog.querySelector('.detail-panel'):dialog;
  const background=surface?getComputedStyle(surface).backgroundColor:'';
  meta.content=background&&!['transparent','rgba(0, 0, 0, 0)'].includes(background)
   ?background:getComputedStyle(document.documentElement).getPropertyValue('--canvas').trim()||'#fafafa';
 }
 new MutationObserver(update).observe(document.body,{attributes:true,subtree:true,attributeFilter:['open']});
 new MutationObserver(update).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
 update();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup,{once:true});else setup();
