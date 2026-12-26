// Runs the real Worker with a temporary database. Nothing here reaches Cloudflare or sends email.
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {Miniflare,Response,convertV4MiniflareOptions} from 'miniflare';
export const site=fileURLToPath(new URL('../site/',import.meta.url));
export const KEY='test_key_0123456789abcdef0123456789abcdef';
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.jpg':'image/jpeg','.mp4':'video/mp4','.woff2':'font/woff2'};
const csp=(await readFile(site+'_headers','utf8')).match(/^  Content-Security-Policy: .*$/gm).map(s=>s.split(': ').slice(1).join(': '));
export async function start({persist,bindings={},films=false,mail=()=>new Response('{}'),drive}={}) {
  const emails=[];
  const options=convertV4MiniflareOptions({
    modules:[{type:'ESModule',path:'_worker.js',contents:await readFile(site+'_worker.js','utf8')}],compatibilityDate:'2026-12-01',
    d1Databases:['DB'],kvNamespaces:['MEDIA'],bindings:{ADMIN_KEY:KEY,...bindings},
    serviceBindings:{async ASSETS(request){
      let name=new URL(request.url).pathname;
      if(name==='/')name='/index.html';
      if(name==='/Ankush')name='/Ankush.html';
      if(films&&name.endsWith('.mp4'))name='/assets/ai-advertising-paradox.mp4'; // Stand-in for films not in the repo yet.
      try {
        const headers={'Content-Type':types[path.extname(name)]||'application/octet-stream'};
        if(name.endsWith('.html'))headers['Content-Security-Policy']=csp[name==='/Ankush.html'?1:0];
        return new Response(await readFile(path.join(site,name)),{headers});
      } catch {return new Response('Not found',{status:404})}
    }},
    async outboundService(request){
      if(drive&&/google\.com$/.test(new URL(request.url).hostname))return drive(request);
      emails.push({url:request.url,auth:request.headers.get('Authorization'),body:await request.json()});
      return mail();
    }
  });
  const mf=new Miniflare(persist?{...options,resourcePersistencePath:persist}:options);
  const url=(await mf.ready).origin;
  const db=await mf.getD1Database('DB');
  const call=async(method,pathname,body,headers={})=>{
    const res=await mf.dispatchFetch(url+pathname,{method,headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...headers},body:body===undefined?undefined:JSON.stringify(body)});
    return {status:res.status,headers:res.headers,data:await res.json().catch(()=>null)};
  };
  const login=(password=KEY,ip='192.0.2.1')=>call('POST','/api/projects',{},{'X-Portfolio-Login':btoa(JSON.stringify(['ankush',password])),'CF-Connecting-IP':ip});
  const session=async()=>{const {data}=await login();return (method,body)=>call(method,'/api/projects',body,{'X-Portfolio-Session':data.token})};
  return {mf,url,db,call,login,session,emails,stop:()=>mf.dispose()};
}
export const until=async(check,ms=4000)=>{
  for(const end=Date.now()+ms;;){const v=await check();if(v)return v;if(Date.now()>end)throw new Error('Timed out waiting');await new Promise(r=>setTimeout(r,40))}
};
