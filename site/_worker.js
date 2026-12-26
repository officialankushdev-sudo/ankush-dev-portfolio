// Cloudflare Pages advanced mode. Bind DB to D1, and set ADMIN_USERNAME (default ankush) and encrypted ADMIN_KEY (password).
// Optional enquiry alerts: encrypted RESEND_API_KEY, plus ALERT_EMAIL (and ALERT_FROM once a domain is verified).
// The original projects live in projects.json, the single source for this file and the homepage.
let originals;
async function loadOriginals(request,env) {
  if(!originals) {
    const res=await env.ASSETS.fetch(new Request(new URL('/projects.json',request.url)));
    if(!res.ok) throw new Error('projects.json returned '+res.status);
    originals=(await res.json()).map(p=>({...p,original:true}));
  }
  return originals;
}
const headers={"X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "strict-origin-when-cross-origin", "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()", "Strict-Transport-Security": "max-age=31536000", "Cache-Control": "no-store", "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'"};
const json=(data,status=200)=>Response.json(data,{status,headers});
const error=(message,status=400)=>json({error:message},status);
const uuid=/^[0-9a-f-]{36}$/;
const validID=id=>typeof id==='string'&&(uuid.test(id)||originals.some(p=>p.id===id));
const clean=(s,n)=>typeof s==='string'?s.trim().slice(0,n):'';
const uploadName=/^uploads\/[0-9a-f-]{36}\.(mp4|webm|jpg|png|webp)$/;
function address(raw) {
  if(!raw || raw.length>2048) return '';
  if(/^assets\/[A-Za-z0-9_.-]+\.(mp4|webm|jpe?g|png|webp|gif|avif)$/i.test(raw)) return raw;
  if(uploadName.test(raw)) return raw;
  try {
    const u=new URL(raw);
    return u.protocol==='https:' && !u.username && !u.password ? u.href : '';
  } catch {return ''}
}
function driveFile(url) {
  let u;
  try {u=new URL(url)} catch {return null}
  if(u.origin!=='https://drive.google.com'||u.username||u.password) return null;
  const match=u.pathname.match(/^\/file\/(?:u\/\d+\/)?d\/([\w-]{10,200})(?:\/(?:view|preview|edit))?\/?$/);
  const id=match?.[1]||(/^\/(?:open|uc)\/?$/.test(u.pathname)&&u.searchParams.get('id'));
  if(!id||!/^[-\w]{10,200}$/.test(id)) return null;
  const resource=u.searchParams.get('resourcekey');
  const prefix='https://drive.google.com/file/d/'+id+'/preview';
  return {id,embed:prefix+(resource?'?resourcekey='+encodeURIComponent(resource):'')};
}
function identify(url,mode) {
  const u=new URL(url,'https://portfolio.invalid'), host=u.hostname.replace(/^(www\.|m\.|music\.)/,'');
  let id;
  if(mode==='link') return {kind:'link'};
  const drive=driveFile(url);
  if(drive) return {kind:mode==='image'?'image':'video',embed:drive.embed,provider:'drive'};
  if(host==='youtu.be') id=u.pathname.slice(1).split('/')[0];
  if(['youtube.com','youtube-nocookie.com'].includes(host))
    id=u.searchParams.get('v') || u.pathname.match(/^\/(shorts|embed|live)\/([\w-]+)/)?.[2];
  if(/^[\w-]{11}$/.test(id||'')) return {kind:'video',embed:'https://www.youtube-nocookie.com/embed/'+id};
  if(['vimeo.com','player.vimeo.com'].includes(host)) {
    id=u.pathname.match(/^\/(?:video\/)?(\d+)\/?$/)?.[1];
    if(id && !u.searchParams.has('h')) return {kind:'video',embed:'https://player.vimeo.com/video/'+id};
  }
  if(mode==='image'||mode==='video') return {kind:mode};
  return {kind:/\.(mp4|webm|m4v)$/i.test(u.pathname)?'video':/\.(jpe?g|png|webp|gif|avif)$/i.test(u.pathname)?'image':'link'};
}
function credentials(request){
  try{
    const raw=request.headers.get('X-Portfolio-Login');
    if(!raw||raw.length>4096)return null;
    const pair=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(raw),c=>c.charCodeAt(0))));
    if(Array.isArray(pair)&&pair.length===2&&pair.every(s=>typeof s==='string')&&pair[0].trim()&&pair[0].length<=64&&pair[1].length>=12&&pair[1].length<=256)return pair;
  }catch{}
  return null;
}
const encodeText=s=>new TextEncoder().encode(s);
const digestText=s=>crypto.subtle.digest('SHA-256',encodeText(s));
async function allowed(request,env){
  const pair=credentials(request);
  if(!pair)return false;
  const expected=[env.ADMIN_USERNAME||'ankush',env.ADMIN_KEY];
  return crypto.subtle.timingSafeEqual(await digestText(JSON.stringify(pair)),await digestText(JSON.stringify(expected)));
}
const schema=[
  'CREATE TABLE IF NOT EXISTS portfolio_v1 (id TEXT PRIMARY KEY, content TEXT NOT NULL, media TEXT UNIQUE NOT NULL)',
  'CREATE TABLE IF NOT EXISTS portfolio_hero (id INTEGER PRIMARY KEY, content TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS portfolio_promo (id INTEGER PRIMARY KEY, content TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS portfolio_order (id INTEGER PRIMARY KEY, content TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS uploads(name TEXT PRIMARY KEY,size INTEGER NOT NULL,parts INTEGER NOT NULL,received INTEGER NOT NULL DEFAULT 0,created_ms INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS login_limits(bucket TEXT PRIMARY KEY,until_ms INTEGER,hits INTEGER)',
  'CREATE TABLE IF NOT EXISTS login_sessions(token_hash TEXT PRIMARY KEY,until_ms INTEGER)',
  'CREATE TABLE IF NOT EXISTS enquiries(id TEXT PRIMARY KEY,created_ms INTEGER NOT NULL,name TEXT NOT NULL,email TEXT NOT NULL,message TEXT NOT NULL,alerted INTEGER NOT NULL DEFAULT 0)',
  'CREATE TABLE IF NOT EXISTS error_log(id INTEGER PRIMARY KEY AUTOINCREMENT,created_ms INTEGER NOT NULL,place TEXT NOT NULL,message TEXT NOT NULL)'
];
let ready;
const prepareTables=db=>ready??=db.batch(schema.map(sql=>db.prepare(sql))).catch(e=>{ready=null;throw e});
// Errors go to Cloudflare's live log and to a short history shown in the editor. Never pass visitor details here.
async function report(env,place,e) {
  const message=String(e?.message||e).slice(0,300);
  console.error(JSON.stringify({place,message}));
  try {
    await prepareTables(env.DB);
    await env.DB.batch([
      env.DB.prepare('INSERT INTO error_log(created_ms,place,message) VALUES(?,?,?)').bind(Date.now(),place,message),
      env.DB.prepare('DELETE FROM error_log WHERE id<=(SELECT MAX(id) FROM error_log)-50')
    ]);
  } catch(failed) {console.error(JSON.stringify({place:'error log',message:String(failed?.message||failed)}))}
}
async function readRow(db,name){
  const row=await db.prepare('SELECT content FROM '+name+' WHERE id=1').first();
  return row ? JSON.parse(row.content) : null;
}
const saveRow=(db,name,value)=>db.prepare('INSERT INTO '+name+'(id,content) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET content=excluded.content').bind(JSON.stringify(value)).run();
// Every project in display order: new projects first until the editor saves an order that includes them.
async function readAll(db) {
  const hero=await readRow(db,'portfolio_hero'),order=await readRow(db,'portfolio_order')||[];
  const {results}=await db.prepare('SELECT content FROM portfolio_v1 ORDER BY rowid DESC').all();
  const saved=results.map(r=>{
    const p=JSON.parse(r.content);
    // Upgrade pre-embed Drive links once. Explicit external links saved later stay external.
    if(!p.driveFormat && driveFile(p.url)) {
      const mode=p.mode==='image'?'image':'auto';
      return {...p,mode,...identify(p.url,mode)};
    }
    return p;
  });
  const known=new Set(originals.map(p=>p.id)),rank=new Map(order.map((id,i)=>[id,i]));
  const items=[...saved.filter(p=>!known.has(p.id)),...originals.map(p=>saved.find(q=>q.id===p.id)||p)];
  const place=p=>rank.get(p.id)??-1;
  // The promo is one video shown above the work. Until it is chosen or removed, it is the first original.
  const choice=await readRow(db,'portfolio_promo'),promo=choice?choice.id:originals[0].id;
  return {hero,items:items.sort((a,b)=>place(a)-place(b)),promo:items.some(p=>p.id===promo&&!p.hidden)?promo:null};
}
async function adminData(env) {
  const db=env.DB;
  const enquiries=await db.prepare('SELECT * FROM enquiries ORDER BY created_ms DESC LIMIT 200').all();
  const errors=await db.prepare('SELECT created_ms,place,message FROM error_log ORDER BY id DESC LIMIT 20').all();
  return {...await readAll(db),enquiries:enquiries.results,errors:errors.results,alerts:!!(env.RESEND_API_KEY&&env.ALERT_EMAIL)};
}
// Visitors share one copy per Cloudflare location for a minute. Saving clears the editor's own location at once.
const cacheKey=request=>new Request(new URL('/api/projects',request.url));
async function publicList(request,env,ctx) {
  const key=cacheKey(request);
  const hit=await caches.default.match(key).catch(()=>null);
  if(hit) return json(await hit.json());
  await prepareTables(env.DB);
  const {hero,items,promo}=await readAll(env.DB);
  const data={hero,promo,items:items.filter(p=>!p.hidden)};
  ctx.waitUntil(caches.default.put(key,Response.json(data,{headers:{'Cache-Control':'public, max-age=60'}})).catch(()=>{}));
  return json(data);
}
// One household or phone usually owns a whole IPv6 /64, so count it as one address.
function network(ip) {
  if(!ip.includes(':')||ip.includes('.')) return ip;
  const [head,tail='']=ip.split('::').map(s=>s.split(':').filter(Boolean));
  const gap=ip.includes('::')?Array(Math.max(0,8-head.length-tail.length)).fill('0'):[];
  return [...head,...gap,...tail].slice(0,4).map(g=>parseInt(g,16).toString(16)).join(':');
}
// Count an attempt atomically before doing the work, including concurrent requests. Returns seconds to wait, or 0.
async function limit(db,bucket,max,ms) {
  const now=Date.now();
  await db.prepare('DELETE FROM login_limits WHERE until_ms<=?').bind(now).run();
  const row=await db.prepare('INSERT INTO login_limits VALUES(?,?,1) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 WHERE hits<? RETURNING hits').bind(bucket,now+ms,max).first();
  if(row) return 0;
  const full=await db.prepare('SELECT until_ms FROM login_limits WHERE bucket=?').bind(bucket).first();
  return Math.max(1,Math.ceil(((full?.until_ms||now+ms)-now)/1000));
}
const visitor=async request=>hexBytes(await digestText(network(request.headers.get('CF-Connecting-IP')||'unknown')));
const tooMany=seconds=>Response.json({error:'Too many attempts. Try again in '+Math.ceil(seconds/60)+' min.'},{status:429,headers:{...headers,'Retry-After':String(seconds)}});
const foreign=request=>{
  const origin=request.headers.get('Origin');
  return (origin&&origin!==new URL(request.url).origin)||request.headers.get('Sec-Fetch-Site')==='cross-site';
};
async function protect(request,env){
  const db=env.DB;
  if(foreign(request)) return error('Invalid origin.',403);
  if(request.method==='POST'){
    if(!request.headers.has('X-Portfolio-Login'))return error('Sign in required.',401);
    // Limit each address only. A shared limit would let strangers lock the owner out, and ADMIN_KEY is too long to guess.
    const bucket=await visitor(request);
    const wait=await limit(db,bucket,5,900000);
    if(wait)return tooMany(wait);
    const denied=await authenticate(request,db,env);
    if(denied)return denied;
    await db.prepare('DELETE FROM login_limits WHERE bucket=?').bind(bucket).run();
    const token=hexBytes(crypto.getRandomValues(new Uint8Array(32)));
    const hash=hexBytes(await digestText(token));
    const data=await adminData(env);
    await db.prepare('DELETE FROM login_sessions WHERE until_ms<=?').bind(Date.now()).run();
    await db.prepare('INSERT INTO login_sessions VALUES(?,?)').bind(hash,Date.now()+1800000).run();
    return json({...data,token});
  }
  const token=request.headers.get('X-Portfolio-Session')||'';
  if(!/^[a-f0-9]{64}$/.test(token))return error('Sign in required.',401);
  const hash=hexBytes(await digestText(token));
  if(request.method==='DELETE'&&request.headers.get('X-Sign-Out')==='1'){
    await db.prepare('DELETE FROM login_sessions WHERE token_hash=?').bind(hash).run();
    return json({ok:true});
  }
  if(!await db.prepare('SELECT 1 FROM login_sessions WHERE token_hash=? AND until_ms>?').bind(hash,Date.now()).first())
    return error('Session expired. Sign in again.',401);
  return null;
}
async function readPayload(request){
  if(Number(request.headers.get('Content-Length'))>48000)return null;
  const reader=request.body?.getReader();
  if(!reader)return '';
  let n=0,raw='';
  const decoder=new TextDecoder();
  for(;;){
    const {done,value}=await reader.read();
    if(done)return raw+decoder.decode();
    n+=value.length;
    if(n>48000){await reader.cancel();return null}
    raw+=decoder.decode(value,{stream:true});
  }
}
const hexBytes=bytes=>Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
async function authenticate(request,db,env){
  if (!/^[A-Za-z0-9_-]{32,256}$/.test(env.ADMIN_KEY||''))return error('Sign-in is not configured.',503);
  return await allowed(request,env)?null:error('Incorrect username or password.',401);
}

