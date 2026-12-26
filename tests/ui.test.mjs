import {fileURLToPath} from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {start,KEY,until} from './server.mjs';
const desktop={viewport:{width:1440,height:900}},phone={viewport:{width:390,height:844},hasTouch:true,isMobile:true};
// Stand-in films are only for playback tests: this HTTP/1 server gives the browser six connections, and films use them all.
const run=(name,view,body,films=false)=>test(name,async()=>{
  const s=await start({films}),browser=await chromium.launch(),problems=[];
  const open=async(path='/')=>{
    const page=await (await browser.newContext(view)).newPage();
    page.on('pageerror',e=>problems.push(e.message));
    page.on('console',m=>{if(/Content Security Policy/i.test(m.text()))problems.push(m.text())});
    page.on('dialog',d=>d.accept());
    const loaded=page.waitForResponse(r=>r.url().endsWith('/api/projects'),{timeout:8000}).catch(()=>{});
    await page.goto(s.url+path);if(path==='/')await loaded;
    return page;
  };
  try{await body({...s,open});assert.deepEqual(problems,[])}finally{await browser.close();await s.stop()}
});
const playing=page=>page.evaluate(()=>[...document.querySelectorAll('video')].map((v,i)=>v.paused?'':i+(v.muted?' muted':' sound')).filter(Boolean).join());
const plays=(page,want)=>until(async()=>await playing(page)===want).catch(async()=>assert.equal(await playing(page),want));
const labels=page=>page.evaluate(()=>[...new Set([...document.querySelectorAll('.clip-sound span')].map(n=>n.textContent))].join());
const perRow=page=>page.evaluate(()=>{const t=[...document.querySelectorAll('.grid .card:not([hidden])')].map(c=>c.getBoundingClientRect().top);return t.filter(x=>x===t[0]).length});

