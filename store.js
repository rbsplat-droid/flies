// Saves everything on this device first, then syncs with Google Drive when it can.
{
const LS=localStorage,rd=(k,d)=>{try{return JSON.parse(LS.getItem(k))??d}catch{return d}},wr=(k,v)=>LS.setItem(k,JSON.stringify(v));
const COLS=['items','patterns'],empty=()=>({items:{},patterns:{}}),pick=o=>({items:o?.items||{},patterns:o?.patterns||{}});
const canon=x=>Array.isArray(x)?x.map(canon):x&&typeof x=='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canon(x[k])])):x,eq=(a,b)=>JSON.stringify(canon(a))==JSON.stringify(canon(b));
const has=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
let local=pick(rd('ftb.data',null));const subs={items:[],patterns:[]};
const fire=()=>{for(const c of COLS)for(const f of subs[c])f({docs:Object.entries(local[c]).map(([id,d])=>({id,exists:true,data:()=>d})),size:Object.keys(local[c]).length,empty:false,metadata:{fromCache:false,hasPendingWrites:false}})};
const saveLocal=()=>{try{wr('ftb.data',local)}catch{throw{code:'quota_exceeded'}}};
const dev=rd('ftb.dev')||(()=>{const d='d'+crypto.getRandomValues(new Uint32Array(2)).join('');wr('ftb.dev',d);return d})();
// ---- three-way merge: base is what this device last agreed on with Drive
function field(b,l,r,k){const B=b?b[k]:undefined,L=l[k],R=r[k];if(eq(L,B))return R;if(eq(R,B))return L;
 if(COUNT.includes(k)&&[B,L,R].every(x=>typeof x=='number'))return Math.max(0,R+L-B);return b?L:R}
const COUNT=['qty','tied'],moved=(b,l)=>b&&l&&COUNT.some(k=>typeof b[k]=='number'&&typeof l[k]=='number'&&b[k]!=l[k]);
function merge(base,mine,theirs){const out=empty();for(const c of COLS)for(const id of new Set([...Object.keys(mine[c]),...Object.keys(theirs[c])])){
  const b=has(base[c],id)?base[c][id]:null,l=has(mine[c],id)?mine[c][id]:null,r=has(theirs[c],id)?theirs[c][id]:null;let v;
  if(eq(l,b)||(eq(l,r)&&!moved(b,l)))v=r;else if(eq(r,b))v=l;else if(!l||!r)v=l||r;
  else{v={};for(const k of new Set([...Object.keys(r),...Object.keys(l)])){const x=field(b,l,r,k);if(x!==undefined)v[k]=x}}
  if(v)out[c][id]=v}return out}
// ---- pictures: kept in IndexedDB, named by their content, one Drive file each
const idb=new Promise((ok,no)=>{const r=indexedDB.open('ftb-pics',1);r.onupgradeneeded=()=>r.result.createObjectStore('pics',{keyPath:'id'});r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});idb.catch(()=>{});
const tx=async(m,f)=>{const d=await idb;return new Promise((ok,no)=>{const t=d.transaction('pics',m),r=f(t.objectStore('pics'));t.oncomplete=()=>ok(r.result);t.onerror=t.onabort=()=>no(t.error)})};
const urls=new Map;let picListen=()=>{};
const b64=async b=>{const u=new Uint8Array(await b.arrayBuffer());let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode(...u.subarray(i,i+32768));return btoa(s)};
const unb64=s=>new Blob([Uint8Array.from(atob(s),c=>c.charCodeAt(0))],{type:'image/jpeg'});
const hash=async b=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',await b.arrayBuffer()))].slice(0,16).map(x=>x.toString(16).padStart(2,'0')).join('');
const show=r=>{if(!urls.has(r.id))urls.set(r.id,URL.createObjectURL(r.blob))};
const keep=async(blob,up)=>{const id=await hash(blob),old=await tx('readonly',s=>s.get(id));if(!old||(up&&!old.up))await tx('readwrite',s=>s.put({id,blob,up:up||old?.up||false}));show({id,blob});return id};
const used=()=>[...new Set(Object.values(local.patterns).map(p=>p.pic).filter(x=>/^[a-f0-9]{32}$/.test(x)))];
window.ftbPics={url:id=>urls.get(id)||'',onchange(f){picListen=f},
 async add(file){const u=URL.createObjectURL(file);try{const im=new Image;im.src=u;try{await im.decode()}catch{throw'That picture could not be opened. Try a JPG or PNG.'}
  const k=Math.min(1,1000/Math.max(im.naturalWidth,im.naturalHeight)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(im.naturalWidth*k));c.height=Math.max(1,Math.round(im.naturalHeight*k));const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.imageSmoothingQuality='high';g.drawImage(im,0,0,c.width,c.height);
  const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.82));if(!b)throw'That picture could not be opened. Try a JPG or PNG.';try{return await keep(b,false)}catch{throw'There is no room on this device to store the picture.'}}finally{URL.revokeObjectURL(u)}},
 async dump(){const o={};for(const id of used()){const r=await tx('readonly',s=>s.get(id));if(r)o[id]=await b64(r.blob)}return o},
 async load(o){for(const[id,s]of Object.entries(o)){const b=unb64(s);if(await hash(b)==id)await keep(b,false)}picListen()}};
