import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Response} from 'miniflare';
import {start,site,until,KEY} from './server.mjs';
const projects=JSON.parse(readFileSync(site+'projects.json','utf8'));
const run=(name,options,body)=>test(name,async()=>{const s=await start(options);try{await body(s)}finally{await s.stop()}});
const enquiry={name:'Asha',email:'asha@example.com',message:'I sell tea.\nNobody watches.'};

run('public list returns the originals in file order',{},async({call})=>{
  const {status,data}=await call('GET','/api/projects');
  assert.equal(status,200);assert.equal(data.hero,null);
  assert.deepEqual(data.items.map(p=>p.id),projects.map(p=>p.id));
  assert.ok(data.items.every(p=>p.original));
  assert.equal(data.enquiries,undefined);
});
run('wrong passwords from many addresses never lock the owner out',{},async({login})=>{
  for(let i=1;i<=40;i++)assert.equal((await login('wrong_password_123','203.0.113.'+i)).status,401);
  assert.equal((await login()).status,200);
});
run('one address is still limited to five attempts',{},async({login})=>{
  for(let i=0;i<5;i++)assert.equal((await login('wrong_password_123')).status,401);
  const blocked=await login();
  assert.equal(blocked.status,429);assert.ok(Number(blocked.headers.get('Retry-After'))>0);
});
run('one IPv6 network counts as one address',{},async({login})=>{
  const ips=['2001:db8:1:2::1','2001:0db8:1:2::2','2001:db8:1:2:3:4:5:6','2001:db8:1:2:9::','2001:db8:1:2::ffff'];
  for(const ip of ips)assert.equal((await login('wrong_password_123',ip)).status,401);
  assert.equal((await login(KEY,'2001:db8:1:2:aaaa::1')).status,429);
  assert.equal((await login(KEY,'2001:db8:1:3::1')).status,200);
});
run('changes need a session and a same-site request',{},async({call,login})=>{
  assert.equal((await call('PUT','/api/projects',{section:'order',ids:[]})).status,401);
  assert.equal((await call('DELETE','/api/projects',{section:'enquiry',id:crypto.randomUUID()})).status,401);
  const {data}=await login();const auth={'X-Portfolio-Session':data.token};
  assert.equal((await call('PUT','/api/projects',{section:'order',ids:[]},{...auth,Origin:'https://evil.example'})).status,403);
  assert.equal((await call('DELETE','/api/projects',undefined,{...auth,'X-Sign-Out':'1'})).status,200);
  assert.equal((await call('PUT','/api/projects',{section:'order',ids:[]},auth)).status,401);
});
run('projects can be added, hidden, restored and deleted',{},async({call,session})=>{
  const admin=await session();
  const added=await admin('PUT',{url:'https://youtu.be/dQw4w9WgXcQ',title:'New'});
  assert.equal(added.data.items[0].title,'New');
  assert.match(added.data.items[0].embed,/youtube-nocookie/);
  assert.equal((await admin('PUT',{url:'https://youtu.be/dQw4w9WgXcQ'})).status,409);
  assert.equal((await admin('PUT',{url:'http://insecure.example/a.mp4'})).status,400);
  assert.equal((await admin('PUT',{id:'base-99',url:'https://example.com'})).status,400);
  await admin('PUT',{...projects[1],hidden:true});
  let ids=(await call('GET','/api/projects')).data.items.map(p=>p.id);
  assert.ok(!ids.includes('base-2'));assert.equal(ids[0],added.data.items[0].id);
  await admin('DELETE',{id:'base-2'});await admin('DELETE',{id:added.data.items[0].id});
  ids=(await call('GET','/api/projects')).data.items.map(p=>p.id);
  assert.deepEqual(ids,projects.map(p=>p.id));
});
run('a saved order is used, and later projects go first',{},async({call,session})=>{
  const admin=await session();const ids=projects.map(p=>p.id).reverse();
  assert.equal((await admin('PUT',{section:'order',ids})).status,200);
  assert.deepEqual((await call('GET','/api/projects')).data.items.map(p=>p.id),ids);
  const {data}=await admin('PUT',{url:'https://example.com/a.mp4',title:'Later'});
  assert.equal(data.items[0].title,'Later');assert.deepEqual(data.items.slice(1).map(p=>p.id),ids);
  for(const bad of [['base-1','base-1'],['nope'],'base-1',[1]])assert.equal((await admin('PUT',{section:'order',ids:bad})).status,400);
});
run('hero text is saved',{},async({call,session})=>{
  const admin=await session();const hero={headline:'Hi',accent:'',subtext:'There',mobile:''};
  assert.equal((await admin('PUT',{section:'hero',...hero})).status,200);
  assert.deepEqual((await call('GET','/api/projects')).data.hero,hero);
  assert.equal((await admin('PUT',{section:'hero',...hero,headline:''})).status,400);
});
run('the public list is cached, and saving clears it',{},async({call,db,session})=>{
  const admin=await session();
  await call('GET','/api/projects');await new Promise(r=>setTimeout(r,150));
  await db.prepare('INSERT INTO portfolio_hero VALUES(1,?)').bind('{"headline":"Direct"}').run();
  assert.equal((await call('GET','/api/projects?x=1')).data.hero,null,'served from cache');
  await admin('PUT',{section:'order',ids:[]});
  assert.equal((await call('GET','/api/projects')).data.hero.headline,'Direct');
});
run('an enquiry is saved and emailed',{bindings:{RESEND_API_KEY:'re_test',ALERT_EMAIL:'owner@example.com'}},async({call,db,emails,session})=>{
  assert.deepEqual((await call('POST','/api/contact',enquiry)).data,{ok:true});
  await until(async()=>(await db.prepare('SELECT alerted FROM enquiries').first()).alerted===1);
  assert.equal(emails.length,1);
  assert.equal(emails[0].url,'https://api.resend.com/emails');assert.equal(emails[0].auth,'Bearer re_test');
  assert.deepEqual(emails[0].body.to,['owner@example.com']);assert.equal(emails[0].body.reply_to,enquiry.email);
  assert.ok(emails[0].body.text.includes(enquiry.message));
  const admin=await session();const id=(await db.prepare('SELECT id FROM enquiries').first()).id;
  const {data}=await admin('DELETE',{section:'enquiry',id});
  assert.deepEqual(data.enquiries,[]);assert.equal(data.alerts,true);
});
run('a failed alert keeps the enquiry and records the error',{bindings:{RESEND_API_KEY:'re_test',ALERT_EMAIL:'owner@example.com'},mail:()=>new Response('no',{status:500})},async({call,db,login})=>{
  assert.equal((await call('POST','/api/contact',enquiry)).status,200);
  await until(()=>db.prepare('SELECT 1 FROM error_log').first().catch(()=>null));
  const {data}=await login();
  assert.equal(data.enquiries[0].name,'Asha');assert.equal(data.enquiries[0].alerted,0);
  assert.equal(data.errors[0].place,'enquiry alert');assert.match(data.errors[0].message,/500/);
  assert.ok(!JSON.stringify(data.errors).includes('asha'));
});
run('without alert settings the enquiry is still saved',{},async({call,login,emails})=>{
  assert.equal((await call('POST','/api/contact',enquiry)).status,200);
  const {data}=await login();
  assert.equal(data.enquiries.length,1);assert.equal(data.alerts,false);assert.equal(emails.length,0);assert.deepEqual(data.errors,[]);
});
run('bad enquiries, bots and floods are refused',{},async({call,db})=>{
  for(const bad of [{name:''},{email:'nope'},{email:'a@b.co\nBcc: x@y.z'},{message:' '},{message:'x'.repeat(3001)},{name:5}])
    assert.equal((await call('POST','/api/contact',{...enquiry,...bad})).status,400,JSON.stringify(bad).slice(0,60));
  assert.equal((await call('POST','/api/contact',enquiry,{Origin:'https://evil.example'})).status,403);
  assert.equal((await call('GET','/api/contact')).status,405);
  assert.equal((await call('POST','/api/contact',{...enquiry,website:'spam'})).status,200);
  for(let i=0;i<5;i++)assert.equal((await call('POST','/api/contact',enquiry)).status,200);
  assert.equal((await call('POST','/api/contact',enquiry)).status,429);
  assert.equal((await db.prepare('SELECT COUNT(*) n FROM enquiries').first()).n,5);
});
run('a database failure is recorded without exposing details',{},async({call,db,login})=>{
  await login();
  await db.prepare('INSERT INTO portfolio_v1 VALUES(?,?,?)').bind(crypto.randomUUID(),'not json','x').run();
  const res=await call('GET','/api/projects');
  assert.equal(res.status,503);assert.ok(!/JSON|token/i.test(res.data.error));
  const row=await until(()=>db.prepare('SELECT * FROM error_log').first());
  assert.equal(row.place,'GET /api/projects');
});
run('films support partial requests, which iPhones need',{},async({mf,url})=>{
  const file=readFileSync(site+'assets/ai-advertising-paradox.mp4'),size=file.length;
  const get=range=>mf.dispatchFetch(url+'/assets/ai-advertising-paradox.mp4',{headers:range?{Range:range}:{}});
  for(const [range,from,to] of [['bytes=0-1',0,1],['bytes=100-199',100,199],['bytes='+(size-5)+'-',size-5,size-1],['bytes=-10',size-10,size-1],['bytes=5-99999999',5,size-1]]) {
    const res=await get(range),body=Buffer.from(await res.arrayBuffer());
    assert.equal(res.status,206);assert.equal(res.headers.get('Content-Range'),`bytes ${from}-${to}/${size}`);
    assert.ok(body.equals(file.subarray(from,to+1)),range);
  }
  const full=await get();assert.equal(full.status,200);assert.equal(full.headers.get('Accept-Ranges'),'bytes');assert.equal((await full.arrayBuffer()).byteLength,size);
  assert.equal((await get('bytes='+size+'-')).status,416);
  assert.equal((await mf.dispatchFetch(url+'/assets/missing.mp4')).status,404);
});

