/* Exam center: set up an exam the way the professor described it, sit it against a real clock, then see where the time went. */
window.ExamCenter=function(){
'use strict';
const A=()=>window.APP,D=()=>A().D,$=i=>document.getElementById(i),esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const pl=(n,w)=>n+' '+w+(n===1?'':'s'),id=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6),clone=o=>JSON.parse(JSON.stringify(o));
const T={mc:['Multiple choice','multiple choice'],short:['Short answer','short answer'],essay:['Essay','essay']},WT={mc:2,short:10,essay:30};
const dur=m=>{m=Math.round(m);return m<60?m+' min':Math.floor(m/60)+' h'+(m%60?' '+m%60+' min':'')};
const two=n=>String(n).padStart(2,'0'),hms=s=>{s=Math.max(0,Math.ceil(s));return Math.floor(s/3600)+':'+two(Math.floor(s/60)%60)+':'+two(s%60)},ms=s=>{s=Math.max(0,Math.round(s));return Math.floor(s/60)+':'+two(s%60)};
const clock=t=>new Date(t).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
const part=(t,n,o)=>Object.assign({id:id(),t,n,pts:'',min:'',words:'',name:'',src:'auto',paste:''},o);

/* ---------- reading what the professor said ---------- */
function readExam(raw){
  const N={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,fifteen:15,twenty:20,thirty:30};
  let t=String(raw).replace(/[–—]/g,'-').replace(/(\d)\s*½/g,'$1.5').replace(/(\d)\s*¼/g,'$1.25').replace(/(\d)\s*¾/g,'$1.75').replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty)\b/gi,m=>N[m.toLowerCase()]).replace(/(\d) and (?:a|1) half hours?/gi,'$1.5 hours').replace(/\ban hour\b/gi,'1 hour').replace(/\ban?\s+(?=(?:long|short|big|single|public|policy|essay|hypo|issue|take)\b)/gi,'1 ');
  const o={parts:[]};let m=t.match(/(\d+(?:\.\d+)?)[\s-]*(?:hours?|hrs?)\b(?:,?\s*(?:and\s*)?(\d+)[\s-]*min)?/i);
  if(m)o.min=Math.round(m[1]*60+(+m[2]||0));
  if((m=t.match(/(\d+)[\s-]*min\w*[\s-]+(?:of\s+)?reading|reading (?:period|time)\D{0,12}(\d+)[\s-]*min/i)))o.read=+(m[1]||m[2]);
  if((m=String(raw).match(/[^.,\n;]*\b(?:open|closed)[\s-](?:book|note|source)[^.\n;]*/i)))o.mat=m[0].trim();
  const K='multiple[\\s-]choice|mcqs?|mc\\b|true[\\s/-]*(?:or\\s)?false|short[\\s-]answers?|essays?|hypotheticals?|hypos?|fact patterns?|issue[\\s-]spotters?|policy questions?|questions?';
  const re=new RegExp('(?:(\\d+)(?:\\s*(?:-+|to|through)\\s*(\\d+))?\\s+((?:[a-z]+[\\s-]+){0,3}?)('+K+'))|(?:\\b('+K+')\\s*(?:questions?\\s*)?(?:#|numbers?|nos?\\.?)?\\s*(\\d+)\\s*(?:-+|to|through)\\s*(\\d+)(?:\\s+(?:are\\s+|is\\s+)?(multiple[\\s-]choice|short[\\s-]answers?|essays?))?)','gi'),hits=[];
  while((m=re.exec(t))){const rev=!!m[5],k=(m[8]||m[4]||m[5]).toLowerCase(),adj=(m[3]||'').trim().toLowerCase();let n=rev?m[7]-m[6]+1:+(m[2]||m[1]);
    if(/^(min|minutes?|hours?|points?|pts?|words?|percent|page|pages)\b/.test(adj)||n<1||n>120)continue;
    hits.push({n,k,adj,i:m.index,e:re.lastIndex})}
  hits.forEach((h,i)=>{const ty=/multiple|mc|true/.test(h.k)||/multiple|true/.test(h.adj)?'mc':/short[\s-]answer/.test(h.k)||/short answer/.test(h.adj)?'short':'essay',w=t.slice(h.e,Math.min(hits[i+1]?hits[i+1].i:t.length,h.e+110)).split(/=|\btotal\b/)[0],p=part(ty,h.n);let q;
    if(h.k==='questions'&&hits.length>1&&!h.adj&&hits.some(x=>x!==h&&x.k!=='questions'))return;
    if(/hypo|policy|long|short/.test(h.adj+' '+h.k)&&ty==='essay')p.name=((h.adj?h.adj+' ':'')+h.k.replace(/s$/,'')).replace(/^\w/,c=>c.toUpperCase());
    if((q=w.match(/^[\s\w]{0,14}\((\d+(?:\.\d+)?)\)/)))p.pts=q[1]/h.n;
    else if((q=w.match(/(\d+(?:\.\d+)?)\s*(?:points?|pts?|%|percent)\s*(each|apiece|per|a piece)?/i)))p.pts=q[2]||h.n===1?+q[1]:+q[1]/h.n;
    if((q=w.split(/\.\s/)[0].match(/(\d+)[\s-]*min\w*\s*(each|apiece|per|for each)?/i))&&+q[1]!==o.min)p.min=q[2]||h.n===1?+q[1]:Math.round(q[1]/h.n*10)/10;
    if((q=w.match(/(\d[\d,]*)[\s-]*words?/i)))p.words=+q[1].replace(',','');
    if(p.pts)p.pts=Math.round(p.pts*100)/100;o.parts.push(p)});
  if(!o.min){const all=[...t.matchAll(/(\d+)[\s-]*min(?:utes?)?\b(?!\w*[\s-]+(?:of\s+)?reading)/gi)].map(x=>+x[1]);if(all.length)o.min=Math.max(...all)}
  return o}