run('desktop: hover plays, and one sound setting covers every video',desktop,async({open})=>{
  const page=await open();await plays(page,'0 muted');assert.equal(await perRow(page),2);
  await page.click('[data-group=video]');
  const clip=n=>page.locator('.grid .card:not([hidden]) .clip-frame').nth(n);
  const hover=async n=>{await clip(n).scrollIntoViewIfNeeded();await clip(n).hover({position:{x:60,y:200}})};
  await hover(0);await plays(page,'1 muted');
  await hover(1);await plays(page,'2 muted');
  await clip(1).locator('button').click();await plays(page,'2 sound');assert.equal(await labels(page),'Mute');
  await hover(0);await plays(page,'1 sound');
  await clip(0).locator('button').click();await plays(page,'1 muted');assert.equal(await labels(page),'Play sound');
  await hover(1);await plays(page,'2 muted');
},true);
run('phone: one project per row, menu, muted playback and no sideways scroll',phone,async({open})=>{
  const page=await open();assert.equal(await perRow(page),1);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.tap('#navToggle');assert.ok(await page.isVisible('#navPanel'));await page.keyboard.press('Escape');
  await page.evaluate(()=>document.querySelector('.grid .clip-frame').scrollIntoView({block:'center',behavior:'instant'}));
  await plays(page,'1 muted');
},true);
run('show all and filters',desktop,async({open})=>{
  const page=await open();const count=()=>page.locator('.grid .card:visible').count();
  assert.equal(await count(),6);await page.click('#showAll');assert.equal(await count(),15);
  await page.click('[data-group=video]');assert.equal(await count(),6);
},true);
run('a visitor enquiry reaches the editor, and order changes reach the site',desktop,async({open})=>{
  const page=await open();
  await page.fill('#enquiryName','<b>Asha</b>');await page.fill('#enquiryEmail','asha@example.com');await page.fill('#enquiryMessage','I sell tea.');
  await page.click('#enquiry button');await page.getByText('your enquiry has been sent').waitFor();
  assert.equal(await page.inputValue('#enquiryMessage'),'');
  const admin=await open('/Ankush');
  await admin.fill('#username','ankush');await admin.fill('#key',KEY);await admin.click('#login button');
  await admin.waitForSelector('#inbox:visible');
  assert.match(await admin.innerText('#enquiries'),/<b>Asha<\/b>/);assert.ok(await admin.isVisible('#alertHelp'));
  const up=()=>admin.getByRole('button',{name:'Move Your Ad Has 3 Seconds up',exact:true});
  await up().click();assert.ok(await up().isDisabled());
  await admin.getByRole('button',{name:/Delete enquiry/}).click();await admin.getByText('Enquiry deleted.').waitFor();
  assert.ok(await admin.isVisible('#saveOrder'),'unsaved order is kept');
  await admin.click('#saveOrder');await admin.getByText('Saved. Your site').waitFor();assert.ok(!await admin.isVisible('#saveOrder'));
  const after=await open();
  assert.equal(await after.locator('.grid .card h3').first().textContent(),'Your Ad Has 3 Seconds');
  assert.equal(await after.locator('#feature h3').textContent(),'The AI Advertising Paradox');
});
run('hiding the top film widens the hero',desktop,async({open,session})=>{
  const admin=await session();await admin('PUT',{id:'base-1',url:'assets/ai-advertising-paradox.mp4',title:'x',hidden:true});
  const page=await open();await page.locator('.hero-grid.solo').waitFor();assert.equal(await page.locator('#feature').count(),0);
});
run('projects are deleted in one click and can be undone',phone,async({open,call,session})=>{
  const add=await session();await add('PUT',{url:'https://example.com/work',title:'My link'});
  const page=await open('/Ankush');let asked=0;page.on('dialog',()=>asked++);
  await page.fill('#username','ankush');await page.fill('#key',KEY);await page.click('#login button');await page.waitForSelector('#panel:visible');
  const titles=async()=>(await call('GET','/api/projects')).data.items.map(p=>p.title);
  const press=name=>page.getByRole('button',{name,exact:true}).click();
  await press('Delete My link');await page.getByText('Deleted “My link”.').waitFor();
  assert.ok(!(await titles()).includes('My link'));
  await press('Undo');await page.getByText('Restored “My link”.').waitFor();
  assert.equal((await titles())[0],'My link');
  await press('Move Stop The Skip up'); // An order that is not saved yet survives a delete.
  await press('Delete Gear Mein Kyun?');await page.getByText('Deleted “Gear Mein Kyun?”.').waitFor();
  assert.ok(!(await titles()).includes('Gear Mein Kyun?'));assert.ok(await page.isVisible('#saveOrder'));
  assert.ok(await page.evaluate(()=>scrollY>300),'the page stays where it was');
  let seen;
  await until(async()=>{
    seen=await page.evaluate(()=>{
      const box=s=>document.querySelector(s).getBoundingClientRect(),n=box('#message'),b=box('#orderTools'),v=visualViewport;
      return {note:[n.top,n.bottom],bar:[b.top,b.bottom],height:innerHeight,visual:[v.offsetLeft,v.offsetTop,v.width,v.height,v.scale]};
    });
    return seen.note[0]>=0&&seen.note[1]<=seen.bar[0]&&seen.bar[1]<=seen.height+1;
  }).catch(()=>assert.fail('message and order bar are not both visible: '+JSON.stringify(seen)));
  await page.click('#removedTotal');await press('Restore Gear Mein Kyun?');await page.getByText('Restored “Gear Mein Kyun?”.').waitFor();
  assert.ok((await titles()).includes('Gear Mein Kyun?'));
  assert.equal(asked,0);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(process.env.SHOT){await press('Delete Forgot Santa?');await page.getByText('Deleted “Forgot').waitFor();await page.screenshot({path:process.env.SHOT})}
});