test('one video can be the promo, and it can be removed',async()=>{
  const s=await start();try{
    const send=await s.session(),promo=async()=>(await s.call('GET','/api/projects')).data.promo;
    assert.equal(await promo(),'base-1');
    const added=(await send('PUT',{url:'https://drive.google.com/file/d/1abcdefghijklmnopqrstuv/view',title:'Reel',kind:'video'})).data.items.find(p=>p.title==='Reel');
    assert.equal((await send('PUT',{section:'promo',id:added.id})).status,200);assert.equal(await promo(),added.id);
    assert.equal((await send('PUT',{section:'promo',id:'nope'})).status,400);
    assert.equal((await s.call('PUT','/api/projects',{section:'promo',id:null})).status,401);
    await send('DELETE',{id:added.id});assert.equal(await promo(),null,'a deleted promo leaves no empty section');
    await send('PUT',{section:'promo',id:'base-1'});assert.equal(await promo(),'base-1');
    await send('PUT',{section:'promo',id:null});assert.equal(await promo(),null);
  }finally{await s.stop()}
});
test('Drive files play through the site only when they are in the portfolio',async()=>{
  const asked=[],id='1abcdefghijklmnopqrstuv';let html=false;
  const s=await start({drive:r=>{asked.push([r.url,r.headers.get('Range')]);
    return html?new Response('<p>Sign in</p>',{headers:{'Content-Type':'text/html'}}):new Response('ab',{status:206,headers:{'Content-Type':'video/mp4','Content-Range':'bytes 0-1/9','Content-Disposition':'attachment','Set-Cookie':'a=b'}})}});
  try{
    const get=()=>s.mf.dispatchFetch(s.url+'/media/'+id+'.mp4',{headers:{Range:'bytes=0-1'}});
    assert.equal((await get()).status,404);assert.equal(asked.length,0);
    await (await s.session())('PUT',{url:'https://drive.google.com/file/d/'+id+'/view',title:'Reel',kind:'video'});
    const res=await get();assert.equal(res.status,206);assert.equal(res.headers.get('Content-Range'),'bytes 0-1/9');
    assert.equal(await res.text(),'ab');assert.equal(asked[0][1],'bytes=0-1');
    assert.equal(res.headers.get('Set-Cookie'),null);assert.equal(res.headers.get('Content-Disposition'),null);
    html=true;const bad=await get();assert.equal(bad.status,404);assert.doesNotMatch(await bad.text(),/Sign in/);
  }finally{await s.stop()}
});
test('a Drive file is the first thing a fresh Worker is asked for',async()=>{
  const {mkdtemp,rm}=await import('node:fs/promises'),{tmpdir}=await import('node:os');
  const persist=await mkdtemp(tmpdir()+'/portfolio-'),id='1abcdefghijklmnopqrstuv';
  try{
    let s=await start({persist});
    try{assert.equal((await (await s.session())('PUT',{url:'https://drive.google.com/file/d/'+id+'/view',title:'Reel',kind:'video'})).status,200)}finally{await s.stop()}
    s=await start({persist,drive:()=>new Response('ab',{headers:{'Content-Type':'video/mp4'}})});
    try{assert.equal((await s.mf.dispatchFetch(s.url+'/media/'+id+'.mp4')).status,200)}finally{await s.stop()}
  }finally{await rm(persist,{recursive:true,force:true})}
});

