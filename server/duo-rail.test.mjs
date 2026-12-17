import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../units/duo-rail.js',import.meta.url),'utf8');
function device(overrides={}){
 const values=new Map(),root={dataset:{},style:{setProperty:(key,value)=>values.set(key,value)}},events=new Map();
 const context={document:{documentElement:root},navigator:{userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 27_2 like Mac OS X) AppleWebKit/605.1.15 Version/27.2 Mobile/15E148 Safari/604.1'},devicePixelRatio:3,innerWidth:382,screen:{width:466,height:678,orientation:{type:'portrait-primary',addEventListener(){}}},visualViewport:{scale:1,addEventListener(){}},scrollX:0,scrollY:120,scrollTo(){},matchMedia:()=>({matches:true}),addEventListener:(name,callback)=>events.set(name,callback),MutationObserver:class{observe(){}},...overrides};
 context.window=context;runInNewContext(source,context);return{context,root,values,events};
}
test('Duo outer display publishes the decorative rail without widening content',()=>{
 const {root,values}=device();assert.equal(root.dataset.duoRail,'right');assert.equal(values.get('--duo-rail-right'),'84px');assert.equal(values.get('--duo-screen-width'),'466px');assert.equal(values.get('--duo-top'),'120px');
});
test('both landscape rotations and stale inner-screen reports are recognized',()=>{
 for(const [type,side] of [['landscape-primary','left'],['landscape-secondary','right']]){
  const {root,values}=device({innerWidth:594,screen:{width:669,height:951,orientation:{type,addEventListener(){}}}});assert.equal(root.dataset.duoRail,side);assert.equal(values.get('--duo-rail-'+side),'84px');assert.equal(values.get('--duo-screen-width'),'678px');
 }
});
test('fresh tabs use absolute overlays even before the rail width settles',()=>{
 const {context,root,values,events}=device({innerWidth:466});assert.equal(root.dataset.duoRail,'right');assert.equal(values.get('--duo-rail-right'),'0px');context.innerWidth=382;events.get('resize')();assert.equal(values.get('--duo-rail-right'),'84px');
 context.innerWidth=669;events.get('resize')();assert.equal(root.dataset.duoRail,undefined);assert.equal(values.get('--duo-screen-width'),'100%');
});
test('ordinary phones, other browsers, Home Screen apps and pinch zoom stay unchanged',()=>{
 for(const overrides of [{screen:{width:393,height:852}},{navigator:{userAgent:'iPhone CriOS/130 Safari/604.1 Version/27.2'}},{navigator:{userAgent:'iPhone Version/27.2 Safari/604.1',standalone:true}},{devicePixelRatio:2},{visualViewport:{scale:1.2,addEventListener(){}}},{innerWidth:669}])assert.equal(device(overrides).root.dataset.duoRail,undefined);
});
