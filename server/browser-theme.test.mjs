import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../units/browser-theme.js',import.meta.url),'utf8');
function preview(){
 const state={canvas:'#fafafa',dialogs:[],width:382,height:580},values=new Map(),observers=[],events=new Map(),meta={};
 const root={style:{setProperty:(name,value)=>values.set(name,value)}};
 const context={document:{documentElement:root,body:{},readyState:'complete',querySelector:()=>meta,querySelectorAll:()=>state.dialogs},innerWidth:382,innerHeight:580,MutationObserver:class{constructor(callback){observers.push(callback);}observe(){}},addEventListener:(event,callback)=>events.set(event,callback),getComputedStyle:(node,pseudo)=>node===root?{getPropertyValue:()=>state.canvas,backgroundColor:values.get('--browser-background')}:pseudo?{backgroundColor:node.shade||'rgba(0, 0, 0, 0.45)'}:{backgroundColor:node.color}};
 runInNewContext(source,context);return{state,context,values,meta,refresh:()=>observers[0](),resize:()=>events.get('resize')()};
}
const surface=(color,width=382,height=580)=>({color,getBoundingClientRect:()=>({width,height})});
test('browser background follows light/dark themes and restores after closing a sheet',()=>{
 const p=preview();assert.equal(p.meta.content,'#fafafa');p.state.canvas='#100f0f';p.refresh();assert.equal(p.values.get('--browser-background'),'#100f0f');
 const panel=surface('rgb(26, 25, 25)');p.state.dialogs=[{id:'unit-detail',querySelector:()=>panel}];p.refresh();assert.equal(p.meta.content,'rgb(26, 25, 25)');p.state.dialogs=[];p.refresh();assert.equal(p.meta.content,'#100f0f');
});
test('transparent popups preserve the underlying sheet; notes extend their shade',()=>{
 const p=preview(),panel=surface('rgb(255, 255, 255)'),listing={id:'unit-detail',querySelector:()=>panel},menu={id:'update-dialog',...surface('rgba(0, 0, 0, 0)'),shade:'rgba(0, 0, 0, 0)'};
 p.state.dialogs=[listing,menu];p.refresh();assert.equal(p.meta.content,'rgb(255, 255, 255)');
 p.state.dialogs=[listing,{id:'note-reader',...surface('rgba(0, 0, 0, 0)')}];p.refresh();assert.match(p.meta.content,/rgb\(255, 255, 255\) 60%.*rgb\(0, 0, 0\) 40%/);
 p.state.dialogs=[listing];p.refresh();assert.equal(p.meta.content,'rgb(255, 255, 255)');
});
test('wide-gamut Safari backdrop colors are composited into an opaque root color',()=>{
 const p=preview();p.state.dialogs=[{id:'editor',...surface('white',300,400),shade:'color(display-p3 0 0 0 / 0.45)'}];p.refresh();assert.equal(p.meta.content,'color-mix(in srgb, #fafafa 55%, color(display-p3 0 0 0 ) 45%)');
});
