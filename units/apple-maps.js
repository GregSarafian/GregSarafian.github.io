let loading;
export function appleMaps(request) {
  if(!loading) loading=request('/maps-token').then(({token})=>new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    const timer=setTimeout(()=>{script.remove();reject(new Error('Apple Maps took too long to load.'));},20000);
    window.unitsMapKitReady=()=>{clearTimeout(timer);resolve(window.mapkit);};
    script.src='https://cdn.apple-mapkit.com/mk/6/mapkit.core.js';
    script.crossOrigin='anonymous';script.async=true;
    script.dataset.callback='unitsMapKitReady';script.dataset.libraries='map,services,annotations,overlays';script.dataset.token=token;
    script.onerror=()=>{clearTimeout(timer);script.remove();reject(new Error('Apple Maps could not load.'));};
    document.head.append(script);
  })).catch(error=>{loading=null;throw error;});
  return loading;
}
export async function appleGeocode(request,address,city) {
  const kit=await appleMaps(request);
  const response=await new kit.Geocoder({getsUserLocation:false}).lookup(`${address}, ${city}, ${city==='Mexico City'?'Mexico':'USA'}`);
  const place=response.results?.[0], point=place?.coordinate;
  if(!point)throw new Error('Address not found. Try a complete street address or enter coordinates manually.');
  return {lat:point.latitude,lng:point.longitude,regionSpan:place.region?.span ? {latitudeDelta:place.region.span.latitudeDelta,longitudeDelta:place.region.span.longitudeDelta} : null};
}
export function appleMapOptions(kit,mini=false) {
  return {colorScheme:document.documentElement.dataset.theme==='dark'?kit.ColorScheme.Dark:kit.ColorScheme.Light,tintColor:'#ff6600',showsMapTypeControl:false,showsZoomControl:!mini,showsCompass:kit.FeatureVisibility.Hidden,isScrollEnabled:!mini,isZoomEnabled:!mini,isRotationEnabled:false,showsUserLocationControl:false};
}

export function neighborhoodOverlay(kit, point, radius) {
  return new kit.CircleOverlay(new kit.Coordinate(point.lat,point.lng),radius,{enabled:false,style:new kit.Style({fillColor:'#ff6600',fillOpacity:0.14,strokeColor:'#ff6600',strokeOpacity:0.7,lineWidth:2,lineDash:[5,4]})});
}
