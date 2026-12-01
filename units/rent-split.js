export function rentDivisor(unit,selection='auto') {
 if(selection==='auto')return Number.isFinite(unit.beds)?Math.max(1,unit.beds):1;
 return Math.min(4,Math.max(1,Number(selection)||1));
}
