import {mkdir,copyFile,readFile,writeFile} from 'node:fs/promises';
const source=new URL('../node_modules/skullet/',import.meta.url),target=new URL('../units/vendor/skullet/',import.meta.url);
await mkdir(target,{recursive:true});
for(const file of ['index.mjs','styles.css'])await copyFile(new URL('dist/'+file,source),new URL(file,target));
await copyFile(new URL('LICENSE',source),new URL('LICENSE',target));
const {version}=JSON.parse(await readFile(new URL('package.json',source),'utf8'));
await writeFile(new URL('README.txt',target),`Skullet ${version}\nhttps://github.com/lochie/skullet\nMIT; see LICENSE. Regenerate with npm run vendor:skullet.\n`);
