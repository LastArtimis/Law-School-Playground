/* Links between things: a rule, a case brief, a note and an outline can point at each other, and every link shows on both ends.
   A thing is named by a short address: cb:id (brief), nt:id (note), ol:id (outline), rule:book:rule.
   Links made with a button are saved as kind lk {a, b}. Links typed inside a note or outline are read from its own words, so they are never out of step. */
window.Connect=function(){
'use strict';
const A=()=>window.APP,D=()=>A().D,$=i=>document.getElementById(i),esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const all=k=>Object.values(D()[k]||{}),W=()=>WEB.pages,GREY='#6a5f7d',col=c=>c?A().color(c):GREY,cut=(s,n)=>s.length>n?s.slice(0,n-1)+'…':s;
const KIND={cb:'Case brief',rule:'Rule',ol:'Outline',nt:'Note'},OK=/^(cb|nt|ol|rule):.{1,160}$/;
const kid=r=>{const i=r.indexOf(':');return[r.slice(0,i),r.slice(i+1)]},inCls=(b,c)=>b.cls===c||(b.also||[]).includes(c);
/* what an address points at, or null when it has been deleted */
function info(r){const [k,id]=kid(String(r||''));
  if(k==='cb'){const b=D().cb[id];return b&&{k,t:b.t||'Untitled case',s:[b.cls].concat(b.also||[]).filter(Boolean).map(A().nm).join(', '),c:col(b.cls),cls:b.cls}}
  if(k==='nt'){const n=D().nt[id];return n&&{k,t:n.t||'Untitled note',s:A().nm(n.cls),c:col(n.cls),cls:n.cls}}
  if(k==='ol'){const o=(D().ol||{})[id];return o&&!o.tp&&{k,t:o.t||'Untitled',s:[W().library.ol.kind(o.k),A().nm(o.cls)].filter(Boolean).join(', '),c:col(o.cls),cls:o.cls}}
  if(k==='rule'){const i=id.indexOf(':'),x=W().rb.info(id.slice(0,i),id.slice(i+1));return x&&{k,t:x.t,s:x.s,c:x.c||'#8a5a12',cls:x.cls||''}}
  return null}

/* ---------- links written inside notes, outlines and diagrams ---------- */
const memo=new Map(),un=s=>s.replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
function inside(k,x){const key=k+x.id,m=memo.get(key);if(m&&m.ts===x.ts)return m.l;const l=new Set();String(x.h||'').replace(/ data-(r|cb)="([^"]*)"/g,(z,t,v)=>{l.add(t==='cb'?'cb:'+un(v):un(v))});
  const go=n=>{if(n.r)l.add(n.r);(n.k||[]).forEach(go)};if(x.g)go(x.g);const o=[...l].filter(r=>OK.test(r));memo.set(key,{ts:x.ts,l:o});return o}
/* everything linked to one thing, from either end: [{ref, id}] where id is set if the link can be removed with a button */
function of(ref){const o=new Map();all('lk').forEach(l=>{const r=l.a===ref?l.b:l.b===ref?l.a:'';if(r&&!o.has(r))o.set(r,l.id)});const [k,id]=kid(ref);
  if(k==='nt'||k==='ol'){const x=D()[k][id];if(x)inside(k,x).forEach(r=>{if(r!==ref&&!o.has(r))o.set(r,'')})}
  ['ol','nt'].forEach(q=>all(q).forEach(x=>{if(!x.tp&&q+':'+x.id!==ref&&!o.has(q+':'+x.id)&&inside(q,x).includes(ref))o.set(q+':'+x.id,'')}));
  const S=['cb','rule','ol','nt'];return[...o].map(([ref,id])=>({ref,id,i:info(ref)})).filter(x=>x.i).sort((a,b)=>S.indexOf(a.i.k)-S.indexOf(b.i.k)||a.i.t.localeCompare(b.i.t))}
function add(a,b){if(a===b||all('lk').some(l=>l.a===a&&l.b===b||l.a===b&&l.b===a))return false;A().put('lk',A().nid(),{a,b});return true}
/* when something is deleted its links go too. Gives them back for Undo */
function gone(ref){const l=all('lk').filter(x=>x.a===ref||x.b===ref);l.forEach(x=>A().drop('lk',x.id));return()=>l.forEach(x=>A().put('lk',x.id,x))}

const chip=x=>`<span class="lkc" style="--c:${x.i.c}"><button type="button" data-lk="go" data-ref="${esc(x.ref)}"><small>${KIND[x.i.k]}${x.i.s?' · '+esc(cut(x.i.s,44)):''}</small><b>${esc(cut(x.i.t,90))}</b></button>${x.id?`<button type="button" class="x" data-lk="rm" data-id="${esc(x.id)}" aria-label="Unlink ${esc(x.i.t)}">×</button>`:''}</span>`;
const panel=(ref,small)=>{const l=of(ref);return `<div class="lkp${small?' sm1':''}" data-ref="${esc(ref)}" data-small="${small?1:''}">${small?(l.length?`<b class="lkh">Linked</b>`:''):`<h3>Linked to this</h3>${l.length?'':'<p class="sub">Link a rule, a case, a note or an outline. The link shows on both ends.</p>'}`}${l.length?`<div class="lkl">${l.map(chip).join('')}</div>`:''}${small?'':`<div class="row"><button type="button" class="sm" data-lk="add" data-ref="${esc(ref)}">Link something</button></div>`}</div>`};
const refresh=()=>document.querySelectorAll('.lkp').forEach(e=>{e.outerHTML=panel(e.dataset.ref,!!e.dataset.small)});

