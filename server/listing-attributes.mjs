export const attributeKinds=['amenity','fee','policy','feature'];
export function validateAttributes(value=[]) {
  if(!Array.isArray(value)||value.length>60)throw new Error('Use up to 60 listing attributes.');
  return value.map(item=>{
    if(!item||!attributeKinds.includes(item.kind)||typeof item.label!=='string'||!item.label.trim()||item.label.length>80||typeof item.value!=='string'||item.value.length>200)throw new Error('Invalid listing attribute.');
    return {kind:item.kind,label:item.label.trim(),value:item.value.trim()};
  });
}
export function mergeResearch(unit,result) {
  const {notes,attributes,...fields}=result.fields;
  const merged={...unit,...fields,notes:unit.notes||'',sourceNotes:notes||unit.sourceNotes||'',attributes:attributes?.length?attributes:unit.attributes||[],lastResearchedAt:new Date().toISOString()};
  if(fields.images?.length) {merged.images=[...new Set([...fields.images,...(unit.images||[])])].slice(0,20);merged.imageUrl=merged.images[0];}
  if(fields.address&&fields.address!==unit.address){merged.lat=null;merged.lng=null;}
  return merged;
}
