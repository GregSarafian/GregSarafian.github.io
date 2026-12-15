// Local-only preview of the GitHub Pages frontend, proxying the local Worker.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const root=new URL('../',import.meta.url);
const siteFiles={
  '/overserve/index.html':'text/html; charset=utf-8',
  '/overserve/icon.svg':'image/svg+xml',
  '/overserve/favicon.png':'image/png',
  '/overserve/logo.svg':'image/svg+xml',
  '/overserve/og.png':'image/png',
  '/overserve/SKILL.md':'text/markdown; charset=utf-8',
  '/zoom-icon/OpenRunde-Semibold.woff2':'font/woff2'
};
http.createServer(async(req,res)=>{
  try{
    const path=new URL(req.url,'http://localhost').pathname;
    if(path.startsWith('/api/')){
      const chunks=[];for await(const chunk of req)chunks.push(chunk);
      const headers={...req.headers};delete headers.host;
      const response=await fetch('http://127.0.0.1:8787'+path,{method:req.method,headers,body:['GET','HEAD'].includes(req.method)?undefined:Buffer.concat(chunks)});
      const responseHeaders=Object.fromEntries(response.headers);delete responseHeaders["content-encoding"];delete responseHeaders["content-length"];delete responseHeaders["transfer-encoding"];res.writeHead(response.status,responseHeaders);res.end(Buffer.from(await response.arrayBuffer()));return;
    }
    if(path==='/overserve'){res.writeHead(302,{Location:'/overserve/'});res.end();return;}
    const publicPath=path==='/overserve/'?'/overserve/index.html':path==='/units'||path==='/units/'?'/units/index.html':path;
    if(!siteFiles[publicPath]&&!/^\/units\/[\w.-]+\.(html|js|css)$/.test(publicPath)&&!/^\/units\/icons\/[a-z-]+\.svg$/.test(publicPath)&&!/^\/units\/fonts\/[\w.-]+\.woff2$/.test(publicPath)&&!/^\/units\/vendor\/highlighters\/[\w.-]+\.js$/.test(publicPath)&&publicPath!=='/robots.txt'){res.writeHead(404);res.end('Not found');return;}
    const content=await readFile(fileURLToPath(new URL('.'+publicPath,root)));
    res.writeHead(200,{'Content-Type':siteFiles[publicPath]||({'html':'text/html','js':'text/javascript','css':'text/css','txt':'text/plain','svg':'image/svg+xml','woff2':'font/woff2'})[publicPath.split('.').pop()]});res.end(content);
  }catch{res.writeHead(502);res.end('Preview unavailable');}
}).listen(3000,'127.0.0.1',()=>console.log('Local preview: http://127.0.0.1:3000/units/'));