const picsReady=tx('readonly',s=>s.getAll()).then(a=>{a.forEach(show);picListen()}).catch(()=>{});
async function syncPics(){let left=0,old=false,got=false;await picsReady;
 for(const id of used()){try{const r=await tx('readonly',s=>s.get(id));if(r)show(r);if(r?.up)continue;if(old){left++;continue}
   if(r){await call({action:'putpic',id,pic:await b64(r.blob)});await keep(r.blob,true)}
   else{const x=await call({action:'getpic',id});if(x.missing){left++;continue}if(await hash(unb64(x.pic))==id){await keep(unb64(x.pic),true);got=true;picListen()}}}
  catch(e){if(e?.old)old=true;left++;if(e?.hard)break}}
 if(got)picListen();return{left,msg:old?'Pictures need the updated Google script.':left?left+(left==1?' picture':' pictures')+' still to sync.':''}}
// ---- sync
let odd=0,state={s:'off'},busy=false,again=false,timer,wait=0,listen=()=>{};
const cfg=()=>rd('ftb.sync',null),set=(s,msg)=>{state={s,msg,at:rd('ftb.last',null)};listen(state)};
const dirty=()=>!eq(pick(rd('ftb.base',null)),local);
async function call(body){const c=cfg(),ac=new AbortController,t=setTimeout(()=>ac.abort(),45000);
 try{const r=await fetch(c.url,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({...body,key:c.key}),redirect:'follow',credentials:'omit',signal:ac.signal});
  const t=await r.text();let j;try{j=JSON.parse(t)}catch{if(!rd('ftb.last',null))throw{hard:'Google answered, but not with data. Check that the script is deployed as a web app with access set to Anyone.'};
   // it has worked before, so this is nearly always a brief Google error page: keep trying
   throw{soft:++odd<6?'Google had a brief problem. Changes are saved on this device and sync will try again.':'Google keeps sending an error page. Changes are saved on this device and sync will keep trying. If this lasts all day, check the script deployment.'}}
  odd=0;
  if(j.error=='key')throw{hard:'The sync key does not match. Copy it again from the script.'};
  if(j.error=='damaged')throw{hard:'The data file in Google Drive cannot be read, so sync has stopped and this device was left alone. To rebuild it from this device, delete fly-tying-bench-data.json from the Fly tying bench folder, then choose Sync now.'};
  if(j.error=='action')throw{old:true};
  if(j.error)throw{soft:'Google Drive had a problem. Sync will try again.'};return j}finally{clearTimeout(t)}}