/* ---------- where questions come from ---------- */
const letters=c=>[...String(c.q).matchAll(/\n\n([A-H])\. ([\s\S]*?)(?=\n\n[A-H]\. |$)/g)].map(m=>[m[1],m[2].trim()]);
function pool(p,cls){
  if(p.src==='paper')return[];
  if(p.src==='paste')return String(p.paste||'').split(/\n\s*-{3,}\s*\n/).map(x=>x.trim()).filter(Boolean).map(x=>{const at=x.search(/\n\s*A[.)]\s/),key=(x.match(/\n\s*answer:?\s*([A-H])\b/i)||[])[1],b=x.replace(/\n\s*answer:?\s*[A-H]\b.*$/i,'');if(p.t!=='mc'||at<0)return{q:x};
    return{q:b.slice(0,at).trim(),o:[...b.slice(at).matchAll(/(?:^|\n)\s*([A-H])[.)]\s+([\s\S]*?)(?=\n\s*[A-H][.)]\s|$)/g)].map(m=>[m[1],m[2].trim()]),key:key?key.toUpperCase():''}});
  const set=/^set:/.test(p.src)?p.src.slice(4):'',out=[];
  const done={};Object.values(D().sit).forEach(s=>(s.qs||[]).forEach(q=>{if(q.ref)done[q.ref]=(done[q.ref]||0)+1}));
  LB.cards().forEach(c=>{if(c.cls!==cls||set&&(c.topic||'Other')!==set)return;const mc=LB.isMC(c);if(p.t==='mc'?!mc:mc)return;if(p.t!=='mc'&&!set)return;
    const o=mc?letters(c):null;out.push({ref:'c:'+c.id,q:mc?String(c.q).split(/\n\n(?=A\. )/)[0]:c.q,o,key:mc?c.a.match(/^Correct answer: ([A-H])/)[1]:'',seen:(done['c:'+c.id]||0)*2+(c.status?1:0)})});
  if(p.t!=='mc'&&!set)hubItems().filter(x=>x.cls===cls).forEach(x=>out.push({ref:'h:'+x.id,q:x.prompt,words:x.words,m:x.minutes,kind:x.qtype,seen:(done['h:'+x.id]||0)*2+(x.tried?1:0)}));
  return out}
function choose(p,cls){
  let l=pool(p,cls);if(p.src==='paste')return l.slice(0,p.n);
  if(p.t!=='mc'){const w=/policy/i.test(p.name)?'policy':/long/i.test(p.name)?'long':/short/i.test(p.name)||p.t==='short'?'short':'',f=w?l.filter(x=>x.kind===w):l;if(f.length)l=f}
  return l.map(x=>[x.seen+Math.random()*.9,x]).sort((a,b)=>a[0]-b[0]).slice(0,p.n).map(x=>x[1])}
/* minutes for each question: the professor's number when given, otherwise a share of what is left, by points */
function split(e){
  const P=e.parts,all=P.every(p=>+p.pts>0),w=p=>all?+p.pts:WT[p.t],given=P.reduce((n,p)=>n+(+p.min>0?p.min*p.n:0),0),free=P.filter(p=>!(+p.min>0)),tot=free.reduce((n,p)=>n+w(p)*p.n,0),left=Math.max(0,e.min-given);
  return{each:P.map(p=>+p.min>0?+p.min:tot?left*w(p)/tot:0),given,over:given>e.min+.5,spare:!free.length&&given<e.min-.5?e.min-given:0,byPts:all}}

/* ---------- accommodations ---------- */
const A0={x:1,brk:0,big:false,quiet:false,read:false},acc=()=>Object.assign({},A0,D().app.exam||{});
const setAcc=o=>A().put('app','exam',Object.assign({},D().app.exam||{},o));
const accText=a=>[a.x>1?Math.round((a.x-1)*100)+'% extra time':'',a.brk?a.brk+' min of breaks that stop the clock':'',a.big?'larger text':'',a.quiet?'no warnings':'',a.read?'read aloud':''].filter(Boolean).join(', ');

