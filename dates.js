/* School dates: reads the school's own academic calendar page, puts its dates on the calendar, keeps them current, and warns early about registration.
   Saved in app-sd: page (the academic calendar), info (the page that links the registration instructions), map (which calendar entry each school date became), it (the dates as last read),
   tr (registration days by credits, one set per semester), grp (the group the student is in), tm and tz (when registration opens, on the school's clock), news, chk. */
window.SchoolDates=function(hbk,rec){
'use strict';
const A=()=>window.APP,D=()=>A().D,$=i=>document.getElementById(i),pl=(n,w)=>n+' '+w+(n===1?'':'s');
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const st=()=>D().app.sd||{},save=o=>A().put('app','sd',Object.assign({},st(),o)),host=u=>{try{return new URL(u).hostname.replace(/^www\./,'')}catch(e){return ''}};
const MON='jan feb mar apr may jun jul aug sep oct nov dec'.split(' '),p2=n=>String(n).padStart(2,'0'),SE=['Winter','Spring','Summer','Fall'];
const cap=s=>s.charAt(0).toUpperCase()+s.slice(1).toLowerCase();
const gap=(a,b)=>Math.round((new Date(b+'T12:00')-new Date(a+'T12:00'))/864e5);
const day=d=>new Date(d+'T12:00').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'});
let busy='',err='';

/* ---------- reading the page ---------- */
const SEM=/\b(fall|spring|summer|winter)\s+(20\d\d)\b/i,DATE=/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s*(\d{1,2})(?!\d)(?:\s*(?:-|–|—|to|through)\s*(?:(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s*)?(\d{1,2})(?!\d))?/i;
/* a fall calendar runs into January, and spring registration can sit in the fall before it */
const yearOf=(sem,m,y)=>/fall/i.test(sem)&&m<5?y+1:/spring|winter/i.test(sem)&&m>7?y-1:y;
const kindOf=t=>/(university|school|campus)\s+(is\s+)?closed/i.test(t)?'off':/make.?up/i.test(t)?'info':/drop|\badd\b|withdraw/i.test(t)?'dead':/cross.?div\w*.*regist/i.test(t)?'cross':/regist/i.test(t)?(/open|general/i.test(t)?'open':'reg'):/graduat/i.test(t)&&/deadline|fil(e|ing)|apply|application/i.test(t)?'grad':/mid.?term/i.test(t)?'mid':/exam|finals/i.test(t)?'exam':/grades/i.test(t)?'grades':/(first day|start|begin).*class|class.*(start|begin)/i.test(t)?'start':/closed|holiday|break|recess/i.test(t)?'off':/deadline|due/i.test(t)?'dead':'info';
function parse(html){const d=new DOMParser().parseFromString(html,'text/html'),o=[];d.querySelectorAll('script,style,nav,header,footer').forEach(e=>e.remove());d.querySelectorAll('br').forEach(e=>e.replaceWith(' '));let cur=null;
  const add=(l,w)=>{const m=w.match(DATE);if(!m||!cur)return;const label=l.replace(/\s+/g,' ').replace(/\s*\*?Monday Schedule\s*$/i,'').replace(/[“”]/g,'"').trim();if(!label||label.length>240)return;
    const mo=MON.indexOf(m[1].toLowerCase()),mk=(a,b)=>yearOf(cur.s,a,cur.y)+'-'+p2(a+1)+'-'+p2(+b);let s=mk(mo,m[2]),e=m[4]?mk(m[3]?MON.indexOf(m[3].toLowerCase()):mo,m[4]):'';
    const ob=w.match(/observed\s+(?:on\s+)?([a-z]+)\.?\s+(\d{1,2})/i);if(ob&&MON.includes(ob[1].slice(0,3).toLowerCase())){const x=mk(MON.indexOf(ob[1].slice(0,3).toLowerCase()),ob[2]);e=x>s?x:s;s=x<s?x:s}
    if(e&&e<=s)e='';const k=kindOf(label),q=label.match(/\b(fall|spring|summer|winter)\s*'?(\d{4}|\d\d)\b/i),f=['reg','open','cross'].includes(k)?(q?cap(q[1])+' '+(q[2].length===2?'20'+q[2]:q[2]):''):'';
    if(['reg','open','cross'].includes(k)&&!f)return;o.push({s:cur.n,k,t:label,d:s,e,f})};
  d.body.querySelectorAll('*').forEach(e=>{if(e.tagName==='TR'){const c=[...e.children].map(x=>x.textContent.trim());if(c.length>1){const i=c.findIndex((x,j)=>j&&DATE.test(x));if(i>0)add(c.slice(0,i).join(' '),c[i]);else if(DATE.test(c[0]))add(c.slice(1).join(' '),c[0])}return}
    if(e.closest('tr'))return;const t=e.textContent.trim();if(t.length<70&&SEM.test(t)&&!/regist/i.test(t)){const m=t.match(SEM);cur={s:m[1],y:+m[2],n:cap(m[1])+' '+m[2]}}
    else if(e.tagName==='LI'&&t.length<200){const m=t.match(DATE);if(m){const r=t.replace(m[0],'').replace(/^[\s:,–-]+|[\s:,–-]+$/g,'');if(r)add(r,m[0])}}});
  /* two drop deadlines on one day read as one */
  const out=[];o.forEach(x=>{const y=out.find(z=>z.s===x.s&&z.d===x.d&&z.k==='dead'&&x.k==='dead');if(y){if(!y.t.includes(x.t))y.t+='. '+x.t}else if(!out.some(z=>z.s===x.s&&z.d===x.d&&z.t===x.t))out.push(x)});return out}
const keyOf=x=>(x.f||x.s)+'|'+x.k+'|'+(['reg','open','cross','start','exam','mid','grades','grad'].includes(x.k)?'':x.t.toLowerCase().replace(/[^a-z]+/g,' ').trim().slice(0,60));

/* registration instructions: which day goes with how many credits */
function tiersOf(text){const m=text.match(/\b(fall|spring|summer|winter)\s+(20\d\d)\s+(?:semester\s+)?registration/i)||text.match(SEM);if(!m)return null;const y=+m[2],r=[];
  text.split('\n').forEach(l=>{const x=l.match(/^\s*(?:mon|tues|wednes|thurs|fri|satur|sun)day,?\s+([a-z]{3})[a-z]*\.?\s+(\d{1,2})\s*[|:–-]?\s+(\S.*)$/i);if(!x)return;const mo=MON.indexOf(x[1].toLowerCase());if(mo<0)return;const t=x[3].replace(/\s+/g,' ').trim(),c=t.match(/(\d{1,2})\s*(?:\+|[-–]\s*\d+\+?)?\s*credits?/i);
    r.push({d:(/spring|winter/i.test(m[1])&&mo>7?y-1:y)+'-'+p2(mo+1)+'-'+p2(+x[2]),t,k:/cross/i.test(t)?'cross':/general|open to (?:all|every|new)/i.test(t)?'open':/\bF-?1\b|veteran/i.test(t)&&!c?'pri':'cr',c:c?+c[1]:0})});
  const tm=text.match(/begins? at (\d{1,2})(?::(\d\d))?\s*([ap])\.?m/i);return r.some(x=>x.k==='cr')?{sem:cap(m[1])+' '+m[2],l:r,tm:tm?p2(+tm[1]%12+(/p/i.test(tm[3])?12:0))+':'+(tm[2]||'00'):''}:null}
async function readTiers(){const s=st();if(!s.info)return;const tr=Object.assign({},s.tr||{}),seen=Object.assign({},s.seen||{});let tm='';
  const html=await (await hbk.t.grab(s.info)).text(),d=new DOMParser().parseFromString(html,'text/html'),own=tiersOf(d.body.innerText||d.body.textContent);if(own){tr[own.sem]=own.l;tm=own.tm}
  const l=[...d.querySelectorAll('a[href]')].map(a=>{try{const u=new URL(a.getAttribute('href'),s.info).href;return{u,t:a.textContent+' '+decodeURIComponent(u.split('/').pop())}}catch(e){return null}}).filter(x=>x&&/registration\s*instructions/i.test(x.t)&&/^https:/.test(x.u));
  for(const x of l.slice(0,4)){if(seen[x.u]===A().today())continue;try{const b=await hbk.t.grab(x.u);let t='';if(/pdf/i.test(b.type)||/\.pdf/i.test(x.u))t=(await hbk.t.readPdf(await b.arrayBuffer(),()=>{})).map(g=>g.l.map(q=>q.t).join('\n')).join('\n');else{const e=new DOMParser().parseFromString(await b.text(),'text/html');t=[...e.querySelectorAll('tr,p,li,h1,h2,h3')].map(q=>[...(q.tagName==='TR'?q.children:[q])].map(c=>c.textContent.trim()).join(' ')).join('\n')}
      const r=tiersOf(t);if(r){tr[r.sem]=r.l;tm=r.tm||tm;(tr._u=tr._u||{})[r.sem]=x.u}seen[x.u]=A().today()}catch(e){}}
  save(Object.assign({tr,seen},tm?{tm}:{}))}

/* ---------- the student's own day ---------- */
const K=s=>{const t=A().term(s);return t?t.k:0};
/* credits from every semester that will be over by that date, a repeated class once */
function credits(d){const y=+d.slice(0,4),m=+d.slice(5,7),now=y*4+(m<6?1:m<8?2:3),g=new Map();rec.rows().forEach(x=>{if(!x.pos&&x.k&&x.k<now&&+x.cr>0)g.set(x.t.replace(/\(.*?\)/g,'').toLowerCase().trim(),+x.cr)});return[...g.values()].reduce((a,b)=>a+b,0)}
const allTiers=()=>Object.entries(st().tr||{}).filter(([k])=>k[0]!=='_').sort((a,b)=>K(b[0])-K(a[0]));
const groups=()=>{const t=allTiers()[0];return t?t[1].filter(x=>x.k==='cr'||x.k==='pri'):[]};
function pick(l,d){const g=st().grp,c=l.filter(x=>x.k==='cr').sort((a,b)=>b.c-a.c);if(g==='pri')return l.find(x=>x.k==='pri')||c[0];if(g!=null&&g!=='')return c.find(x=>x.c<=+g)||c[c.length-1];const n=credits(d);return c.find(x=>x.c<=n)||c[c.length-1]}
/* the posted day when there is one, otherwise the same spot in line as last time */
function myDay(sem){const it=st().it||[],r=it.find(x=>x.k==='reg'&&x.f===sem),o=it.find(x=>x.k==='open'&&x.f===sem),T=(st().tr||{})[sem];
  if(T){const x=pick(T,T[0].d);if(x)return{d:x.d,est:0,t:x.t,first:T[0].d,open:o&&o.d}}
  if(!r)return o?{d:o.d,est:0,first:o.d,open:o.d}:null;const L=allTiers()[0];if(!L)return{d:r.d,est:0,first:r.d,open:o&&o.d};
  const x=pick(L[1],r.d);let d=A().plus(r.d,gap(L[1][0].d,x.d));if(o&&d>o.d)d=o.d;return{d,est:1,t:x.t,from:L[0],first:r.d,open:o&&o.d}}
/* the school's clock, shown on this device's clock */
function local(d,tm,tz){if(!tm)return'';if(!tz)return tm;try{const[h,m]=tm.split(':').map(Number),g=Date.UTC(+d.slice(0,4),+d.slice(5,7)-1,+d.slice(8),h,m),p={};new Intl.DateTimeFormat('en-US',{timeZone:tz,hourCycle:'h23',year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric'}).formatToParts(new Date(g)).forEach(x=>p[x.type]=+x.value);const off=Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute)-g,t=new Date(g-off);return p2(t.getHours())+':'+p2(t.getMinutes())}catch(e){return tm}}

/* ---------- onto the calendar ---------- */
/* the student type can change from semester to semester */
const trkFor=f=>{const x=A().term(f);return rec.trkAt&&x?rec.trkAt(x.k):(D().app.rec||{}).trk};
const NAME={reg:x=>x.f+' registration starts (first group)',open:x=>x.f+' registration is open to everyone',cross:x=>x.f+' cross-division registration opens'+({ftd:' (evening classes open to you)',ptd:' (evening classes open to you)',pte:' (day classes open to you)'}[trkFor(x.f)]||'')};
const say=x=>NAME[x.k]?NAME[x.k](x):x.t.replace(/\s*\([^)]{40,}\)/,'').replace(/[\s,.–-]*(University|law school|school|campus)\s+closed\.?\s*$/i,', school closed').replace(/\s+\./g,'.').replace(/^./,c=>c.toUpperCase())+(['off','grad'].includes(x.k)||x.t.includes(x.s)?'':', '+x.s);
const gradYear=()=>{const y=+(D().app.prefs||{}).y1;return y?y+((l=>l.length&&l.every(v=>/^pt/.test(v))?4:3)(((D().app.rec||{}).trh||[]).map(x=>x.v).concat((D().app.rec||{}).trh?[]:[(D().app.rec||{}).trk||'']))):0};
function alerts(x,t){const s=x.s;switch(x.k){case'open':return[[1,'Tomorrow: '+t]];case'cross':return[[1,'Tomorrow: '+t]];case'dead':return[[7,'1 week left: '+t],[1,'Tomorrow: '+t]];case'start':return[[7,'1 week until classes start'],[1,'Classes start tomorrow']];case'exam':return[[21,'3 weeks until exams start'],[7,'1 week until exams start']];case'mid':return[[14,'2 weeks until midterms can start']];case'grades':return[[0,s+' grades should be in today. Add yours in Classes and GPA']];
  case'grad':return gradYear()&&(+(s.match(/\d{4}/)||[0])[0]<gradYear()&&!(/fall/i.test(s)&&+(s.match(/\d{4}/)||[0])[0]===gradYear()-1))?[]:[[14,'2 weeks left: '+t],[2,'2 days left: '+t]]}return[]}
const words=s=>s.toLowerCase().replace(/[^a-z ]/g,' ').split(/\s+/).filter(w=>w.length>3).map(w=>w.slice(0,5));
function sync(first){const s=st(),map=Object.assign({},s.map||{}),t0=A().today(),news=[];let n=0,used=new Set(Object.values(map));
  const put=(k,x,t,o)=>{const src=Object.assign({type:'school',cls:'',days:[],end2:'',until:'',loc:'',off:x.k==='off',start:'',end:x.e||'',notes:'From your school’s academic calendar'+(x.s?', '+x.s:'')+'.'+(x.t&&/\([^)]{40,}\)/.test(x.t)?' '+x.t:'')},o);let id=map[k];
    if(id&&!D().ev[id])return;/* the student deleted it */
    if(!id){if((x.e||x.d)<t0)return;const w=words(t+' '+x.t),c=x.k==='my'?[]:Object.values(D().ev).filter(e=>e.type==='school'&&!e.sd&&!used.has(e.id)&&e.date===x.d).map(e=>[words(e.title).filter(v=>w.includes(v)).length,e]).sort((a,b)=>b[0]-a[0]);
      id=c[0]&&c[0][0]?c[0][1].id:'sd'+A().nid()+n;map[k]=id;used.add(id);n++;if(!first)news.push('New: '+t+', '+day(x.d))}
    const e=D().ev[id],mine=e&&e.sd&&e.sd!==e.date;if(mine)return;/* moved by hand, so it stays */
    const v=Object.assign({},e||{},src,{date:x.d,title:e&&e.sd&&e.sdt&&e.title!==e.sdt?e.title:t,sdt:t,sd:x.d,sk:x.k,rm:o&&o.rm||alerts(x,t)});if(e&&e.sd&&x.d!==e.sd&&x.k!=='my')news.push('Moved: '+t+', now '+day(x.d)+' instead of '+day(e.sd));
    const cut=q=>JSON.stringify(Object.keys(q||{}).filter(z=>z!=='ts'&&z!=='id').sort().map(z=>[z,q[z]]));if(cut(e)!==cut(v))A().put('ev',id,v)};
  (s.it||[]).forEach(x=>put(keyOf(x),x,say(x),null));
  [...new Set((s.it||[]).filter(x=>['reg','open'].includes(x.k)).map(x=>x.f))].forEach(f=>{const m=myDay(f);if(!m)return;const at=local(m.d,s.tm,s.tz),c=at?' at '+A().clock(at):'';
    put('my|'+f,{k:'my',d:m.d,s:f},'My '+f+' registration day'+(m.est?' (estimate)':''),{start:at,utc:1,notes:(at?'Opens at '+A().clock(s.tm)+(zone()?' '+zone():'')+'. ':'')+(m.est?'Estimated. Your school has not posted the days by credits for '+f+' yet. This is where your group was in line for '+m.from+'. This updates when the school posts it.':m.t?'Your group: '+m.t+'.':''),
      rm:[[28,'Plan your '+f+' classes now, before registration opens'],[14,'Clear any holds, and book advising, before '+f+' registration'],[7,m.est?'Look up your exact '+f+' registration day':'1 week until you register for '+f+'. Have a backup for each class'],[1,(m.est?'Registration for '+f+' may be tomorrow':'You register for '+f+' tomorrow')+c],[0,'Register for '+f+(m.est?' today, if your day is posted as today':' now'),at]]})});
  save({map,news:first?[]:(s.news||[]).concat(news).slice(-8)});return n}

/* ---------- getting the dates ---------- */
async function discover(){const h=(D().app.hb||{}).page;if(!h||/\.pdf/i.test(h))return'';try{const d=new DOMParser().parseFromString(await (await hbk.t.grab(h)).text(),'text/html'),a=[...d.querySelectorAll('a[href]')].find(x=>/academic calendar/i.test(x.textContent)||/academic-calendar/i.test(x.getAttribute('href')));return a?new URL(a.getAttribute('href'),h).href:''}catch(e){return''}}
async function read(page,loud){const html=await (await hbk.t.grab(page)).text(),it=parse(html);if(it.length<4)throw'few';const first=!st().map;
  let info=st().info||'';if(!info){const d=new DOMParser().parseFromString(html,'text/html'),a=[...d.querySelectorAll('a[href]')].find(x=>/semester (and registration )?information|registration (information|instructions)/i.test(x.textContent));if(a)try{info=new URL(a.getAttribute('href'),page).href}catch(e){}}
  save({page,info,it,chk:A().today(),tz:st().tz==null?Intl.DateTimeFormat().resolvedOptions().timeZone:st().tz});try{await readTiers()}catch(e){}return sync(first)}
async function get(u){if(busy)return;err='';busy='1';A().draw();try{const n=await read(u,1);busy='';A().draw();toast(n?pl(n,'school date')+' added to your calendar':'Your school dates are up to date')}catch(e){busy='';err=e==='few'?'No dates were found there. Paste the page that lists your semester dates, one row for each.':'That page did not open from here. Check the address, or add the dates by hand.';A().draw()}}
let going=0;async function check(){const s=st();if(going||busy||!A()||!A().loaded()||!s.page||s.chk===A().today()&&s.map)return;going=1;try{await read(s.page);A().draw()}catch(e){}going=0}
setTimeout(check,3500);setInterval(check,60000*20);

/* ---------- what shows ---------- */
function upcoming(){const t=A().today(),now=new Date(),y=now.getFullYear(),k0=y*4+(now.getMonth()<5?1:now.getMonth()<7?2:3),o=[];for(let i=0;i<8&&o.length<3;i++){const k=k0+i,s=k%4,yr=(k-s)/4;if(!s)continue;const f=SE[s]+' '+yr,m=myDay(f);if(m){if(m.d>=t||m.open&&m.open>=t)o.push([f,m])}else if(i&&(st().it||[]).length&&!(st().it||[]).some(x=>x.s===f&&x.d<=t))o.push([f,null])}return o}
/* next registration within four weeks, for the notice and the badge */
const soon=()=>{if(!st().map)return null;const t=A().today(),x=upcoming().find(([,m])=>m&&gap(t,m.d)<=28&&gap(t,m.d)>=-1&&!((st().ok||{})[m.d]));return x?{f:x[0],m:x[1],n:gap(t,x[1].d)}:null};
const badge=()=>{const s=soon();return s&&s.n<=7?1:(st().news||[]).length?1:0};
const zone=()=>(TZ.find(x=>x[0]===st().tz)||[])[1]||'',when=m=>{const at=local(m.d,st().tm,st().tz);return day(m.d)+(at?', '+A().clock(at)+(at!==st().tm?' your time ('+A().clock(st().tm)+' '+zone()+')':zone()?' '+zone():''):'')};
function notice(){const s=soon(),n=st().news||[];return(s?`<div class="hbn"><div><b>${s.n<0?'Registration for '+esc(s.f)+' has started.':s.n===0?'You register for '+esc(s.f)+' today.':esc(s.f)+' registration: your day is '+(s.n===1?'tomorrow':'in '+pl(s.n,'day'))+'.'}</b><p>${esc(when(s.m))}${s.m.est?'. This is an estimate until your school posts the days by credits.':'.'}</p></div><div class="row" style="margin:0"><button class="pri" data-k="sd-plan">Plan my classes</button><button data-k="sd-ok" data-d="${s.m.d}">I am registered</button></div></div>`:'')+
  (n.length?`<div class="hbn"><div><b>Your school changed its calendar.</b>${n.map(x=>`<p>${esc(x)}</p>`).join('')}</div><button data-k="sd-seen">Got it</button></div>`:'')}
function panel(){const s=st(),t=A().today();
  if(!s.map)return `<div class="panel sdp"><h3>Registration and school dates</h3>${busy?'<p class="emp" role="status">Reading your school’s calendar</p>':`<p class="sub">Paste your school’s academic calendar page. Its dates go on your calendar, and you get a warning weeks before registration opens.</p>${err?`<p class="err">${esc(err)}</p>`:''}<label for="sdU">Web address</label><input id="sdU" inputmode="url" value="${esc(s.page||'')}" placeholder="https://"><div class="row"><button class="pri" data-k="sd-get">Get the dates</button>${(D().app.hb||{}).page?'<button data-k="sd-find">Find it from my handbook page</button>':''}</div>`}</div>`;
  return `<div class="panel sdp"><h3>Registration</h3>${upcoming().map(([f,m])=>{if(!m)return `<div class="cd"><div class="d">–</div><div><b>${esc(f)}</b><small>Not posted yet. It shows here when your school posts it.</small></div></div>`;const n=gap(t,m.d);return `<div class="cd${n<=7?' soon':''}"><div class="d">${n<=0?'Now':n}<small>${n<=0?'':n===1?'day':'days'}</small></div><div><b>${esc(f)}</b><small>Your day: ${esc(when(m))}${m.est?' (estimate)':''}</small><small>${m.first!==m.d?'First group '+esc(day(m.first)):''}${m.open&&m.open!==m.d?(m.first!==m.d?' · ':'')+'Everyone '+esc(day(m.open)):''}</small></div><button class="sm" data-k="sd-plan">Plan</button></div>`}).join('')}
  <div class="row"><button class="sm pri" data-k="sd-phone">Put alerts on my phone</button><button class="sm" data-k="sd-set">My group and settings</button></div><p class="sub">From <a href="${esc(s.page)}" target="_blank" rel="noopener noreferrer">your school’s calendar</a>, checked ${s.chk===t?'today':'on '+esc(day(s.chk))}. Reminders also show in your to-dos.</p>${err?`<p class="err">${esc(err)}</p>`:''}</div>`}
const TZ=[['America/New_York','Eastern'],['America/Chicago','Central'],['America/Denver','Mountain'],['America/Phoenix','Arizona'],['America/Los_Angeles','Pacific'],['America/Anchorage','Alaska'],['Pacific/Honolulu','Hawaii']];
function settings(){const s=st(),g=groups(),L=allTiers()[0],n=credits(A().today()),op=(l,v)=>l.map(([k,t])=>`<option value="${esc(k)}" ${String(k)===String(v==null?'':v)?'selected':''}>${esc(t)}</option>`).join(''),tz=TZ.some(x=>x[0]===s.tz)?TZ:[[s.tz||'','My own time zone']].concat(TZ);
  A().dialog(`<h3>Registration settings</h3>${g.length?`<label for="sG">My registration group</label><select id="sG">${op([['','Work it out from my classes']].concat(g.map(x=>[x.k==='pri'?'pri':x.c,x.t.replace(/\s*\*.*$/,'')])),s.grp)}</select><p class="sub">Your class list shows ${n} finished credits. The groups are from ${esc(L[0])}.</p>`:''}<div class="two"><div><label for="sT">Registration opens at</label><input type="time" id="sT" value="${esc(s.tm||'')}"></div><div><label for="sZ">School’s time zone</label><select id="sZ">${op(tz,s.tz)}</select></div></div><label for="sP">Academic calendar page</label><input id="sP" inputmode="url" value="${esc(s.page||'')}"><label for="sI">Page with registration instructions</label><input id="sI" inputmode="url" value="${esc(s.info||'')}" placeholder="https://"><p class="err" id="sE" hidden></p><div class="row"><button type="button" class="pri" data-ok>Save</button><button type="button" data-no>Cancel</button><button type="button" id="sX">Remove school dates</button></div>`);
  const q=k=>$('dlg').querySelector(k);q('[data-no]').onclick=A().shut;$('sX').onclick=()=>{Object.values(st().map||{}).forEach(i=>{if(D().ev[i])A().drop('ev',i)});A().put('app','sd',{page:'',info:st().info});A().shut();A().draw();toast('School dates removed')};
  q('[data-ok]').onclick=()=>{const u=k=>{let x=$(k).value.trim();if(x&&!/^https?:/i.test(x))x='https://'+x;return x.replace(/^http:/i,'https:')},P=u('sP'),I=u('sI');if(!/\./.test(host(P))||I&&!/\./.test(host(I))){$('sE').hidden=false;$('sE').textContent='That does not look like a web address.';return}
    const again=P!==s.page||I!==s.info;save({grp:$('sG')?$('sG').value:s.grp,tm:$('sT').value,tz:$('sZ').value,page:P,info:I});A().shut();if(again)get(P);else{sync(false);A().draw();toast('Saved')}}}
function click(k,b){({get:()=>{let u=$('sdU').value.trim();if(u&&!/^https?:/i.test(u))u='https://'+u;if(!/\./.test(host(u))){err='That does not look like a web address. Copy it from the top of the page you want.';return A().draw()}get(u.replace(/^http:/i,'https:'))},
  find:async()=>{const u=await discover();if(u)get(u);else{err='No calendar link was found on your handbook page. Paste the address instead.';A().draw()}},
  plan:()=>{A().go('record');const x=document.querySelector('#v-record [data-m=rtab][data-id=pos]');if(x)x.click()},ok:()=>{save({ok:Object.assign({},st().ok||{},{[b.dataset.d]:1})});Object.values(D().ev).forEach(e=>{if(e.sk==='my'&&e.date===b.dataset.d)A().put('ev',e.id,Object.assign({},e,{done:Date.now()}))});A().draw();toast('Good. No more reminders for that one.')},
  seen:()=>{save({news:[]});A().draw()},set:settings,phone:()=>{A().dialog(`<h3>Alerts when this site is closed</h3><p>This saves a small calendar file with your registration and school dates. Your phone’s own calendar then alerts you, even with the site closed. It is free.</p><ol class="sdl"><li>Press Save the file.</li><li>Open the file. On an iPhone it is in Files, under Downloads.</li><li>Press Add All.</li></ol><p class="sub">Do it again if your school changes a date. Google Calendar keeps the dates from a file but not the alerts, so set those there.</p><div class="row"><button type="button" class="pri" data-ok>Save the file</button><button type="button" data-no>Cancel</button></div>`);$('dlg').querySelector('[data-no]').onclick=A().shut;$('dlg').querySelector('[data-ok]').onclick=async()=>{await A().ics(e=>!!e.sd);A().shut();toast('Saved to your downloads')}}
}[k]||(()=>{}))()}
return{notice,panel,badge,click,check,again:()=>{if(st().map)sync(st().chk?false:true)},t:{parse,tiersOf,myDay,local,credits,sync,kindOf}}};
