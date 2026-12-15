export function noteEntries(unit){
 if(Array.isArray(unit.updates))return unit.updates.filter(e=>e.type==='note'&&!e.deletedAt);
 return Object.entries(unit.notesBy||{}).filter(([,text])=>text?.trim()).map(([author,text])=>({id:'legacy-'+unit.id+'-'+author,type:'note',author,text,createdAt:null}));
}
export function listingUpdates(unit){
 const entries=[...(unit.updates||noteEntries(unit))].filter(e=>!e.deletedAt&&(e.type!=='status'||['','Contacted','Applied'].includes(e.status))).sort((a,b)=>(a.createdAt||'').localeCompare(b.createdAt||''));
 const currentLikes=new Map();
 for(const entry of entries)if(entry.type==='like'&&entry.liked&&unit.likedBy?.[entry.author])currentLikes.set(entry.author,entry.id);
 return entries.filter(entry=>entry.type!=='like'||(entry.liked&&currentLikes.get(entry.author)===entry.id));
}
