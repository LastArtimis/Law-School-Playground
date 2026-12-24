/* Classes and GPA: one sheet of every class a student took, is taking, or might take. Classes on the shelf live in the preferences with the rest of the class list; possible ones are kept apart (pc) until the student signs up. */
window.ClassRecord=function(zip,xml,lib){
'use strict';
const A=()=>window.APP,D=()=>A().D,$=i=>document.getElementById(i),pl=(n,w)=>n+' '+w+(n===1?'':'s');
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const SC={'A+':4,A:4,'A-':3.67,'B+':3.33,B:3,'B-':2.67,'C+':2.33,C:2,'C-':1.67,'D+':1.33,D:1,'D-':.67,F:0},NOGPA={P:'Pass',NP:'No pass',W:'Withdrew',I:'Incomplete'};
const cfg=()=>{const c=D().app.rec||{};return Object.assign({retake:'avg',need:87,goal:3},c,{scale:Object.assign({},SC,c.scale)})},setCfg=o=>A().put('app','rec',Object.assign({},D().app.rec||{},o));
const ST={auto:'',done:'Finished',now:'Taking now',signed:'Signed up',wait:'Wait-listed',maybe:'Thinking'};
const MOVE=['wait','maybe'];

/* ---------- days and times: typed the way a student would, kept as calendar fields ---------- */
const DAY=[[/^su/i,0],[/^m/i,1],[/^tu/i,2],[/^(th|r)/i,4],[/^t/i,2],[/^w/i,3],[/^f/i,5],[/^sa/i,6]],DN=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
function readMeet(s){
  const m=String(s||'').match(/(\d{1,2})(?::(\d\d))?\s*([ap])?\.?m?\.?\s*(?:-|–|—|to|until)\s*(\d{1,2})(?::(\d\d))?\s*([ap])?/i);if(!m)return null;
  const before=s.slice(0,m.index),days=[...new Set((before.match(/mon(day)?s?|mo|m|tues(day)?s?|tue|tu|thurs(day)?s?|thur|thu|th|t|wed(nesday)?s?|we|w|r|fri(day)?s?|fr|f|sat(urday)?s?|sa|sun(day)?s?|su/gi)||[]).map(x=>DAY.find(d=>d[0].test(x))[1]))].sort();if(!days.length)return null;
  /* a missing am or pm is worked out from the other one, and classes with neither start between 8 am and 7 pm */
  const at=(h,mi,p)=>(+h%12+(p==='p'?12:0))*60+ +(mi||0),B=p=>at(m[1],m[2],p),E=p=>at(m[4],m[5],p);let b=m[3]&&m[3].toLowerCase(),e=m[6]&&m[6].toLowerCase();
  if(!b)b=e?(B('p')<E(e)?'p':'a'):+m[1]===12||+m[1]<8?'p':'a';if(!e)e=E('a')>B(b)?'a':'p';const x=B(b),y=E(e);if(+m[1]>12||+m[4]>12||y<=x)return null;const t=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');return{days,start:t(x),end2:t(y)}}
const sayMeet=e=>(e.days||[]).map(d=>DN[d]).join(' ')+(e.start?' '+(e.end2?((a,b)=>(a.slice(-2)===b.slice(-2)?a.slice(0,-3):a)+'-'+b)(A().clock(e.start),A().clock(e.end2)):A().clock(e.start)):'');
const evOf=n=>Object.values(D().ev).filter(e=>e.type==='class'&&e.cls===n&&(e.days||[]).length);

/* ---------- rows ---------- */
function rows(){
  const now=A().nowTerm(),on=A().today();
  const a=A().classes().filter(c=>c.on||c.sem||c.gr).map(c=>{const t=A().term(c.sem),ev=evOf(c.n),past=A().past(c),live=ev.some(e=>e.date<=on&&(!e.until||e.until>=on));
    return{r:'c|'+c.n,n:c.n,t:A().ttl(c),num:c.num||'',cr:c.cr,prof:c.prof||'',sem:c.sem||'',k:t?t.k:0,meet:ev.length?ev.map(sayMeet).join('; '):c.meet||'',m:ev[0]||readMeet(c.meet),st:c.st||(past?'done':t&&t.k===now.k&&live?'now':'signed'),gr:c.gr||'',ex:c.ex||'',color:c.color,note:c.note||''}});
  const p=Object.values(D().pc).map(c=>{const t=A().term(c.sem);return{r:'p|'+c.id,id:c.id,n:'',t:c.t||'',num:c.num||'',cr:c.cr,prof:c.prof||'',sem:c.sem||'',k:t?t.k:0,meet:c.meet||'',m:readMeet(c.meet),st:c.st||'maybe',gr:'',ex:'',color:'#6a5f7d',note:c.note||'',pos:1}});
  return a.concat(p)}
const find=r=>rows().find(x=>x.r===r);
const semName=s=>{const x=A().term(s);return x?A().semL({sem:s})+' '+x.y:'No semester yet'};
const key=t=>String(t).replace(/\[.*?\]|\(.*?\)/g,'').toLowerCase().replace(/&/g,'and').replace(/[^a-z0-9]/g,'');
const fin=x=>x.st==='done';

/* ---------- the numbers ---------- */
function calc(l,hope){const c=cfg(),S=c.scale,g=x=>fin(x)||x.gr?x.gr:hope?x.ex:'',ok=l.filter(x=>!x.pos&&+x.cr>0&&g(x)in S).sort((a,b)=>a.k-b.k),by=new Map();
  ok.forEach(x=>{const k=key(x.t);if(!by.has(k))by.set(k,[]);by.get(k).push(x)});let cr=0,pt=0;
  by.forEach(v=>{const last=v[v.length-1];if(c.retake==='both')v.forEach(x=>{cr+=+x.cr;pt+=+x.cr*S[g(x)]});else if(c.retake==='last'){cr+=+last.cr;pt+=+last.cr*S[g(last)]}else{cr+=+last.cr;pt+=+last.cr*v.reduce((n,x)=>n+S[g(x)],0)/v.length}});
  const got=new Map();l.filter(x=>!x.pos&&+x.cr>0&&(g(x)==='P'||S[g(x)]>0)).forEach(x=>got.set(key(x.t),+x.cr));
  return{cr,pt,gpa:cr?pt/cr:null,earned:[...got.values()].reduce((a,b)=>a+b,0),n:ok.length}}
const f2=x=>x==null?'':(Math.round(x*100+1e-7)/100).toFixed(2);
const num=x=>+(+x).toFixed(2);
function stats(){const l=rows(),c=cfg(),a=calc(l),h=calc(l,1),plan=l.some(x=>!x.gr&&!fin(x)&&x.ex),hid=c.hide,sh=x=>hid?'••••':x,need=Math.max(0,c.need-a.earned),miss=l.filter(x=>fin(x)&&!x.pos&&!x.gr).length;
  let say='';if(a.gpa==null)say='Add credits and a grade for your finished classes, and your GPA shows up here.';
  else if(!need)say='You have all the credits you need to graduate.';
  else{const q=(c.goal*(a.cr+need)-a.pt)/need,mx=Math.max(...Object.values(c.scale)),best=(a.pt+mx*need)/(a.cr+need);say=q<=0?`You are safely above ${f2(c.goal)}.`:q>mx?`With ${num(need)} credits left, the highest you could finish is ${f2(best)}. Try a goal at or under that.`:`Average ${f2(Math.ceil(q*100-1e-7)/100)} over your last ${num(need)} credits to finish with ${f2(c.goal)}.`}
  return `<div class="gtiles"><div class="gt big"><span>My GPA</span><b>${a.gpa==null?'No grades yet':sh(f2(a.gpa))}</b><small>${a.gpa==null?'':'from '+pl(a.n,'grade')}</small></div><div class="gt"><span>Credits earned</span><b>${num(a.earned)}<i> of ${num(c.need)}</i></b><div class="bar2"><i style="width:${Math.min(100,a.earned/c.need*100)}%"></i></div></div><div class="gt"><span>If my goals come true</span><b>${plan&&h.gpa!=null?sh(f2(h.gpa)):'–'}</b><small>${plan?'using the goal grades below':'Pick a goal grade for a current class'}</small></div><div class="gt goal"><label for="rG">GPA I want</label><input id="rG" type="number" min="0" max="4.33" step="0.01" value="${c.goal}"><small>${hid&&a.gpa!=null?'Show your numbers to see what it takes.':esc(say)}</small></div></div>${(q=>q?`<p class="sub">${q===1?'1 grade is':q+' grades are'} not counted yet. Add the credits for ${q===1?'that class':'those classes'}.</p>`:'')(l.filter(x=>!x.pos&&x.gr in c.scale&&!(+x.cr>0)).length)}${miss?`<p class="sub">${(miss===1?'1 finished class':miss+' finished classes')} ${miss===1?'has':'have'} no grade yet, so ${miss===1?'it is':'they are'} not in your GPA.</p>`:''}`}

/* ---------- the sheet ---------- */
let tab='all',imp=null;
const clash=(x,l)=>!x.m||!x.k||fin(x)?[]:l.filter(y=>y!==x&&y.k===x.k&&y.m&&y.m.days.some(d=>x.m.days.includes(d))&&y.m.start<x.m.end2&&x.m.start<y.m.end2);
const opt=(o,v)=>o.map(([k,l])=>`<option value="${esc(k)}" ${k===v?'selected':''}>${esc(l)}</option>`).join('');
const cell=(x,f,ph,l,m)=>`<input data-r="${esc(x.r)}" data-f="${f}" value="${esc(x[f]==null?'':x[f])}" placeholder="${ph}" aria-label="${l}${x.t?', '+esc(x.t):''}" ${m||''}>`;
function row(x,l){const cl=clash(x,l),done=fin(x),v=done||x.gr?x.gr:x.ex,nn=x.n?Object.values(D().nt).filter(n=>n.cls===x.n).length:0,bn=x.n?Object.values(D().cb).filter(n=>n.cls===x.n).length:0;
  return `<tr class="${x.pos?'pos':''}" style="--c:${x.color}"><td class="c1"><textarea data-r="${esc(x.r)}" data-f="t" rows="${x.t.length>22?2:1}" aria-label="Class" placeholder="Class name">${esc(x.t)}</textarea>${cl.length?`<small class="clash">Same time as ${esc(cl.map(y=>y.t).join(' and '))}</small>`:''}</td><td>${cell(x,'num','','Course number')}</td><td>${cell(x,'cr','','Credits','inputmode="decimal"')}</td><td>${cell(x,'prof','','Professor')}</td><td>${cell(x,'meet',done?'':'Tue Thu 9-10:15','Days and times')}</td>
  <td><select data-r="${esc(x.r)}" data-f="st" aria-label="Status, ${esc(x.t)}">${opt(Object.entries(ST).filter(e=>e[1]),x.st)}</select></td>
  <td>${x.pos?'':`<select data-r="${esc(x.r)}" data-f="g" class="${done?'':'hope'}" aria-label="${done?'Grade':'Goal grade'}, ${esc(x.t)}">${opt([['',done?'Grade':'Goal']].concat(Object.keys(cfg().scale).map(k=>[k,k]),done?Object.entries(NOGPA).map(([k,n])=>[k,n]):[]),v)}</select>`}</td>
  <td class="acts">${x.n?`<button class="sm" data-m="rn" data-id="${esc(x.r)}">${nn?pl(nn,'note'):'Notes'}</button>${bn?`<button class="sm" data-m="rb" data-id="${esc(x.r)}">${pl(bn,'brief')}</button>`:''}`:''}<button class="sm" data-m="rx" data-id="${esc(x.r)}" aria-label="More about ${esc(x.t||'this class')}">More</button></td></tr>`}
function sheet(){const l=rows(),now=A().nowTerm().k,want=x=>tab==='all'||(tab==='pos'?x.pos:tab==='past'?!x.pos&&x.k&&x.k<now:!x.pos&&(!x.k||x.k>=now)),ks=[...new Set(l.filter(want).map(x=>x.k))].sort((a,b)=>(a||1e9)-(b||1e9)),c=cfg();
  if(!ks.length)return `<div class="blank h-record"><p>${tab==='pos'?'Shopping for next semester? List every class you are thinking about, with its times, and see which ones clash.':'Nothing here yet.'}</p><button class="pri" data-m="radd">Add a class</button></div>`;
  return ks.map(k=>{const v=l.filter(x=>x.k===k&&want(x)).sort((a,b)=>(a.pos||0)-(b.pos||0)),mine=v.filter(x=>!x.pos),t=v[0].sem,cr=mine.reduce((n,x)=>n+(+x.cr||0),0),g=calc(mine.map(x=>Object.assign({},x)));
    return `<section class="rterm${k===now?' now':''}"><header><h3>${esc(semName(t))}</h3><span>${[cr?pl(num(cr),'credit'):'',g.gpa!=null?'GPA '+(c.hide?'••••':f2(g.gpa)):''].filter(Boolean).join(' · ')}</span><button class="sm" data-m="radd" data-id="${esc(t)}">Add a class</button></header><div class="scroll"><table class="rt"><thead><tr><th>Class</th><th>Number</th><th>Credits</th><th>Professor</th><th>Days and times</th><th>Status</th><th>Grade</th><th>Notes</th></tr></thead><tbody>${v.map(x=>row(x,l)).join('')}</tbody></table></div></section>`}).join('')}
function view(){if(imp)return impView();const c=cfg();
  return `<div class="vh hero h-record"><div class="hi"><svg viewBox="0 0 24 24" aria-hidden="true">${IC}</svg></div><div class="ht"><h2>Classes and GPA</h2><p>Every class you took, are taking, or might take, in one sheet. Type in any box and it saves.</p></div><div class="row" style="margin:0"><button class="pri" data-m="radd">Add a class</button><button data-m="rin">Bring in from Google Sheets or Excel</button></div></div>
  <div id="rS">${stats()}</div><div class="rbar"><div class="seg2">${[['all','All'],['past','Past'],['now','Current'],['pos','Possible']].map(([k,l])=>`<button data-m="rtab" data-id="${k}" aria-pressed="${tab===k}">${l}</button>`).join('')}</div><span></span><button class="sm" data-m="rhide">${c.hide?'Show my numbers':'Hide my numbers'}</button><button class="sm" data-m="rset">GPA rules</button><button class="sm" data-m="rxl">Excel file</button><button class="sm" data-m="rcopy">Copy for Google Sheets</button></div>${sheet()}`}
/* course grades logged on the Progress page live here too, so the two pages always show one GPA. Older logged ones are copied in once and never replace a grade already in the sheet. */
const gradeOf=n=>(A().classes().find(c=>c.n===n)||{}).gr||'';
function logGrade(x){const c=A().classes().find(c=>c.n===x.cls),g=x.letter==='CR'?'P':x.letter;if(!c||!g)return false;const o={gr:g};if(+x.cr>0)o.cr=+x.cr;if(MOVE.includes(c.st)||!A().past(c))o.st='done';S(c.n,o);return true}
function adopt(){Object.values(D().gr).filter(x=>x.kind==='Course grade'&&x.letter&&!x.up).sort((a,b)=>a.date<b.date?1:-1).forEach(x=>{const c=A().classes().find(c=>c.n===x.cls);if(!c)return;if(!c.gr)logGrade(Object.assign({},x,{cr:+c.cr>0?'':x.cr}));A().put('gr',x.id,Object.assign({},x,{up:1}))})}
function line(){const a=calc(rows());return `<p>${a.gpa==null?'':`<b style="font:600 30px var(--disp)">${cfg().hide?'••••':f2(a.gpa)}</b> `}<span class="sub">${a.gpa==null?'Your GPA shows here once your classes have grades and credits.':'GPA from '+pl(a.n,'grade')+'. Same number as Classes and GPA.'}</span></p><div class="row" style="margin:0 0 12px"><button class="sm" data-p="rec">Open Classes and GPA</button></div>`}
const IC='<path d="M3.500 5h17v14.500h-17zM3.500 10h17M3.500 14.800h17M9 5v14.500"/>';
const redraw=()=>A().draw();

/* ---------- edits ---------- */
const S=(n,o)=>A().saveClass(n,o);
function semEnds(sem){const s=A().sems().find(s=>{const a=A().term(s.name),b=A().term(sem);return a&&b&&a.k===b.k});if(s)return[s.start,s.end];const t=A().term(sem);return t?[[t.y+'-01-03',t.y+'-01-20'],[t.y+'-01-10',t.y+'-04-30'],[t.y+'-05-20',t.y+'-08-05'],[t.y+'-08-20',t.y+'-12-01']][t.t]:null}
function setMeet(n,sem,v){const m=readMeet(v),ev=evOf(n);S(n,{meet:v});if(ev.length>1)return toast('This class has more than one time on your calendar. Change those in Calendar.');
  if(!v&&ev[0]){A().drop('ev',ev[0].id);return}if(!m){if(v)toast('Write the time like Tue Thu 9:00 to 10:15 to put it on your calendar.');return}
  const c=A().classes().find(c=>c.n===n);if(ev[0])A().put('ev',ev[0].id,Object.assign({},ev[0],m));else{const w=semEnds(sem);if(w&&!A().past(c))A().put('ev',A().nid(),Object.assign({type:'class',title:A().ttl(c),cls:n,date:w[0],until:w[1],loc:''},m))}}
function onShelf(p,st){const t=A().spell(p.t)||'New class',back=p.key&&A().prefs().classes.find(c=>c.n===p.key),used=x=>A().prefs().classes.some(c=>c.n===x&&!c.gone)||A().classes().some(c=>c.n===x&&c.sem);let n=back?p.key:t;if(!back&&used(n))n=t+' ('+(p.sem||A().nid())+')';if(!back&&used(n))n=t+' ('+A().nid()+')';
  S(n,Object.assign({t,num:p.num||'',cr:p.cr,prof:p.prof||'',sem:p.sem||'',note:p.note||'',gr:p.gr||'',ex:'',st:st==='signed'?'':st,on:true,gone:false}));if(p.meet)setMeet(n,p.sem,p.meet);return n}
function setSt(x,v){
  if(x.pos){const p=D().pc[x.id];if(MOVE.includes(v)){A().put('pc',x.id,Object.assign({},p,{st:v}));return}onShelf(p,v);A().drop('pc',x.id);toast((x.t||'Class')+' is on your shelf now');return}
  if(MOVE.includes(v)){const ev=evOf(x.n);A().put('pc',A().nid(),{t:x.t,num:x.num,cr:x.cr,prof:x.prof,sem:x.sem,meet:x.meet,note:x.note,st:v,key:x.n});ev.forEach(e=>A().drop('ev',e.id));S(x.n,{gone:true,on:false});toast(x.t+' moved off your shelf. Its notes are kept.');return}
  S(x.n,{st:v})}
function edit(r,f,v){const x=find(r);if(!x)return;v=String(v).trim();
  if(f==='st'){setSt(x,v);redraw();return}
  if(f==='cr'){v=v.replace(',','.');v=v===''?'':+v;if(v!==''&&!(v>=0&&v<=20)){toast('Credits should be a number, like 3');redraw();return}}
  if(f==='t'){v=A().spell(v);if(!v){redraw();return}}
  if(x.pos)A().put('pc',x.id,Object.assign({},D().pc[x.id],{[f]:v}));
  else if(f==='g')S(x.n,fin(x)||x.gr?{gr:v}:{ex:v});else if(f==='meet')setMeet(x.n,x.sem,v);else S(x.n,{[f]:v});
  const s=$('rS');if(s)s.innerHTML=stats();if(f==='g'||f==='cr'||f==='meet')soft()}
/* the next box must keep the cursor, so only the headings and clash notes are refreshed around it */
function soft(){const h=document.createElement('div');h.innerHTML=sheet();const V=$('v-record'),a=V.querySelectorAll('.rterm header span'),b=h.querySelectorAll('.rterm header span');a.forEach((e,i)=>{if(b[i])e.textContent=b[i].textContent});const c=V.querySelectorAll('.rt .c1'),d=h.querySelectorAll('.rt .c1');c.forEach((e,i)=>{const o=e.querySelector('small'),n=d[i]&&d[i].querySelector('small');if(o)o.remove();if(n)e.append(n)})}
const terms=()=>{const y0=Math.min(...rows().map(x=>A().term(x.sem)).filter(Boolean).map(x=>x.ay).concat(A().nowTerm().ay)),o=[];for(let y=y0;y<y0+7;y++)o.push('Fall '+y,'Winter '+(y+1),'Spring '+(y+1),'Summer '+(y+1));return o};
const semSel=(id,v)=>`<select id="${id}"><option value="">Not sure yet</option>${terms().concat(v&&!terms().includes(v)?[v]:[]).map(s=>`<option value="${s}" ${s===v?'selected':''}>${esc(A().semL({sem:s}))} (${s})</option>`).join('')}</select>`;
function addForm(sem){const now=A().nowTerm().name;A().dialog(`<h3>Add a class</h3><label for="aT">Class</label><input id="aT" autocomplete="off" placeholder="Administrative Law"><div class="two"><div><label for="aN">Course number</label><input id="aN" placeholder="LAW 651"></div><div><label for="aC">Credits</label><input id="aC" inputmode="decimal" placeholder="3"></div><div><label for="aP">Professor</label><input id="aP"></div><div><label for="aS">Semester</label>${semSel('aS',sem==null?now:sem)}</div></div><label for="aM">Days and times</label><input id="aM" placeholder="Tue Thu 9:00 to 10:15"><label for="aX">Where does it stand?</label><select id="aX">${opt(['maybe','wait','signed','done'].map(k=>[k,ST[k]]),tab==='pos'?'maybe':sem&&A().past({sem})?'done':'maybe')}</select><p class="err" id="cE" hidden></p><div class="row"><button type="button" class="pri" data-ok>Add</button><button type="button" data-no>Cancel</button></div>`);
  const q=k=>$('dlg').querySelector(k);q('[data-no]').onclick=A().shut;$('aS').onchange=()=>{if($('aS').value&&A().past({sem:$('aS').value}))$('aX').value='done'};
  q('[data-ok]').onclick=()=>{const g=i=>$(i).value.trim(),t=A().spell(g('aT')),cr=g('aC');if(!t||cr&&!(+cr>=0&&+cr<=20)){$('cE').hidden=false;$('cE').textContent=t?'Credits should be a number, like 3.':'Give the class a name.';return}put({t,num:g('aN'),cr:cr?+cr:'',prof:g('aP'),sem:$('aS').value,meet:g('aM'),st:$('aX').value});A().shut();if(tab!=='all')tab='all';redraw();LB.render();toast(t+' added')}}
function put(p){if(MOVE.includes(p.st))A().put('pc',A().nid(),p);else onShelf(p,p.st==='signed'||p.st==='now'||A().past(p)&&p.st==='done'?'':p.st)}
function more(x){A().dialog(`<h3>${esc(x.t||'Class')}</h3><label for="mS">Semester</label>${semSel('mS',x.sem)}<label for="mN">Notes to myself</label><textarea id="mN" rows="4" placeholder="Why I want it, what it counts toward, who to ask">${esc(x.note)}</textarea><div class="row"><button type="button" class="pri" data-ok>Save</button><button type="button" data-no>Cancel</button>${x.n?'<button type="button" data-op>Open its book</button>':''}<button type="button" class="danger" data-rm>${x.pos?'Delete':'Take off my list'}</button></div>`);
  const q=k=>$('dlg').querySelector(k);q('[data-no]').onclick=A().shut;if(x.n)q('[data-op]').onclick=()=>{A().shut();lib.book(x.n)};
  q('[data-ok]').onclick=()=>{const o={sem:$('mS').value,note:$('mN').value.trim()};if(x.pos)A().put('pc',x.id,Object.assign({},D().pc[x.id],o));else S(x.n,o);A().shut();redraw()};
  q('[data-rm]').onclick=e=>{if(!A().sure(e.target,x.pos?'Tap again to delete':'Tap again. Its notes and cards are kept.'))return;if(x.pos)A().drop('pc',x.id);else S(x.n,{gone:true,on:false});A().shut();redraw();LB.render()}}
function rules(){const c=cfg();A().dialog(`<h3>GPA rules</h3><p class="sub">Schools differ. Check these against your student handbook or transcript.</p><label for="gR">When I take a class twice</label><select id="gR">${opt([['avg','Average the grades and count the class once'],['both','Count both grades'],['last','Count only the newest grade']],c.retake)}</select><label for="gN">Credits to graduate</label><input id="gN" inputmode="decimal" value="${c.need}"><label>What each grade is worth</label><div class="gscale">${Object.keys(c.scale).map(k=>`<div><label for="g_${k}">${k}</label><input id="g_${k}" data-gk="${k}" inputmode="decimal" value="${c.scale[k]}"></div>`).join('')}</div><p class="err" id="cE" hidden></p><div class="row"><button type="button" class="pri" data-ok>Save</button><button type="button" data-no>Cancel</button></div>`);
  const q=k=>$('dlg').querySelector(k);q('[data-no]').onclick=A().shut;q('[data-ok]').onclick=()=>{const s={};let bad=!(+$('gN').value>0);$('dlg').querySelectorAll('[data-gk]').forEach(i=>{const v=i.value.trim();s[i.dataset.gk]=+v;if(v===''||!(+v>=0&&+v<=5))bad=true});if(bad){$('cE').hidden=false;$('cE').textContent='Every box needs a number.';return}setCfg({retake:$('gR').value,need:+$('gN').value,scale:s});A().shut();redraw()}}

/* ---------- in and out ---------- */
const HEAD=['Class','Number','Credits','Professor','Days and times','Semester','Status','Grade','Goal grade','Notes to myself'];
const table=()=>rows().sort((a,b)=>(a.k||1e9)-(b.k||1e9)||(a.pos||0)-(b.pos||0)).map(x=>[x.t,x.num,x.cr===''||x.cr==null?'':+x.cr,x.prof,x.meet,x.sem,ST[x.st],x.gr,x.ex,x.note]);
function sums(){const c=cfg(),a=calc(rows());return[['GPA',a.gpa==null?'':+f2(a.gpa)],['Credits earned',a.earned],['Credits to graduate',+c.need]]}
function xlsx(){const L=i=>String.fromCharCode(65+i),R=(r,i,b)=>`<row r="${i}">${r.map((v,j)=>typeof v==='number'?`<c r="${L(j)}${i}"${b?' s="1"':''}><v>${v}</v></c>`:v===''||v==null?'':`<c r="${L(j)}${i}" t="inlineStr"${b?' s="1"':''}><is><t xml:space="preserve">${xml(v)}</t></is></c>`).join('')}</row>`,l=table(),h='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',M='http://schemas.openxmlformats.org/spreadsheetml/2006/main',O='http://schemas.openxmlformats.org/officeDocument/2006/relationships',K='http://schemas.openxmlformats.org/package/2006/',T='application/vnd.openxmlformats-officedocument.spreadsheetml.';
  const body=[R(HEAD,1,1)].concat(l.map((r,i)=>R(r,i+2)),sums().map((r,i)=>R(r,l.length+4+i,0))).join('');
  return zip([['[Content_Types].xml',`${h}<Types xmlns="${K}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${T}sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${T}worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${T}styles+xml"/></Types>`],
  ['_rels/.rels',`${h}<Relationships xmlns="${K}relationships"><Relationship Id="r1" Type="${O}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
  ['xl/workbook.xml',`${h}<workbook xmlns="${M}" xmlns:r="${O}"><sheets><sheet name="My classes" sheetId="1" r:id="r1"/></sheets></workbook>`],
  ['xl/_rels/workbook.xml.rels',`${h}<Relationships xmlns="${K}relationships"><Relationship Id="r1" Type="${O}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="r2" Type="${O}/styles" Target="styles.xml"/></Relationships>`],
  ['xl/styles.xml',`${h}<styleSheet xmlns="${M}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf xfId="0"/><xf fontId="1" applyFont="1" xfId="0"/></cellXfs></styleSheet>`],
  ['xl/worksheets/sheet1.xml',`${h}<worksheet xmlns="${M}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${[38,12,9,26,30,14,18,8,11,40].map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${body}</sheetData></worksheet>`]])}
/* text copied from a sheet: cells split by tabs, and a cell with line breaks is wrapped in quotes */
function cells(t){const o=[];let r=[''],q=false;t=t.replace(/\r\n?/g,'\n');const sep=t.includes('\t')?'\t':',';for(let i=0;i<t.length;i++){const c=t[i];if(q){if(c==='"'){if(t[i+1]==='"'){r[r.length-1]+='"';i++}else q=false}else r[r.length-1]+=c}else if(c==='"'&&r[r.length-1]==='')q=true;else if(c===sep)r.push('');else if(c==='\n'){o.push(r);r=['']}else r[r.length-1]+=c}o.push(r);return o.map(x=>x.map(y=>y.replace(/\s+/g,' ').trim()))}
const HD={t:/^(course|class|course name|class name|title|name)$/i,num:/number|^no\.?$|code/i,cr:/credit|hours|units/i,prof:/prof|instructor|teacher|faculty/i,meet:/time|days|schedule|meets/i,sem:/term|semester/i,st:/status|plan/i,gr:/^(grade|final grade)$/i,note:/note|comment/i};
const NUM=/^[A-Z]{2,5}[ -]?\d{3,4}[A-Z]?$/i,LET=/^([A-D][+-]?|F|P|NP|W|I)$/;
function readSheet(t){let H=null,sem='';const out=[];cells(t).forEach(r=>{
    const full=r.filter(Boolean);if(!full.length)return;
    const h={};r.forEach((c,i)=>{for(const k in HD)if(!(k in h)&&c.length<30&&HD[k].test(c)&&!NUM.test(c)&&!/\d{3}/.test(c)){h[k]=i;break}});if('t'in h&&Object.keys(h).length>1){H=h;return}
    if(full.length===1){const x=A().term(full[0]);if(x&&full[0].length<40)sem=x.name;return}
    if(/\btotal\b/i.test(r[0])||/\btotal\b/i.test(full[0]))return;
    const o={t:'',num:'',cr:'',prof:'',meet:'',sem:'',st:'',gr:'',note:''};
    if(H)for(const k in H)o[k]=r[H[k]]||'';else{const l=r.slice();const take=(k,f)=>{const i=l.findIndex(c=>c&&f(c));if(i>=0){o[k]=l[i];l[i]=''}};take('num',c=>NUM.test(c));take('meet',c=>readMeet(c));take('sem',c=>c.length<24&&A().term(c));take('cr',c=>/^\d(\.\d)?$/.test(c));take('gr',c=>LET.test(c.toUpperCase()));take('st',c=>/^(registered|enrolled|signed up|wait|complete|finished|in progress|thinking|taking)/i.test(c));take('t',c=>/[a-z]{3}/i.test(c));take('prof',c=>/^[A-Z][\w.’'-]+( [A-Z][\w.’'-]*)+$/.test(c))}
    o.t=A().spell(o.t.replace(/\s*\[.*?(\]|$)/g,''));if(o.t.length<2||o.t.length>120||(!o.num&&!o.cr&&!o.gr&&!o.meet&&!o.prof&&!o.st))return;
    const x=A().term(o.sem)||A().term(sem),st=o.st;o.sem=x?x.name:'';o.cr=/^\d+(\.\d+)?$/.test(o.cr)?+o.cr:'';o.gr=LET.test(o.gr.toUpperCase())?o.gr.toUpperCase():'';
    o.st=/wait/i.test(st)?'wait':/regist|enrol|signed/i.test(st)?'signed':/progress|taking|current/i.test(st)?'signed':/complet|finish/i.test(st)||o.gr?'done':/think|maybe|consider/i.test(st)?'maybe':'';
    out.push(o)});
  const l=rows(),used=new Set(),same=(a,b)=>a.num&&b.num&&a.num.replace(/\W/g,'').toLowerCase()===b.num.replace(/\W/g,'').toLowerCase()||key(a.t)===key(b.t);
  return out.map(o=>{const x0=A().term(o.sem),c=l.filter(x=>!used.has(x.r)&&same(o,x)),hit=x0?c.find(x=>x.k===x0.k)||c.find(x=>!x.k):c.find(x=>!x.gr)||c[0];if(hit)used.add(hit.r);
    if(!o.st)o.st=x0&&A().past(o)?'done':'maybe';const add={};if(hit)['num','cr','prof','meet','gr','note'].forEach(k=>{if(o[k]!==''&&(hit[k]===''||hit[k]==null)&&!(k==='gr'&&(hit.pos||!fin(hit)&&o.st!=='done')))add[k]=o[k]});
    return{o,hit:hit&&hit.r,add,on:hit?Object.keys(add).length>0:!!(o.sem||o.gr||o.st==='wait'||o.st==='signed')}}).filter(x=>!x.hit||Object.keys(x.add).length)}
const LBL={num:'number',cr:'credits',prof:'professor',meet:'times',gr:'grade',note:'note'};
function impView(){const n=imp.l.filter(x=>x.on).length;return `<div class="row" style="margin:0 0 14px"><button data-m="rno">Cancel</button></div><div class="vh hero h-record"><div class="ht"><h2>Check before adding</h2><p>Nothing is saved yet. Untick what you do not want. Boxes you already filled in are never changed.</p></div><button class="pri" data-m="ryes" ${n?'':'disabled'}>${n?'Add '+pl(n,'row'):'Nothing ticked'}</button></div><div class="panel">${imp.l.map((x,i)=>`<label class="opt2"><input type="checkbox" data-imp="${i}" ${x.on?'checked':''}><span><b>${esc(x.o.t)}</b><small>${x.hit?'Already on your list. Fills in: '+esc(Object.keys(x.add).map(k=>LBL[k]+' '+x.add[k]).join(', ')):esc(['New',x.o.num,x.o.cr!==''?pl(x.o.cr,'credit'):'',x.o.sem||'no semester',ST[x.o.st],x.o.gr&&'grade '+x.o.gr].filter(Boolean).join(' · '))}</small></span></label>`).join('')}</div>`}
function impForm(){A().dialog('<h3>Bring in classes</h3><p class="sub">In Google Sheets or Excel, drag across your classes, headings included, and copy them (Ctrl+C, or Command+C on a Mac). Then click below and paste. You check everything before it is added.</p><label for="iT">Paste here</label><textarea id="iT" rows="9" placeholder="Course, Course number, Credits, Term, Grade…"></textarea><p class="err" id="cE" hidden></p><div class="row"><button type="button" class="pri" data-ok>Read it</button><button type="button" data-no>Cancel</button></div>');
  const q=k=>$('dlg').querySelector(k);q('[data-no]').onclick=A().shut;q('[data-ok]').onclick=()=>{const l=readSheet($('iT').value);if(!l.length){$('cE').hidden=false;$('cE').textContent=$('iT').value.trim()?'No new classes or details found in that. Copy the heading row too, and try again.':'Paste your rows first.';return}imp={l};A().shut();redraw();scrollTo(0,0)}}
function impGo(){const l=imp.l.filter(x=>x.on);l.forEach(x=>{if(!x.hit){put(x.o);return}const r=find(x.hit);if(!r)return;if(r.pos)A().put('pc',r.id,Object.assign({},D().pc[r.id],x.add));else{const a=Object.assign({},x.add);if(a.meet){setMeet(r.n,r.sem,a.meet);delete a.meet}if(a.gr&&!fin(r))a.st='done';S(r.n,a)}});imp=null;tab='all';redraw();LB.render();toast(pl(l.length,'row')+' added')}

function act(m,b){const id=b.dataset.id;({
  radd:()=>addForm(id),rin:impForm,rno:()=>{imp=null;redraw()},ryes:impGo,rtab:()=>{tab=id;redraw()},rhide:()=>{setCfg({hide:cfg().hide?0:1});redraw()},rset:rules,rx:()=>more(find(id)),
  rn:()=>{const x=find(id);Object.values(D().nt).some(n=>n.cls===x.n)?lib.notes(x.n):lib.note(x.n)},rb:()=>lib.briefs(find(id).n),
  rxl:async()=>{if(await A().saveFile('my-classes.xlsx',xlsx(),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'))toast('Excel file saved to your downloads')},
  rcopy:async()=>{const t=[HEAD].concat(table(),[[]],sums()).map(r=>r.map(c=>String(c==null?'':c).replace(/[\t\n]+/g,' ').replace(/^(?=[=+@])/,"'")).join('\t')).join('\n');try{await navigator.clipboard.writeText(t);toast('Copied. Click a cell in Google Sheets and paste.','Open a blank sheet',()=>window.open('https://docs.google.com/spreadsheets/create','_blank','noopener'))}catch(e){toast('Your browser blocked copying. Use the Excel file, it opens in Google Sheets.')}}
}[m]||(()=>{}))()}
const click=e=>{const b=e.target.closest('[data-m]');if(b)act(b.dataset.m,b)};
function input(e){const t=e.target,d=t.dataset;if(e.type!=='change'){return}if(d.r)edit(d.r,d.f,t.value);else if(d.imp!=null){imp.l[+d.imp].on=t.checked;redraw()}else if(t.id==='rG'){const v=+t.value;if(v>=0&&v<=5){setCfg({goal:v});const s=$('rS');setTimeout(()=>{if(s)s.innerHTML=stats()})}}}
/* Enter moves down a row, the way a sheet does */
document.addEventListener('keydown',e=>{const t=e.target;if(e.key!=='Enter'||!t.dataset||!t.dataset.r||!/INPUT|TEXTAREA/.test(t.tagName))return;e.preventDefault();const l=[...document.querySelectorAll(`#v-record [data-f="${t.dataset.f}"]`)],n=l[l.indexOf(t)+(e.shiftKey?-1:1)];if(n)n.focus();else t.blur()});
return{view:{k:'record',l:'Classes and GPA',ic:IC,after:'calendar',draw(){adopt();return view()},open(){imp=null},click,input},t:{readMeet,calc,rows,readSheet,adopt,line,logGrade,gradeOf,letters:()=>Object.keys(cfg().scale)}}};
