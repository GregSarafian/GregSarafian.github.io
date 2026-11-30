// Public listing URL shapes; category/search pages are never review candidates.
export const SEARCH_SOURCES = [
 {domain:'furnishedfinder.com',label:'Furnished Finder',path:/^\/property\/\d+_\d+\/?$/},
 {domain:'facebook.com',label:'Facebook Marketplace',path:/^\/marketplace\/item\/\d+\/?$/},
 {domain:'craigslist.org',label:'Craigslist',path:/(?:\/d\/[^/]+\/\d+\.html$|^\/view\/d\/[^/]+\/[^/]+\/?$)/},
 {domain:'sabbaticalhomes.com',label:'SabbaticalHomes',path:/^\/rental\/\d+\/?$/},
 {domain:'zillow.com',label:'Zillow',path:/^\/(?:homedetails\/.+\/\d+_zpid|b\/[^/]+\/[^/]+)\/?$/},
 {domain:'airbnb.com',label:'Airbnb',path:/^\/rooms\/\d+\/?$/},
 {domain:'hellolanding.com',label:'Landing',path:/^\/(?:apartments|homes|a)\/.+/},
 {domain:'outsite.co',label:'Outsite',path:/^\/locations\/[^/]+\/?$/},
 {domain:'apartments.com',label:'Apartments.com',path:/^\/[^/]+\/[a-z0-9]+\/?$/i},
 {domain:'realtor.com',label:'Realtor.com',path:/^\/rentals\/details\/[^/]+/},
 {domain:'hotpads.com',label:'HotPads',path:/^\/[^/]+\/pad\/?$/}
];
export function searchSource(raw) {
 try {const url=new URL(raw);return SEARCH_SOURCES.find(s=>(url.hostname===s.domain||url.hostname.endsWith('.'+s.domain))&&s.path.test(url.pathname))||null;}catch{return null;}
}