/* ---------- going there and back ---------- */
let trail=[];
const cur=()=>{if($('rbook').classList.contains('on'))return W().rb.at();const L=W().library;return L.at()};
function show(r){const [k,id]=kid(r);if(!info(r)){toast('That was deleted.');return false}if(k==='rule'){const i=id.indexOf(':');W().rb.open(id.slice(0,i),id.slice(i+1));return true}W().rb.shut();W().library.show(k,id);return true}
function open(r){const f=cur();if(show(r)&&f&&f!==r&&kid(r)[0]!=='rule'){trail=trail.filter(x=>x.to!==r);trail.push({from:f,to:r});A().redraw()}}
const backBtn=r=>{const t=trail[trail.length-1],i=t&&t.to===r&&info(t.from);return i?`<button type="button" class="pri" data-lk="back">Back to ${esc(cut(i.t,34))}</button>`:''};

/* ---------- choosing something to link ---------- */
function find(q,kinds,o){q=q.trim().toLowerCase();o=o||{};const w=q.split(/\s+/).filter(Boolean),has=s=>{s=s.toLowerCase();return w.every(x=>s.includes(x))},out=[];
  const put=(k,l,t,x)=>l.filter(z=>(!o.cls||inCls(z,o.cls))&&has(t(z)+' '+x(z))).sort((a,b)=>(t(b).toLowerCase().startsWith(q)-t(a).toLowerCase().startsWith(q))||b.ts-a.ts).forEach(z=>out.push(k+':'+z.id));
  if(kinds.includes('cb'))put('cb',all('cb'),b=>b.t||'',b=>[b.cite,b.top].concat((b.secs||[]).map(s=>/rule|fact/i.test(s.h)?s.x:'')).join(' '));
  if(kinds.includes('rule')&&!o.cls||kinds.includes('rule')&&q)W().rb.find(q).forEach(r=>out.push(r));
  if(kinds.includes('ol'))put('ol',all('ol').filter(x=>!x.tp),x=>x.t||'',x=>W().library.ol.kind(x.k));
  if(kinds.includes('nt'))put('nt',all('nt'),x=>x.t||'',x=>x.top||'');
  return out.filter(r=>r!==o.not)}
/* o: {t: heading, kinds, q, not, on(ref), make: true to offer a new brief} */
function pick(o){let k='',c='',hits=[];const K=o.kinds||['cb','rule','ol','nt'];
  const f=A().dialog(`<h3>${esc(o.t)}</h3><input id="lkQ" type="search" autocomplete="off" placeholder="${K.length===1&&K[0]==='cb'?'Search your case briefs':'A case, a rule number, an outline'}" aria-label="Search" value="${esc(o.q||'')}">${K.length>1?`<div class="seg2 lkk" role="group" aria-label="What kind">${[['','All']].concat(K.map(x=>[x,{cb:'Cases',rule:'Rules',ol:'Outlines',nt:'Notes'}[x]])).map(([v,l])=>`<button type="button" data-k="${v}">${l}</button>`).join('')}</div>`:`<select id="lkC" aria-label="Class">${A().clsOpts('','Every class')}</select>`}<div id="lkR" class="lkr1" aria-live="polite"></div><div class="row"><button type="button" data-no>Cancel</button></div>`);
  const run=()=>{const q=$('lkQ').value;hits=find(q,k?[k]:K,{not:o.not,cls:c}).slice(0,40);f.querySelectorAll('.lkk button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.k===k));
    $('lkR').innerHTML=hits.map((r,i)=>{const x=info(r);return x?`<button type="button" class="hit" data-h="${i}"><small>${KIND[x.k]}</small><b>${esc(cut(x.t,110))}</b><span>${esc(x.s)}</span></button>`:''}).join('')+(o.make&&q.trim()?`<button type="button" class="hit" data-new><small>New</small><b>Brief “${esc(cut(q.trim(),60))}”</b><span>Adds it to your case briefs. Fill it in later.</span></button>`:'')||`<p class="emp">${q.trim()?'Nothing found.':K[0]==='cb'&&K.length===1?'You have no case briefs yet. Type a case name to start one.':'Type to search.'}</p>`};
  $('lkQ').oninput=run;$('lkQ').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();const b=$('lkR').querySelector('button');if(b)b.click()}};if($('lkC'))$('lkC').onchange=e=>{c=e.target.value;run()};
  f.onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.k!=null){k=b.dataset.k;run()}else if('no' in b.dataset){A().shut();if(o.off)o.off()}else if(b.dataset.h!=null){const r=hits[+b.dataset.h];A().shut();o.on(r)}else if('new' in b.dataset){const r='cb:'+W().library.stub($('lkQ').value.trim(),o.cls||'');A().shut();o.on(r)}};
  run();$('lkQ').focus();$('lkQ').select();if(K.includes('rule'))W().rb.ready().then(()=>{if($('lkQ'))run()})}
