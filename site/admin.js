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
function notice(text='',bad=false,stay=false) {
  el('message').textContent=text;
  el('message').className=bad?'bad':'';
  if(text&&!stay) window.scrollTo(0,0);
}
function edit(p=null) {
  current=p;
  el('edit').reset();uploadNote();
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
const make=(type,text,cls)=>{const n=document.createElement(type);if(text)n.textContent=text;if(cls)n.className=cls;return n};
let savedItems=[],items=[];
let promo=null; // The one video shown above the work, if any.
function draw() {
  el('orderTools').hidden=items.every((p,i)=>p.id===savedItems[i].id);
  const movable=items.filter(p=>p.id!==promo&&!p.hidden),removed=items.filter(p=>p.hidden);
  el('total').textContent='Projects ('+(items.length-removed.length)+')';
  el('removedBox').hidden=!removed.length;
  el('removedTotal').textContent='Removed from your site ('+removed.length+')';
  const line=p=>{
    const row=make('div','','row'),info=make('div',p.title),moves=make('div','','moves');
    info.append(make('small',(p.id===promo?'Promo · above your work · ':'')+(p.original?'Original · ':'')+p.kind));
    if(movable.includes(p)) for(const [text,label,step] of [['↑','up',-1],['↓','down',1]]) {
      const b=make('button',text),to=movable[movable.indexOf(p)+step];
      b.type='button';b.disabled=!to;b.dataset.move=p.id+step;b.setAttribute('aria-label','Move '+p.title+' '+label);
      b.onclick=()=>{
        const at=items.indexOf(to);
        items=items.filter(q=>q!==p);items.splice(at,0,p);draw();
        const again=[...document.querySelectorAll('[data-move]')].find(n=>n.dataset.move===p.id+step);
        if(again&&!again.disabled)again.focus();
      };
      moves.append(b);
    }
    const change=make('button','Edit');change.type='button';change.onclick=()=>{notice();edit(p)};
    const quick=make('button',p.hidden?'Restore':'Delete',p.hidden?'':'delete');quick.type='button';
    quick.setAttribute('aria-label',(p.hidden?'Restore ':'Delete ')+p.title);
    quick.onclick=()=>p.hidden?restore(p):quickDelete(p);
    if(p.kind==='video'&&!p.hidden) {
      const star=make('button',p.id===promo?'Remove promo':'Set as promo');star.type='button';
      star.setAttribute('aria-label',star.textContent+': '+p.title);
      star.onclick=()=>request('PUT',{section:'promo',id:p.id===promo?null:p.id},{text:p.id===promo?'Promo removed.':'“'+p.title+'” is now your promo.'});
      moves.append(star);
    }
    moves.append(change,quick);row.append(info,moves);
    return row;
  };
  el('rows').replaceChildren(...items.filter(p=>!p.hidden).map(line));
  el('removed').replaceChildren(...removed.map(line));
}
// Original projects are part of the site files, so deleting one hides it. Added projects leave the database.
const restore=p=>request('PUT',{...p,hidden:false},{text:'Restored “'+p.title+'”.'});
const quickDelete=p=>request(...p.id.startsWith('base-')?['PUT',{...p,hidden:true}]:['DELETE',{id:p.id}],{text:'Deleted “'+p.title+'”.',id:p.id,undo:()=>restore(p)});
el('undoOrder').onclick=()=>{items=[...savedItems];draw()};
el('saveOrder').onclick=()=>request('PUT',{section:'order',ids:items.map(p=>p.id)});
const when=ms=>new Date(ms).toLocaleString([],{dateStyle:'medium',timeStyle:'short'});
function drawInbox({enquiries,errors,alerts}) {
  el('inbox').hidden=false;
  el('enquiryTotal').textContent='Enquiries ('+enquiries.length+')';
  el('alertHelp').hidden=alerts;
  el('enquiries').replaceChildren(...enquiries.map(q=>{
    const row=make('div','','row'),info=make('div',q.name),mail=make('a',q.email),remove=make('button','Delete');
    mail.href='mailto:'+encodeURIComponent(q.email).replace('%40','@');
    const line=make('small',when(q.created_ms)+(alerts&&!q.alerted?' · no email alert sent':'')+' · ');line.append(mail);
    info.append(line,make('p',q.message,'message'));
    remove.type='button';remove.setAttribute('aria-label','Delete enquiry from '+q.name);
    remove.onclick=()=>{if(confirm('Delete the enquiry from '+q.name+'?'))request('DELETE',{section:'enquiry',id:q.id})};
    row.append(info,remove);
    return row;
  }));
  if(!enquiries.length)el('enquiries').append(make('p','No enquiries yet.'));
  el('errorBox').hidden=!errors.length;
  el('errors').replaceChildren(...errors.map(e=>make('small',when(e.created_ms)+' · '+e.place+' · '+e.message)));
}
function signOut() {
  stopUpload?.();
  clearTimeout(timer);
  if(session)fetch('/api/projects',{method:'DELETE',headers:{'X-Portfolio-Session':session,'X-Sign-Out':'1'},keepalive:true,redirect:'error'}).catch(()=>{});
  session='';el('heroBox').hidden=true;el('heroBox').open=false;el('login').reset();el('login').hidden=false;
  el('toolbar').hidden=el('panel').hidden=el('inbox').hidden=true;
  el('enquiries').replaceChildren();el('errors').replaceChildren();items=savedItems=[];
  el('rows').replaceChildren();edit();notice();
}
async function request(method,payload,quick) {
  if(busy) return;
  const auth=method==='POST'?{'X-Portfolio-Login':btoa(Array.from(new TextEncoder().encode(JSON.stringify([el('username').value.trim(),el('key').value])),b=>String.fromCharCode(b)).join(''))}:{'X-Portfolio-Session':session};
  if(el('setup'))auth['X-Setup-Code']=el('setup').value.trim();
  const savingHero=payload?.section==='hero';
  busy=true;let done;
  if(savingHero){notice();el('heroStatus').textContent='Saving…'}else notice(quick?'Saving…':'Connecting…',false,!!quick);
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
      el('heroStatus').textContent='Saved. Your site shows the new text within a minute.';
      return;
    }
    if(method==='POST'){
      session=data.token;
      timer=setTimeout(()=>{signOut();notice('Session expired. Sign in again.')},1800000);
      savedHero=data.hero||originalHero;
      fillHero(savedHero);el('heroBox').hidden=false;
    }
    // Deleting from a list keeps an order that has not been saved yet.
    const place=(quick||payload.section==='enquiry')&&!el('orderTools').hidden?new Map(items.map((p,i)=>[p.id,i])):null;
    savedItems=data.items;items=[...savedItems];promo=data.promo;
    if(place)items.sort((a,b)=>(place.get(a.id)??-1)-(place.get(b.id)??-1));
    drawInbox(data);
    done=()=>{draw();
      if(quick) {
        if(current&&current.id===payload.id){const y=scrollY;edit();scrollTo(0,y)}
        notice(quick.text,false,true);
        if(quick.undo){const b=make('button','Undo');b.type='button';b.onclick=quick.undo;el('message').append(' ',b)}
        return;
      }
      if(payload.section==='enquiry'){notice('Enquiry deleted.');return}edit();notice(method==='POST'?'':'Saved. Your site shows the change within a minute.')};
  } catch(e) {if(savingHero)el('heroStatus').textContent='Could not save. Your edits are still here.';notice(e.message||'Check the connection and sign in again.',true,!!quick&&!!session)}
  finally {busy=false;document.querySelectorAll('button,input,textarea,select').forEach(b=>b.disabled=false);if(done)done();else if(session)draw()}
}
// Uploads go straight to the site's own storage, in parts, so a weak connection only repeats one part.
const PART=4*1024*1024,MAX_FILE=50*1024*1024,uploadHelp=el('uploadStatus').textContent;
let stopUpload=null;
function uploadNote(text=uploadHelp,bad=false) {el('uploadStatus').textContent=text;el('uploadStatus').className=bad?'bad':''}
const extensions={'video/mp4':'mp4','video/quicktime':'mp4','video/webm':'webm','image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
// iPhones and some editors save HEVC (H.265), which many phones and PCs cannot play.
async function isHEVC(file) {
  for(let at=0;at+16<=file.size;) {
    const head=new DataView(await file.slice(at,at+16).arrayBuffer());
    let size=head.getUint32(0);
    const type=String.fromCharCode(...new Uint8Array(head.buffer,4,4));
    if(size===1)size=Number(head.getBigUint64(8));
    if(size===0)size=file.size-at;
    if(size<8)return false;
    if(type==='moov')return /hvc1|hev1/.test(new TextDecoder('latin1').decode(await file.slice(at,at+Math.min(size,8e6)).arrayBuffer()));
    at+=size;
  }
  return false;
}
// Takes a cover picture from the video itself. Returns null if this device cannot play the file.
async function coverOf(file) {
  const v=document.createElement('video'),url=URL.createObjectURL(file);
  const event=name=>new Promise((yes,no)=>{const t=setTimeout(()=>no(new Error('slow')),12000);v.addEventListener(name,()=>{clearTimeout(t);yes()},{once:true});v.addEventListener('error',()=>{clearTimeout(t);no(new Error('unplayable'))},{once:true})});
  try {
    v.muted=true;v.playsInline=true;v.preload='auto';
    const loaded=event('loadeddata');v.src=url;v.load();await loaded;
    const seeked=event('seeked');v.currentTime=Math.min(1.5,(v.duration||0)/2);await seeked;
    const scale=Math.min(1,1200/Math.max(v.videoWidth,v.videoHeight)),c=document.createElement('canvas');
    c.width=Math.round(v.videoWidth*scale);c.height=Math.round(v.videoHeight*scale);
    c.getContext('2d').drawImage(v,0,0,c.width,c.height);
    return await new Promise(done=>c.toBlob(done,'image/jpeg',.84));
  } catch {return null}
  finally {v.removeAttribute('src');v.load();URL.revokeObjectURL(url)}
}
async function sendFile(blob,name,progress,state) {
  for(let part=0;part*PART<blob.size;part++) {
    const piece=blob.slice(part*PART,(part+1)*PART);
    for(let attempt=1;;attempt++) {
      if(state.stopped)throw new Error('Upload cancelled.');
      const {status,data}=await new Promise(done=>{
        const x=state.xhr=new XMLHttpRequest();
        x.open('PUT','/api/upload?'+new URLSearchParams({name,size:blob.size,part}));
        x.setRequestHeader('X-Portfolio-Session',session);x.setRequestHeader('Content-Type','application/octet-stream');
        x.timeout=180000;x.responseType='json';
        x.upload.onprogress=e=>progress(part*PART+Math.min(e.loaded,piece.size));
        x.onloadend=()=>done({status:x.status,data:x.response});
        x.send(piece);
      });
      if(status===200)break;
      if(state.stopped)throw new Error('Upload cancelled.');
      if(status===401)throw Object.assign(new Error(data?.error||'Sign in again.'),{signedOut:true});
      if((status>=400&&status<500)||status===507||attempt===4)throw new Error(data?.error||'The connection was lost. Please try again.');
      uploadNote('Weak connection. Trying again…');
      await new Promise(r=>setTimeout(r,1000*attempt));
    }
    progress(Math.min(blob.size,(part+1)*PART));
  }
}
el('pick').onclick=()=>el('file').click();
el('file').onchange=async()=>{
  const file=el('file').files[0];el('file').value='';
  if(!file||busy||!session)return;
  const type=file.type||{mp4:'video/mp4',m4v:'video/mp4',mov:'video/quicktime',webm:'video/webm'}[file.name.split('.').pop().toLowerCase()],ext=extensions[type];
  if(!ext){uploadNote('This file type does not work. Use MP4, WebM, JPG, PNG or WebP.',true);return}
  if(file.size>MAX_FILE){uploadNote('This file is '+Math.ceil(file.size/1048576)+' MB. The limit is 50 MB, so export it smaller, for example in 1080p or 720p.',true);return}
  const state={},id=crypto.randomUUID(),video=type.startsWith('video/'),others=[...document.querySelectorAll('button:not(#stopUpload)')];
  busy=true;others.forEach(b=>b.disabled=true);
  stopUpload=()=>{state.stopped=true;state.xhr?.abort()};
  el('stopUpload').hidden=el('progress').hidden=false;el('pick').hidden=true;el('progress').value=0;
  uploadNote('Preparing '+file.name+'…');
  let failed;
  try {
    const cover=video?await coverOf(file):null,risky=video&&ext==='mp4'&&await isHEVC(file).catch(()=>false);
    const total=file.size+(cover?.size||0),show=sent=>{el('progress').value=sent/total*100;uploadNote('Uploading '+file.name+' · '+Math.floor(sent/total*100)+'%')};
    const name='uploads/'+id+'.'+ext,poster='uploads/'+id+(video?'.jpg':'');
    await sendFile(file,name,show,state);
    if(cover)await sendFile(cover,poster,n=>show(file.size+n),state);
    el('url').value=name;el('mode').value='auto';el('poster').value=cover?poster:'';
    if(!el('title').value)el('title').value=file.name.replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ').slice(0,100);
    const format=risky?' But it uses the HEVC format, which many phones cannot play. Exporting it as H.264 is safer.':video&&!cover?' But this device could not play it, so visitors may not be able to either. MP4 (H.264) is safest.':'';
    uploadNote('Uploaded.'+format+' Check the title, then tap '+el('save').textContent+'.',!!format);
  } catch(e) {failed=e;uploadNote(e.message,true)}
  finally {
    busy=false;stopUpload=null;others.forEach(b=>b.disabled=false);
    el('stopUpload').hidden=el('progress').hidden=true;el('pick').hidden=false;
    if(failed?.signedOut&&session){signOut();notice(failed.message,true)}
    else if(session)draw();
  }
};
el('stopUpload').onclick=()=>stopUpload?.();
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
