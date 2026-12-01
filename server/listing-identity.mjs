// Slug changes are safe only when the source's stable property ID is unchanged.
export function sameListing(a,b){
 try{
  const x=new URL(a),y=new URL(b),host=x.hostname.replace(/^www\./,'');
  if(host!==y.hostname.replace(/^www\./,''))return false;
  if(x.pathname.replace(/\/$/,'')===y.pathname.replace(/\/$/,''))return true;
  const pattern=host==='realtor.com'?/(?:\/|_)(M[\d-]+)\/?$/:host==='zillow.com'?/\/(\d+)_zpid\/?$/:null;
  return Boolean(pattern&&x.pathname.match(pattern)?.[1]&&x.pathname.match(pattern)[1]===y.pathname.match(pattern)?.[1]);
 }catch{return false;}
}