const linkTo=ref=>pick({t:'Link to what?',not:ref,on:r=>{const ok=add(ref,r);refresh();toast(ok?'Linked. It shows on both ends.':'Those are already linked')}});

/* ---------- sending words somewhere else. o: {t: name, x: plain words, h: formatted words, ref: where they came from, cls, top} ---------- */
const lines=x=>String(x).split('\n').filter(s=>s.trim()).map(s=>'<p>'+esc(s.trim())+'</p>').join('');
const quote=o=>(o.t?'<h4>'+esc(o.t)+'</h4>':'')+(o.h||'<blockquote>'+lines(o.x)+'</blockquote>')+(o.ref&&info(o.ref)?`<p>From <a data-r="${esc(o.ref)}">${esc(info(o.ref).t)}</a></p>`:'');
function send(o){const f=A().dialog(`<h3>Send this to</h3><p class="sub">${esc(cut(o.t?o.t+(o.x?': ':''):'',90)+cut(o.x.replace(/\s+/g,' '),150))}</p><div class="stack"><button type="button" data-s="card"><b>A flash card</b></button><button type="button" data-s="nt"><b>My notes</b></button><button type="button" data-s="ol"><b>My outline</b></button>${o.own?'':'<button type="button" data-s="rb"><b>My own rule book</b></button>'}${o.ref?'<button type="button" data-s="lk"><b>Link it to a case, note or outline</b></button>':''}</div><div class="row"><button type="button" data-no>Cancel</button></div>`);
  f.querySelector('[data-no]').onclick=A().shut;f.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>{const s=b.dataset.s;A().shut();if(s==='card')A().newCard(o.cls||'',o.t?(o.q||'What is the rule: '+o.t+'?'):'',o.x,o.top||'');else if(s==='rb')W().rb.take(o);else if(s==='lk')linkTo(o.ref);else where(s,o)})}
function where(k,o){const L=W().library,nt=k==='nt',l=all(k).filter(x=>!x.tp).sort((a,b)=>(inCls(b,o.cls)-inCls(a,o.cls))||b.ts-a.ts).slice(0,60);
  const f=A().dialog(`<h3>${nt?'Which note?':'Which outline?'}</h3><p class="sub">It goes at the end. You can move it after.</p><div class="stack lkw"><button type="button" data-w=""><b>${nt?'Start a new note':'Start a new outline'}</b><small>${esc(o.cls?A().nm(o.cls):'No class')}</small></button>${l.map(x=>`<button type="button" data-w="${esc(x.id)}"><b>${esc(x.t||'Untitled')}</b><small>${esc(info(k+':'+x.id).s)}</small></button>`).join('')}</div><div class="row"><button type="button" data-no>Cancel</button></div>`);
  f.querySelector('[data-no]').onclick=A().shut;f.querySelectorAll('[data-w]').forEach(b=>b.onclick=()=>{A().shut();const id=L.append(k,b.dataset.w,quote(o),{cls:o.cls||'',t:o.t||'',x:o.x,ref:o.ref});toast('Added to '+cut(info(k+':'+id).t,40),'Open it',()=>open(k+':'+id))})}

/* the question before anything is deleted or moved, and the saved sign. history.js has both; without it a plain box asks */
function ask(o,yes,no){if(window.HIST&&HIST.ask)return HIST.ask(Object.assign({},o,{cancel:no}),yes);const f=A().dialog(`<h3>${esc(o.t)}</h3><p>${esc(o.b)}</p><div class="row"><button type="button" class="pri" data-y>${esc(o.yes)}</button><button type="button" data-no>Cancel</button></div>`);f.querySelector('[data-y]').onclick=()=>{A().shut();yes()};f.querySelector('[data-no]').onclick=()=>{A().shut();if(no)no()}}
const hist=(k,id)=>window.HIST&&HIST.bar?HIST.bar(k,id):'';
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-lk]');if(!b)return;const k=b.dataset.lk;e.preventDefault();
  if(k==='go')open(b.dataset.ref);else if(k==='add')linkTo(b.dataset.ref);else if(k==='rm'){const l=D().lk[b.dataset.id];if(!l)return;A().drop('lk',l.id);refresh();toast('Unlinked','Undo',()=>{A().put('lk',l.id,l);refresh()})}
  else if(k==='back'){const t=trail.pop();if(t)show(t.from);A().redraw()}});
return{info,of,add,gone,panel,refresh,open,backBtn,find,pick,send,linkTo,inCls,inside,ask,hist,OK,KIND,at:cur}}();
