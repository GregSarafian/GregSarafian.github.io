// Author identity and timestamps always come from the server.
export async function addUpdate(DB,unitId,author,cities,input) {
 const {type}=input;
 if(!['note','status','like'].includes(type))throw new Error('Choose a note, status, or like.');
 const id=input.id||crypto.randomUUID();
 if(typeof id!=='string'||!/^[\w-]{1,100}$/.test(id))throw new Error('Invalid update ID.');
 const entry={id,type,author,createdAt:new Date().toISOString()};
 if(type==='note'){
  if(typeof input.text!=='string'||!input.text.trim()||input.text.length>5000)throw new Error('Enter a note of up to 5,000 characters.');
  entry.text=input.text.trim();
 }else if(type==='status'){
  if(!['','Contacted','Toured','Applied','Passed'].includes(input.status))throw new Error('Choose a valid status.');
  entry.status=input.status;
 }else {if(typeof input.liked!=='boolean')throw new Error('Invalid liked value.');entry.liked=input.liked;}
 const field=type==='note'?'$.notesBy.'+author:type==='like'?'$.likedBy.'+author:'$.status';
 const value=type==='note'?entry.text:type==='like'?entry.liked:entry.status;
 const condition=type==='note'?'1=1':type==='like'?"coalesce(json_extract(data,?),0) != ?":"coalesce(json_extract(data,?),'') != ?";
 const args=[JSON.stringify(entry),field,JSON.stringify(value),unitId,JSON.stringify(cities),id];
 if(type!=='note')args.push(field,value);
 const result=await DB.prepare(`UPDATE units SET data=json_set(json_insert(json_set(data,'$.updates',json(coalesce(json_extract(data,'$.updates'),'[]'))),'$.updates[#]',json(?)),?,json(?)) WHERE id=? AND json_extract(data,'$.city') IN (SELECT value FROM json_each(?)) AND NOT EXISTS (SELECT 1 FROM json_each(json_extract(data,'$.updates')) WHERE json_extract(value,'$.id')=?) AND ${condition}`).bind(...args).run();
 const row=await DB.prepare("SELECT data FROM units WHERE id=? AND json_extract(data,'$.city') IN (SELECT value FROM json_each(?))").bind(unitId,JSON.stringify(cities)).first();
 if(!row)throw Object.assign(new Error('Unit not found.'),{status:404});
 return {unit:JSON.parse(row.data),changed:!!(result.meta?.changes??result.changes)};
}

export async function editUpdate(DB,unitId,author,cities,id,text) {
 if(typeof text!=='string'||!text.trim()||text.length>5000)throw new Error('Enter a note of up to 5,000 characters.');
 const result=await DB.prepare(`UPDATE units SET data=json_set(data,
 '$.updates['||(SELECT key FROM json_each(json_extract(data,'$.updates')) WHERE json_extract(value,'$.id')=? AND json_extract(value,'$.author')=? AND json_extract(value,'$.type')='note' AND json_extract(value,'$.deletedAt') IS NULL)||'].text',?,
 '$.updates['||(SELECT key FROM json_each(json_extract(data,'$.updates')) WHERE json_extract(value,'$.id')=?)||'].editedAt',?)
 WHERE id=? AND json_extract(data,'$.city') IN (SELECT value FROM json_each(?)) AND EXISTS (SELECT 1 FROM json_each(json_extract(data,'$.updates')) WHERE json_extract(value,'$.id')=? AND json_extract(value,'$.author')=? AND json_extract(value,'$.type')='note' AND json_extract(value,'$.deletedAt') IS NULL)`).bind(id,author,text.trim(),id,new Date().toISOString(),unitId,JSON.stringify(cities),id,author).run();
 if(!(result.meta?.changes??result.changes))throw Object.assign(new Error('Note not found or belongs to another user.'),{status:404});
 const row=await DB.prepare('SELECT data FROM units WHERE id=?').bind(unitId).first();return {unit:JSON.parse(row.data)};
}

export async function deleteNoteUpdate(DB,unitId,author,cities,id) {
 const result=await DB.prepare(`UPDATE units SET data=json_set(data,
 '$.updates['||(SELECT key FROM json_each(json_extract(data,'$.updates')) WHERE json_extract(value,'$.id')=? AND json_extract(value,'$.author')=? AND json_extract(value,'$.type')='note')||'].deletedAt',?)
 WHERE id=? AND json_extract(data,'$.city') IN (SELECT value FROM json_each(?)) AND EXISTS (SELECT 1 FROM json_each(json_extract(data,'$.updates')) WHERE json_extract(value,'$.id')=? AND json_extract(value,'$.author')=? AND json_extract(value,'$.type')='note')`).bind(id,author,new Date().toISOString(),unitId,JSON.stringify(cities),id,author).run();
 if(!(result.meta?.changes??result.changes))throw Object.assign(new Error('Note not found or belongs to another user.'),{status:404});
 // Keep the compatibility summary on the newest remaining note by this author.
 await DB.prepare(`UPDATE units SET data=json_set(data,?,coalesce((SELECT json_extract(value,'$.text') FROM json_each(json_extract(data,'$.updates')) WHERE json_extract(value,'$.author')=? AND json_extract(value,'$.type')='note' AND json_extract(value,'$.deletedAt') IS NULL ORDER BY cast(key AS INTEGER) DESC LIMIT 1),'')) WHERE id=?`).bind('$.notesBy.'+author,author,unitId).run();
 const row=await DB.prepare('SELECT data FROM units WHERE id=?').bind(unitId).first();return {unit:JSON.parse(row.data)};
}
