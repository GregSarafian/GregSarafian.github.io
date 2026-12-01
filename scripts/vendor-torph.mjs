import {mkdir,copyFile,readFile,writeFile} from 'node:fs/promises';
const source=new URL('../node_modules/torph/',import.meta.url),target=new URL('../units/vendor/torph/',import.meta.url);
await mkdir(target,{recursive:true});
await copyFile(new URL('dist/index.mjs',source),new URL('index.mjs',target));
await copyFile(new URL('LICENSE',source),new URL('LICENSE',target));
const {version}=JSON.parse(await readFile(new URL('package.json',source),'utf8'));
await writeFile(new URL('README.txt',target),`Torph ${version}\nhttps://github.com/lochie/torph\nMIT; see LICENSE. Regenerate with npm run vendor:torph.\n`);