run('phone: Drive videos use one mute button, keep the sound choice and stop on scroll',phone,async({open,session})=>{
  const add=await session();
  for(const id of ['1Q-e2sAY_nrzimpGAbO72jaJRF92gnd7n','1tMhCpGDr6ai_AVp-ys-48IzM5hNnXKvJ','1gUQBrCFYst8qBKbzKEeEKcgYpFcemGt6'])
    await add('PUT',{url:'https://drive.google.com/file/d/'+id+'/view',title:'Film '+id.slice(0,3),kind:'video'});
  const admin=await open('/Ankush');
  await admin.fill('#username','ankush');await admin.fill('#key',KEY);await admin.click('#login button');await admin.waitForSelector('#panel:visible');
  await admin.getByRole('button',{name:'Set as promo: Film 1Q-',exact:true}).click();await admin.getByText('is now your promo.').waitFor();
  const page=await open();
  assert.equal(await page.locator('#feature h3').textContent(),'Film 1Q-');
  assert.equal(await page.locator('#feature .clip-frame button').count(),1);
  assert.equal(await page.locator('iframe').count(),0);assert.equal(await page.locator('video[controls]').count(),0);
  const show=sel=>page.evaluate(s=>document.querySelector(s).scrollIntoView({block:'center',behavior:'instant'}),sel);
  const first='.grid .card:nth-child(1) .clip-frame',second='.grid .card:nth-child(2) .clip-frame';
  await show(first);await plays(page,'1 muted');
  await page.tap(first+' button');await plays(page,'1 sound');assert.equal(await labels(page),'Mute');
  await show(second);await plays(page,'2 sound');
  await page.tap(second+' button');await plays(page,'2 muted');assert.equal(await labels(page),'Play sound');
  await show(first);await plays(page,'1 muted');
  await show('#enquiry');await plays(page,'');
});
run('the editor fits small phones',{viewport:{width:320,height:700},hasTouch:true,isMobile:true},async({open})=>{
  const page=await open('/Ankush');
  await page.fill('#username','ankush');await page.fill('#key',KEY);await page.click('#login button');await page.waitForSelector('#panel:visible');
  // A page that is too wide also widens innerWidth, so compare with the real screen.
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
});

run('a video uploaded on a phone goes live in the site player',phone,async({open,mf})=>{
  const admin=await open('/Ankush');
  await admin.fill('#username','ankush');await admin.fill('#key',KEY);await admin.click('#login button');await admin.waitForSelector('#panel:visible');
  await admin.setInputFiles('#file',{name:'notes.txt',mimeType:'text/plain',buffer:Buffer.from('hello')});
  assert.match(await admin.innerText('#uploadStatus'),/does not work/);
  let dropped=0;
  await admin.route('**/api/upload?*part=1*',r=>dropped++?r.continue():r.abort());
  await admin.setInputFiles('#file',fileURLToPath(new URL('../site/assets/ai-advertising-paradox.mp4',import.meta.url)));
  await admin.getByText('Uploaded. Check the title').waitFor();assert.equal(dropped,2,'a dropped part is sent again');
  assert.equal(await admin.inputValue('#title'),'ai advertising paradox');
  await admin.fill('#title','My upload');await admin.click('#save');await admin.getByText('Saved. Your site').waitFor();
  await admin.getByRole('button',{name:'Set as promo: My upload',exact:true}).click();await admin.getByText('is now your promo.').waitFor();
  const page=await open();
  assert.equal(await page.locator('#feature h3').textContent(),'My upload');
  assert.match(await page.locator('#feature video').getAttribute('poster'),/^uploads\/.+\.jpg$/);
  await page.evaluate(()=>document.querySelector('#feature .clip-frame').scrollIntoView({block:'center',behavior:'instant'}));
  await plays(page,'0 muted');
  await until(()=>page.evaluate(()=>document.querySelector('#feature video').currentTime>.2));
  if(process.env.SHOT_UPLOAD){await page.screenshot({path:process.env.SHOT_UPLOAD+'2.png'});await admin.evaluate(()=>document.querySelector('#uploadBox').scrollIntoView());await admin.screenshot({path:process.env.SHOT_UPLOAD+'1.png'})}
});
