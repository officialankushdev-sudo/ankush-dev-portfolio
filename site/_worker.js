// Cloudflare Pages advanced mode. Bind DB to D1, and set ADMIN_USERNAME (default ankush) and encrypted ADMIN_KEY (password).
const originals = [
  {
    "id": "base-1",
    "url": "assets/ai-advertising-paradox.mp4",
    "poster": "assets/poster-ai-advertising-paradox.jpg",
    "title": "The AI Advertising Paradox",
    "tag": "AI AD FILM · 60 SEC",
    "description": "A vertical concept film on what AI does to advertising — recreate the ad, or enable something new?",
    "kind": "video",
    "original": true
  },
  {
    "id": "base-2",
    "url": "assets/video-261222.mp4",
    "poster": "assets/poster-video-261222.jpg",
    "title": "“Uh, Santa? We've Got a Problem”",
    "tag": "AI CARTOON STORY · 25 SEC",
    "description": "A character-driven cartoon short — story, expressions and subtitles built for vertical viewing.",
    "kind": "video",
    "original": true
  },
  {
    "id": "base-3",
    "url": "assets/Cover_Instagram_Post_4x5.jpg",
    "poster": "",
    "title": "Your Ad Has 3 Seconds",
    "tag": "INSTAGRAM COVER · 4:5",
    "description": "Cover creative for a post on hook rules — the first three seconds decide if anyone stays.",
    "kind": "image",
    "original": true
  },
  {
    "id": "base-4",
    "url": "assets/Thumbnail_Your_Ad_Has_3_Seconds.jpg",
    "poster": "",
    "title": "Your Ad Has 3 Seconds — v2",
    "tag": "THUMBNAIL · 9:16",
    "description": "Bold-number thumbnail concept designed to stop the thumb mid-scroll.",
    "kind": "image",
    "original": true
  },
  {
    "id": "base-5",
    "url": "assets/3danimation.mp4",
    "poster": "assets/poster-3danimation.jpg",
    "title": "Gear Mein Kyun?",
    "tag": "3D HINGLISH EXPLAINER · 31 SEC",
    "description": "A 3D-animated Hinglish explainer — everyday questions turned into watchable short-form content.",
    "kind": "video",
    "original": true
  },
  {
    "id": "base-6",
    "url": "assets/Thumbnail_Concept_2.jpg",
    "poster": "",
    "title": "Stop The Skip",
    "tag": "THUMBNAIL CONCEPT",
    "description": "Thumbnail built around the skip button itself — make the viewer choose to stay.",
    "kind": "image",
    "original": true
  },
  {
    "id": "base-7",
    "url": "assets/Thumbnail_Concept_3.jpg",
    "poster": "",
    "title": "3 Seconds To Hook Them",
    "tag": "THUMBNAIL CONCEPT",
    "description": "High-contrast red creative where one giant number carries the whole hook.",
    "kind": "image",
    "original": true
  },
  {
    "id": "base-8",
    "url": "assets/design-5.jpg",
    "poster": "",
    "title": "The Real Value Of AI",
    "tag": "EDITORIAL CREATIVE",
    "description": "Newspaper-style post comparing two brands, one technology — recreate vs enable.",
    "kind": "image",
    "original": true
  },
  {
    "id": "base-9",
    "url": "assets/design-2.jpg",
    "poster": "",
    "title": "Same AI, Different Value",
    "tag": "SOCIAL POST DESIGN",
    "description": "Split-frame creative on using the same AI tools to create very different value.",
    "kind": "image",
    "original": true
  },
  {
    "id": "base-10",
    "url": "assets/untitled-dec08.mp4",
    "poster": "assets/poster-untitled-dec08.jpg",
    "title": "Three Seconds",
    "tag": "HOOK FILM · 31 SEC",
    "description": "A minimal, typography-led film about the three seconds every ad gets.",
    "kind": "video",
    "original": true
  },
  {
    "id": "base-11",
    "url": "assets/design-3.jpg",
    "poster": "",
    "title": "Forgot Santa?",
    "tag": "AI POSTER DESIGN",
    "description": "Cinematic character poster from the Santa cartoon series.",
    "kind": "image",
    "original": true
  },
  {
    "id": "base-12",
    "url": "assets/design-4.jpg",
    "poster": "",
    "title": "No Letters?",
    "tag": "CARTOON POSTER",
    "description": "Expressive cartoon poster — the hook is the question on the characters' faces.",
    "kind": "image",
    "original": true
  },
  {
    "id": "base-13",
    "url": "assets/design-1.jpg",
    "poster": "",
    "title": "Santa & The Empty Mailbox",
    "tag": "AI CHARACTER DESIGN",
    "description": "Character and scene design for the Santa story world.",
    "kind": "image",
    "original": true
  },
  {
    "id": "base-14",
    "url": "assets/generated-video-dec13.mp4",
    "poster": "assets/poster-generated-video-dec13.jpg",
    "title": "Product Film Concept",
    "tag": "AI PRODUCT VIDEO · 10 SEC",
    "description": "A dark, cinematic product shot concept generated and graded for an ad feel.",
    "kind": "video",
    "original": true
  },
  {
    "id": "base-15",
    "url": "assets/translate.mp4",
    "poster": "assets/poster-translate.jpg",
    "title": "Voice Translation Demo",
    "tag": "AI WORKFLOW VIDEO · 24 SEC",
    "description": "“Let's send the final proposal” — spoken words turned into translated output.",
    "kind": "video",
    "original": true
  },
  {
    "id": "base-16",
    "url": "assets/ai_chip_motion.mp4",
    "poster": "assets/poster-ai_chip_motion.jpg",
    "title": "AI Chip Motion Graphic",
    "tag": "MOTION GRAPHIC · 5 SEC",
    "description": "Clean product-style motion graphic with sound, made for intros and ads.",
    "kind": "video",
    "original": true
  }
];
const headers={"X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "strict-origin-when-cross-origin", "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()", "Strict-Transport-Security": "max-age=31536000", "Cache-Control": "no-store", "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'"};
const json=(data,status=200)=>Response.json(data,{status,headers});
const error=(message,status=400)=>json({error:message},status);
const validID=/^(base-([1-9]|1[0-6])|[0-9a-f-]{36})$/;
const clean=(s,n)=>typeof s==='string'?s.trim().slice(0,n):'';
function address(raw) {
  if(!raw || raw.length>2048) return '';
  if(/^assets\/[A-Za-z0-9_.-]+\.(mp4|webm|jpe?g|png|webp|gif|avif)$/i.test(raw)) return raw;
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
const table='CREATE TABLE IF NOT EXISTS portfolio_v1 (id TEXT PRIMARY KEY, content TEXT NOT NULL, media TEXT UNIQUE NOT NULL)';
const heroTable='CREATE TABLE IF NOT EXISTS portfolio_hero (id INTEGER PRIMARY KEY, content TEXT NOT NULL)';
async function readHero(db){
  try {
    const row=await db.prepare('SELECT content FROM portfolio_hero WHERE id=1').first();
    return row ? JSON.parse(row.content) : null;
  } catch(e){if(/no such table/i.test(e.message))return null;throw e}
}
async function list(db,admin) {
  const hero=await readHero(db);
  const {results}=await db.prepare('SELECT content FROM portfolio_v1 ORDER BY rowid DESC').all();
  const items=results.map(r=>{
    const p=JSON.parse(r.content);
    // Upgrade pre-embed Drive links once. Explicit external links saved later stay external.
    if(!p.driveFormat && driveFile(p.url)) {
      const mode=p.mode==='image'?'image':'auto';
      return {...p,mode,...identify(p.url,mode)};
    }
    return p;
  });
  if(!admin) return json({hero,items:items.filter(p=>!p.hidden||p.id.startsWith('base-')).map(p=>p.hidden?{id:p.id,hidden:true}:p)});
  const effective=originals.map(p=>items.find(q=>q.id===p.id)||p);
  return json({hero,items:[...items.filter(p=>!p.id.startsWith('base-')),...effective]});
}
// Reserve attempts atomically before checking credentials, including concurrent requests.
const securitySchema=[
 'CREATE TABLE IF NOT EXISTS login_limits(bucket TEXT PRIMARY KEY,until_ms INTEGER,hits INTEGER)',
 'CREATE TABLE IF NOT EXISTS login_sessions(token_hash TEXT PRIMARY KEY,until_ms INTEGER)'
];
async function throttle(request,db){
  const now=Date.now(),until=now+900000;
  const ip=request.headers.get('CF-Connecting-IP')||'unknown';
  const bucket=hexBytes(await digestText(ip));
  await db.batch([...securitySchema.map(sql=>db.prepare(sql)),
    db.prepare('DELETE FROM login_limits WHERE until_ms<=?').bind(now),
    db.prepare('DELETE FROM login_sessions WHERE until_ms<=?').bind(now)]);
  for(const [id,max] of [[bucket,5],['account',25]]){
    const row=await db.prepare('INSERT INTO login_limits VALUES(?,?,1) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 WHERE hits<? RETURNING hits').bind(id,until,max).first();
    if(!row){
      const limit=await db.prepare('SELECT until_ms FROM login_limits WHERE bucket=?').bind(id).first();
      const seconds=Math.max(1,Math.ceil(((limit?.until_ms||until)-now)/1000));
      return Response.json({error:'Too many attempts. Try again in '+Math.ceil(seconds/60)+' min.'},{status:429,headers:{...headers,'Retry-After':String(seconds)}});
    }
  }
  return bucket;
}
async function protect(request,env){
  const db=env.DB;
  const origin=request.headers.get('Origin');
  if((origin&&origin!==new URL(request.url).origin)||request.headers.get('Sec-Fetch-Site')==='cross-site')
    return error('Invalid origin.',403);
  if(request.method==='POST'){
    if(!request.headers.has('X-Portfolio-Login'))return error('Sign in required.',401);
    const bucket=await throttle(request,db);
    if(typeof bucket!=='string')return bucket;
    const denied=await authenticate(request,db,env);
    if(denied && !denied.ok)return denied;
    await db.prepare('DELETE FROM login_limits WHERE bucket=?').bind(bucket).run();
    if(denied)return denied; // Initial setup requires a fresh sign-in.
    const token=hexBytes(crypto.getRandomValues(new Uint8Array(32)));
    const hash=hexBytes(await digestText(token));
    await db.prepare(table).run();
    const data=await (await list(db,true)).json();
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

async function api(request,env) {
  const method=request.method;
  if(!env.DB) return error('Connect a D1 database named DB, then redeploy.',503);
  if(method==='GET') {
    try {return await list(env.DB,false)}
    catch(e) {if(/no such table/i.test(e.message)) return json({hero:null,items:[]}); throw e}
  }
  if(!['POST','PUT','DELETE'].includes(method)) return error('Unsupported request.',405);
  const denied=await protect(request,env);
  if(denied)return denied;
  if(!request.headers.get('Content-Type')?.startsWith('application/json')) return error('Expected JSON.',415);
  const raw=await readPayload(request);
  if(raw===null||raw.length>12000) return error('Project details too long.',413);
  let p;
  try {p=JSON.parse(raw)} catch {return error('Invalid data.')}
  if(!p || typeof p!=='object') return error('Missing project.');
  if(p.section==='hero' && method==='PUT'){
    const hero={};
    for(const [field,max] of Object.entries({headline:100,accent:100,subtext:600,mobile:600})){
      if(typeof p[field]!=='string'||p[field].length>max)return error('Please check the hero text lengths.');
      hero[field]=p[field].trim();
    }
    if(!hero.headline||!hero.subtext)return error('Main text and subtext are required.');
    await env.DB.prepare(heroTable).run();
    await env.DB.prepare('INSERT INTO portfolio_hero(id,content) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET content=excluded.content').bind(JSON.stringify(hero)).run();
    return json({hero});
  }
  const id=p.id||crypto.randomUUID();
  if(typeof id!=='string'||!validID.test(id)) return error('Invalid ID.');
  if(method==='DELETE') {
    if(!p.id) return error('Missing ID.');
    await env.DB.prepare('DELETE FROM portfolio_v1 WHERE id=?').bind(id).run();
  } else {
    const url=address(clean(p.url,2049)),poster=address(clean(p.poster,2049));
    if(!url|| (p.poster&&!poster)) return error('Use public HTTPS links or a local assets/ filename.');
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
  return list(env.DB,true);
}
export default {
  async fetch(request,env) {
    const path=new URL(request.url).pathname;
    if(/^\/admin(?:\.html|\/|$)/i.test(path))return new Response('Not found',{status:404,headers});
    if(path!=='/api/projects')return env.ASSETS.fetch(request);
    try {return await api(request,env)}
    catch {return error('Could not access the portfolio. Check your D1 binding and try again.',503)}
  }
};