/* ====================================================================== PAGES */
let ed=null,look='',accOpen=false;
const redraw=()=>{if(A().view()==='exam')A().draw()};
const line=e=>[dur(e.min),e.parts.map(p=>pl(p.n,p.name?p.name.toLowerCase():T[p.t][1]).replace(/choices$/,'choice')).join(', '),e.mat].filter(Boolean).join(' · ');
const pct=s=>{const r=score(s);return r.max?Math.round(r.got/r.max*100):null};
function score(s){let got=0,max=0,open=0;s.qs.forEach((q,i)=>{const a=s.an[i]||{};if(q.t==='mc'){if(q.key){max+=q.pts;if(a.p===q.key)got+=q.pts}else if(a.sc!=null){max+=q.pts;got+=a.sc}else open++}else if(a.sc!=null){max+=q.pts;got+=a.sc}else open++});return{got:Math.round(got*10)/10,max:Math.round(max*10)/10,open}}
function home(){
  const E=Object.values(D().ex).sort((a,b)=>b.ts-a.ts),S=Object.values(D().sit),run=S.filter(s=>s.ph!=='done'),past=S.filter(s=>s.ph==='done').sort((a,b)=>b.t0-a.t0),a=acc();
  const sug=hubExams().filter(p=>(p.exam.format||p.exam.length)&&!E.some(e=>e.cls===p.cls));
  return `<div class="vh"><div><h2>Exam center</h2><p>Sit a full exam the way your professor runs it, with the real clock.</p></div><button class="pri" data-x="new">Set up an exam</button></div>
  ${run.map(s=>`<div class="panel xrun"><div><h3>${esc(s.title)}</h3><p class="sub">${s.ph==='cover'?'Not started yet.':s.pause?'On a break.':'In progress. The clock is still running.'}</p></div><div class="row"><button class="pri" data-x="resume" data-id="${s.id}">${s.ph==='cover'?'Open':'Go back in'}</button>${s.ph==='cover'?`<button data-x="dropsit" data-id="${s.id}">Remove</button>`:''}</div></div>`).join('')}
  <div class="g2"><div><div class="panel"><h3>Your exams</h3>${E.map(e=>`<div class="li"><div class="tx"><b>${esc(e.title)}</b><small>${esc(line(e))}</small></div><button class="sm" data-x="edit" data-id="${e.id}">Edit</button><button class="sm pri" data-x="start" data-id="${e.id}">Start</button></div>`).join('')}${sug.map(p=>`<div class="li"><div class="tx"><b>${esc(A().nm(p.cls))}, ${esc(p.prof)}</b><small>${esc([p.exam.length,p.exam.format].filter(Boolean).join(' · ').slice(0,150))}</small></div><button class="sm" data-x="from" data-id="${esc(p.id)}">Set up</button></div>`).join('')}${E.length+sug.length?'':'<div class="emp">Tell it what your professor said about the exam, and it builds the exam for you.</div>'}</div>
  <div class="panel"><h3>How to work an essay</h3><ol class="wrst"><li><b>Read the question at the end first</b><span>Then the facts, looking for what it asked.</span></li><li><b>Plan for about a quarter of the time</b><span>Take the rule apart and sort the facts for and against each part.</span></li><li><b>Write one short answer for each part</b><span>Easy parts get a sentence. Close parts get both sides.</span></li></ol><div class="row"><button data-x="plan">Practice planning</button><button data-x="way">The whole method</button></div></div>
  <div class="panel"><h3>Past exams</h3>${past.map(s=>{const r=score(s),p=pct(s);return `<div class="li"><div class="tx"><b>${esc(s.title)}</b><small>${new Date(s.t0).toLocaleDateString([],{month:'short',day:'numeric',year:'numeric'})} · ${r.open?pl(r.open,'answer')+' to score':p==null?'Not scored':p+'%'}</small></div><button class="sm" data-x="look" data-id="${s.id}">Results</button></div>`}).join('')||'<p class="emp">Finished exams show up here with your time on every question.</p>'}</div></div>
  <div><div class="panel"><h3>Accommodations</h3><p class="sub">Set these once and every exam uses them. The owner’s page does not show them.</p>
  <label for="xX">Extra time</label><select id="xX" data-a="x">${[[1,'None'],[1.25,'25% more (time and a quarter)'],[1.5,'50% more (time and a half)'],[2,'100% more (double time)']].concat([1,1.25,1.5,2].includes(a.x)?[]:[[a.x,Math.round((a.x-1)*100)+'% more']]).map(([v,l])=>`<option value="${v}" ${v===a.x?'selected':''}>${l}</option>`).join('')}<option value="other">Another amount</option></select><div ${accOpen?'':'hidden'}><label for="xO">Percent more time</label><input id="xO" type="number" min="0" max="300" data-a="pc" value="${Math.round((a.x-1)*100)}"></div>
  <label for="xB">Breaks that stop the clock, in minutes</label><input id="xB" type="number" min="0" max="240" data-a="brk" value="${a.brk||''}" placeholder="0">
  <label class="ck"><input type="checkbox" data-a="big" ${a.big?'checked':''}>Larger text</label><label class="ck"><input type="checkbox" data-a="read" ${a.read?'checked':''}>A button that reads questions aloud</label><label class="ck"><input type="checkbox" data-a="quiet" ${a.quiet?'checked':''}>No time warnings</label></div></div></div>`}
const have=(p,c)=>p.src==='paper'?p.n:pool(p,c).length;
function setup(){
  const e=ed,cs=A().classes().map(c=>c.n);if(e.cls&&!cs.includes(e.cls))cs.push(e.cls);const s=split(e);
  const sets=t=>[...new Set(LB.cards().filter(c=>c.cls===e.cls&&LB.isMC(c)===(t==='mc')).map(c=>c.topic||'Other'))];
  const f=(p,k,l,ph,x)=>`<div><label for="${k+p.id}">${l}</label><input id="${k+p.id}" type="number" min="0" step="any" inputmode="decimal" data-p="${p.id}" data-f="${k}" value="${esc(p[k])}" placeholder="${ph||''}" ${x||''}></div>`;
  return `<div class="vh"><div><h2>${D().ex[e.id]?'Edit exam':'Set up an exam'}</h2></div><button data-x="home">Back</button></div>
  <div class="panel xset"><h3>What did your professor say?</h3><p class="sub">Paste or type it in their words. It fills in the parts below, and you can fix anything it gets wrong.</p><textarea id="xSay" data-e="say" rows="4" placeholder="3 hours, open book. 20 multiple choice (1 point each), 2 essays (40 points each), 60 minutes per essay.">${esc(e.say||'')}</textarea><div class="row"><button class="pri" data-x="read">Fill in the exam</button></div></div>
  <div class="panel xset"><h3>The exam</h3><div class="f3"><div><label for="xT">Name</label><input id="xT" data-e="title" value="${esc(e.title)}" placeholder="Torts final"></div><div><label for="xC">Class</label><select id="xC" data-e="cls">${A().clsOpts(e.cls,'Pick a class')}</select></div></div>
  <div class="f3"><div><label for="xM">Total time, in minutes</label><input id="xM" type="number" min="1" data-e="min" value="${esc(e.min)}"></div><div><label for="xR">Reading time before writing, in minutes</label><input id="xR" type="number" min="0" data-e="read" value="${e.read||''}" placeholder="0"></div></div>
  <label for="xA">What you can bring</label><input id="xA" data-e="mat" value="${esc(e.mat||'')}" placeholder="Closed book"><label for="xI">Other instructions</label><textarea id="xI" data-e="ins" rows="2" placeholder="Answer the questions in order.">${esc(e.ins||'')}</textarea>
  <label class="ck"><input type="checkbox" data-e="lock" ${e.lock?'checked':''}>You cannot go back to a part once you leave it</label></div>
  ${e.parts.map((p,i)=>{const n=have(p,e.cls);return `<div class="panel xset"><div class="vh" style="margin:0;align-items:center"><h3 style="margin:0">Part ${i+1}</h3>${e.parts.length>1?`<button class="sm" data-x="rmpart" data-id="${p.id}">Remove</button>`:''}</div>
  <div class="f3"><div><label for="t${p.id}">Kind</label><select id="t${p.id}" data-p="${p.id}" data-f="t">${Object.keys(T).map(k=>`<option value="${k}" ${k===p.t?'selected':''}>${T[k][0]}</option>`).join('')}</select></div>${f(p,'n','How many')}${f(p,'pts','Points each','Not told')}${f(p,'min','Minutes each',s.each[i]?String(Math.round(s.each[i]*10)/10):'')}${p.t==='mc'?'':f(p,'words','Word limit','None')}</div>
  <label for="s${p.id}">Questions</label><select id="s${p.id}" data-p="${p.id}" data-f="src"><option value="auto" ${p.src==='auto'?'selected':''}>${p.t==='mc'?'Pick from my practice questions':'Pick from my writing hub'}</option>${sets(p.t).map(x=>`<option value="set:${esc(x)}" ${p.src==='set:'+x?'selected':''}>${esc(x)}</option>`).join('')}<option value="paste" ${p.src==='paste'?'selected':''}>Paste the questions here</option><option value="paper" ${p.src==='paper'?'selected':''}>I have them on paper or in a file</option></select>
  ${p.src==='paste'?`<label for="z${p.id}">Paste them, with a line of --- between questions</label><textarea id="z${p.id}" rows="6" data-p="${p.id}" data-f="paste" placeholder="${p.t==='mc'?'Who wins?&#10;A. Plaintiff&#10;B. Defendant&#10;Answer: A&#10;---&#10;Next question…':'Ana sold her car to Ben…&#10;---&#10;Next question…'}">${esc(p.paste)}</textarea>`:''}
  <p class="sub xhave">${n>=p.n?(p.src==='paper'?'You will get an answer box for each one.':`${pl(n,'question')} to pick from. Ones you have not tried come first.`):`Only ${n} here so far. The other ${p.n-n} will be blank answer boxes for questions you have on paper.`}</p></div>`}).join('')}
  <div class="row"><button data-x="addpart">Add a part</button></div>
  <p class="xsum ${s.over?'err':'sub'}" id="xSum">${sumLine(e)}</p><p class="err" id="xErr" role="alert" hidden></p>
  <div class="row"><button class="pri" data-x="save">Save</button><button data-x="savestart">Save and start</button>${D().ex[e.id]?`<button class="danger" data-x="del" data-id="${e.id}">Delete</button>`:''}</div>`}
