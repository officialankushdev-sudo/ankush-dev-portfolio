// Writes the project cards from site/projects.json into site/index.html.
// Run after editing projects.json: node scripts/build-page.mjs   (--check only reports whether it is up to date)
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const file=name=>fileURLToPath(new URL('../site/'+name,import.meta.url));
const esc=s=>String(s).replace(/[&<>"\n]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\n':'&#10;'})[c]);
const card=p=>{
  const media=p.kind==='video'
    ?`<video src="${esc(p.url)}"${p.poster?` poster="${esc(p.poster)}"`:''} muted playsinline preload="none" aria-label="${esc(p.title)}"></video>`
    :`<img src="${esc(p.url)}" alt="${esc(p.title)}" loading="lazy">`;
  return `<article class="card" data-id="${esc(p.id)}" data-cover="${esc(p.cover)}">${media}<div class="card-body"><p class="tag">${esc(p.tag)}</p><h3>${esc(p.title)}</h3><p>${esc(p.description)}</p></div></article>`;
};
const projects=JSON.parse(readFileSync(file('projects.json'),'utf8'));
const before=readFileSync(file('index.html'),'utf8');
let page=before;
for(const [name,list] of [['featured',projects.slice(0,1)],['projects',projects.slice(1)]]) {
  const block=new RegExp(`(<!-- ${name}:start[^>]*-->)[\\s\\S]*?(<!-- ${name}:end -->)`);
  if(!block.test(page)) throw new Error('Missing '+name+' markers in index.html');
  page=page.replace(block,(_,start,end)=>start+'\n'+list.map(card).join('\n')+'\n'+end);
}
if(page===before) console.log('index.html is up to date');
else if(process.argv.includes('--check')) {console.error('index.html is out of date. Run: node scripts/build-page.mjs');process.exit(1)}
else {writeFileSync(file('index.html'),page);console.log('index.html updated')}
