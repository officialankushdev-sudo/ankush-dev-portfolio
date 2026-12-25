import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {site} from './server.mjs';
const read=name=>readFileSync(site+name,'utf8');
test('index.html matches projects.json',()=>{
  execFileSync(process.execPath,[fileURLToPath(new URL('../scripts/build-page.mjs',import.meta.url)),'--check']);
});
test('projects.json is valid and the only copy of the list',()=>{
  const projects=JSON.parse(read('projects.json'));
  assert.equal(new Set(projects.map(p=>p.id)).size,projects.length);
  for(const p of projects){
    for(const k of ['id','url','title','tag','description','cover'])assert.ok(p[k],p.id+' needs '+k);
    assert.match(p.id,/^base-\d+$/);assert.ok(['video','image'].includes(p.kind));
    for(const f of ['_worker.js','app.js','admin.js'])assert.ok(!read(f).includes(p.url),p.url+' repeated in '+f);
  }
  assert.ok(read('admin.js').includes("featured='"+projects[0].id+"'"));
});
test('the editor default text matches the page',()=>{
  const hero=JSON.parse(read('admin.js').match(/const originalHero=(\{.*?\});/)[1]);
  const page=read('index.html');
  for(const [k,v] of Object.entries(hero))assert.ok(page.includes('>'+v+'</span>'),k);
});
test('pages have no inline scripts, which the security policy blocks',()=>{
  for(const f of ['index.html','Ankush.html','404.html'])assert.ok(!/<script(?![^>]*\ssrc=)|\son\w+=/i.test(read(f)),f);
});
