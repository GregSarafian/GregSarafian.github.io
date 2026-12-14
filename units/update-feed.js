export function noteEntries(unit){
 if(Array.isArray(unit.updates))return unit.updates.filter(e=>e.type==='note'&&!e.deletedAt);
 return Object.entries(unit.notesBy||{}).filter(([,text])=>text?.trim()).map(([author,text])=>({id:'legacy-'+unit.id+'-'+author,type:'note',author,text,createdAt:null}));
}
export function listingUpdates(unit){
 return [...(unit.updates||noteEntries(unit))].filter(e=>!e.deletedAt).sort((a,b)=>(a.createdAt||'').localeCompare(b.createdAt||''));
}
