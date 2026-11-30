function notificationPath(value){return typeof value==='string'&&/^\/units\/#(?:review(?:-Austin)?|unit=[\w-]+)$/.test(value)?value:'/units/#review';}
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('push',event=>{
 let message;try{message=event.data?.json();}catch{}
 event.waitUntil(self.registration.showNotification(message?.title||'Auto Scan',{
  body:message?.body||'New listings are ready to review.',
  icon:'/units/icons/apple-touch-icon.png?v=2',tag:message?.tag||'units-scan',
  data:{url:notificationPath(message?.url)}
 }));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil((async()=>{
  const url=new URL(notificationPath(event.notification.data?.url),self.location.origin).href;
  const tabs=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  const tab=tabs.find(client=>new URL(client.url).origin===self.location.origin&&new URL(client.url).pathname.startsWith('/units/'));
  if(tab){await tab.navigate(url);await tab.focus();}else await self.clients.openWindow(url);
 })());
});
