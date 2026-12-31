/* Runs before the app: checks who is signed in, loads anything they imported, and gives the app its private storage. */
(async function(){
'use strict';
const C=window.DESK;if(!C.url){location.replace('./');return}
const sb=supabase.createClient(C.url,C.key),leave=()=>location.replace('./');
const {data:{session}}=await sb.auth.getSession();if(!session)return leave();
const me=session.user.id,mine=k=>/^(lb_|lawbank_|blacklettertyping)/.test(k);
const wipe=()=>Object.keys(localStorage).filter(mine).forEach(k=>localStorage.removeItem(k));
// A shared computer must never mix two people's work.
if(localStorage.getItem('desk_owner')!==me){wipe();localStorage.setItem('desk_owner',me)}
sb.auth.onAuthStateChange(e=>{if(e==='SIGNED_OUT'){locked=true;leave()}});
let locked=false;const set0=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(locked&&mine(k))return;return set0.call(this,k,v)};
const fail=e=>{const c=e&&e.code;return{code:c==='23514'||c==='22P02'?'invalid_argument':c==='53100'?'quota_exceeded':'unavailable',message:e&&e.message}};

/* imported content (a class pack) sits in the same private table and is remembered on this device */
const idb=(mode,f)=>new Promise((ok,no)=>{const o=indexedDB.open('desk',1);o.onupgradeneeded=()=>o.result.createObjectStore('pack');o.onerror=()=>no(o.error);o.onsuccess=()=>{const t=o.result.transaction('pack',mode),r=f(t.objectStore('pack'));t.oncomplete=()=>{o.result.close();ok(r.result)};t.onerror=()=>no(t.error)}});
async function loadPack(){
  const old=await idb('readonly',s=>s.get(me)).catch(()=>null);
  const {data:heads,error}=await sb.from('docs').select('id,updated_at').like('id','pack-%').order('id');
  if(error)return old?old.pack:{};
  const v=JSON.stringify(heads);if(old&&old.v===v)return old.pack;
  const pack={};
  for(const h of heads){const {data,error}=await sb.from('docs').select('data').eq('id',h.id).single();if(error)return old?old.pack:{};const d=data.data;if(Array.isArray(d.v))pack[d.k]=(pack[d.k]||[]).concat(d.v);else pack[d.k]=d.v}
  await idb('readwrite',s=>s.put({v,pack},me)).catch(()=>{});return pack;
}
// After going back to a backup or erasing work, every device drops its own copy once.
const EP='desk_epoch',epoch=()=>localStorage.getItem(EP)||'',newer=v=>{if((v||'')===epoch())return false;wipe();localStorage.setItem(EP,v||'');return true};
const [ep,own]=await Promise.all([sb.from('docs').select('data').eq('id','me-epoch').maybeSingle(),sb.rpc('is_owner').then(r=>r,()=>({}))]);
if(!ep.error)newer(ep.data&&ep.data.data.v);
window.PACK=await loadPack();

/* the storage the app expects */
let backed=false,docs={},subs=[],mark='',wrote=0,busy=false;
const snap=()=>({metadata:{fromCache:false},docs:Object.keys(docs).map(id=>({id,data:()=>JSON.parse(JSON.stringify(docs[id]))}))});
const tell=()=>subs.forEach(f=>f(snap()));
async function pull(){
  if(busy)return;busy=true;const w=wrote;
  try{
    const h=await sb.from('docs').select('updated_at',{count:'exact'}).not('id','like','pack-%').order('updated_at',{ascending:false}).limit(1);if(h.error)throw h.error;
    const m=h.count+'|'+((h.data[0]||{}).updated_at||'');if(m===mark)return;
    const all={};for(let i=0;;i+=500){const r=await sb.from('docs').select('id,data').not('id','like','pack-%').order('id').range(i,i+499);if(r.error)throw r.error;r.data.forEach(d=>all[d.id]=d.data);if(r.data.length<500)break}
    if(w!==wrote)return; // something was saved while this was loading, so it may be out of date
    if(((all['me-epoch']||{}).v||'')!==epoch()){locked=true;newer((all['me-epoch']||{}).v);location.reload();return}
    for(const id in all)if(id.startsWith('me-'))delete all[id];
    docs=all;mark=m;tell();if(!backed){backed=true;sb.rpc('make_backup').then(()=>{},()=>{})}
  }finally{busy=false}
}
const db={collection:()=>({
  doc:id=>({
    set:async d=>{wrote++;const {error}=await sb.from('docs').upsert({user_id:me,id,data:d});wrote++;if(error)throw fail(error);docs[id]=d;mark='';tell()},
    delete:async()=>{wrote++;const {error}=await sb.from('docs').delete().eq('user_id',me).eq('id',id);wrote++;if(error)throw fail(error);delete docs[id];mark='';tell()}}),
  onSnapshot:(f,bad)=>{subs.push(f);let first=true;const go=()=>pull().then(()=>{if(first&&mark){first=false}else if(first)setTimeout(go,1500)},()=>{if(first)setTimeout(go,5000)});go();
    setInterval(()=>{if(document.visibilityState==='visible')pull().catch(()=>{})},45000);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')pull().catch(()=>{})})}})};
window.claude={use:async n=>n==='db'?db:n==='user'?{id:async()=>me}:n==='downloads'?{save:async o=>{const a=document.createElement('a');a.href=URL.createObjectURL(o.data);a.download=o.filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),9e3)}}:null};

const arm=(b,t)=>{if(b.dataset.arm)return true;const o=b.textContent;b.dataset.arm=1;b.textContent=t;setTimeout(()=>{delete b.dataset.arm;b.textContent=o},5000);return false};
const pending=()=>{try{return Object.keys(JSON.parse(localStorage.getItem('lb_pending_v1')||'{}')).length}catch(e){return 0}};
Terms(sb,session.user);
window.WEB={
  pages:DeskPages(sb,session.user,own.data===true),
  settled:async()=>{if(document.activeElement)document.activeElement.blur();for(let i=0;i<12;i++){await new Promise(r=>setTimeout(r,i?500:1600));if(!pending())return true}return false},
  fresh:()=>{locked=true;wipe();location.reload()},
  click:(m,b)=>{
    if(m==='out'){(async()=>{if(document.activeElement)document.activeElement.blur();for(let i=0;i<12&&pending();i++){b.textContent='Saving…';await new Promise(r=>setTimeout(r,500))}
      if(pending()&&!b.dataset.arm){b.textContent='Sign out';arm(b,'Some work is not saved yet. Sign out anyway?');return}
      if(window.HIST){HIST.flush();for(let i=0;i<12&&HIST.busy();i++)await new Promise(r=>setTimeout(r,300))}locked=true;wipe();localStorage.removeItem('desk_owner');sessionStorage.removeItem('desk_tour');WEB.pages.hb.forget();await WEB.pages.sendUse();await sb.auth.signOut({scope:'local'});leave()})();return true}
    if(m==='bye'){if(arm(b,'Tap again. This erases everything for good.'))(async()=>{try{await WEB.pages.wipeFiles()}catch(e){toast('Your files could not be deleted yet, so nothing was erased. Try again in a minute.');return}const {error}=await sb.rpc('delete_my_account');if(error){toast('That did not work. Check your connection and try again.');return}locked=true;wipe();WEB.pages.hb.forget();localStorage.removeItem('desk_owner');indexedDB.deleteDatabase('desk');await sb.auth.signOut({scope:'local'});leave()})();return true}
    return false},
  savePack:async p=>{
    toast('Loading your content. Keep this page open.');
    const rows=[];for(const k of ['seed','deck','rb']){const a=p[k]||[];let part=[],n=0,size=0;const push=()=>{if(part.length)rows.push({user_id:me,id:'pack-'+k+'-'+String(n++).padStart(3,'0'),data:{k,v:part}});part=[];size=0};a.forEach(x=>{const s=JSON.stringify(x).length;if(size+s>200000)push();part.push(x);size+=s});push()}
    if(p.ws){const W=p.ws;rows.push({user_id:me,id:'pack-ws-000',data:{k:'wsHead',v:{version:W.version,profiles:[]}}});W.profiles.forEach((x,i)=>rows.push({user_id:me,id:'pack-wsp-'+String(i).padStart(3,'0'),data:{k:'wsProfiles',v:[x]}}));for(let i=0;i<W.items.length;i+=8)rows.push({user_id:me,id:'pack-wsi-'+String(i).padStart(3,'0'),data:{k:'wsItems',v:W.items.slice(i,i+8)}})}
    const del=await sb.from('docs').delete().eq('user_id',me).like('id','pack-%');if(del.error)throw del.error;
    for(const r of rows){const {error}=await sb.from('docs').upsert(r);if(error)throw error}
    for(const id in p.docs||{}){if(!docs[id]){const {error}=await sb.from('docs').upsert({user_id:me,id,data:p.docs[id]});if(error)throw error}}
    location.reload()}
};
const s=document.createElement('script');s.src='app.js?v='+C.v;document.body.append(s);
})().catch(e=>{console.error(e);document.body.insertAdjacentHTML('afterbegin','<p style="padding:24px;font:16px system-ui">The app could not start. Check your connection and reload the page.</p>')});