const clearCache=request=>caches.default.delete(cacheKey(request)).catch(()=>{});
async function saved(request,env) {await clearCache(request);return json(await adminData(env))}
async function sendAlert(env,enquiry) {
  if(!env.RESEND_API_KEY||!env.ALERT_EMAIL) return;
  // Protects the email quota. The enquiry itself is already saved.
  if(await limit(env.DB,'alerts',30,3600000)) throw new Error('Alert skipped: more than 30 in an hour');
  const res=await fetch('https://api.resend.com/emails',{
    method:'POST',signal:AbortSignal.timeout(10000),
    headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':enquiry.id},
    body:JSON.stringify({
      from:env.ALERT_FROM||'Portfolio <onboarding@resend.dev>',to:[env.ALERT_EMAIL],reply_to:enquiry.email,
      subject:'New enquiry from '+enquiry.name,
      text:'Name: '+enquiry.name+'\nEmail: '+enquiry.email+'\n\n'+enquiry.message+'\n\nReply to this email to answer them.'
    })
  });
  if(!res.ok) throw new Error('Email service returned '+res.status);
  await env.DB.prepare('UPDATE enquiries SET alerted=1 WHERE id=?').bind(enquiry.id).run();
}
async function contact(request,env,ctx) {
  if(request.method!=='POST') return error('Unsupported request.',405);
  if(foreign(request)) return error('Invalid origin.',403);
  if(!request.headers.get('Content-Type')?.startsWith('application/json')) return error('Expected JSON.',415);
  const raw=await readPayload(request);
  if(raw===null) return error('Your message is too long.',413);
  let p;
  try {p=JSON.parse(raw)} catch {}
  if(!p||typeof p!=='object') return error('Invalid data.');
  if(p.website) return json({ok:true}); // Hidden field that only bots fill in.
  const text=v=>typeof v==='string'?v.trim():'';
  const name=text(p.name).replace(/\s+/g,' '),email=text(p.email),message=text(p.message);
  if(!name||name.length>80) return error('Please enter your name.');
  if(email.length>160||!/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(email)) return error('Please check your email address.');
  if(!message||message.length>3000) return error('Please write a message of up to 3000 characters.');
  await prepareTables(env.DB);
  const wait=await limit(env.DB,'contact:'+await visitor(request),5,3600000);
  if(wait) return tooMany(wait);
  const enquiry={id:crypto.randomUUID(),name,email,message};
  await env.DB.prepare('INSERT INTO enquiries(id,created_ms,name,email,message) VALUES(?,?,?,?,?)').bind(enquiry.id,Date.now(),name,email,message).run();
  ctx.waitUntil(sendAlert(env,enquiry).catch(e=>report(env,'enquiry alert',e)));
  return json({ok:true});
}

