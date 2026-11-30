import {lake} from './lady-bird-lake.mjs';
// Local equirectangular projection is accurate at this city-scale distance.
export function lakeDistanceMiles(lat,lng){
 if(!Number.isFinite(lat)||!Number.isFinite(lng))return Infinity;
 const scale=3958.7613*Math.PI/180,cos=Math.cos(lat*Math.PI/180);
 let nearest=Infinity;
 for(const feature of lake.features){
  const polygons=feature.geometry.type==='Polygon'?[feature.geometry.coordinates]:feature.geometry.coordinates;
  for(const polygon of polygons){
   let inside=false;
   for(const ring of polygon){
    for(let i=0,j=ring.length-1;i<ring.length;j=i++){
     const [ax,ay]=ring[j], [bx,by]=ring[i];
     if((ay>lat)!==(by>lat)&&lng<(bx-ax)*(lat-ay)/(by-ay)+ax)inside=!inside;
     const x=(ax-lng)*scale*cos,y=(ay-lat)*scale,dx=(bx-ax)*scale*cos,dy=(by-ay)*scale;
     const t=Math.max(0,Math.min(1,-(x*dx+y*dy)/(dx*dx+dy*dy||1)));
     nearest=Math.min(nearest,Math.hypot(x+t*dx,y+t*dy));
    }
   }
   if(inside)return 0;
  }
 }
 return nearest;
}
