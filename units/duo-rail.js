// OverServe: run before first paint so even the login transition and first
// programmatic sheet avoid painting a fixed layer beside Duo Safari's rail.
(() => {
 const root=document.documentElement,near=(a,b)=>Math.abs(a-b)<=1;
 function measure(){
  const none={rail:0,side:null,width:null,height:null},ua=navigator.userAgent;
  const safari=/\biPhone\b/.test(ua)&&/\bVersion\/\d+/.test(ua)&&/\bSafari\//.test(ua)&&!/\b(?:CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo|GSA|YaBrowser)\//i.test(ua);
  if(!safari||navigator.standalone===true||!matchMedia('(display-mode: browser)').matches||devicePixelRatio!==3||(window.visualViewport?.scale??1)!==1)return none;
  const panel=[Math.min(screen.width,screen.height),Math.max(screen.width,screen.height)];
  if(!((panel[0]===466&&panel[1]===678)||(panel[0]===669&&panel[1]===951)))return none;
  if(near(innerWidth,382)||near(innerWidth,466))return {rail:Math.max(0,466-innerWidth),side:'right',width:466,height:678};
  if(near(innerWidth,594)||near(innerWidth,678)){
   const type=screen.orientation?.type;
   if(type==='landscape-primary'||type==='landscape-secondary')return {rail:Math.max(0,678-innerWidth),side:type==='landscape-primary'?'left':'right',width:678,height:466};
  }
  return none;
 }
 function pin(){if(root.dataset.duoRail)root.style.setProperty('--duo-top',scrollY+'px');}
 let applied='';
 function update(){
  const value=measure();
  if(value.side&&Math.abs(scrollX)>.5)scrollTo({left:0,top:scrollY,behavior:'instant'});
  const key=value.side+':'+value.rail;
  if(applied===key)return;applied=key;
  root.style.setProperty('--duo-rail-left',(value.side==='left'?value.rail:0)+'px');
  root.style.setProperty('--duo-rail-right',(value.side==='right'?value.rail:0)+'px');
  root.style.setProperty('--duo-screen-width',value.width?value.width+'px':'100%');
  root.style.setProperty('--duo-screen-height',value.height?value.height+'px':'100lvh');
  if(value.side){root.dataset.duoRail=value.side;pin();}else delete root.dataset.duoRail;
 }
 for(const [target,events] of [[window,['resize','pageshow','scroll']],[window.visualViewport,['resize','scroll']],[screen.orientation,['change']]])for(const event of events)target?.addEventListener(event,update,{passive:true});
 addEventListener('click',pin,{capture:true,passive:true});
 // Covers deep-linked listings and any sheets opened without a tap.
 new MutationObserver(records=>{if(records.some(r=>r.target.open))pin();}).observe(root,{attributes:true,subtree:true,attributeFilter:['open']});
 window.UnitsDuoRail={measure,pin};update();
})();
