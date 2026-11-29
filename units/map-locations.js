export function neighborhoodLocation(unit) {
  const address=(unit.address||'').trim();
  // Legacy imports sometimes placed only a city/neighborhood in the address field.
  return address ? !/\d/.test(address) : !validCoordinates(unit);
}
export function neighborhoodRadius(point) {
  const span=point.regionSpan;
  const meters=span ? Math.max(Math.abs(span.latitudeDelta)*111320,Math.abs(span.longitudeDelta)*111320*Math.cos(point.lat*Math.PI/180))/2 : 1500;
  return Number.isFinite(meters)&&meters>0 ? Math.max(250,Math.min(30000,meters)) : 1500;
}
export function validCoordinates(unit) {
  return Number.isFinite(unit.lat) && Number.isFinite(unit.lng) && Math.abs(unit.lat)<=90 && Math.abs(unit.lng)<=180;
}
export async function resolveMapLocations(units, lookup) {
  const results=await Promise.allSettled(units.map(async unit=>{
    const saved=validCoordinates(unit), point=saved?unit:await lookup(unit);
    if(!validCoordinates(point))throw new Error('Invalid coordinates');
    return {...unit,lat:point.lat,lng:point.lng,approximate:neighborhoodLocation(unit),areaRadius:neighborhoodRadius(point)};
  }));
  return results.filter(result=>result.status==='fulfilled').map(result=>result.value);
}
export function groupMapLocations(units) {
  const groups=new Map();
  for(const unit of units){const key=`${unit.lat.toFixed(6)},${unit.lng.toFixed(6)},${!!unit.approximate}`;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(unit);}
  return [...groups.values()];
}
