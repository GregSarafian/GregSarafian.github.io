export function combineImport(direct,research,url) {
 const fields={...direct?.fields};
 for(const [key,value] of Object.entries(research?.fields||{}))if(value!=null&&value!==''&&(!Array.isArray(value)||value.length))fields[key]=value;
 const images=[...new Set([...(research?.fields?.images||[]),...(direct?.fields?.images||[])])].slice(0,100);
 if(images.length){fields.images=images;fields.imageUrl=images[0];}
 fields.url=url;
 if(!Object.keys(fields).some(key=>key!=='url'))throw new Error('No listing details could be retrieved. Try copied listing text or enter the details manually.');
 return {fields,message:'Review the imported details before saving.',warnings:[...(direct?.warnings||[]),...(research?.warnings||[])],evidence:research?.evidence||[]};
}
export const needsResearch=result=>!result||['title','price','beds','baths','sqft','city','neighborhood','available','images'].some(key=>result.fields?.[key]==null||(Array.isArray(result.fields[key])&&!result.fields[key].length));