test('uploads need a session, arrive whole and support partial requests',async()=>{
  const s=await start();try{
    const {data:{token}}=await s.login(),id=crypto.randomUUID(),name='uploads/'+id+'.mp4',P=4*1024*1024;
    const file=new Uint8Array(P+1000).map((_,i)=>i*7%251);file.set([0,0,0,24,...Buffer.from('ftypmp42')]);
    const put=async(part,{n=name,size=file.length,body=file.slice(part*P,(part+1)*P),session=token}={})=>{
      const r=await s.mf.dispatchFetch(s.url+'/api/upload?'+new URLSearchParams({name:n,size,part}),{method:'PUT',headers:{'X-Portfolio-Session':session},body});await r.text();return r.status};
    const get=(headers={},path='/'+name)=>s.mf.dispatchFetch(s.url+path,{headers});
    assert.equal(await put(0,{session:'a'.repeat(64)}),401);
    assert.equal(await put(0,{n:'uploads/'+id+'.html'}),400);
    assert.equal(await put(0,{size:51*1024*1024}),413);
    assert.equal(await put(0,{n:'uploads/'+id+'.jpg'}),400,'content must match the type');
    assert.equal(await put(1),409,'parts arrive in order');
    assert.equal(await put(0),200);assert.equal(await put(0),200,'a repeated part is fine');
    assert.equal((await get()).status,404,'unfinished files are not served');
    const save=(await s.session());
    assert.equal((await save('PUT',{url:name,title:'Film'})).status,400);
    assert.equal(await put(1,{body:file.slice(P,P+10)}),400);
    assert.equal(await put(1),200);
    const full=await get();assert.equal(full.status,200);assert.equal(full.headers.get('Content-Type'),'video/mp4');
    assert.equal(full.headers.get('Content-Length'),String(file.length));
    assert.deepEqual(Buffer.compare(Buffer.from(await full.arrayBuffer()),Buffer.from(file)),0);
    const across=await get({Range:'bytes='+(P-5)+'-'+(P+4)});assert.equal(across.status,206);
    assert.equal(across.headers.get('Content-Range'),'bytes '+(P-5)+'-'+(P+4)+'/'+file.length);
    assert.deepEqual([...new Uint8Array(await across.arrayBuffer())],[...file.slice(P-5,P+5)]);
    const tail=await get({Range:'bytes=-3'});assert.deepEqual([...new Uint8Array(await tail.arrayBuffer())],[...file.slice(-3)]);
    assert.equal((await get({Range:'bytes=99999999-'})).status,416);
    const {status,data}=await save('PUT',{url:name,title:'Film'});assert.equal(status,200);assert.equal(data.items[0].kind,'video');
    // Old files are cleared only when no project uses them.
    await s.db.prepare('UPDATE uploads SET created_ms=0').run();
    const small=()=>put(0,{n:'uploads/'+crypto.randomUUID()+'.mp4',size:100,body:file.slice(0,100)});
    assert.equal(await small(),200);assert.equal((await get()).status,200);
    await save('DELETE',{id:data.items[0].id});assert.equal(await small(),200);
    assert.equal((await get()).status,404);
    const kv=await s.mf.getKVNamespace('MEDIA');assert.ok(!(await kv.list()).keys.some(k=>k.name.includes(id)));
    await s.db.prepare('INSERT INTO uploads VALUES(?,949999950,1,1,?)').bind('uploads/full',Date.now()).run();
    assert.equal(await small(),507);
  }finally{await s.stop()}
});
