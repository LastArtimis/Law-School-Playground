/* Time blocks: a page inside Calendar where a student gives every part of a day a start and an end.
   Saved kind tb: t name, kind, cls class, date, s and e minutes after midnight, days repeat on these weekdays, until, skip dates left out, note, done {date:1}, ref the study task or to-do it was made from. */
window.TimeBlocks=function(){
'use strict';
const A=()=>window.APP,D=()=>A().D,$=i=>document.getElementById(i),pad=n=>String(n).padStart(2,'0'),pl=(n,w)=>n+' '+w+(n===1?'':'s');
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const DOW=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'],HH=76,STEP=15;
/* name, color, counts as studying */
const K={read:['Reading and briefing','#2f6fd0',1],review:['Class notes','#5346a8',1],outline:['Outlining','#0a8066',1],practice:['Practice questions','#a3245f',1],cards:['Flash cards','#8a4fd0',1],write:['Writing','#8f5230',1],cls:['Class','#1b3a78'],work:['Work','#4f6314'],meal:['Meal','#b04a12'],move:['Exercise','#0b6480'],rest:['Break','#5c677d'],life:['Personal','#c23a7e'],sleep:['Sleep','#3f4a5e']};
const mm=t=>{const[h,m]=String(t).split(':').map(Number);return h*60+(m||0)},hm=n=>pad(Math.floor(n/60))+':'+pad(n%60);
const clk=n=>n>=1440?'midnight':A().clock(hm(n)),span=(s,e)=>{const a=clk(s),b=clk(e);return(a.slice(-2)===b.slice(-2)?a.slice(0,-3):a)+' to '+b};
const dur=m=>m>=60?Math.floor(m/60)+' h'+(m%60?' '+m%60+' min':''):m+' min';
const dw=d=>{const p=d.split('-');return new Date(+p[0],p[1]-1,+p[2],12).getDay()},wkOf=d=>A().plus(d,-dw(d));
const color=b=>b.cls&&(K[b.kind]||[])[2]?A().color(b.cls):(K[b.kind]||K.life)[1];
const rep=b=>(b.days||[]).length>0;
const list=d=>Object.values(D().tb).filter(b=>rep(b)?b.date<=d&&(!b.until||b.until>=d)&&b.days.includes(dw(d))&&!(b.skip||[]).includes(d):b.date===d).sort((a,b)=>a.s-b.s||a.e-b.e);
const evs=d=>A().on(d).filter(e=>e.start).map(e=>({ev:e,s:mm(e.start),e:Math.max(mm(e.start)+15,e.end2?mm(e.end2):mm(e.start)+60)}));
const put=b=>A().put('tb',b.id||A().nid(),b),copy=o=>JSON.parse(JSON.stringify(o));
let day='',wide=false,top=null,sample=false,last=60;
try{wide=localStorage.getItem('lb_tbw')==='1'}catch(e){}
const phone=()=>innerWidth<=860,week=()=>sample||wide&&!phone();

/* ---------- templates ---------- */
const T=(k,t,a,b)=>({kind:k,t,s:mm(a),e:mm(b)});
const TPL=[
 {id:'class',n:'Day with classes',d:'Reading before class, notes right after, and tomorrow ready before bed. Your classes stay where they are and the blocks fit around them.',b:[T('life','Get ready and breakfast','7:00','8:00'),T('read','Last look at today’s reading','8:00','9:00'),T('meal','Lunch','12:15','13:00'),T('review','Clean up today’s class notes','16:00','16:30'),T('read','Read and brief for tomorrow','16:30','18:00'),T('meal','Dinner','18:00','19:00'),T('read','Finish tomorrow’s reading','19:00','20:30'),T('cards','Flash cards','20:30','20:45'),T('rest','Wind down','21:30','22:30')]},
 {id:'free',n:'Day with no classes',d:'Hard work in the morning, lighter work after lunch, and a real stop.',b:[T('move','Exercise','8:00','8:45'),T('outline','Outline this week’s topics','9:30','11:00'),T('rest','Break','11:00','11:15'),T('outline','Keep outlining','11:15','12:30'),T('meal','Lunch','12:30','13:30'),T('practice','Practice questions','13:30','15:00'),T('rest','Break','15:00','15:15'),T('read','Read ahead and brief cases','15:15','17:15'),T('cards','Flash cards','17:15','17:45'),T('meal','Dinner','18:00','19:00')]},
 {id:'finals',n:'Finals day',d:'A timed practice exam at the hour your real one starts, then fix what went wrong.',b:[T('life','Breakfast','7:30','8:15'),T('cards','Rules from memory','8:15','9:00'),T('practice','Timed practice exam','9:00','12:00'),T('meal','Lunch, away from your desk','12:00','13:00'),T('review','Check it against the answer key','13:00','14:15'),T('rest','Break','14:15','14:45'),T('outline','Shorten your outline','14:45','16:30'),T('move','Walk','16:30','17:15'),T('meal','Dinner','18:00','19:00'),T('cards','Rules you missed','19:00','20:00'),T('sleep','Sleep','22:30','24:00')]},
 {id:'work',n:'Workday with evening study',d:'For a day job, clerkship or externship: a little at lunch and one strong block at night.',b:[T('cards','Flash cards with coffee','7:00','7:30'),T('work','Work','9:00','17:00'),T('meal','Dinner','17:45','18:30'),T('read','Read and brief','18:30','20:00'),T('rest','Break','20:00','20:15'),T('review','Class notes and outline','20:15','21:15'),T('rest','Wind down','21:30','22:30')]},
 {id:'sunday',n:'Sunday reset',d:'Half a day to catch up and set up the week, and the rest of it off.',b:[T('life','Slow morning, laundry, groceries','9:00','11:30'),T('meal','Lunch','12:00','13:00'),T('review','Plan the week and check due dates','13:00','13:30'),T('read','Monday’s reading','13:30','15:30'),T('outline','Add last week to your outlines','15:45','17:00'),T('life','Off for the night','18:00','22:00')]},
 {id:'hour',n:'One hour, four quick blocks',d:'Fifteen minutes each. Good for a gap between classes.',b:[T('cards','Flash cards','12:00','12:15'),T('read','Brief one case','12:15','12:30'),T('practice','Two practice questions','12:30','12:45'),T('review','Fix your notes','12:45','13:00')]},
 {id:'deep',n:'Two hours of deep work',d:'Fifty minutes on, ten off, twice.',b:[T('outline','Outline, phone away','14:00','14:50'),T('rest','Break','14:50','15:00'),T('outline','Outline, second round','15:00','15:50'),T('rest','Break','15:50','16:00')]}];
const mineT=()=>(D().app.tbt||{}).l||[],setT=l=>A().put('app','tbt',{l});
/* the filled-in example: a full week for a made-up schedule, with the student's own class names when there are some */
const names=()=>{const on=A().classes().filter(c=>c.on&&!A().past(c)).map(c=>c.n);return on},GEN=['Contracts','Torts','Property','Civil Procedure I'];
function example(){const mine=names(),n=i=>mine.length?mine[i%mine.length]:'',nm=i=>mine.length?A().nm(n(i)):GEN[i],b=(k,t,a,e,i)=>Object.assign(T(k,t,a,e),i==null?{}:{cls:n(i)}),c=(i,a,e)=>Object.assign(T('cls',nm(i),a,e),{cls:n(i)});
  const mw=[b('read','Last look at '+nm(0),'9:00','10:00',0),c(0,'10:30','11:45'),b('meal','Lunch','12:00','12:45'),c(1,'13:00','14:15'),b('review','Clean up notes','14:30','15:00',1),b('read','Read '+nm(2),'15:15','17:00',2),b('meal','Dinner','18:00','19:00'),b('read','Read '+nm(3),'19:00','20:30',3),b('cards','Flash cards','20:30','20:45')],
   tt=[b('move','Gym','8:00','9:00'),b('read','Last look at '+nm(2),'9:30','10:15',2),c(2,'10:30','11:45'),b('meal','Lunch','12:00','12:45'),c(3,'14:30','15:45'),b('review','Clean up notes','16:00','16:30',3),b('read','Read '+nm(0),'16:30','18:00',0),b('meal','Dinner','18:00','19:00'),b('practice','Practice questions','19:00','20:00',1)];
  return[[b('life','Errands and rest','10:00','12:30'),b('review','Plan the week','13:00','13:30'),b('read','Monday’s reading','13:30','15:30',0),b('life','Off','17:00','22:00')],mw,tt,mw,tt,[b('outline','Outline '+nm(0),'9:30','11:15',0),b('rest','Break','11:15','11:30'),b('outline','Outline '+nm(1),'11:30','13:00',1),b('meal','Lunch','13:00','14:00'),b('practice','Timed essay','14:00','15:30',2),b('life','Night off','18:00','23:00')],[b('move','Long run','9:00','10:15'),b('outline','Outline '+nm(2),'11:00','13:00',2),b('meal','Lunch','13:00','14:00'),b('practice','Practice questions','14:00','15:30',3)]]}

/* ---------- drawing ---------- */
/* blocks that overlap share the width of the day */
function lay(l){l.sort((a,b)=>a.s-b.s||b.e-a.e);let g=[],end=-1;const fin=()=>{const c=[];g.forEach(x=>{let i=c.findIndex(e=>e<=x.s);if(i<0)i=c.length;c[i]=x.e;x.c=i});g.forEach(x=>x.n=c.length);g=[]};l.forEach(x=>{if(x.s>=end&&g.length)fin();g.push(x);end=Math.max(g.length===1?0:end,x.e)});fin();return l}
let H0=6;
function tile(x,d){const h=(x.e-x.s)/60*HH,pos=`top:${(x.s-H0*60)/60*HH}px;height:${h-2}px;left:calc(${x.c/x.n*100}% + 2px);width:calc(${100/x.n}% - 4px)`,sz=h<30?' xs':h<54?' s':'';
  if(x.ev)return `<button class="blk fix${sz}" style="${pos};--c:${x.ev.type==='class'?A().color(x.ev.cls):'#5c677d'}" data-k="ev" data-id="${esc(x.ev.id)}" data-d="${d}" title="From your calendar"><b>${esc(x.ev.title)}</b><small>${span(x.s,x.e)}${x.ev.loc?', '+esc(x.ev.loc):''}</small></button>`;
  const b=x.b,done=b.done&&b.done[d],sub=span(x.s,x.e)+(b.cls&&!b.t.includes(A().nm(b.cls))?' · '+A().nm(b.cls):'');
  if(sample)return `<div class="blk${sz}" style="${pos};--c:${b.kind==='cls'&&b.cls?A().color(b.cls):color(b)}"><b>${esc(b.t)}</b><small>${esc(sub)}</small></div>`;
  return `<div class="blk${sz}${done?' done':''}" style="${pos};--c:${color(b)}" data-tb="${esc(b.id)}" data-d="${d}"><button class="tbo" data-k="tb-open" data-id="${esc(b.id)}" data-d="${d}" aria-label="${esc(b.t)}, ${esc(sub)}${done?', done':''}. Open to edit"><b>${esc(b.t)}</b><small>${esc(sub)}${rep(b)&&!week()?' · weekly':''}</small></button><i class="gm" data-grip="move" aria-hidden="true"></i><i class="gz" data-grip="size" aria-hidden="true"></i></div>`}
function column(d,ex){const l=ex?ex.map(b=>({b,s:b.s,e:b.e})):evs(d).concat(list(d).map(b=>({b,s:b.s,e:b.e}))),now=new Date(),n=now.getHours()*60+now.getMinutes();
  return `<div class="tcol" data-col="${d}">${lay(l).map(x=>tile(x,d)).join('')}${!ex&&d===A().today()&&n>=H0*60?`<i class="nowl" style="top:${(n-H0*60)/60*HH}px"></i>`:''}</div>`}
function days(){const s=wkOf(day);return week()?[0,1,2,3,4,5,6].map(i=>A().plus(s,i)):[day]}
const title=()=>{const n=A().nice;if(sample)return'Example week';if(!week())return n(day,{weekday:'long',month:'long',day:'numeric'});const s=wkOf(day);return n(s,{month:'short',day:'numeric'})+' to '+n(A().plus(s,6),{month:'short',day:'numeric'})};
function total(l){const m={};l.forEach(b=>{const k=K[b.kind]?b.kind:'life';m[k]=(m[k]||0)+b.e-b.s});return Object.entries(m).sort((a,b)=>b[1]-a[1])}
function side(){const l=list(day),st=l.filter(b=>K[b.kind]&&K[b.kind][2]),sm=st.reduce((n,b)=>n+b.e-b.s,0),dn=st.filter(b=>b.done&&b.done[day]).reduce((n,b)=>n+b.e-b.s,0),used=new Set(l.map(b=>b.ref).filter(Boolean)),mx=Math.max(1,...total(l).map(x=>x[1]));
  const todo=A().tasksOn(day).filter(([p,t])=>!t.done&&!used.has('t|'+p.id+'|'+t.id)).map(([p,t])=>({ref:'t|'+p.id+'|'+t.id,t:t.t,m:t.m,s:dur(t.m)+' · '+p.title})).concat(A().tdOn(day).filter(x=>!x.done&&!used.has('d|'+x.id)).map(x=>({ref:'d|'+x.id,t:x.t,m:30,s:x.at?'To-do, '+A().clock(x.at):'To-do'})));
  return `<div class="panel"><h3>${sm?dur(sm)+' of studying':'Nothing blocked yet'}</h3>${l.length?`${sm?`<p class="sub">${dn>=sm?'All of it is done.':dn?dur(dn)+' done so far.':'Tick a block when you finish it.'}</p>`:''}${total(l).map(([k,m])=>`<div class="tot"><span>${K[k][0]}</span><b>${dur(m)}</b><i style="width:${m/mx*100}%;background:${K[k][1]}"></i></div>`).join('')}<div>${l.map(b=>`<label class="tick"><input type="checkbox" data-k="tb-tick" data-id="${esc(b.id)}" data-d="${day}" ${b.done&&b.done[day]?'checked':''}><span><b>${esc(b.t)}</b><small>${span(b.s,b.e)}</small></span></label>`).join('')}</div><div class="row"><button class="sm" data-k="tb-save">Save this day as a template</button><button class="sm" data-k="tb-clear">Clear the day</button></div>`:'<p class="sub">Press an empty time to add a block, or start from a template.</p>'}</div>
  ${todo.length?`<div class="panel"><h3>Not on the clock yet</h3><p class="sub">Study tasks and to-dos for this day. Place one and it goes in your next free time.</p>${todo.map(x=>`<div class="li"><div class="tx"><b>${esc(x.t)}</b><small>${esc(x.s)}</small></div><button class="sm" data-k="tb-place" data-ref="${esc(x.ref)}" data-t="${esc(x.t)}" data-n="${x.m}">Place</button></div>`).join('')}</div>`:''}`}
function view(d){
  day=d;const ds=days(),ex=sample?example():null,w=week()&&!(sample&&phone()),show=w?ds:sample?[A().plus(wkOf(day),dw(day))]:ds,all=ex?ex.flat():ds.flatMap(x=>list(x).concat(evs(x)));
  H0=Math.min(6,...all.map(b=>Math.floor(b.s/60)));const hrs=[];for(let h=H0;h<24;h++)hrs.push(h);
  const strip=!w?`<div class="dstrip">${[0,1,2,3,4,5,6].map(i=>{const x=A().plus(wkOf(day),i),n=ex?ex[i].length:list(x).length;return `<button data-k="tb-day" data-d="${x}" aria-pressed="${x===day}" aria-label="${A().nice(x)}, ${pl(n,'block')}"><small>${DOW[i]}</small>${ex?'':`<b>${+x.slice(8)}</b>`}<i class="${n?'on':''}"></i></button>`}).join('')}</div>`:'';
  const allDay=!ex&&!w?A().on(day).filter(e=>!e.start):[];
  const grid=`<div class="tgrid${w?' w7':''}${ex?' ex':''}" id="tbG" tabindex="0" role="region" aria-label="Your day by the hour"><div class="thead"><span></span>${w?show.map((x,i)=>`<button data-k="tb-day" data-d="${x}" class="${!ex&&x===A().today()?'now':''}">${DOW[i]}${ex?'':` <b>${+x.slice(8)}</b>`}</button>`).join(''):''}</div><div class="tbody" style="height:${hrs.length*HH}px"><div class="thrs">${hrs.map(h=>`<span style="top:${(h-H0)*HH}px">${clk(h*60)}</span>`).join('')}</div>${show.map(x=>column(x,ex?ex[dw(x)]:null)).join('')}</div></div>`;
  const bar=ex?`<div class="exbar"><p><b>This is an example.</b> Nothing here is saved. It shows a full week: reading before class, notes right after, outlines on Friday and Saturday, and time off.</p><div class="row"><button class="pri" data-k="tb-exuse">Use this for my week</button><button data-k="tb-exoff">Close the example</button></div></div>`
   :`<div class="row tbbar">${phone()?'':`<div class="seg2">${[['','Day'],['1','Week']].map(([k,l])=>`<button data-k="tb-wide" data-v="${k}" aria-pressed="${wide===!!k}">${l}</button>`).join('')}</div>`}<button data-k="tb-tpl">Templates</button><button data-k="tb-ex">See an example</button></div>`;
  return bar+strip+(allDay.length?`<div class="allday">${allDay.map(e=>`<button class="chip2" style="--c:#5c677d" data-k="ev" data-id="${esc(e.id)}" data-d="${day}">${esc(e.title)}<small>All day</small></button>`).join('')}</div>`:'')+(w||ex?grid:`<div class="g2 tbg"><div>${grid}</div><div>${side()}</div></div>`)}
/* the grid keeps its place when it is redrawn; the first time it opens near now, or near the first block */
function after(){const g=$('tbG');if(!g)return;const k=(sample?'x':'')+days()[0]+week();if(top&&top.k===k)g.scrollTop=top.y;else{const f=sample?[]:days().flatMap(d=>list(d).concat(evs(d))).map(b=>b.s),n=new Date();let m=f.length?Math.min(...f):8*60;if(!sample&&days().includes(A().today())&&!week())m=Math.max(m,Math.min(20*60,n.getHours()*60-60));g.scrollTop=Math.max(0,(Math.max(m,H0*60)-H0*60)/60*HH-14);top={k,y:g.scrollTop}}g.onscroll=()=>{top={k,y:g.scrollTop}}}

/* ---------- finding room ---------- */
const busy=d=>evs(d).concat(list(d)).map(x=>[x.s,x.e]);
/* for a weekly block: whatever happens on that weekday any week in the range */
const busyW=(w,from,until)=>Object.values(D().ev).filter(e=>e.start&&(e.days||[]).includes(w)&&(!e.until||e.until>=from)&&e.date<=until).map(e=>[mm(e.start),e.end2?mm(e.end2):mm(e.start)+60]).concat(Object.values(D().tb).filter(b=>rep(b)&&b.days.includes(w)&&(!b.until||b.until>=from)&&b.date<=until).map(b=>[b.s,b.e]));
function around(b,bs){let p=[[b.s,b.e]];bs.forEach(([s,e])=>{p=p.flatMap(([a,z])=>e<=a||s>=z?[[a,z]]:[[a,s],[e,z]].filter(([x,y])=>y-x>=15))});return p.map(([s,e])=>Object.assign(copy(b),{s,e}))}
function room(d,n){const bs=busy(d).sort((a,b)=>a[0]-b[0]),t=new Date();let s=d===A().today()?Math.ceil((t.getHours()*60+t.getMinutes())/15)*15:8*60;s=Math.max(s,8*60);for(const [a,z] of bs){if(a-s>=n)break;s=Math.max(s,z)}return s+n<=1440?s:null}
const semEnd=d=>{const s=A().sems().find(s=>s.end>=d);return s?s.end:A().plus(d,112)};
/* put a set of blocks on one day, or on weekdays every week. bs is a list, or one list for each weekday */
function lay_down(o){const made=[],gone=[],per=w=>o.per?o.per[w]:o.b;
  const rot=(b,i)=>{const c=copy(b);delete c.id;delete c.done;delete c.ref;c.t=c.t||K[c.kind][0];if(K[c.kind][2]&&!c.cls){if(o.cls==='*'){const l=names();if(l.length)c.cls=l[i%l.length]}else if(o.cls)c.cls=o.cls}return c};
  if(o.clear)Object.values(D().tb).forEach(b=>{if(o.weekly?(rep(b)?b.days.some(w=>o.days.includes(w)):b.date>=o.from&&b.date<=o.until&&o.days.includes(dw(b.date))):o.dates.some(d=>list(d).includes(b))){gone.push(copy(b));if(rep(b)&&!o.weekly)put(Object.assign({},b,{skip:(b.skip||[]).concat(o.dates.filter(d=>b.days.includes(dw(d))))}));else if(rep(b)&&b.days.some(w=>!o.days.includes(w)))put(Object.assign({},b,{days:b.days.filter(w=>!o.days.includes(w))}));else A().drop('tb',b.id)}});
  if(o.weekly){const m=new Map();o.days.forEach((w,j)=>{const bs=busyW(w,o.from,o.until);per(w).forEach((b,i)=>around(rot(b,i+j),bs).forEach(x=>{const k=[x.t,x.kind,x.cls||'',x.s,x.e].join('|');if(m.has(k))m.get(k).days.push(w);else m.set(k,Object.assign(x,{date:o.from,until:o.until,days:[w]}))}))});/* a one-time thing already on a date wins that date */
    const once=Object.values(D().tb).filter(b=>!rep(b)).map(b=>[b.date,b.s,b.e]).concat(Object.values(D().ev).filter(e=>e.start&&!(e.days||[]).length).map(e=>[e.date,mm(e.start),e.end2?mm(e.end2):mm(e.start)+60]));m.forEach(x=>{x.days.sort();x.skip=[...new Set(once.filter(([d,a,z])=>x.days.includes(dw(d))&&d>=o.from&&d<=o.until&&x.s<z&&a<x.e).map(y=>y[0]))];made.push(x)})}
  else o.dates.forEach((d,j)=>{const bs=busy(d);per(dw(d)).forEach((b,i)=>around(rot(b,i+j),bs).forEach(x=>made.push(Object.assign(x,{date:d,days:[]}))))});
  made.forEach(put);A().draw();const undo=()=>{made.forEach(b=>A().drop('tb',b.id));gone.forEach(b=>put(b));A().draw()};
  if(!made.length&&!gone.length)toast('There was no room for these blocks on that day.');else toast(pl(made.length,'block')+' added','Undo',undo);return made}

/* ---------- forms ---------- */
const q=k=>$('dlg').querySelector(k),LEN=[15,30,45,60,90,120,180];
const kinds=v=>Object.entries(K).map(([k,x])=>`<option value="${k}" ${k===v?'selected':''}>${x[0]}</option>`).join('');
const wd=(id,on)=>`<div class="wdays" id="${id}">${DOW.map((x,i)=>`<button type="button" data-w="${i}" aria-pressed="${on.includes(i)}">${x}</button>`).join('')}</div>`;
const wdBind=(id,f)=>$(id).onclick=e=>{const b=e.target.closest('button');if(b){b.setAttribute('aria-pressed',b.getAttribute('aria-pressed')!=='true');if(f)f()}},wdGet=id=>[...$(id).querySelectorAll('[aria-pressed=true]')].map(b=>+b.dataset.w);
const err=m=>{$('cE').hidden=false;$('cE').textContent=m;$('cE').scrollIntoView({block:'nearest'})};
function form(b,d){
  const n=!b.id,r=rep(b);
  A().dialog(`<h3>${n?'Add a time block':'Edit time block'}</h3><label for="tN">What will you do?</label><input id="tN" autocomplete="off" value="${esc(b.t||'')}" placeholder="Read pages 101 to 140"><div class="two"><div><label for="tK">Kind</label><select id="tK">${kinds(b.kind||'read')}</select></div><div id="tCw"><label for="tC">Class</label><select id="tC">${A().clsOpts(b.cls,'None')}</select></div><div><label for="tD">Day</label><input type="date" id="tD" value="${d}"></div><div><label for="tS">Starts</label><input type="time" id="tS" value="${hm(b.s)}"></div></div>
  <label>How long</label><div class="lens" id="tL">${LEN.map(m=>`<button type="button" data-n="${m}">${m<60?m+' min':m%60?'1½ hours':m/60+(m===60?' hour':' hours')}</button>`).join('')}</div><div class="two"><div><label for="tM">Or type the minutes</label><input id="tM" type="number" inputmode="numeric" min="5" max="1080" step="5"></div><div><label for="tE">Ends</label><input type="time" id="tE" value="${b.e>=1440?'00:00':hm(b.e)}"></div></div>
  <label class="ck"><input type="checkbox" id="tR" ${r?'checked':''}> Repeats every week</label><div id="tRw" ${r?'':'hidden'}>${wd('tW',r?b.days:[dw(d)])}<label for="tU">Until</label><input type="date" id="tU" value="${b.until||semEnd(d)}"></div><label for="tX">Notes</label><textarea id="tX" rows="2">${esc(b.note||'')}</textarea><p class="err" id="cE" hidden></p>
  <div class="row"><button type="button" class="pri" data-ok>${r?'Save every week':'Save'}</button>${r?'<button type="button" id="tO">Save just this day</button>':''}<button type="button" data-no>Cancel</button></div>${n?'':`<div class="row"><button type="button" id="t2">Copy it</button>${r?'<button type="button" id="tSk">Leave out this day</button>':''}<button type="button" class="danger" id="tDl">${r?'Delete every week':'Delete'}</button></div>`}`);
  const end=()=>{const v=$('tE').value;return v?v==='00:00'?1440:mm(v):NaN},sync=()=>{const x=end()-mm($('tS').value||'0:0');$('tM').value=x>0?x:'';$('tL').querySelectorAll('button').forEach(e=>e.setAttribute('aria-pressed',+e.dataset.n===x))},setLen=x=>{const e=Math.min(1440,mm($('tS').value||'8:00')+x);$('tE').value=e>=1440?'00:00':hm(e);sync()};let len=b.e-b.s;
  const kd=()=>{$('tCw').style.visibility=K[$('tK').value][2]||$('tK').value==='cls'?'':'hidden'};$('tK').onchange=kd;kd();sync();
  $('tL').onclick=e=>{const x=e.target.closest('button');if(x){len=+x.dataset.n;setLen(len)}};$('tM').oninput=()=>{const x=+$('tM').value;if(x>=5){len=x;const s=mm($('tS').value||'8:00'),z=Math.min(1440,s+x);$('tE').value=z>=1440?'00:00':hm(z);$('tL').querySelectorAll('button').forEach(e=>e.setAttribute('aria-pressed',+e.dataset.n===x))}};$('tS').onchange=()=>setLen(len);$('tE').onchange=()=>{sync();len=+$('tM').value||len};
  $('tR').onchange=()=>$('tRw').hidden=!$('tR').checked;wdBind('tW');q('[data-no]').onclick=A().shut;
  const read=()=>{const s=$('tS').value?mm($('tS').value):NaN,e=end(),k=$('tK').value,ds=$('tR').checked?wdGet('tW'):[];if(!$('tD').value)return err('Pick a day.');if(isNaN(s)||isNaN(e))return err('Pick a start and an end.');if(e<=s)return err('The end is before the start. For a block that runs past midnight, make one for each day.');if($('tR').checked&&!ds.length)return err('Pick at least one day of the week.');if(ds.length&&$('tU').value&&$('tU').value<$('tD').value)return err('The last day is before the first day.');
    last=Math.min(e-s,240);const c=$('tCw').style.visibility?'':$('tC').value;return Object.assign({},b,{t:$('tN').value.trim()||(c?A().nm(c)+': '+K[k][0].toLowerCase():K[k][0]),kind:k,cls:c,s,e,date:$('tD').value,days:ds,until:ds.length?$('tU').value:'',note:$('tX').value.trim()})};
  const fin=(m)=>{A().shut();A().draw();toast(m)};
  q('[data-ok]').onclick=()=>{const o=read();if(!o)return;if(r&&o.days.length&&o.date===d)o.date=b.date;put(o);if(!o.days.length)A().calTo(o.date);fin('Saved')};
  if(r)$('tO').onclick=()=>{const o=read();if(!o)return;only(b,d,Object.assign(o,{days:[],until:''}));A().calTo(o.date);fin('Saved for this day')};
  if(!n){$('t2').onclick=()=>{const o=read();if(!o)return;delete o.id;delete o.done;delete o.ref;const s=room(o.date,o.e-o.s);if(s!=null){o.e=s+o.e-o.s;o.s=s}o.days=[];o.until='';A().shut();form(o,o.date)};
    if(r)$('tSk').onclick=()=>{put(Object.assign({},b,{skip:(b.skip||[]).concat(d)}));fin('Left out that day')};
    $('tDl').onclick=e=>{if(!A().sure(e.target,r?'Tap again. Every week goes.':'Tap again to delete'))return;const o=copy(b);A().drop('tb',b.id);A().shut();A().draw();toast('Deleted','Undo',()=>{put(o);A().draw()})}}
  if(n&&!phone())$('tN').focus()}
/* change one day of a weekly block: that day leaves the series and gets a block of its own */
function only(b,d,o){put(Object.assign({},b,{skip:(b.skip||[]).concat(d)}));o=Object.assign({},o,{days:[],until:'',skip:[],done:b.done&&b.done[d]?{[o.date]:1}:{}});delete o.id;put(o);return o}
const mini=b=>{const l=b.slice().sort((x,y)=>x.s-y.s);return `<div class="mini">${l.map(x=>`<div style="--c:${color(x)}"><span>${clk(x.s)}</span><b>${esc(x.t)}</b><small>${dur(x.e-x.s)}</small></div>`).join('')}</div>`};
function tplList(){const row=(t,m)=>`<div class="li"><div class="tx"><b>${esc(t.n)}</b><small>${esc(t.d||pl(t.b.length,'block')+', '+span(Math.min(...t.b.map(x=>x.s)),Math.max(...t.b.map(x=>x.e))))}</small><span class="strip" aria-hidden="true">${t.b.map(x=>`<i style="flex:${x.e-x.s};background:${color(x)}"></i>`).join('')}</span></div><button type="button" class="sm" data-k="tb-pick" data-id="${esc(t.id)}">Use</button>${m?`<button type="button" class="sm" data-k="tb-tdel" data-id="${esc(t.id)}">Delete</button>`:''}</div>`,m=mineT();
  A().dialog(`<h3>Start from a template</h3>${m.length?`<h4>Yours</h4>${m.map(t=>row(t,1)).join('')}<h4>Ready to use</h4>`:''}${TPL.map(t=>row(t)).join('')}<div class="row"><button type="button" data-no>Close</button></div>`);q('[data-no]').onclick=A().shut}
function apply(t,per){
  const now=names(),first=per?0:Math.min(...t.b.map(b=>b.s)),free=t.b&&t.b.some(b=>K[b.kind][2]&&!b.cls);
  A().dialog(`<h3>${esc(t.n)}</h3>${per?'<p class="sub">The study, meal and rest blocks go in. The example’s classes do not: your own classes come from your calendar, and blocks move out of their way.</p>':(t.d?`<p class="sub">${esc(t.d)}</p>`:'')+`<div id="aP">${mini(t.b)}</div><label for="aS">Start the first block at</label><input type="time" id="aS" value="${hm(first)}">`}${free&&now.length?`<label for="aC">Class for the study blocks</label><select id="aC"><option value="*">Take turns through my classes</option>${A().clsOpts('','No class')}</select>`:''}
  <label for="aD">${per?'Starting the week of':'Day'}</label><input type="date" id="aD" value="${day}"><label class="ck"><input type="checkbox" id="aR"> Repeat every week</label><div id="aW" hidden>${per?'':wd('aX',[dw(day)])}<label for="aU">Until</label><input type="date" id="aU" value="${semEnd(day)}"></div><label class="ck"><input type="checkbox" id="aK"> Clear blocks already there first</label><p class="sub">Blocks are trimmed to fit around your classes and anything else with a time.</p><p class="err" id="cE" hidden></p><div class="row"><button type="button" class="pri" data-ok>Put it in</button><button type="button" data-no>Cancel</button></div>`);
  q('[data-no]').onclick=A().shut;$('aR').onchange=()=>$('aW').hidden=!$('aR').checked;if(!per)wdBind('aX');
  const moved=()=>{const v=$('aS').value,o=v?mm(v)-first:0;return t.b.map(b=>Object.assign(copy(b),{s:b.s+o,e:Math.min(1440,b.e+o)})).filter(b=>b.s>=0&&b.e-b.s>=5)};if(!per)$('aS').onchange=()=>$('aP').innerHTML=mini(moved());
  q('[data-ok]').onclick=()=>{const d=$('aD').value,w=$('aR').checked;if(!d)return err('Pick a day.');const ds=per?[0,1,2,3,4,5,6]:w?wdGet('aX'):[];if(w&&!ds.length)return err('Pick at least one day of the week.');if(w&&!($('aU').value>=d))return err('Pick a last day after the first day.');
    const s=wkOf(d);sample=false;A().shut();A().calTo(d);lay_down({b:per?null:moved(),per,cls:$('aC')?$('aC').value:'',weekly:w,days:ds,from:per&&s>=A().today()?s:d,until:w?$('aU').value:'',dates:per?ds.map(i=>A().plus(s,i)).filter(x=>x>=(d<A().today()?s:A().today())||x>=d):[d],clear:$('aK').checked})}}
function saveTpl(){A().dialog(`<h3>Save this day as a template</h3><p class="sub">You can use it again on any day, or every week.</p>${mini(list(day))}<label for="sN">Name</label><input id="sN" placeholder="My Tuesday"><p class="err" id="cE" hidden></p><div class="row"><button type="button" class="pri" data-ok>Save</button><button type="button" data-no>Cancel</button></div>`);q('[data-no]').onclick=A().shut;q('[data-ok]').onclick=()=>{const n=$('sN').value.trim();if(!n)return err('Give it a name.');setT(mineT().concat({id:'m'+A().nid(),n,b:list(day).map(b=>({kind:b.kind,t:b.t,cls:b.cls||'',s:b.s,e:b.e}))}));A().shut();toast('Saved. Find it under Templates.')}}
function tick(id,d,on){const b=D().tb[id];if(!b)return;const o=Object.assign({},b.done);if(on)o[d]=1;else delete o[d];put(Object.assign({},b,{done:o}));
  const r=(b.ref||'').split('|');if(r[0]==='t'&&D().pl[r[1]]){const p=D().pl[r[1]],t=p.tasks.find(x=>x.id===r[2]);if(t&&!!t.done!==on){t.done=on?Date.now():0;A().put('pl',p.id,p);A().bump({task:on?1:-1,min:on?b.e-b.s:b.s-b.e})}}
  else{if(r[0]==='d'&&D().td[r[1]]&&!!D().td[r[1]].done!==on)A().tdTick(r[1],on);if((K[b.kind]||[])[2])A().bump({min:on?b.e-b.s:b.s-b.e})}A().draw()}

/* ---------- presses ---------- */
function click(k,b){const id=b.dataset.id,d=b.dataset.d;
  if(k==='add')form({s:room(day,last)||12*60,e:(room(day,last)||12*60)+last,kind:'read'},day);
  else if(k==='open')form(D().tb[id],d);
  else if(k==='tick')tick(id,d,b.checked);
  else if(k==='day'){if(!sample){wide=false}A().calTo(d);A().draw()}
  else if(k==='wide'){wide=!!b.dataset.v;try{localStorage.setItem('lb_tbw',wide?'1':'')}catch(e){}A().draw()}
  else if(k==='tpl')tplList();
  else if(k==='pick')apply(TPL.concat(mineT()).find(t=>t.id===id));
  else if(k==='tdel'){if(A().sure(b,'Tap again')){setT(mineT().filter(t=>t.id!==id));tplList()}}
  else if(k==='ex'){sample=true;A().draw()}
  else if(k==='exoff'){sample=false;A().draw()}
  else if(k==='exuse')apply({n:'Use the example week'},example().map(l=>l.filter(x=>x.kind!=='cls')));
  else if(k==='save')saveTpl();
  else if(k==='clear'){if(!A().sure(b,'Tap again to clear'))return;const g=list(day).map(copy),dd=day;list(day).forEach(x=>rep(x)?put(Object.assign({},x,{skip:(x.skip||[]).concat(dd)})):A().drop('tb',x.id));A().draw();toast('Day cleared','Undo',()=>{g.forEach(x=>put(x));A().draw()})}
  else if(k==='place'){const n=Math.min(+b.dataset.n||30,240),s=room(day,n);if(s==null)return toast('There is no free time left that day for '+dur(n)+'.');const r=b.dataset.ref.split('|'),p=r[0]==='t'?D().pl[r[1]]:D().td[r[1]]||{};put({t:b.dataset.t,kind:/card/i.test(b.dataset.t)?'cards':/outlin/i.test(b.dataset.t)?'outline':/practice|question|exam|essay/i.test(b.dataset.t)?'practice':r[0]==='t'||p.cls?'read':'life',cls:p.cls||'',date:day,s,e:s+n,days:[],ref:b.dataset.ref});A().draw();toast('Placed at '+clk(s))}
  else if(k==='go'){sample=false;A().calView('blocks',A().today())}}

/* ---------- moving and stretching by hand, and dragging out a new block with a mouse ---------- */
let P=null,ate=0;
const colAt=x=>[...document.querySelectorAll('#tbG .tcol')].find(c=>{const r=c.getBoundingClientRect();return x>=r.left&&x<r.right}),yMin=(c,y)=>(y-c.getBoundingClientRect().top)/HH*60+H0*60,snap=n=>Math.round(n/STEP)*STEP;
addEventListener('pointerdown',e=>{const g=e.target.closest&&e.target.closest('#tbG');if(!g||sample||e.button)return;const t=e.target.closest('.blk'),grip=e.target.closest('[data-grip]'),c=e.target.closest('.tcol');if(!c||t&&!t.dataset.tb||e.pointerType!=='mouse'&&!grip)return;
  if(t){const b=D().tb[t.dataset.tb];if(!b)return;P={m:grip&&grip.dataset.grip==='size'?'size':'move',b,d:t.dataset.d,el:t,s:b.s,e:b.e,off:yMin(c,e.clientY)-(grip&&grip.dataset.grip==='size'?b.e:b.s)}}else{const s=Math.floor(yMin(c,e.clientY)/STEP)*STEP;P={m:'new',d:c.dataset.col,c,s,e:s+STEP,a:s}}P.x=e.clientX;P.y=e.clientY;P.g=g;P.pid=e.pointerId;P.nd=P.d});
addEventListener('pointermove',e=>{if(!P||e.pointerId!==P.pid)return;if(!P.on){if(Math.hypot(e.clientX-P.x,e.clientY-P.y)<5)return;P.on=1;document.documentElement.classList.add('dragging');if(P.m==='new'){P.el=document.createElement('div');P.el.className='blk ghost';P.c.append(P.el)}else P.el.classList.add('lift')}
  e.preventDefault();const r=P.g.getBoundingClientRect();if(e.clientY>r.bottom-30)P.g.scrollTop+=14;else if(e.clientY<r.top+44)P.g.scrollTop-=14;
  const c=P.m==='move'&&colAt(e.clientX)||P.el.closest('.tcol'),n=yMin(c,e.clientY);
  if(P.m==='move'){const l=P.b.e-P.b.s;P.s=Math.max(H0*60,Math.min(1440-l,snap(n-P.off)));P.e=P.s+l;if(c!==P.el.parentNode){c.append(P.el);P.nd=c.dataset.col}}
  else if(P.m==='size')P.e=Math.max(P.b.s+STEP,Math.min(1440,snap(n-P.off)));
  else{const z=Math.max(H0*60,Math.min(1440,snap(n)));P.s=Math.min(P.a,z);P.e=Math.max(P.a+STEP,z)}
  P.el.style.top=(P.s-H0*60)/60*HH+'px';P.el.style.height=(P.e-P.s)/60*HH-2+'px';let w=P.el.querySelector('.dl');if(!w){w=document.createElement('span');w.className='dl';P.el.append(w)}w.textContent=span(P.s,P.e)+', '+dur(P.e-P.s)},{passive:false});
const stop=ok=>{const p=P;P=null;document.documentElement.classList.remove('dragging');if(!p||!p.on)return;ate=Date.now();if(!ok){A().draw();return}
  if(p.m==='new'){form({s:p.s,e:p.e,kind:'read'},p.d);p.el.remove();return}
  const b=p.b,o=Object.assign(copy(b),{s:p.s,e:p.e,date:p.nd});if(p.s===b.s&&p.e===b.e&&p.nd===p.d){A().draw();return}
  if(!rep(b)){const was=copy(b);if(o.done&&o.done[p.d]&&p.nd!==p.d)o.done={[p.nd]:1};put(o);A().draw();toast(span(o.s,o.e),'Undo',()=>{put(was);A().draw()});return}
  const was=copy(b),made=only(b,p.d,o);A().draw();toast('Changed for this day only','Change every week',()=>{A().drop('tb',made.id);const f=dw(p.d),t=dw(p.nd),same=was.days.length===1||f===t;if(same)put(Object.assign(copy(was),{s:o.s,e:o.e,days:f===t?was.days:[t]}));else{put(Object.assign(copy(was),{days:was.days.filter(x=>x!==f)}));const x=Object.assign(copy(was),{s:o.s,e:o.e,days:[t],skip:[]});delete x.id;put(x)}A().draw()})};
addEventListener('pointerup',e=>{if(P&&e.pointerId===P.pid)stop(true)});addEventListener('pointercancel',e=>{if(P&&e.pointerId===P.pid)stop(false)});addEventListener('keydown',e=>{if(P&&e.key==='Escape')stop(false)});
addEventListener('click',e=>{const c=e.target.closest&&e.target.closest('#tbG .tcol');if(!c)return;if(Date.now()-ate<350){e.preventDefault();e.stopPropagation();return}if(sample||e.target.closest('.blk'))return;const s=Math.min(1440-STEP,Math.floor(yMin(c,e.clientY)/STEP)*STEP),nx=Math.min(1440,...busy(c.dataset.col).map(x=>x[0]).filter(x=>x>s));form({s,e:Math.min(s+last,Math.max(nx,s+STEP)),kind:'read'},c.dataset.col)},true);

/* ---------- elsewhere in the app ---------- */
function todayPanel(){const d=A().today(),l=list(d),t=new Date(),n=t.getHours()*60+t.getMinutes(),nx=l.find(b=>b.s>n);
  return `<div class="panel"><div class="vh" style="margin-bottom:6px;align-items:center"><h3 style="margin:0">Today by the hour</h3><button class="sm" data-k="tb-go">${l.length?'Open':'Block out my day'}</button></div>${l.length?l.map(b=>`<label class="tick${b.s<=n&&b.e>n?' now':''}" style="--c:${color(b)}"><input type="checkbox" data-k="tb-tick" data-id="${esc(b.id)}" data-d="${d}" ${b.done&&b.done[d]?'checked':''}><span><b>${esc(b.t)}</b><small>${span(b.s,b.e)}${b.s<=n&&b.e>n?' · now':b===nx?' · next':''}</small></span></label>`).join(''):'<p class="sub">Give each part of your day a start and an end, in Calendar.</p>'}</div>`}
const dates=(from,n)=>{const o=[];for(let i=0,d=from;i<n;i++,d=A().plus(d,1))list(d).forEach(b=>o.push([b,d,hm(b.s),b.e>=1440?'23:59':hm(b.e)]));return o};
return{view,title,after,click,week,todayPanel,dates,t:{list,around,room,TPL,example,lay_down,span}}};
