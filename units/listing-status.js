export function isAvailableNow(value,today=new Date()) {
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return false;
 const parsed=new Date(value+'T12:00:00Z');
 if(!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==value)return false;
 const localDate=`${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
 return value<=localDate;
}