function sumLine(e){const s=split(e),a=acc();return(s.over?`The minutes add up to ${dur(s.given)}, more than the ${dur(e.min)} exam.`:s.spare?`${dur(s.spare)} is left over to check your work.`:s.byPts?'Time is split by points where your professor did not give minutes.':'Time is split by the kind of question where your professor did not give minutes.')+(a.x>1?` With your extra time you get ${dur(e.min*a.x)}.`:'')}
function results(){
  const s=D().sit[look];if(!s){look='';return home()}const r=score(s),used=s.an.reduce((n,a)=>n+(a.s||0),0),mx=Math.max(1,...s.qs.map((q,i)=>Math.max(q.min*60,(s.an[i]||{}).s||0)));
  const over=s.qs.map((q,i)=>[i,((s.an[i]||{}).s||0)-q.min*60]).filter(x=>x[1]>60).sort((a,b)=>b[1]-a[1]),blank=s.qs.filter((q,i)=>{const a=s.an[i]||{};return!(a.p||(a.t||'').trim())}).length;
  return `<div class="vh"><div><h2>${esc(s.title)}</h2><p>${new Date(s.t0).toLocaleDateString([],{weekday:'long',month:'long',day:'numeric'})}. ${s.auto?'Time ran out, so it was handed in for you.':'Handed in with '+dur(s.left/60)+' left.'}${s.acc?' '+esc(s.acc)+'.':''}</p></div><button data-x="home">Back</button></div>
  <div class="tiles">${[[r.max?r.got+' / '+r.max:'None yet','points scored'],[dur(used/60),'of '+dur(s.total)],[blank,'left blank'],[over.length,'went over time']].map(([a,b])=>`<div class="panel"><b>${a}</b><span>${b}</span></div>`).join('')}</div>
  <div class="panel" style="margin-bottom:16px"><h3>Your time on each question</h3><p class="sub">${over.length?`Question ${over[0][0]+1} cost you the most: ${dur(over[0][1]/60)} over.`:'You stayed within your time on every question.'} The dark mark is the time each one should get.</p>${s.qs.map((q,i)=>{const t=(s.an[i]||{}).s||0;return `<div class="xb"><span>${i+1}. ${T[q.t][0]}</span><span>${ms(t)} of ${ms(q.min*60)}</span><div><i class="${t>q.min*60+60?'o':''}" style="width:${t/mx*100}%"></i><u style="left:${q.min*60/mx*100}%"></u></div></div>`}).join('')}</div>
  ${s.qs.map((q,i)=>review(s,q,i)).join('')}<div class="row"><button data-x="again" data-id="${esc(s.ex)}">Sit it again with new questions</button><button class="danger" data-x="delsit" data-id="${s.id}">Delete this exam</button></div>`}
function review(s,q,i){
  const a=s.an[i]||{},c=/^c:/.test(q.ref||'')?LB.cards().find(x=>'c:'+x.id===q.ref):null,h=/^h:/.test(q.ref||'')?hubItems().find(x=>'h:'+x.id===q.ref):null,mc=q.t==='mc',ok=mc&&q.key&&a.p===q.key;
  const box=(t,b)=>b&&String(b).trim()?`<details class="xd"><summary>${t}</summary><div class="pre">${esc(b)}</div></details>`:'';
  return `<div class="panel xq"><h3>Question ${i+1}${mc&&q.key?` <span class="${ok?'yes':'no'}">${ok?'Right':a.p?'Wrong':'Blank'}</span>`:''}</h3>${q.q?`<details class="xd" ${mc?'open':''}><summary>The question</summary><div class="pre">${esc(q.q)}</div></details>`:'<p class="sub">This one was on your own paper.</p>'}
  ${mc?(q.o||[]).map(([k,t])=>`<p class="xo ${k===q.key?'key':''} ${k===a.p?'mine':''}"><b>${k}</b> ${esc(t)}${k===a.p?' <em>your answer</em>':''}${k===q.key?' <em>correct</em>':''}</p>`).join('')+(q.o&&q.o.length?'':`<p>You answered <b>${esc(a.p||'nothing')}</b>.</p>`):`<h4>Your answer${a.t?`, ${pl(words(a.t),'word')}`:''}</h4><div class="pre">${esc(a.t||'Left blank.')}</div>`}
  ${box('Your scrap paper',a.n)}${c?box(mc?'Why':'Answer',mc?c.expl:c.a+(c.expl?'\n\n'+c.expl:'')):''}${h?box('How to outline it',h.outline)+box(h.modelLabel||'Sample answer',h.model)+(h.rubric.length?`<details class="xd"><summary>Grading points</summary><table class="ut">${h.rubric.map(x=>`<tr><td>${esc(x.item)}</td><td>${x.pts}</td></tr>`).join('')}</table></details>`:''):''}
  ${q.t==='essay'?`<details class="xd"><summary>Check your own answer</summary>${Methods.selfBox(a.ck,`data-xq="${i}" data-ck`)}</details>`:''}
  ${mc&&q.key?'':`<div class="xs"><label for="sc${i}">Your score, out of ${q.pts}</label><input id="sc${i}" type="number" min="0" max="${q.pts}" step="0.5" data-sc="${i}" value="${a.sc==null?'':a.sc}"></div>`}</div>`}
