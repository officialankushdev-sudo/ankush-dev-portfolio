const el=id=>document.getElementById(id);
const originalHero={"headline": "Your ad has 3 seconds.", "accent": "I make them count.", "subtext": "I’m Ankush Dev. I create ads that stop the scroll and content that turns attention into enquiries.", "mobile": "I help brands stop the skip with content strategy and digital marketing, so attention turns into enquiries, not just views."};
let savedHero=originalHero;
const heroKeys=['headline','accent','subtext','mobile'];
function sampleHero(){
  const separate=el('separate').checked;
  el('mobileLabel').hidden=!separate;el('mobile').required=separate;
  el('sampleTitle').textContent=el('headline').value;
  el('sampleAccent').textContent=el('accent').value;
  el('sampleText').textContent=el(separate&&el('sampleDevice').value==='Mobile'?'mobile':'subtext').value;
}
function fillHero(data){
  heroKeys.forEach(k=>el(k).value=data[k]);
  el('separate').checked=!!data.mobile;
  el('heroStatus').textContent='';
  sampleHero();
}
el('heroForm').oninput=e=>{
  sampleHero();
  if(e.target.id!=='sampleDevice')el('heroStatus').textContent='Unsaved changes';
};
el('undoHero').onclick=()=>fillHero(savedHero);
el('defaults').onclick=()=>{fillHero(originalHero);el('heroStatus').textContent='Original text loaded. Choose Save hero to apply it.'};
el('heroForm').onsubmit=e=>{
  e.preventDefault();
  const payload={section:'hero'};
  heroKeys.forEach(k=>payload[k]=el(k).value.trim());
  if(!el('separate').checked)payload.mobile='';
  else if(!payload.mobile){el('heroStatus').textContent='Enter mobile subtext or turn off the separate mobile text.';return}
  request('PUT',payload);
};
el('restoreBase').onclick=()=>{
  if(current&&confirm('Discard edits and restore the original card?'))request('DELETE',{id:current.id});
};
const fields=['url','title','tag','poster','description','mode'];
let timer,session='',current=null,busy=false;
function notice(text='',bad=false) {
  el('message').textContent=text;
  el('message').className=bad?'bad':'';
  if(text) window.scrollTo(0,0);
}
function edit(p=null) {
  current=p;
  el('edit').reset();
  if(p) fields.forEach(f=>el(f).value=p[f]||(f==='mode'?'auto':''));
  el('hide').checked=!!p?.hidden;
  el('heading').textContent=p?'Edit project':'Add a project';
  el('save').textContent=p?'Save changes':'Publish';
  el('cancel').hidden=!p;
  el('restoreBase').hidden=!p||!p.id.startsWith('base-')||!!p.original;
  el('remove').hidden=!p;
  el('remove').textContent=p?.id.startsWith('base-')?(p.hidden?'Restore to portfolio':'Remove from portfolio'):'Delete';
  window.scrollTo(0,0);
}
function draw(items) {
  el('total').textContent='Projects ('+items.length+')';
  el('rows').replaceChildren();
  for(const p of items) {
    const row=document.createElement('div'),info=document.createElement('div'),status=document.createElement('small'),button=document.createElement('button');
    row.className='row';info.textContent=p.title;
    status.textContent=(p.hidden?'Hidden · ':'')+(p.original?'Original · ':'')+p.kind;
    button.textContent='Edit';button.onclick=()=>{notice();edit(p)};
    info.append(status);row.append(info,button);el('rows').append(row);
  }
}
function signOut() {
  clearTimeout(timer);
  if(session)fetch('/api/projects',{method:'DELETE',headers:{'X-Portfolio-Session':session,'X-Sign-Out':'1'},keepalive:true,redirect:'error'}).catch(()=>{});
  session='';el('heroBox').hidden=true;el('heroBox').open=false;el('login').reset();el('login').hidden=false;
  el('toolbar').hidden=el('panel').hidden=true;
  el('rows').replaceChildren();edit();notice();
}
async function request(method,payload) {
  if(busy) return;
  const auth=method==='POST'?{'X-Portfolio-Login':btoa(Array.from(new TextEncoder().encode(JSON.stringify([el('username').value.trim(),el('key').value])),b=>String.fromCharCode(b)).join(''))}:{'X-Portfolio-Session':session};
  if(el('setup'))auth['X-Setup-Code']=el('setup').value.trim();
  const savingHero=payload?.section==='hero';
  busy=true;
  if(savingHero){notice();el('heroStatus').textContent='Saving…'}else notice('Connecting…');
  document.querySelectorAll('button,input,textarea,select').forEach(b=>b.disabled=true);
  try {
    const res=await fetch('/api/projects',{method,headers:{...auth,'Content-Type':'application/json'},body:JSON.stringify(payload),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
    if(!res.headers.get('content-type')?.includes('application/json')) throw new Error('The portfolio API is missing. Deploy the complete site folder on Cloudflare Pages.');
    const data=await res.json();
    if(res.status===401) signOut();
    if(!res.ok) throw new Error(data.error||'Request failed.');
    el('login').hidden=true;el('key').value='';el('panel').hidden=el('toolbar').hidden=false;
    if(savingHero){
      savedHero=data.hero;fillHero(savedHero);
      el('heroStatus').textContent='Saved. Refresh the portfolio to see your new text.';
      return;
    }
    if(method==='POST'){
      session=data.token;
      timer=setTimeout(()=>{signOut();notice('Session expired. Sign in again.')},1800000);
      savedHero=data.hero||originalHero;
      fillHero(savedHero);el('heroBox').hidden=false;
    }
    draw(data.items);edit();
    notice(method==='POST'?'':'Saved. Refresh your portfolio to see the update.');
  } catch(e) {if(savingHero)el('heroStatus').textContent='Could not save. Your edits are still here.';notice(e.message||'Check the connection and sign in again.',true)}
  finally {busy=false;document.querySelectorAll('button,input,textarea,select').forEach(b=>b.disabled=false)}
}
el('login').onsubmit=e=>{e.preventDefault();request('POST',{})};
el('logout').onclick=signOut;
el('cancel').onclick=()=>{notice();edit()};
el('url').onchange=()=>{
  if(current && current.url!==el('url').value.trim() && el('poster').value===current.poster) el('poster').value='';
};
el('edit').onsubmit=e=>{
  e.preventDefault();
  const item={id:current?.id,hidden:el('hide').checked};
  fields.forEach(f=>item[f]=el(f).value.trim());
  request('PUT',item);
};
el('remove').onclick=()=>{
  if(!current) return;
  if(current.id.startsWith('base-')){
    if(confirm((current.hidden?'Restore ':'Remove from the portfolio? ')+current.title))
      request('PUT',{...current,hidden:!current.hidden});
    return;
  }
  if(confirm('Delete '+current.title+'?')) request('DELETE',{id:current.id});
};
window.addEventListener('pagehide',signOut);
if(location.protocol==='file:') {
  notice('Open /Ankush on your deployed Cloudflare Pages site to sign in.',true);
  el('login').hidden=true;
}
