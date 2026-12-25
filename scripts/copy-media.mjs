// Makes web-sized copies of the Google Drive files used on the live site, so they load from the site itself.
// Usage: node scripts/copy-media.mjs [site address] [output folder]
import {execFile} from 'node:child_process';
import {createWriteStream,existsSync} from 'node:fs';
import {mkdir,mkdtemp,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {promisify} from 'node:util';
const run=promisify(execFile);
const site=process.argv[2]||'https://portfolio.ankushh.workers.dev',out=process.argv[3]||'site/media';
const LIMIT=25*1024*1024,BIGGEST=600*1024*1024; // Cloudflare allows 25 MiB per file.
const driveID=url=>/^https:\/\/drive\.google\.com\/(?:file\/(?:u\/\d+\/)?d\/|(?:open|uc)\/?\?(?:.*&)?id=)([\w-]{10,200})/.exec(url||'')?.[1];
const ffmpeg=(...args)=>run('ffmpeg',['-v','error','-y',...args],{timeout:10*60e3});

const res=await fetch(site+'/api/projects',{signal:AbortSignal.timeout(20000)});
if(!res.ok) throw new Error('The project list returned '+res.status);
const wanted=new Map();
for(const p of (await res.json()).items) {
  if(p.hidden) continue;
  for(const url of [p.url,p.poster]) {const id=driveID(url);if(id&&!wanted.has(id))wanted.set(id,{url,title:p.title})}
}
await mkdir(out,{recursive:true});
const temp=await mkdtemp(path.join(tmpdir(),'media-'));
async function copy(id,url) {
  const key=new URL(url).searchParams.get('resourcekey');
  const file=await fetch('https://drive.usercontent.google.com/download?export=download&confirm=t&id='+id+(key?'&resourcekey='+encodeURIComponent(key):''),{signal:AbortSignal.timeout(5*60e3)});
  const type=file.headers.get('content-type')||'',video=type.startsWith('video/');
  const problem=!file.ok||!video&&!type.startsWith('image/')?'not available. Share it as "Anyone with the link"':Number(file.headers.get('content-length'))>BIGGEST?'over 600 MB':'';
  if(problem) {await file.body?.cancel();throw new Error(problem)}
  const source=path.join(temp,id),jpg=source+'.jpg',mp4=source+'.mp4';
  await pipeline(Readable.fromWeb(file.body),createWriteStream(source));
  if(video) {
    const seconds=Number((await run('ffprobe',['-v','error','-show_entries','format=duration','-of','csv=p=0',source])).stdout);
    const rate=Math.min(2500,Math.floor(LIMIT*.88*8/1000/seconds)-112); // Keeps long videos under the limit.
    if(!(rate>=250)) throw new Error('too long to fit in 25 MB');
    await ffmpeg('-i',source,'-map','0:v:0','-map','0:a:0?','-map_metadata','-1','-vf',"scale=w='if(gt(iw,ih),min(1280,iw),min(720,iw))':h=-2,fps=30,format=yuv420p",
      '-c:v','libx264','-preset','fast','-crf','25','-maxrate',rate+'k','-bufsize',rate*2+'k','-c:a','aac','-b:a','112k','-ac','2','-movflags','+faststart',mp4);
    if((await stat(mp4)).size>LIMIT) throw new Error('still over 25 MB after shrinking');
    await ffmpeg('-ss',String(Math.min(1.5,seconds/2)),'-i',mp4,'-frames:v','1','-q:v','4',jpg);
  } else await ffmpeg('-i',source,'-map_metadata','-1','-frames:v','1','-vf',"scale=w='min(1200,iw)':h=-2",'-q:v','3',jpg);
  await run('mv',[jpg,...video?[mp4]:[],out+'/']);
  await rm(source);
}
let made=0,failed=0;
for(const [id,{url,title}] of wanted) {
  if(existsSync(path.join(out,id+'.jpg'))) continue;
  try {await copy(id,url);made++;console.log('Copied: '+title)}
  catch(e) {failed++;console.log('::warning::Not copied: '+title.replace(/[\r\n]/g,' ')+' ('+String(e.message).split('\n')[0]+'). It still plays from Drive when possible.')}
}
await rm(temp,{recursive:true,force:true});
console.log(wanted.size+' Drive files on the site, '+made+' copied now, '+failed+' not copied.');
