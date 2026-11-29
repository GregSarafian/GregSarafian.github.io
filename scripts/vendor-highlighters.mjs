import {readFile,writeFile,mkdir,readdir,copyFile} from 'node:fs/promises';
const source=new URL('../node_modules/@highlighters/core/',import.meta.url);
const target=new URL('../units/vendor/highlighters/',import.meta.url);
await mkdir(target,{recursive:true});
for(const file of await readdir(new URL('dist/',source)))if(file==='index.js'||/^chunk-.*\.js$/.test(file)) {
 const contents=await readFile(new URL('dist/'+file,source),'utf8');
 await writeFile(new URL(file,target),contents.replace(/^\/\/# sourceMappingURL=.*$/gm,''));
}
await copyFile(new URL('LICENSE',source),new URL('LICENSE',target));
const {version}=JSON.parse(await readFile(new URL('package.json',source),'utf8'));
await writeFile(new URL('README.txt',target),`@highlighters/core ${version}\nhttps://github.com/JaceThings/highlighters\nMIT license; see LICENSE.\nRegenerate with npm run vendor:highlighters.\n`);