const words=t=>(String(t||'').trim().match(/\S+/g)||[]).length;

/* ---------- page clicks ---------- */
const sure=(b,t)=>{if(b.dataset.arm)return true;const o=b.textContent;b.dataset.arm=1;b.textContent=t;setTimeout(()=>{delete b.dataset.arm;b.textContent=o},5000);return false};
const blankEx=()=>({id:id(),title:'',cls:(A().classes().find(c=>c.on)||{}).n||'',min:180,read:0,mat:'',ins:'',lock:false,say:'',parts:[part('mc',20),part('essay',2)]});
const top=()=>{redraw();scrollTo(0,0)};
function fill(o){if(!o.parts.length&&!o.min)return false;if(o.min)ed.min=o.min;if(o.read)ed.read=o.read;if(o.mat)ed.mat=o.mat;if(o.parts.length)ed.parts=o.parts;return true}
function keepEd(){const e=ed,bad=!String(e.title).trim()?'Give the exam a name.':!(e.min>0)?'Put in the total time.':!e.parts.every(p=>p.n>=1&&p.n<=120)?'Each part needs at least one question.':'';if(bad){const x=$('xErr');x.textContent=bad;x.hidden=false;x.scrollIntoView({block:'center'});return null}
  e.parts.forEach(p=>{p.n=Math.round(p.n)});A().put('ex',e.id,clone(e));return e.id}
function click(ev){
  const b=ev.target.closest('[data-x]');if(!b)return;const k=b.dataset.x,i=b.dataset.id;
  if(k==='new'){ed=blankEx();top()}
  else if(k==='from'){const p=hubExams().find(p=>p.id===i),x=p.exam;ed=blankEx();ed.cls=p.cls;ed.title=A().nm(p.cls)+' final';ed.say=[x.length,x.format].filter(Boolean).join('. ');fill(readExam(ed.say));ed.mat=x.materials||ed.mat;top()}
  else if(k==='plan')Methods.go('plan');
  else if(k==='way')WEB.pages.write.to({v:'way'});
  else if(k==='edit'){ed=clone(D().ex[i]);top()}
  else if(k==='home'){ed=null;look='';top()}
  else if(k==='read'){if(fill(readExam(ed.say||''))){redraw();toast('Filled in. Check each part below.')}else toast('I could not find a time or a number of questions in that. Fill in the parts below.')}
  else if(k==='addpart'){ed.parts.push(part('essay',1));redraw()}
  else if(k==='rmpart'){ed.parts=ed.parts.filter(p=>p.id!==i);redraw()}
  else if(k==='save'){if(keepEd()){ed=null;toast('Exam saved');top()}}
  else if(k==='savestart'){const e=keepEd();if(e){ed=null;begin(e)}}
  else if(k==='del'){if(sure(b,'Tap again to delete')){A().drop('ex',i);ed=null;top()}}
  else if(k==='start'||k==='again'){if(D().ex[i])begin(i);else toast('That exam setup was deleted.')}
  else if(k==='resume')enter(i);
  else if(k==='dropsit'){A().drop('sit',i);redraw()}
  else if(k==='look'){look=i;top()}
  else if(k==='delsit'){if(sure(b,'Tap again to delete')){A().drop('sit',i);look='';top()}}}
function input(ev){
  const t=ev.target,d=t.dataset,ch=ev.type==='change',v=t.type==='checkbox'?t.checked:t.type==='number'?(t.value===''?'':+t.value):t.value;
  if(d.e&&ed){ed[d.e]=v;if(ch&&d.e==='cls'){t.blur();redraw()}else sum()}
  else if(d.p&&ed){const p=ed.parts.find(p=>p.id===d.p);p[d.f]=v;if(ch){if(d.f==='t')p.src='auto';if(t.tagName==='SELECT'||d.f==='n'||d.f==='paste'){t.blur();setTimeout(redraw)}else sum()}else sum()}
  else if(d.ck!=null){if(ch){const s=D().sit[look],n=s.an[+d.xq]=s.an[+d.xq]||{};n.ck=Object.assign({},n.ck,{[d.ck]:+t.checked});A().put('sit',s.id,s,true)}}
  else if(d.sc!=null&&ch){const s=D().sit[look],i=+d.sc,q=s.qs[i];s.an[i]=s.an[i]||{};s.an[i].sc=v===''?null:Math.max(0,Math.min(q.pts,v));A().put('sit',s.id,s);t.blur();redraw()}
  else if(d.a&&ch){if(d.a==='x'){if(v==='other'){accOpen=true;t.blur();redraw();return}accOpen=false;setAcc({x:+v})}else if(d.a==='pc'){setAcc({x:1+Math.max(0,Math.min(300,+v||0))/100});accOpen=false}else if(d.a==='brk')setAcc({brk:Math.max(0,Math.min(240,+v||0))});else setAcc({[d.a]:v});t.blur();redraw();toast('Saved')}}
function sum(){const x=$('xSum');if(x&&ed.min>0){x.textContent=sumLine(ed);x.className='xsum '+(split(ed).over?'err':'sub')}}