async function api(request,env,ctx) {
  const method=request.method;
  if(method==='GET') return publicList(request,env,ctx);
  if(!['POST','PUT','DELETE'].includes(method)) return error('Unsupported request.',405);
  await prepareTables(env.DB);
  const denied=await protect(request,env);
  if(denied)return denied;
  if(!request.headers.get('Content-Type')?.startsWith('application/json')) return error('Expected JSON.',415);
  const raw=await readPayload(request);
  if(raw===null) return error('Project details too long.',413);
  let p;
  try {p=JSON.parse(raw)} catch {return error('Invalid data.')}
  if(!p || typeof p!=='object') return error('Missing project.');
  if(p.section==='order' && method==='PUT') {
    if(!Array.isArray(p.ids)||p.ids.length>1000||!p.ids.every(validID)||new Set(p.ids).size!==p.ids.length) return error('Invalid order.');
    await saveRow(env.DB,'portfolio_order',p.ids);
    return saved(request,env);
  }
  if(p.section==='promo' && method==='PUT') {
    if(p.id!==null) {
      const {items}=await readAll(env.DB);
      if(!items.some(q=>q.id===p.id&&!q.hidden&&q.kind==='video')) return error('Choose a video that is on your site.');
    }
    await saveRow(env.DB,'portfolio_promo',{id:p.id});
    return saved(request,env);
  }
  if(p.section==='enquiry' && method==='DELETE') {
    if(typeof p.id!=='string'||!uuid.test(p.id)) return error('Invalid ID.');
    await env.DB.prepare('DELETE FROM enquiries WHERE id=?').bind(p.id).run();
    return json(await adminData(env));
  }
  if(p.section && p.section!=='hero') return error('Unsupported request.');
  if(raw.length>12000) return error('Project details too long.',413);
  if(p.section==='hero' && method==='PUT'){
    const hero={};
    for(const [field,max] of Object.entries({headline:100,accent:100,subtext:600,mobile:600})){
      if(typeof p[field]!=='string'||p[field].length>max)return error('Please check the hero text lengths.');
      hero[field]=p[field].trim();
    }
    if(!hero.headline||!hero.subtext)return error('Main text and subtext are required.');
    await saveRow(env.DB,'portfolio_hero',hero);
    await clearCache(request);
    return json({hero});
  }
  const id=p.id||crypto.randomUUID();
  if(!validID(id)) return error('Invalid ID.');
  if(method==='DELETE') {
    if(!p.id) return error('Missing ID.');
    await env.DB.prepare('DELETE FROM portfolio_v1 WHERE id=?').bind(id).run();
  } else {
    const url=address(clean(p.url,2049)),poster=address(clean(p.poster,2049));
    if(!url|| (p.poster&&!poster)) return error('Use public HTTPS links or a local assets/ filename.');
    for(const name of [url,poster]) if(uploadName.test(name)&&!(await uploaded(env,name))) return error('That upload did not finish. Please upload the file again.');
    const mode=['video','image','link'].includes(p.mode)?p.mode:'auto';
    const media=identify(url,mode);
    const tag=clean(p.tag,60)||({video:'VIDEO',image:'DESIGN',link:'PROJECT'})[media.kind];
    const title=clean(p.title,100)||new URL(url,'https://portfolio.invalid').hostname.replace(/^www\./,'');
    const item={id,title,url,poster,tag,mode,driveFormat:1,description:clean(p.description,500),hidden:p.hidden===true,...media};
    const drive=driveFile(url);
    const key=drive?'drive:'+drive.id:(media.embed || url.split('#')[0]);
    if(drive) {
      const {results}=await env.DB.prepare('SELECT content FROM portfolio_v1 WHERE id<>?').bind(id).all();
      if(results.some(r=>driveFile(JSON.parse(r.content).url)?.id===drive.id)) return error('That Drive file is already in the portfolio. Edit the existing project.',409);
    }
    if(originals.some(o=>o.id!==id && o.url===url)) return error('Already in the original portfolio. Edit that project instead.',409);
    try {
      await env.DB.prepare('INSERT INTO portfolio_v1 (id,content,media) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET content=excluded.content, media=excluded.media').bind(id,JSON.stringify(item),key).run();
    } catch(e) {
      if(/unique constraint/i.test(e.message)) return error('That link is already in the portfolio.',409);
      throw e;
    }
  }
  return saved(request,env);
}
// Files uploaded in the editor. KV (binding MEDIA) holds them in parts, and the uploads table says which files are complete.
const PART=4*1024*1024,MAX_FILE=50*1024*1024,MAX_TOTAL=950*1000*1000; // The free KV plan holds 1 GB.
const uploadTypes={
  mp4:['video/mp4',b=>text4(b,4)==='ftyp'],webm:['video/webm',b=>b[0]===0x1a&&b[1]===0x45&&b[2]===0xdf&&b[3]===0xa3],
  jpg:['image/jpeg',b=>b[0]===0xff&&b[1]===0xd8&&b[2]===0xff],png:['image/png',b=>b[0]===0x89&&text4(b,0).slice(1)==='PNG'],
  webp:['image/webp',b=>text4(b,0)==='RIFF'&&text4(b,8)==='WEBP']
};
const text4=(b,at)=>String.fromCharCode(...b.subarray(at,at+4));
const uploaded=(env,name)=>env.DB.prepare('SELECT * FROM uploads WHERE name=? AND received=parts').bind(name).first();
// Frees the space of files no project uses. The hour leaves time for Undo and for filling in the form.
async function clearUnused(env) {
  const {results}=await env.DB.prepare('SELECT name,parts FROM uploads WHERE created_ms<? ORDER BY created_ms LIMIT 500').bind(Date.now()-3600000).all();
  if(!results.length) return;
  const saved=await env.DB.prepare('SELECT content FROM portfolio_v1').all();
  const used=new Set(saved.results.flatMap(r=>{const p=JSON.parse(r.content);return [p.url,p.poster]}));
  for(const {name,parts} of results.filter(r=>!used.has(r.name)).slice(0,6)) {
    for(let i=0;i<parts;i++) await env.MEDIA.delete(name+':'+i);
    await env.DB.prepare('DELETE FROM uploads WHERE name=?').bind(name).run();
  }
}
async function upload(request,env) {
  if(request.method!=='PUT') return error('Unsupported request.',405);
  await prepareTables(env.DB);
  const denied=await protect(request,env);
  if(denied) return denied;
  if(!env.MEDIA) return error('Upload storage is not connected.',503);
  const q=new URL(request.url).searchParams,name=q.get('name')||'',size=Number(q.get('size')),part=Number(q.get('part'));
  if(!uploadName.test(name)) return error('Use an MP4, WebM, JPG, PNG or WebP file.');
  if(!Number.isSafeInteger(size)||size<16||size>MAX_FILE) return error('Files can be up to 50 MB.',413);
  const parts=Math.ceil(size/PART),expected=part===parts-1?size-part*PART:PART;
  if(!Number.isInteger(part)||part<0||part>=parts) return error('Invalid part.');
  if(Number(request.headers.get('Content-Length'))!==expected) return error('Part of the file is missing. Please try again.');
  const data=await request.arrayBuffer();
  if(data.byteLength!==expected) return error('Part of the file is missing. Please try again.');
  let row=await env.DB.prepare('SELECT * FROM uploads WHERE name=?').bind(name).first();
  if(!row&&part===0) {
    if(!uploadTypes[name.split('.')[1]][1](new Uint8Array(data))) return error('This file is damaged or is not the type its name says.');
    await clearUnused(env);
    const {total}=await env.DB.prepare('SELECT COALESCE(SUM(size),0) AS total FROM uploads').first();
    if(total+size>MAX_TOTAL) return error('Your free storage is full. Delete some uploaded projects and try again in an hour.',507);
    await env.DB.prepare('INSERT INTO uploads(name,size,parts,created_ms) VALUES(?,?,?,?) ON CONFLICT(name) DO NOTHING').bind(name,size,parts,Date.now()).run();
    row={size,received:0};
  }
  // Parts arrive in order. The last one may be sent again after a lost connection, but a finished file never changes.
  if(!row||row.size!==size||part>row.received) return error('Please start the upload again.',409);
  if(part===row.received) {
    await env.MEDIA.put(name+':'+part,data);
    await env.DB.prepare('UPDATE uploads SET received=? WHERE name=? AND received=?').bind(part+1,name,part).run();
  }
  return json({ok:true});
}
async function serveUpload(request,env) {
  const name=new URL(request.url).pathname.slice(1),missing=()=>new Response('Not found',{status:404,headers});
  if(!uploadName.test(name)||!env.DB||!env.MEDIA||!['GET','HEAD'].includes(request.method)) return missing();
  await prepareTables(env.DB);
  const row=await uploaded(env,name);
  if(!row) return missing();
  const {size}=row,etag='"'+name.slice(8)+'"';
  const head=new Headers({'Content-Type':uploadTypes[name.split('.')[1]][0],'Accept-Ranges':'bytes','ETag':etag,'Cache-Control':'public, max-age=31536000, immutable','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'"});
  let from=0,to=size-1,status=200;
  const match=/^bytes=(\d*)-(\d*)$/.exec(request.headers.get('Range')||''),ifRange=request.headers.get('If-Range');
  if(match&&(match[1]||match[2])&&(!ifRange||ifRange===etag)) {
    from=match[1]?Number(match[1]):Math.max(0,size-Number(match[2]));
    if(match[1]&&match[2]) to=Math.min(to,Number(match[2]));
    if(from>to) return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
    head.set('Content-Range','bytes '+from+'-'+to+'/'+size);status=206;
  }
  head.set('Content-Length',String(to-from+1));
  if(request.method==='HEAD') return new Response(null,{status,headers:head});
  // Soon after an upload, a part can be briefly missing in other places, so do not remember that for long.
  const options={type:'arrayBuffer',cacheTtl:Date.now()-row.created_ms>3600000?86400:60};
  const read=async i=>{const data=await env.MEDIA.get(name+':'+i,options);if(!data) throw new Error('Part '+i+' of '+name+' is missing');return data};
  let at=from,next=await read(Math.floor(from/PART));
  const body=new ReadableStream({async pull(controller) {
    const i=Math.floor(at/PART),data=next||await read(i);
    next=null;
    const end=Math.min(to+1,(i+1)*PART);
    controller.enqueue(new Uint8Array(data,at-i*PART,end-at));
    at=end;
    if(at>to) controller.close();
  }},{highWaterMark:0});
  return new Response(body.pipeThrough(new FixedLengthStream(to-from+1)),{status,headers:head});
}
// Workers static assets ignore Range requests, but iPhones need them to play video.
async function film(request,env) {
  const plain=new Headers(request.headers);
  plain.delete('Range');
  const res=await env.ASSETS.fetch(new Request(request.url,{method:request.method,headers:plain}));
  if(res.status!==200) return res;
  const head=new Headers(res.headers);
  head.set('Accept-Ranges','bytes');
  const match=/^bytes=(\d*)-(\d*)$/.exec(request.headers.get('Range')||''),ifRange=request.headers.get('If-Range');
  if(request.method!=='GET'||!match||!(match[1]||match[2])||(ifRange&&ifRange!==res.headers.get('ETag'))) return new Response(res.body,{headers:head});
  const data=await res.arrayBuffer(),size=data.byteLength;
  const from=match[1]?Number(match[1]):Math.max(0,size-Number(match[2]));
  const to=match[1]&&match[2]?Math.min(size-1,Number(match[2])):size-1;
  if(from>to) return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
  head.set('Content-Range','bytes '+from+'-'+to+'/'+size);
  head.set('Content-Length',String(to-from+1));
  return new Response(data.slice(from,to+1),{status:206,headers:head});
}
// Drive's own player cannot be muted or stopped from the page, so the site plays Drive files itself.
// Web-sized copies in site/media are used first. Any other file in the portfolio is passed through from Drive.
async function media(request,env,ctx) {
  const path=new URL(request.url).pathname,match=/^\/media\/([\w-]{10,200})\.(mp4|jpg)$/.exec(path);
  const local=match?.[2]==='mp4'?await film(request,env):await env.ASSETS.fetch(request);
  if(!match||local.status!==404||!env.DB||!['GET','HEAD'].includes(request.method)) return local;
  const [,id,type]=match;
  await loadOriginals(request,env);
  await prepareTables(env.DB);
  const {items}=await readAll(env.DB);
  const uses=url=>driveFile(url||'')?.id===id;
  const project=items.find(p=>!p.hidden&&(uses(p.url)||(type==='jpg'&&uses(p.poster))));
  if(!project) return local; // Never fetch files that are not in the portfolio.
  const key=new URL(uses(project.url)?project.url:project.poster).searchParams.get('resourcekey');
  const query='id='+id+(key?'&resourcekey='+encodeURIComponent(key):'');
  const sources=type==='jpg'?['https://drive.google.com/thumbnail?sz=w1200&','https://lh3.googleusercontent.com/d/'+id+'=w1200?']
    :['https://drive.usercontent.google.com/download?export=download&confirm=t&','https://drive.google.com/uc?export=download&confirm=t&'];
  const range=request.headers.get('Range'),answers=[];
  let res,kind;
  for(const source of sources) {
    const r=await fetch(source+query,{method:request.method,headers:type==='mp4'&&range?{Range:range}:{}});
    kind=r.headers.get('Content-Type')||'';
    if(r.status===416||([200,206].includes(r.status)&&(type==='jpg'?/^image\/(jpeg|png|webp)/:/^video\/(mp4|webm|quicktime)/).test(kind))) {res=r;break}
    answers.push(r.status+' '+kind.split(';')[0]);
    await r.body?.cancel();
  }
  if(!res) {
    ctx.waitUntil(report(env,'Drive file',new Error('Drive returned '+answers.join(', then ')+' for "'+project.title+'"')));
    return new Response('Not found',{status:404,headers:{...headers,'X-Drive-Answer':answers.join(', ')}});
  }
  const out=new Headers({'Content-Type':kind,'Cache-Control':'public, max-age=3600','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'"});
  for(const name of ['Content-Length','Content-Range','Accept-Ranges']) if(res.headers.has(name)) out.set(name,res.headers.get(name));
  return new Response(res.body,{status:res.status,headers:out});
}
export default {
  async fetch(request,env,ctx) {
    const path=new URL(request.url).pathname;
    if(/^\/admin(?:\.html|\/|$)/i.test(path))return new Response('Not found',{status:404,headers});
    if(/^\/assets\/.+\.(mp4|webm)$/i.test(path))return film(request,env);
    if(path.startsWith('/media/')) {
      try {return await media(request,env,ctx)}
      catch(e) {ctx.waitUntil(report(env,'Drive file',e));return new Response('Not found',{status:404,headers})}
    }
    if(path.startsWith('/uploads/')) {
      try {return await serveUpload(request,env)}
      catch(e) {ctx.waitUntil(report(env,'Uploaded file',e));return new Response('Not available',{status:503,headers})}
    }
    const handler={'/api/projects':api,'/api/contact':contact,'/api/upload':upload}[path];
    if(!handler)return env.ASSETS.fetch(request);
    if(!env.DB)return error('Connect a D1 database named DB, then redeploy.',503);
    try {
      await loadOriginals(request,env);
      return await handler(request,env,ctx);
    } catch(e) {
      ctx.waitUntil(report(env,request.method+' '+path,e));
      return error({'/api/contact':'Could not send your message.','/api/upload':'Could not store the file. Please try again.'}[path]||'Could not access the portfolio. Check your D1 binding and try again.',503);
    }
  }
};