async function run(){
 if(!cfg())return set('off');if(busy){again=true;return}busy=true;again=false;clearTimeout(timer);set('busy');
 try{const go=async()=>{
   local=pick(rd('ftb.data',null)); // another tab may have saved
   let r=await call({action:'get'});
   for(let n=0;n<6;n++){
    const theirs=pick(r.data),p=rd('ftb.pend',null),seen=r.data&&p&&r.data.devs?.[dev]===p.id;
    const base=!r.data?empty():seen?pick(p.data):pick(rd('ftb.base',null));
    local=pick(rd('ftb.data',local));const m=merge(base,local,theirs),changed=!eq(m,local);local=m;
    if(changed)saveLocal();wr('ftb.base',theirs);LS.removeItem('ftb.pend');if(changed)fire();
    if(r.data&&eq(m,theirs))return;
    const id=Date.now().toString(36)+Math.random().toString(36).slice(2),sent=JSON.parse(JSON.stringify(m));wr('ftb.pend',{id,data:sent});
    const w=await call({action:'put',base:r.rev,data:{app:'fly-tying-bench',version:1,...sent,devs:{...r.data?.devs,[dev]:id}}});
    if(w.conflict){r=w;continue}
    wr('ftb.base',sent);LS.removeItem('ftb.pend');return}
   throw{soft:'Another device is saving at the same time. Sync will try again.'}};
  await(navigator.locks?navigator.locks.request('ftb-sync',go):go());
  wait=0;wr('ftb.last',Date.now());const p=await syncPics();set('ok',p.msg);if(p.left)timer=setTimeout(run,60000)}
 catch(e){if(e?.hard)set('error',e.hard);else{wait=Math.min(300000,wait?wait*2:15000);if(navigator.onLine!==false)timer=setTimeout(run,wait);set('wait',navigator.onLine===false?'Offline. Changes are saved on this device.':e?.soft||'Google Drive could not be reached. Changes are saved on this device.')}}
 busy=false;if(again||(state.s=='ok'&&dirty()))soon()}
const soon=()=>{if(!cfg())return;if(state.s!='busy'&&state.s!='error')set('wait',navigator.onLine===false?'Offline. Changes are saved on this device.':'Saving to Google Drive soon.');clearTimeout(timer);timer=setTimeout(run,2500)};
const write=(p,d)=>{const[c,id]=p.split('/');local=pick(rd('ftb.data',local));if(d)local[c][id]=JSON.parse(JSON.stringify(d));else delete local[c][id];saveLocal();setTimeout(fire);soon()};
const db={doc:p=>({set:async d=>write(p,d),delete:async()=>write(p,null)}),collection:c=>({limit:()=>({onSnapshot:f=>{subs[c].push(f);setTimeout(fire);return()=>{subs[c]=subs[c].filter(x=>x!=f)}}})})};
const downloads={async save({filename,data}){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type:'application/json'}));a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),20000)}};
window.claude={use:async n=>n=='db'?db:n=='downloads'?downloads:null};
const okUrl=u=>/^https:\/\/script\.google\.com\/(a\/(macros\/)?[\w.-]+\/)?(macros\/)?s\/[\w-]+\/exec$/.test(u);
window.ftbSync={get state(){return state},cfg,run,okUrl,onchange(f){listen=f;f(state)},connect(url,key){for(const k of['base','pend','last'])LS.removeItem('ftb.'+k);wr('ftb.sync',{url,key});wait=0;return tx('readwrite',s=>{const r=s.openCursor();r.onsuccess=()=>{const c=r.result;if(c){if(c.value.up)c.update({...c.value,up:false});c.continue()}};return r}).catch(()=>{}).then(run)},disconnect(){for(const k of['sync','base','pend','last'])LS.removeItem('ftb.'+k);clearTimeout(timer);set('off')},merge};
addEventListener('storage',e=>{if(e.key=='ftb.data'){local=pick(rd('ftb.data',null));fire()}});
addEventListener('online',()=>{wait=0;run()});addEventListener('offline',()=>{if(cfg())set('wait','Offline. Changes are saved on this device.')});
let lastLook=Date.now();document.addEventListener('visibilitychange',()=>{if(document.visibilityState=='visible'&&Date.now()-lastLook>5000&&state.s!='error'){lastLook=Date.now();run()}else if(document.visibilityState=='hidden'&&cfg()&&dirty()&&state.s!='error')run()});
setInterval(()=>{if(document.visibilityState=='visible'&&(state.s=='ok'))run()},180000);
const c=/^#connect=([\w-]+)$/.exec(location.hash);if(c){history.replaceState(null,'',location.pathname);try{const[u,k]=JSON.parse(atob(c[1].replace(/-/g,'+').replace(/_/g,'/')));if(okUrl(u)&&/^\w{16,}$/.test(k))window.ftbInvite=[u,k]}catch{}}
navigator.storage?.persist?.();
if(cfg())setTimeout(run,300);
if('serviceWorker'in navigator&&isSecureContext)navigator.serviceWorker.register('sw.js').catch(()=>{});
}
