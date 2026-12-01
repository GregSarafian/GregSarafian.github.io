export function isRequestLimit(error){
 const message=typeof error==='string'?error:String(error?.message||'');
 return /too many subrequests|subrequest.{0,40}limit|request limit (?:exceeded|reached)|exceeded.{0,30}request limit/i.test(message);
}
export function scanFailure(error){
 const detail=String(error?.message||error||'Scan failed').slice(0,500);
 return {failureCode:isRequestLimit(error)?'request_limit':'scan_error',summary:isRequestLimit(error)?'Failed — request limit. The scan could not finish because Cloudflare’s request limit was reached.':detail};
}
