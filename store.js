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
  wait=0;wr('ftb.last',Date.now());set('ok')}
 catch(e){if(e?.hard)set('error',e.hard);else{wait=Math.min(300000,wait?wait*2:15000);if(navigator.onLine!==false)timer=setTimeout(run,wait);set('wait',navigator.onLine===false?'Offline. Changes are saved on this device.':e?.soft||'Google Drive could not be reached. Changes are saved on this device.')}}
 busy=false;if(again||(state.s=='ok'&&dirty()))soon()}
const soon=()=>{if(!cfg())return;if(state.s!='busy'&&state.s!='error')set('wait',navigator.onLine===false?'Offline. Changes are saved on this device.':'Saving to Google Drive soon.');clearTimeout(timer);timer=setTimeout(run,2500)};
const write=(p,d)=>{const[c,id]=p.split('/');local=pick(rd('ftb.data',local));if(d)local[c][id]=JSON.parse(JSON.stringify(d));else delete local[c][id];saveLocal();setTimeout(fire);soon()};
const db={doc:p=>({set:async d=>write(p,d),delete:async()=>write(p,null)}),collection:c=>({limit:()=>({onSnapshot:f=>{subs[c].push(f);setTimeout(fire);return()=>{subs[c]=subs[c].filter(x=>x!=f)}}})})};
const downloads={async save({filename,data}){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type:'application/json'}));a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),20000)}};
window.claude={use:async n=>n=='db'?db:n=='downloads'?downloads:null};
const okUrl=u=>/^https:\/\/script\.google\.com\/(a\/(macros\/)?[\w.-]+\/)?(macros\/)?s\/[\w-]+\/exec$/.test(u);
window.ftbSync={get state(){return state},cfg,run,okUrl,onchange(f){listen=f;f(state)},connect(url,key){for(const k of['base','pend','last'])LS.removeItem('ftb.'+k);wr('ftb.sync',{url,key});wait=0;return run()},disconnect(){for(const k of['sync','base','pend','last'])LS.removeItem('ftb.'+k);clearTimeout(timer);set('off')},merge};
addEventListener('storage',e=>{if(e.key=='ftb.data'){local=pick(rd('ftb.data',null));fire()}});
addEventListener('online',()=>{wait=0;run()});addEventListener('offline',()=>{if(cfg())set('wait','Offline. Changes are saved on this device.')});
let lastLook=Date.now();document.addEventListener('visibilitychange',()=>{if(document.visibilityState=='visible'&&Date.now()-lastLook>5000&&state.s!='error'){lastLook=Date.now();run()}else if(document.visibilityState=='hidden'&&cfg()&&dirty()&&state.s!='error')run()});
setInterval(()=>{if(document.visibilityState=='visible'&&(state.s=='ok'))run()},180000);
const c=/^#connect=([\w-]+)$/.exec(location.hash);if(c){history.replaceState(null,'',location.pathname);try{const[u,k]=JSON.parse(atob(c[1].replace(/-/g,'+').replace(/_/g,'/')));if(okUrl(u)&&/^\w{16,}$/.test(k))window.ftbInvite=[u,k]}catch{}}
navigator.storage?.persist?.();
if(cfg())setTimeout(run,300);
if('serviceWorker'in navigator&&isSecureContext)navigator.serviceWorker.register('sw.js').catch(()=>{});
}
