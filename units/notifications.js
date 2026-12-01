export function setupNotifications(request,isSignedIn){
 const toggle=document.querySelector('#notifications-toggle'),message=document.querySelector('#notifications-message');
 const supported='Notification'in window&&'serviceWorker'in navigator&&'PushManager'in window&&window.isSecureContext;
 let busy=false;
 const paint=enabled=>toggle.setAttribute('aria-checked',String(enabled));
 if(!supported){toggle.disabled=true;message.textContent=/iPad|iPhone|iPod/.test(navigator.userAgent)?'Add Units to your Home Screen to enable notifications.':'This browser does not support push notifications.';}
 async function sync(){
  if(!supported||busy||!isSignedIn())return;
  try{
   const registration=await navigator.serviceWorker.register('/units/sw.js',{scope:'/units/'});
   const subscription=await registration?.pushManager.getSubscription();
   const enabled=subscription&&Notification.permission==='granted'&&(await request('/notifications/status',{method:'POST',body:JSON.stringify({endpoint:subscription.endpoint})})).enabled;
   paint(!!enabled);
   message.textContent=Notification.permission==='denied'?'Notifications are blocked. Allow them in browser site settings.':'Listings, notes & likes · This browser';
  }catch{paint(false);message.textContent='Could not check notifications. Try again.';}
 }
 toggle.onclick=async()=>{
  if(busy||!supported||!isSignedIn())return;
  const enable=toggle.getAttribute('aria-checked')!=='true';
  // Request permission directly inside the click gesture (required by Safari).
  const permission=enable?Notification.requestPermission():Promise.resolve(Notification.permission);
  busy=true;paint(enable);message.textContent=enable?'Enabling notifications…':'Turning notifications off…';
  let created=null;
  try{
   if(enable&&(await permission)!=='granted')throw new Error('Allow notifications in browser site settings to enable them.');
   const registration=await navigator.serviceWorker.register('/units/sw.js',{scope:'/units/'});
   await navigator.serviceWorker.ready;
   let subscription=await registration.pushManager.getSubscription();
   if(enable){
    const {publicKey}=await request('/notifications/key');if(!publicKey)throw new Error('Notifications are not configured yet.');
    const key=Uint8Array.from(atob(publicKey.replace(/-/g,'+').replace(/_/g,'/')),char=>char.charCodeAt(0));
    if(!subscription){subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});created=subscription;}
    await request('/notifications',{method:'PUT',body:JSON.stringify(subscription.toJSON())});
   }else if(subscription){
    await request('/notifications',{method:'DELETE',body:JSON.stringify({endpoint:subscription.endpoint})});
    await subscription.unsubscribe();
   }
   paint(enable);message.textContent=enable?'Listings, notes & likes · This browser':'Notifications off';
  }catch(error){paint(!enable);if(created)await created.unsubscribe().catch(()=>{});message.textContent=error.message;}
  finally{busy=false;toggle.disabled=false;}
 };
 return sync;
}