/* ====================================================================== THE EXAM ROOM */
let S=null,cur=0,last=0,dirty=false,savedAt=0,said={},warnT=0,hide=false,tm=0,ready=false;
const room=document.createElement('div');room.id='xroom';room.hidden=true;room.setAttribute('role','dialog');room.setAttribute('aria-label','Exam');document.body.append(room);
function begin(eid){
  const e=D().ex[eid],a=acc(),sp=split(e),qs=[];
  e.parts.forEach((p,pi)=>{const got=choose(p,e.cls),own=!(+p.min>0)&&got.length===p.n&&got.every(g=>+g.m>0),sm=own?got.reduce((n,g)=>n+ +g.m,0):0;for(let i=0;i<p.n;i++){const g=got[i]||{q:''},h=/^h:/.test(g.ref||'')?hubItems().find(x=>'h:'+x.id===g.ref):null;qs.push({pt:pi,t:p.t,q:g.q||'',o:g.o||null,key:g.key||'',ref:g.ref||'',pts:+p.pts||(p.t==='mc'?1:h&&h.rubric.reduce((n,r)=>n+(+r.pts||0),0)||10),min:Math.round((own?sp.each[pi]*p.n*g.m/sm:sp.each[pi])*a.x*100)/100,words:+p.words||+g.words||''})}});
  S={id:id(),ex:eid,title:e.title,cls:e.cls,mat:e.mat||'',ins:e.ins||'',lock:!!e.lock,total:Math.round(e.min*a.x),read:Math.round((e.read||0)*a.x),brk:a.brk,acc:accText(a),big:a.big,quiet:a.quiet,say:a.read,parts:e.parts.map(p=>({t:p.t,name:p.name||T[p.t][0],n:p.n,pts:+p.pts||0})),no:String(1000+Math.floor(Math.random()*9000)),qs,an:qs.map(()=>({s:0})),ph:'cover',t0:Date.now(),used:0,at:0};
  store();open()}
function enter(i){S=clone(D().sit[i]);cur=S.at||0;open()}
function open(){said={};hide=false;last=Date.now();room.hidden=false;room.className=S.big?'big':'';document.documentElement.style.overflow='hidden';document.documentElement.classList.add('inroom');clearInterval(tm);tm=setInterval(tick,500);paint();tick()}
function store(){if(S){S.at=cur;A().put('sit',S.id,clone(S));dirty=false;savedAt=Date.now()}}
function leave(){clearInterval(tm);if(window.speechSynthesis)speechSynthesis.cancel();store();S=null;room.hidden=true;room.innerHTML='';document.documentElement.style.overflow='';document.documentElement.classList.remove('inroom');if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});top()}
const left=()=>S.total*60-(Date.now()-S.t1-(S.used||0)-(S.pause?Date.now()-S.pause:0))/1000,brkLeft=()=>S.brk*60-((S.used||0)+(S.pause?Date.now()-S.pause:0))/1000;
function tick(){
  if(!S)return;const now=Date.now(),gap=Math.min(90,(now-last)/1000);last=now;
  if(S.ph==='wait'){const n=(S.go-now)/1000;if(n<=0)return startNow();const c=$('xclock');if(c)c.textContent=hms(n);return}
  if(S.ph==='read'){const n=(S.rd-now)/1000;if(n<=0){S.ph='run';S.t1=S.rd;store();paint();warn('Reading time is over. You may begin writing.')}else{const c=$('xclock');if(c)c.textContent=hms(n)}return}
  if(S.ph!=='run')return;
  if(S.pause){const n=brkLeft();if(n<=0)return resume();const c=$('xclock');if(c)c.textContent=ms(n);return}
  const l=left();if(l<=0)return hand(true);
  S.an[cur].s=(S.an[cur].s||0)+gap;
  const c=$('xclock');if(c){c.textContent=hide?'Show clock':hms(l);c.classList.toggle('low',!hide&&l<300)}
  const q=S.qs[cur],u=S.an[cur].s,p=$('xpace');if(p){const o=u-q.min*60;p.textContent=hide?'':o>0?`${ms(o)} over on this question. Move on when you can.`:`${ms(-o)} left for this question`;p.className=o>0&&!hide?'o':''}
  if(!S.quiet)for(const m of [60,30,15,5,1])if(l<=m*60&&l>m*60-20&&S.total>m*1.5&&!said[m]){said[m]=1;warn(m===60?'One hour remaining.':pl(m,'minute')+' remaining.')}
  if(now-savedAt>(dirty?4000:20000))store()}
function warn(t){const w=$('xwarn');if(!w)return;w.textContent=t;w.hidden=false;clearTimeout(warnT);warnT=setTimeout(()=>{w.hidden=true},9000)}
function startNow(){if(S.read){S.ph='read';S.rd=Date.now()+S.read*60000}else{S.ph='run';S.t1=Date.now()}S.t0=Date.now();last=Date.now();store();paint();tick()}
function resume(){S.used=Math.min(S.brk*60000,(S.used||0)+(Date.now()-S.pause));S.pause=0;last=Date.now();store();paint();tick()}
function hand(auto){
  if(S.ph==='done')return;S.left=auto?0:Math.max(0,Math.round(left()));S.auto=!!auto;S.ph='done';S.pause=0;S.an.forEach((a,i)=>{a.s=Math.round(a.s||0);if(S.qs[i].t!=='mc'&&!(a.t||'').trim()&&S.qs[i].q)a.sc=0});
  const mc=S.qs.filter((q,i)=>q.t==='mc'&&S.an[i].p).length,wr=S.qs.filter((q,i)=>q.t!=='mc'&&(S.an[i].t||'').trim()).length;logStudy({min:Math.round(S.an.reduce((n,a)=>n+a.s,0)/60),q:mc,write:wr});
  S.qs.forEach((q,i)=>{if(q.t==='mc'&&q.key&&/^c:/.test(q.ref)&&S.an[i].p)LB.mark(q.ref.slice(2),S.an[i].p===q.key?'got':'missed')});
  look=S.id;const m=auto?'Time. Your exam was handed in':'Exam handed in';leave();window.cheer?cheer(m):toast(m)}
