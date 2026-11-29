export function validCoordinates(unit) {
  return Number.isFinite(unit.lat) && Number.isFinite(unit.lng) && Math.abs(unit.lat)<=90 && Math.abs(unit.lng)<=180;
}
export async function resolveMapLocations(units, lookup) {
  const results=await Promise.allSettled(units.map(async unit=>{
    const saved=validCoordinates(unit), point=saved?unit:await lookup(unit);
    if(!validCoordinates(point))throw new Error('Invalid coordinates');
    return {...unit,lat:point.lat,lng:point.lng,approximate:!saved&&!unit.address};
  }));
  return results.filter(result=>result.status==='fulfilled').map(result=>result.value);
}
export function groupMapLocations(units) {
  const groups=new Map();
  for(const unit of units){const key=`${unit.lat.toFixed(6)},${unit.lng.toFixed(6)}`;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(unit);}
  return [...groups.values()];
}
