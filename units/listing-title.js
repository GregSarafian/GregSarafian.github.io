// Normalize shouty source titles while retaining common rental abbreviations.
const smallWords=new Set(['a','an','and','as','at','but','by','for','from','in','nor','of','on','or','per','the','to','via','with']);
const abbreviations=new Map(['AC','A/C','ADU','BA','BR','CDMX','DTLA','EV','HOA','NYC','SF','SD','TV','USA','USD','W/D'].map(word=>[word.toLowerCase(),word]));
export function titleCase(value) {
  const text=String(value??'').trim();
  const words=[...text.matchAll(/[\p{L}\p{N}]+(?:[’'][\p{L}]+)*/gu)];
  let index=0;
  return text.replace(/[\p{L}\p{N}]+(?:[’'][\p{L}]+)*/gu,(word,offset)=>{
    const lower=word.toLowerCase(),i=index++;
    if(abbreviations.has(lower))return abbreviations.get(lower);
    if(/^\d+(?:br|ba|bd|bdrm)$/i.test(word))return word.toUpperCase();
    const segmentStart=i===0||/[|:–—]\s*$/.test(text.slice(0,offset));
    if(!segmentStart&&i<words.length-1&&smallWords.has(lower))return lower;
    return lower.replace(/^\p{L}/u,letter=>letter.toUpperCase()).replace(/^([od][’'])\p{L}/u,match=>match.toUpperCase());
  });
}