const done=i=>{const a=S.an[i];return!!(a.p||(a.t||'').trim())};
const label=p=>p.name+(p.n>1?', '+p.n+' questions':'');
function paint(){
  const s=S;
  if(s.ph==='cover'||s.ph==='wait'){const tot=s.qs.reduce((n,q)=>n+q.pts,0);room.innerHTML=`<div class="xcover"><div class="xpaper"><div class="xno">Exam number <b>${s.no}</b></div><h2>${esc(s.title)}</h2>${s.cls&&!s.title.includes(A().nm(s.cls))?`<p>${esc(A().nm(s.cls))}</p>`:''}
    <dl><dt>Time</dt><dd>${dur(s.total)}${s.read?', after '+dur(s.read)+' of reading time':''}</dd>${s.acc?`<dt>Accommodations</dt><dd>${esc(s.acc)}</dd>`:''}<dt>You may use</dt><dd>${esc(s.mat||'Your professor did not say')}</dd></dl>
    <table class="ut"><thead><tr><th>Part</th><th>Points</th><th>Time to spend</th></tr></thead>${s.parts.map((p,i)=>{const q=s.qs.filter(q=>q.pt===i);return `<tr><td>${i+1}. ${esc(label(p))}</td><td>${p.pts?Math.round(p.pts*p.n*10)/10:'Not told'}</td><td>${dur(q.reduce((n,x)=>n+x.min,0))}</td></tr>`}).join('')}</table>
    <h3>Instructions</h3><ul>${s.ins?`<li>${esc(s.ins)}</li>`:''}<li>The clock does not stop once you start, even if you close this page.</li><li>${s.lock?'You cannot go back to a part after you leave it.':'You may answer in any order and go back.'}</li><li>Your answers save by themselves. When time runs out, the exam is handed in for you.</li></ul>
    ${s.ph==='wait'?`<p class="xwait">Starts at ${clock(s.go)}<b id="xclock"></b></p><div class="row"><button data-r="nowait">Do not wait</button></div>`:`<div class="row"><button class="pri" data-r="go">Start the exam</button><button data-r="exit">Not now</button></div><div class="xat"><label for="xAt">Or start at a set time, like exam day</label><div class="row"><input id="xAt" type="time" value="09:00"><button data-r="wait">Wait for it</button></div></div>`}</div></div>`;return}
  if(s.pause){room.innerHTML=`<div class="xcover"><div class="xpaper" style="text-align:center"><h2>Break</h2><p>Your exam clock is stopped. Questions are hidden until you come back.</p><p class="xwait">Break time left<b id="xclock"></b></p><button class="pri" data-r="back">Go back to the exam</button></div></div>`;return}
  const q=s.qs[cur],a=s.an[cur],rd=s.ph==='read',pq=s.qs.map((x,i)=>[x,i]).filter(x=>x[0].pt===q.pt);
  room.innerHTML=`<header><div class="xt"><b>${esc(s.title)}</b><span>${rd?'Reading time. No writing yet.':'Ends at '+clock(s.t1+s.total*60000+(s.used||0))}</span></div><button id="xclock" data-r="hide" aria-label="Show or hide the clock"></button><div class="xh">${s.brk&&!rd&&brkLeft()>5?'<button data-r="break">Break</button>':''}<button class="hand" data-r="hand" ${rd?'disabled':''}>Hand in</button></div></header>
  <div id="xwarn" role="alert" hidden></div>
  <nav aria-label="Questions">${s.parts.map((p,pi)=>`<div><small>${esc(p.name)}</small><div>${s.qs.map((x,i)=>x.pt!==pi?'':`<button data-r="q" data-i="${i}" class="${done(i)?'d':''} ${s.an[i].f?'f':''}" aria-current="${i===cur}" aria-label="Question ${i+1}${done(i)?', answered':''}${s.an[i].f?', flagged':''}" ${s.lock&&pi<q.pt?'disabled':''}>${i+1}</button>`).join('')}</div></div>`).join('')}</nav>
  <main><div class="xpaper"><div class="xqh"><div><h2>Question ${cur+1}</h2><p>${esc(s.parts[q.pt].name)}${s.parts[q.pt].pts?' · '+pl(s.parts[q.pt].pts,'point'):''} · about ${dur(Math.max(1,q.min))}${q.t==='essay'&&q.min>=12?`, with the first ${Math.round(q.min/4)} for planning`:''}</p></div><p id="xpace"></p></div>
  ${q.q?`<div class="xtext pre">${esc(q.q)}</div>`:'<p class="xtext sub">Use the question on your own paper or file, and answer here.</p>'}
  ${s.say&&q.q&&window.speechSynthesis?'<button class="sm" data-r="say">Read aloud</button>':''}
  ${q.t==='mc'?`<div class="xopts" role="radiogroup" aria-label="Answers">${(q.o&&q.o.length?q.o:['A','B','C','D','E'].map(k=>[k,''])).map(([k,t])=>`<div class="${(a.x||[]).includes(k)?'out':''}"><button role="radio" aria-checked="${a.p===k}" data-r="pick" data-k="${k}" ${rd?'disabled':''}><b>${k}</b><span>${esc(t)}</span></button><button class="cross" data-r="cross" data-k="${k}" aria-label="Cross out ${k}">×</button></div>`).join('')}</div>`
  :`<label for="xans">Your answer</label><textarea id="xans" ${rd?'readonly':''} spellcheck="false">${esc(a.t||'')}</textarea><p id="xwc" class="sub"></p>`}
  <details class="xd" ${a.n?'open':''}><summary>Scrap paper</summary><textarea id="xscrap" rows="5" aria-label="Scrap paper">${esc(a.n||'')}</textarea>${q.t==='mc'?'':`<div class="row"><button class="sm" data-r="lay" ${rd?'disabled':''}>Set up my plan</button></div>`}</details>
  <div class="row xnav"><button data-r="prev" ${cur&&!(s.lock&&s.qs[cur-1].pt!==q.pt)?'':'disabled'}>Previous</button><button data-r="flag" aria-pressed="${!!a.f}">${a.f?'Flagged':'Flag for later'}</button>${cur<s.qs.length-1?'<button class="pri" data-r="next">Next</button>':''}</div></div></main>`;wc();
  const on=room.querySelector('nav [aria-current=true]');if(on&&on.scrollIntoView)on.scrollIntoView({block:'nearest',inline:'center'})}
