(() => {
  const $ = s => document.querySelector(s);
  const menu=$('#navPanel'), toggle=$('#navToggle');
  function openMenu(on){
    menu.hidden=!on;
    toggle.setAttribute('aria-expanded',String(on));
    toggle.setAttribute('aria-label',on?'Close menu':'Open menu');
  }
  toggle.addEventListener('click',()=>openMenu(menu.hidden));
  document.addEventListener('click',e=>{if(!toggle.contains(e.target))openMenu(false)});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden){openMenu(false);toggle.focus()}});
  document.addEventListener('focusin',e=>{if(!e.target.closest('.top'))openMenu(false)});
  const grid=$('.grid'), filters=[...document.querySelectorAll('[data-group]')];
  // The first film sits in the hero; every other card is in the grid.
  const feature=$('#feature'), more=$('.more'), PAGE=6;
  const allCards=()=>[...feature.children,...grid.children];
  const base=allCards();
  let expanded=false;
  base.forEach(c=>c.dataset.kind=c.querySelector('video')?'video':'image');
  let selection='all';
  function applyFilter() {
    const cards=[...grid.children];
    for (const b of filters) b.hidden=b.dataset.group!=='all' && !cards.some(c=>c.dataset.kind===b.dataset.group);
    if(filters.find(b=>b.dataset.group===selection)?.hidden) selection='all';
    scheduleClip();
    filters.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.group===selection)));
    let shown=0;
    cards.forEach(c=>{
      const match=selection==='all' || c.dataset.kind===selection;
      if(match)shown++;
      c.hidden=!match || (!expanded && shown>PAGE);
      if(c.hidden) {
        c.querySelector('video')?.pause();
        const player=c.querySelector('iframe');
        if(player && player.dataset.playing) {player.src=player.src;delete player.dataset.playing}
      }
    });
    more.hidden=expanded || shown<=PAGE;
    $('#showAll').textContent='Show all '+shown;
  }
  $('#showAll').onclick=()=>{
    const next=[...grid.children].filter(c=>c.hidden && (selection==='all' || c.dataset.kind===selection))[0];
    expanded=true;applyFilter();
    if(next){next.tabIndex=-1;next.focus({preventScroll:true})}
  };
  filters.forEach(b=>b.onclick=()=>{selection=b.dataset.group;applyFilter()});
  const node=(type,cls,value)=>{
    const el=document.createElement(type);
    if(cls) el.className=cls;
    if(value) el.textContent=value;
    return el;
  };
  // Typographic covers are shown only when a file is unavailable or a link has no image.
  const themes=[ // background, text, shape
    ['#10120f','#f4f6ee','#c6fb42'],
    ['#e4e8da','#10120f','#c9d0ba'],
    ['#c6fb42','#10120f','#a9dd25'],
    ['#2d3a22','#eef4df','#43552f']
  ];
  function artwork(c,link=false) {
    const n=Number(c.dataset.id?.split('-')[1])-1, i=Number.isInteger(n)?n:3;
    const a=node('div','art'), [paper,fg,mark]=themes[i%themes.length];
    a.style.cssText='--paper:'+paper+';--fg:'+fg+';--mark:'+mark;
    a.setAttribute('aria-hidden','true');
    const shape=c.dataset.kind==='video'
      ?'<path d="M22 10v80l66-40Z"/>'
      :'<path d="M10 10h80v80H10Zm16 16v48h48V26Z" fill-rule="evenodd"/>';
    a.innerHTML='<svg viewBox="0 0 100 100" fill="currentColor">'+shape+'</svg>';
    a.append(node('b','',c.dataset.cover||c.querySelector('h3').textContent.slice(0,32)));
    if(!link) a.append(node('small','',c.dataset.kind==='video'?'Film cover':'Design cover'));
    return a;
  }
  const clips=[];
  let active=null,pending=false;
  // One sound setting covers every clip. With a mouse, hovering plays a clip.
  // On touch, the most visible clip plays, and it stops when scrolled away.
  const mouse=matchMedia('(hover:hover) and (pointer:fine)');
  let hovered=null,soundOn=false;
  const speaker='<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor"/>';
  function icon(item) {
    const {v,b}=item, on=soundOn&&!item.blocked;
    b.innerHTML=speaker+(!on?'<path d="m16 10 5 5m0-5-5 5"/>':'<path d="M16 9q3 3 0 6m3-9q6 6 0 12"/>')+'</svg><span>'+(on?'Mute':'Play sound')+'</span>';
    b.setAttribute('aria-label',on?'Mute':'Play sound from the beginning');
  }
  function stopClip(item){
    if(!item)return;
    const v=item.v;
    v.pause();v.muted=true;
    if(v.readyState) v.currentTime=0;
    icon(item);
  }
  function startClip(item,sound) {
    if(active!==item) stopClip(active);
    active=item;
    const v=item.v;
    v.muted=!sound;
    if(v.readyState || sound) v.currentTime=0;
    icon(item);
    v.play().catch(e=>{
      if(active!==item || !v.paused)return;
      const refused=sound && e.name==='NotAllowedError';
      v.muted=true;item.blocked=refused;icon(item);
      if(refused)v.play().catch(()=>{}); // The browser refused sound, so play silently.
    });
  }
  function setSound(item,on){
    soundOn=on;
    clips.forEach(t=>{t.blocked=false});
    if(on){if(mouse.matches)hovered=item;startClip(item,true)}
    else if(active)active.v.muted=true;
    clips.forEach(icon);
  }
  function chooseHovered(){
    let best=null;
    if(!document.hidden){
      if(hovered && clips.includes(hovered) && hovered.wrap.getClientRects().length)best=hovered;
      else {
        // The hero film keeps playing silently while nothing is hovered.
        best=clips.find(t=>feature.contains(t.wrap))||null;
        const r=best?.wrap.getBoundingClientRect();
        if(r && Math.min(innerHeight,r.bottom)-Math.max(0,r.top)<r.height*.35)best=null;
      }
    }
    const sound=best===hovered && soundOn && !best?.blocked;
    if(best!==active){
      if(best)startClip(best,sound);
      else {stopClip(active);active=null}
    } else if(best)best.v.muted=!sound;
  }
  function chooseClip(){
    pending=false;
    if(mouse.matches){chooseHovered();return}
    let best=null,score=0;
    if(!document.hidden) for(const item of clips){
      const r=item.wrap.getBoundingClientRect();
      if(!r.width||!r.height||r.right<=0||r.left>=innerWidth) continue;
      const visible=(Math.min(innerHeight,r.bottom)-Math.max(0,r.top))/Math.min(innerHeight,r.height);
      if(visible<(item === active ? 0.35 : 0.5))continue;
      const rating=visible+(item === active ? 0.13 : 0)-Math.abs((r.top+r.bottom)/2-innerHeight/2)/innerHeight*.1;
      if(rating>score){score=rating;best=item}
    }
    if(best===active)return;
    if(best)startClip(best,soundOn&&!best.blocked);
    else {stopClip(active);active=null}
  }
  function scheduleClip(){
    if(!pending){pending=true;requestAnimationFrame(chooseClip)}
  }
  const observer=new IntersectionObserver(scheduleClip,{threshold:[0,.25,.35,.5,.75,1]});
  addEventListener('scroll',scheduleClip,{passive:true});
  addEventListener('resize',scheduleClip);
  mouse.addEventListener('change',()=>{hovered=null;soundOn=false;stopClip(active);active=null;clips.forEach(icon);scheduleClip()});
  document.addEventListener('visibilitychange',chooseClip);
  addEventListener('pagehide',()=>{stopClip(active);active=null});
  addEventListener('pageshow',scheduleClip);
  function mountClip(v,c){
    const wrap=node('div','clip-frame'),b=node('button','clip-sound');
    b.type='button';
    v.controls=false;v.playsInline=true;v.defaultMuted=true;v.muted=true;v.loop=true;
    v.disablePictureInPicture=true;v.disableRemotePlayback=true;
    v.replaceWith(wrap);wrap.append(v,b);
    const item={v,wrap,b};clips.push(item);icon(item);
    const hover=on=>{
      if(!mouse.matches)return;
      if(on)hovered=item;else if(hovered===item)hovered=null;
      scheduleClip();
    };
    wrap.onpointerenter=()=>hover(true);
    wrap.onpointerleave=()=>hover(false);
    b.onfocus=()=>{if(b.matches(':focus-visible'))hover(true)};
    b.onblur=()=>{if(!wrap.matches(':hover'))hover(false)};
    b.onclick=()=>{
      setSound(item,!soundOn||!!item.blocked);
    };
    v.onerror=()=>{
      observer.unobserve(wrap);
      if(active===item)active=null;
      const i=clips.indexOf(item);if(i>=0)clips.splice(i,1);
      wrap.replaceWith(missing(c));
      scheduleClip();
    };
    observer.observe(wrap);scheduleClip();
  }
  // Shows the whole piece uncropped, with a soft copy of it filling the space around it.
  const backdrop=(wrap,url)=>wrap.style.setProperty('--cover','url('+JSON.stringify(url)+')');
  const missing=c=>c.fallback?c.fallback():artwork(c);
  function handleMedia(c) {
    const media=c.firstElementChild;
    if(media.matches('img')) {
      const wrap=node('div','shot');
      media.replaceWith(wrap);wrap.append(media);backdrop(wrap,media.currentSrc||media.src);
      const fallback=()=>wrap.replaceWith(missing(c));
      media.onerror=fallback;
      if(media.complete && !media.naturalWidth) fallback();
    } else if(media.matches('video')) {
      if(media.error) {media.replaceWith(missing(c));return}

      mountClip(media,c);
      if(media.poster) {
        const check=new Image();
        check.onload=()=>{
          if(media.isConnected)backdrop(c.firstElementChild,media.poster);
        };
        check.onerror=()=>{
          if(c.frame&&!check.src.endsWith(c.frame)) media.poster=check.src=c.frame; // The chosen cover is missing.
          else if(media.getAttribute('src').startsWith('assets/')) {
            // Keep a playable MP4 even if only the poster is missing.
            media.removeAttribute('poster');
            media.preload='metadata';
          } else media.removeAttribute('poster');
        };
        check.src=media.poster;
        if(c.frame&&feature.contains(c)) {
          // The promo takes the shape of its film.
          const frame=new Image();
          frame.onload=()=>{
            if(!media.isConnected)return;
            c.classList.toggle('wide-film',frame.naturalWidth>frame.naturalHeight);
            c.firstElementChild.style.aspectRatio=frame.naturalWidth+'/'+frame.naturalHeight;
          };
          frame.src=c.frame;
        }
      }
    }
  }
  function project(p) {
    const c=node('article','card'); c.dataset.id=p.id; c.dataset.kind=p.kind;
    const body=node('div','card-body');
    body.append(node('p','tag',p.tag),node('h3','',p.title));
    if(p.description) body.append(node('p','',p.description));
    c.append(body);
    let el;
    const player=()=>{
      const el=node('iframe');el.title=p.title;el.loading='lazy';el.allowFullscreen=true;
      el.allow='fullscreen; picture-in-picture';el.referrerPolicy='strict-origin-when-cross-origin';
      if(p.provider==='drive') {
        el.allow='autoplay; fullscreen; picture-in-picture; encrypted-media';
        const alt=node('a','drive-alt','Open in Drive');
        alt.href=p.url; alt.target='_blank'; alt.rel='noopener noreferrer';
        body.append(alt);
      }
      el.src=p.embed;el.onload=()=>el.dataset.playing='1';
      return el;
    };
    const drive=p.provider==='drive'&&p.embed.match(/\/d\/([\w-]+)/)?.[1];
    if(drive) {
      // Play Drive files here, with Google's player only as a fallback.
      const file='/media/'+drive;c.fallback=player;
      if(p.kind==='video') {
        el=node('video');el.playsInline=true;el.setAttribute('aria-label',p.title);
        const cover=p.poster?.match(/^https:\/\/drive\.google\.com\/(?:file\/d\/|.*[?&]id=)([\w-]{10,})/)?.[1];
        c.frame=file+'.jpg';
        el.preload='none';el.poster=cover?'/media/'+cover+'.jpg':p.poster||c.frame;el.src=file+'.mp4';
      } else {el=node('img');el.alt=p.title;el.loading='lazy';el.src=file+'.jpg'}
    } else if(p.embed) el=player();
    else if(p.kind==='video') {
      el=node('video');el.controls=false;el.playsInline=true;el.setAttribute('aria-label',p.title);
      if(p.url.startsWith('uploads/')&&p.poster)c.frame=p.poster; // Made from the film, so it has the same shape.
      el.preload=p.poster?'none':'metadata';if(p.poster) el.poster=p.poster;el.src=p.url;
    } else if(p.kind==='image') {
      el=node('img');el.alt=p.title;el.loading='lazy';el.src=p.url;
    } else {
      el=node('a','external');el.href=p.url;el.target='_blank';el.rel='noopener noreferrer';
      if(p.poster) {
        const img=node('img');img.alt='';img.loading='lazy';img.onerror=()=>img.replaceWith(artwork(c,true));img.src=p.poster;el.append(img);
      } else el.append(artwork(c,true));
      el.append(node('span','', 'Open on '+new URL(p.url).hostname.replace(/^www\./,'')+' ↗'));
    }
    c.prepend(el);
    return c;
  }
  // Keep existing HTML available when opened offline or on a static-only host.
  async function load() {
    try {
      if(location.protocol.startsWith('http')) {
        const res=await fetch('/api/projects',{cache:'no-store',signal:AbortSignal.timeout(6000)});
        if(res.ok && res.headers.get('content-type')?.includes('application/json')) {
          const {items,hero,promo}=await res.json();
          if(hero){
            $('h1 .headline').textContent=hero.headline;
            const highlight=$('h1 .accent');
            highlight.textContent=hero.accent;highlight.hidden=!hero.accent;
            $('.lede .small').textContent=hero.mobile||hero.subtext;
            $('.lede .wide').textContent=hero.subtext;
          }
          // The API sends every visible project in order. Unedited originals reuse the card already on the page.
          const cards=new Map(base.map(c=>[c.dataset.id,c])),top=feature.firstElementChild;
          const show=p=>p.original&&cards.get(p.id)||project(p);
          const first=items.find(p=>p.id===promo),next=first&&show(first);
          if(next!==top) {
            if(next)top.replaceWith(next);else top.remove();
          }
          grid.replaceChildren(...items.filter(p=>p.id!==promo).map(show));
        }
      }
    } catch { /* Display the original static portfolio if the API is offline. */ }
    if(!feature.children.length){feature.remove();$('.hero-grid').classList.add('solo')}
    allCards().filter(c=>!c.querySelector('.clip-frame')).forEach(handleMedia);
    applyFilter();
    document.body.classList.add('ready');
    if(!grid.children.length && !feature.isConnected) grid.append(node('p','','New work is coming soon.'));
  }
  load();

  const form=$('#enquiry'), status=$('#enquiryStatus');
  form.hidden=false;
  form.onsubmit=async e=>{
    e.preventDefault();
    const button=form.querySelector('button'), body=JSON.stringify(Object.fromEntries(new FormData(form)));
    const say=(text,bad)=>{status.textContent=text;status.className=bad?'bad':''};
    button.disabled=true;say('Sending…');
    try {
      const res=await fetch('/api/contact',{method:'POST',headers:{'Content-Type':'application/json'},body,signal:AbortSignal.timeout(15000)});
      const data=await res.json();
      if(res.ok && data.ok) {form.reset();say('Thanks, your enquiry has been sent. I’ll reply by email.')}
      else say(res.status<500&&data.error||'Could not send your message. Please email itsankushdev@gmail.com instead.',true);
    } catch {say('Could not send your message. Please email itsankushdev@gmail.com instead.',true)}
    finally {button.disabled=false}
  };
})();