function wc(){const w=$('xwc');if(!w)return;const n=words(S.an[cur].t),l=S.qs[cur].words;w.textContent=l?`${n} of ${l} words`:pl(n,'word');w.className=l&&n>l?'err':'sub'}
function move(i){if(window.speechSynthesis)speechSynthesis.cancel();cur=i;store();paint();tick();room.querySelector('main').scrollTop=0;const t=$('xans');if(t&&innerWidth>900)t.focus({preventScroll:true})}
function ask(t,y,f){const d=document.createElement('dialog');d.className='xask';d.innerHTML=`<p>${esc(t)}</p><div class="row"><button class="pri">${esc(y)}</button><button>Keep working</button></div>`;room.append(d);const[a,b]=d.querySelectorAll('button');a.onclick=()=>{d.close();d.remove();f()};b.onclick=()=>{d.close();d.remove()};d.addEventListener('close',()=>d.remove());d.showModal()}
room.addEventListener('click',ev=>{
  const b=ev.target.closest('[data-r]');if(!b||!S)return;const k=b.dataset.r,a=S.an[cur];
  if(k==='go'||k==='nowait'){if(innerWidth>900&&room.requestFullscreen)document.documentElement.requestFullscreen().catch(()=>{});startNow()}
  else if(k==='exit')leave();
  else if(k==='wait'){const v=$('xAt').value;if(!v)return;const d=new Date(),[h,m]=v.split(':');d.setHours(+h,+m,0,0);if(d<=Date.now())d.setDate(d.getDate()+1);S.ph='wait';S.go=d.getTime();store();paint();tick()}
  else if(k==='hide'){if(S.ph==='run'){hide=!hide;tick()}}
  else if(k==='break'){S.pause=Date.now();store();paint();tick()}
  else if(k==='back')resume();
  else if(k==='hand'){const n=S.qs.filter((q,i)=>!done(i)).length;ask(n?`${pl(n,'question')} ${n===1?'is':'are'} still blank, and you have ${dur(left()/60)} left. Hand in anyway?`:`You have ${dur(left()/60)} left. Hand in your exam?`,'Hand in',()=>hand(false))}
  else if(k==='q')go(+b.dataset.i);else if(k==='prev')go(cur-1);else if(k==='next')go(cur+1);
  else if(k==='lay'){const t=$('xscrap');t.value=(t.value.trim()?t.value.trimEnd()+'\n\n':'')+Methods.SCRAP();t.rows=18;a.n=t.value;dirty=true;t.focus();t.setSelectionRange(14,14);t.scrollTop=0;b.disabled=true}
  else if(k==='flag'){a.f=!a.f;dirty=true;paint();tick()}
  else if(k==='pick'){a.p=a.p===b.dataset.k?'':b.dataset.k;a.x=(a.x||[]).filter(x=>x!==a.p);dirty=true;const y=room.querySelector('main').scrollTop;paint();tick();room.querySelector('main').scrollTop=y}
  else if(k==='cross'){const x=b.dataset.k;a.x=(a.x||[]).includes(x)?a.x.filter(y=>y!==x):(a.x||[]).concat(x);if(a.p===x)a.p='';dirty=true;const y=room.querySelector('main').scrollTop;paint();tick();room.querySelector('main').scrollTop=y}
  else if(k==='say'){if(speechSynthesis.speaking){speechSynthesis.cancel();b.textContent='Read aloud'}else{const q=S.qs[cur],u=new SpeechSynthesisUtterance(q.q+(q.o||[]).map(o=>'. '+o[0]+'. '+o[1]).join(''));u.onend=()=>{b.textContent='Read aloud'};speechSynthesis.speak(u);b.textContent='Stop reading'}}});
function go(i){if(i<0||i>=S.qs.length||i===cur)return;const f=S.qs[cur].pt,t=S.qs[i].pt;if(S.lock&&t<f)return;if(S.lock&&t>f)return ask('You cannot come back to this part. Move on?','Move on',()=>move(i));move(i)}
room.addEventListener('input',ev=>{if(!S)return;const a=S.an[cur];if(ev.target.id==='xans'&&S.ph==='run'){a.t=ev.target.value;dirty=true;wc();const n=room.querySelector('nav [aria-current=true]');if(n)n.classList.toggle('d',done(cur))}else if(ev.target.id==='xscrap'){a.n=ev.target.value;dirty=true}});
addEventListener('pagehide',()=>{if(S)store()});document.addEventListener('visibilitychange',()=>{if(S&&document.visibilityState==='hidden')store()});
/* an exam whose time ran out while the page was closed is handed in on the next visit */
function sweep(){Object.values(D().sit).forEach(s=>{if(S||s.ph==='done'||!s.t1&&s.ph!=='read')return;const now=Date.now(),t1=s.t1||s.rd,end=t1+s.total*60000+(s.used||0)+(s.pause?s.brk*60000-(s.used||0):0);if(now>end){const c=clone(s);c.ph='done';c.auto=true;c.left=0;c.pause=0;A().put('sit',c.id,c)}})}
return{readExam,essays:()=>Object.values(D().sit).filter(s=>s.ph==='done').flatMap(s=>s.qs.map((q,i)=>[q,s.an[i]||{},i]).filter(x=>x[0].t!=='mc'&&(x[1].t||'').trim()).map(([q,a,i])=>({cls:s.cls,prof:'',title:s.title+', question '+(i+1),prompt:q.q||'On your own paper.',answer:a.t,outline:a.n,at:s.t0,pct:a.sc!=null&&q.pts?Math.round(a.sc/q.pts*100):null}))),
  scores:()=>Object.values(D().sit).filter(s=>s.ph==='done'&&pct(s)!=null&&!score(s).open).map(s=>({n:s.title,t:s.t0,p:pct(s)})),
  view:{k:'exam',l:'Exam center',after:'practice',ic:'<circle cx="12" cy="13" r="8"/><path d="M12 8.500V13l3 2M9.500 2.500h5"/>',open(){sweep()},draw:()=>ed?setup():look?results():home(),click,input}}};
