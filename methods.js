/* One way of working, from the reading to the exam, used all over the site: note layouts, checks for a case brief,
   an answer planner (element by element) and a list for checking your own answer. Nothing here writes for the student.
   The planner lives inside a draft: wd.plan = {call, claim, rule, els:[{id,n,r,f,a,e}]}. Ticks: wd.ck, sit.an[].ck */
window.Methods=function(){
'use strict';
const A=()=>window.APP,D=()=>A().D,esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const wc=s=>(String(s||'').match(/[\w’'§.-]*\w[\w’'§.-]*/g)||[]).length,pl=(n,w)=>n+' '+w+(n===1?'':'s'),nid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const STOP=new Set('about after again also another because before being below between both came could does doing down during each even every from further have having here into itself just like make more most must need only other over same shall should since some such than that their them then there these they this those through took under until very want were what when where which while whom will with would your whether court case party person'.split(' '));
const keys=s=>new Set((String(s||'').toLowerCase().match(/[a-z]{4,}/g)||[]).filter(w=>!STOP.has(w)).map(w=>w.replace(/(ing|ed|es|s|al|ly)$/,''))),share=(a,b)=>{const B=keys(b);return[...keys(a)].filter(w=>B.has(w)).length};

/* ---------- note layouts ---------- */
const p=x=>'<p>'+x+'</p>',h=x=>'<h3>'+x+'</h3>',ul=l=>'<ul>'+l.map(x=>'<li>'+x+'</li>').join('')+'</ul>',ck=l=>'<ul class="ck">'+l.map(x=>'<li>'+x+'</li>').join('')+'</ul>',B='<br>';
const tb=(H,n,f)=>'<table><tbody><tr>'+H.map(x=>'<th>'+x+'</th>').join('')+'</tr>'+Array.from({length:n},(_,i)=>'<tr>'+H.map((x,c)=>'<td>'+(!c&&f?f(i):B)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
const N=[
 {id:'read',t:'Read a case',s:'Quick look first, then a slow read with questions as you go.',h:()=>
  h('Before I read')+p('<b>Topic this case sits under:</b> ')+p('<b>What the last case left open:</b> ')+p('<b>Why I think it was assigned:</b> ')+
  h('Quick look, 2 or 3 minutes')+p('Read the first and last paragraphs, the headings, and the first sentence of each paragraph.')+p('<b>Who won, and what I think the case is about:</b> ')+
  h('Slow read')+tb(['Part','What it says','Page'],6,i=>['Facts','What the lower courts did','Question','Rules that already existed','How the court applied them','What the court ordered'][i])+
  h('My questions')+ul(['Which fact mattered most to the court? ','What did the court leave out or assume? ','What is the losing side’s best answer? ','Which changed fact would flip the result? '])+
  h('Where I got lost, and why')+p(B)+h('After I read')+p('<b>What this case adds to the rule:</b> ')},
 {id:'class',t:'Class notes, by topic',s:'Kept by topic and not by date, so they turn into an outline.',h:()=>
  h('Topic')+p(B)+h('The rule')+p(B)+h('Cases')+tb(['Case','Facts that mattered','What it adds to the rule'],3)+
  h('How to work a problem on this')+'<ol><li>Start by asking </li><li>Then check </li><li>Watch for </li></ol>'+
  h('Hypotheticals from class')+tb(['What changed','Result','Why'],3)+h('What the professor kept coming back to')+ul([B])+h('Still not clear')+ck(['Ask about '])},
 {id:'rule',t:'Break down a rule',s:'Its exact words, its parts, and the facts that meet each one.',h:()=>rule('',B)},
 {id:'syn',t:'Turn several cases into one rule',s:'Line the cases up, then write the rule that explains them all.',h:()=>
  h('The question all of these cases answer')+p(B)+tb(['Case','Facts that mattered','Result','Reason'],3)+h('What the wins have in common')+p(B)+h('What the losses have in common')+p(B)+
  h('One rule that explains every result')+p('A [type of person] is [liable / not liable] for [claim] when [facts], unless [exception].')+h('Test it')+ck(['It gets each case above right','It is narrower than the old rule','I could use it on new facts'])}];
function rule(t,body){return h('The exact words')+(t?p('<b>'+esc(t)+'</b>'):'')+(body===B?p(B):body)+
  h('What kind of rule is it?')+ck(['Every part must be met (elements)','The court weighs several things (factors)','A flexible standard, such as “reasonable”'])+
  h('Its parts')+tb(['Part, in the rule’s own words','What it means','Facts that would meet it','Facts that would cut against it'],4,i=>(i+1)+'. ')+
  h('Exceptions and “unless”')+ul([B])+h('Who has to prove it')+p(B)+h('The rule in one sentence, from memory')+p(B)}
const layout=id=>N.find(x=>x.id===id).h();
function pickLayout(f){const d=A().dialog(`<h3>Start from a layout</h3><p class="sub">It is added to the end of this note. Change anything you like, or press Undo.</p><div class="stack mly">${N.map(x=>`<button type="button" data-id="${x.id}"><b>${x.t}</b><small>${x.s}</small></button>`).join('')}</div><div class="row"><button type="button" data-no>Cancel</button></div>`);
  d.querySelector('[data-no]').onclick=()=>A().shut();d.querySelectorAll('.mly [data-id]').forEach(b=>b.onclick=()=>{A().shut();f(layout(b.dataset.id),N.find(x=>x.id===b.dataset.id))})}
const breakRule=(t,text,cls)=>WEB.pages.library.note(cls,{t:'Breaking down '+t,h:rule(t,text.split('\n').filter(x=>x.trim()).map(x=>p(esc(x.replace(/^~\d /,'')))).join(''))});

/* ---------- checks for a case brief. They look at shape only ---------- */
const sec=(b,re)=>(b.secs||[]).find(s=>re.test(s.h));
function briefChecks(b){const o=[],add=(ok,t,h)=>o.push({ok:!!ok,t,h}),x=re=>{const s=sec(b,re);return s?String(s.x||'').trim():null};
  const R=x(/rule/i),F=x(/^facts?\b|key facts/i),P=x(/proc/i),I=x(/issue|question/i),H=x(/holding/i),Y=x(/reason|analysis/i),Z=x(/dispos/i),C=x(/comment|assigned/i);
  const names=String(b.t||'').split(/\bv\.?\s/i).join(' ').match(/\b[A-Z][a-z]{3,}\b/g)||[],GEN=/^(State|People|United|States|City|County|Bank|Company|Insurance|Hospital|School|University|Board|Estate|Railroad|Corporation|Department|Commissioner|Matter|Island|Long)$/,who=R&&names.find(n=>!GEN.test(n)&&new RegExp('\\b'+n+'\\b').test(R));
  if(R!=null){add(wc(R)>=12&&/\b(when|if|unless|where|who|even though|only)\b/i.test(R),'The rule is narrow enough to be this case’s rule','Say who, for what claim, and on which facts: “A [type of person] is liable for [claim] when [facts].”');if(R)add(!who,'The rule would work for other people',`Say what kind of party it is in place of “${who}.”`)}
  if(F!=null)add(wc(F)>=25&&/\b(sued?|sues|suing|claims?|claimed|alleg|charged|complaint|action|petition)/i.test(F),'The facts say what happened and who sued whom for what','Tell the story in order, then add who sued, for what, and on what theory.');
  if(P!=null)add(/\b(trial|district|lower|circuit|superior|jury|appell?ate|appeal)/i.test(P)&&/\b(grant|den|dismiss|affirm|revers|judgment|verdict|found|convict|remand)/i.test(P),'Every court is accounted for','For each court: who won, on what motion or verdict, and why. End with who appealed.');
  if(I!=null)add(wc(I)>=12&&(/\?/.test(I)||/^(the issue is )?whether\b/i.test(I)),'The issue is one yes or no question with key facts in it','Put the words of the rule and the facts that matter into one question.');
  if(I!=null&&H!=null&&H){add(!/\b(because|since)\b/i.test(H),'The holding stops at the answer','Move the “because” to the reasoning. If your professor wants it here, keep it.');add(share(I,H)>=3,'The holding answers the issue you wrote','Turn your own question into a statement, using the same words.')}
  else if(H!=null)add(wc(H)>=8,'The holding is a full sentence','Answer the issue in the same words you asked it.');
  if(Y!=null)add(wc(Y)>=40&&/\b(because|since|reasoned|explained|therefore|so)\b/i.test(Y),'The reasoning gives the rules the court started from, then how it used them','Give every reason, and the arguments the court turned down.');
  if(Z!=null)add(/\b(affirm|revers|vacat|remand|dismiss|grant|den)/i.test(Z),'The disposition says what the court ordered','Affirmed, reversed, vacated or remanded.');
  if(C!=null)add(wc(C)>=8,'You tied it to the cases around it','What does it add to the last case? Which changed fact would flip it?');
  return o}
const list=l=>`<ul class="wrk2">${l.map(x=>`<li class="${x.ok?'ok':''}"><b>${x.ok?'Done: ':'Not yet: '}</b>${esc(x.t)}${x.ok?'':`<small>${esc(x.h)}</small>`}</li>`).join('')}</ul>`;
function briefBox(b){const l=briefChecks(b);if(!l.length)return '';return `<h3>${l.filter(x=>x.ok).length} of ${l.length} brief checks</h3>${list(l)}<p class="sub">These look at the shape of your brief. They cannot tell if the law is right.</p>`}
const howRead=`<details class="panel wrd"><summary>How to read it before you brief it</summary><ol class="wrst"><li><b>Place it</b><span>What topic is it under, and what did the last case leave open?</span></li><li><b>Take a quick look</b><span>Two or three minutes: first and last paragraphs, headings, and the first sentence of each paragraph. Know who won before you read closely.</span></li><li><b>Read it slowly</b><span>Mark each part once: facts, lower courts, question, old rules, how the court used them, result. One color for each part, and only the words you need.</span></li><li><b>Talk back to it</b><span>Which fact mattered most? What did the court assume? What would the losing side say?</span></li><li><b>Then write the rule last</b><span>The old rules came in with the case. The rule of the case is the new, narrower one it leaves behind.</span></li></ol><div class="row"><button class="sm" data-m="rnote">Take reading notes for this case</button><button class="sm" data-m="mway">The whole method</button></div></details>`;

/* ---------- checking your own answer ---------- */
const SELF=[['The question',['I answered the exact question asked, and nothing else','I named each issue with its rule and the facts that raise it']],['The rules',['I gave the overall rule once, with all of its parts','I held each smaller rule until I was ready to use it']],['The facts',['Each part of the rule has its own paragraph','Every “because” joins a fact to a word from the rule','I used the facts that hurt, not only the ones that help','I gave the other side’s best argument, then answered it','I kept the parts nobody disputes short']],['The ending',['Each part ends with an answer','My last answer matches my first one']]];
const selfBox=(c,at)=>{let i=0;c=c||{};return SELF.map(([t,l])=>`<h4>${t}</h4>${l.map(x=>`<label class="mck"><input type="checkbox" ${at}="${i}" ${c[i++]?'checked':''}><span>${x}</span></label>`).join('')}`).join('')};

/* ---------- the planner ---------- */
const E=o=>Object.assign({id:nid(),n:'',r:'',f:'',a:'',e:0},o),plan=d=>d.plan||(d.plan={call:'',claim:'',rule:'',els:[E(),E(),E()]});
/* pulls "(1) duty, (2) breach" out of a rule the student typed */
function parts(t){let l=String(t||'').split(/(?:^|[\s,;:])\(?(?:\d{1,2}|[a-h])\)\s*/).slice(1);if(l.length<2)l=String(t||'').split('\n').map(x=>x.replace(/^\s*(?:[-•*]|\d+\.)\s*/,'')).filter(x=>x.trim());return l.length<2?[]:l.map(x=>x.replace(/[\s,;.]*(\band\b|\bor\b)?[\s,;.]*$/i,'').trim()).filter(x=>x&&x.length<200).slice(0,12)}
const used=e=>e.n.trim()||e.r.trim()||e.f.trim()||e.a.trim();
function nudge(e){if(!used(e))return '';if(!e.n.trim())return 'Give this part a name.';if(!e.r.trim())return 'Next: what does the law say this part means?';if(!e.f.trim()&&!e.a.trim())return 'Next: go back to the facts and pull the ones that matter here.';if(e.e)return 'Marked as easy. One or two sentences will do.';if(!e.a.trim())return 'Nothing cuts against it. Is that right, or did you miss the other side’s argument?';if(!e.f.trim())return 'Nothing supports it. If that is right, this part fails.';return 'Ready. There are facts on both sides, so spend your time here.'}
const read=P=>{const l=P.els.filter(used),two=l.filter(e=>e.f.trim()&&e.a.trim()&&!e.e).length;return l.length?`${pl(l.length,'part')} planned. ${two?`${two===1?'One has':two+' have'} facts on both sides, so that is where most of your points are.`:'None has facts on both sides yet.'}`:'Start with the question, then the rule.'};
function planView(d){const P=plan(d),n=Math.round((d.min||0)/4),bx=(k,l,s,ph,r)=>`<div class="wrpt"><div class="wrpl"><label for="mp${k}">${l}</label></div><p class="sub">${s}</p><textarea id="mp${k}" data-wm="${k}" rows="${r}" placeholder="${ph}">${esc(P[k])}</textarea></div>`;
  return `<div class="wrw"><div>
  ${bx('call','1. What does the question ask?','Read this first, before the facts. Put it in your own words, with any limits it gives you.','Can Pat win a battery claim against Dana? Only battery.',2)}
  ${bx('claim','2. Who against whom, and for what?','Every act and every statement can be its own fight. Plan one at a time.','Pat v. Dana, battery, for pulling the chair away',2)}
  ${bx('rule','3. The whole rule','Only the big rule, with its parts numbered. The smaller rules go in the boxes below.','Battery requires (1) an act, (2) intent to cause a harmful or offensive contact, and (3) a contact that results.',3)}
  <div class="row"><button data-wr="psplit">Make a box for each part</button></div>
  <h3 class="wrh">4. Go back to the facts, one part at a time</h3><p class="sub">Copy the fact, not your opinion of it. A fact can go on both sides.</p>
  ${P.els.map((e,i)=>`<section class="mel${e.e?' easy':''}" aria-label="Part ${i+1}"><div class="wrih"><label for="men${i}">Part ${i+1}</label><input id="men${i}" data-wm="n" data-i="${i}" value="${esc(e.n)}" maxlength="200" placeholder="Such as: Intent"><button class="sm" data-wr="pdel" data-id="${i}" aria-label="Remove part ${i+1}">Remove</button></div>
   <label for="mer${i}">What the law says it means</label><textarea id="mer${i}" data-wm="r" data-i="${i}" rows="2">${esc(e.r)}</textarea>
   <div class="mfa"><div><label for="mef${i}">Facts for</label><textarea id="mef${i}" data-wm="f" data-i="${i}" rows="3">${esc(e.f)}</textarea></div><div><label for="mea${i}">Facts against</label><textarea id="mea${i}" data-wm="a" data-i="${i}" rows="3">${esc(e.a)}</textarea></div></div>
   <label class="mck"><input type="checkbox" data-wm="e" data-i="${i}" ${e.e?'checked':''}><span>Nobody would dispute this part</span></label><p class="sub mnu">${esc(nudge(e))}</p></section>`).join('')}
  <div class="row"><button data-wr="padd">Add a part</button></div>
  </div><aside><div class="panel"><h3>Your plan</h3><p id="mRd">${esc(read(P))}</p>${n?`<p class="sub">You have ${pl(d.min,'minute')}. Plan for about ${n}, then write for about ${d.min-n}.</p>`:'<p class="sub">On an exam, plan for about a quarter of your time and write for the rest.</p>'}<div class="row"><button class="pri" data-wr="pgo">Start writing from this plan</button></div></div>
  <details class="panel wrd"><summary>How to find the issues</summary><ul class="wrul"><li>List the people. Then list what each one did or said to another.</li><li>Ask what rule would settle each of those fights.</li><li>A date, an amount, a quote or an odd detail is usually there for a reason.</li><li>If a fact fits nowhere, you may have missed an issue.</li></ul></details>
  <details class="panel wrd"><summary>When you write it</summary><ul class="wrul"><li>One paragraph for each part: your answer, the smaller rule, the facts, your answer again.</li><li>Use the same words the rule uses.</li><li>Join each fact to the rule with “because,” “when” or “by.”</li><li>Give one side, then “However,” then say who has the better argument.</li></ul></details></aside></div>`}
/* the plan becomes headings and rules, in the student's own words. Writing already there is never touched */
function toDraft(d,ps){const P=plan(d),id=k=>(ps.find(x=>x.k===k)||{}).id,R=id('rule'),L=P.els.filter(used);if(!L.length)return 0;
  const blank=s=>!s.h&&!Object.values(s.p||{}).some(x=>String(x).trim());d.sec=d.sec.filter(s=>!blank(s)||s.road||s.end);
  if(P.rule.trim()&&!d.sec.some(s=>s.road))d.sec.unshift({h:P.claim.trim().slice(0,160),p:R?{[R]:P.rule.trim()}:{},road:1});
  let at=d.sec.findIndex(s=>s.end);if(at<0)at=d.sec.length;
  L.forEach(e=>{const s=d.sec.find(s=>s.el===e.id);if(s){if(R&&!String((s.p||{})[R]||'').trim())s.p=Object.assign({},s.p,{[R]:e.r.trim()});if(!s.h)s.h=e.n.trim();return}d.sec.splice(at++,0,{h:e.n.trim(),p:R?{[R]:e.r.trim()}:{},el:e.id})});
  if(!d.sec.some(s=>s.end)&&L.length>1)d.sec.push({h:'',p:{},end:1});return L.length}
const elOf=(d,s)=>s.el&&d.plan&&d.plan.els.find(e=>e.id===s.el);
const facts=(d,s)=>{const e=elOf(d,s);return e&&(e.f.trim()||e.a.trim())?`<div class="mpf"><div><b>Facts for</b><div class="pre">${esc(e.f.trim()||'None yet')}</div></div><div><b>Facts against</b><div class="pre">${esc(e.a.trim()||'None yet')}</div></div></div>`:''};
/* which parts a section shows: the opening holds the answer and the whole rule, the ending holds the last answer */
const partsFor=(ps,s)=>s.road?ps.filter((x,i)=>x.k==='rule'||!i):s.end?ps.slice(-1):ps;
function planClick(m,b,d,o){const P=plan(d),i=+b.dataset.id;
  if(m==='padd'){P.els.push(E());o.keep();o.draw();document.getElementById('men'+(P.els.length-1)).focus();return 1}
  if(m==='pdel'){if(used(P.els[i])&&!A().sure(b,'Tap again'))return 1;P.els.splice(i,1);o.keep();o.draw();return 1}
  if(m==='psplit'){const l=parts(P.rule);if(!l.length){toast('Number the parts first, such as (1) an act, (2) intent.');return 1}const L=P.els.filter(used),new_=l.filter(n=>!L.some(e=>e.n.trim().toLowerCase()===n.toLowerCase()));P.els=L.concat(new_.map(n=>E({n})));o.keep();o.draw();toast(new_.length?pl(new_.length,'part')+' added':'Every part already has a box');return 1}
  if(m==='pgo'){if(!toDraft(d,o.ps)){toast('Fill in at least one part first.');return 1}o.write();return 1}return 0}
function planInput(t,d){const P=plan(d),k=t.dataset.wm,i=t.dataset.i;if(i==null)P[k]=t.value;else{const e=P.els[+i];e[k]=k==='e'?+t.checked:t.value;const s=t.closest('.mel');s.classList.toggle('easy',!!e.e);s.querySelector('.mnu').textContent=nudge(e)}const r=document.getElementById('mRd');if(r)r.textContent=read(P)}

/* ---------- the whole method on one page ---------- */
const WAY=[
 ['Read','A quick look, then a slow read',['Place the case first: the topic, and what the last case left open.','Skim it in two or three minutes so you know who won.','Read it again slowly and mark each part once.','Ask what the court assumed, and what the losing side would say.'],'notes:read','Start reading notes'],
 ['Brief','Find the new rule',['Old rules come in with the case. The new rule is the narrow one it leaves behind.','The issue is one question: the words of the rule plus the key facts.','The holding answers it in the same words. Reasons go in the reasoning.','Say what each court did, and why.'],'brief','Brief a case'],
 ['Take notes','By topic, not by date',['Rule first, then the cases that shaped it.','Write the steps for working a problem on that topic.','Keep every hypothetical, and which changed fact flipped the answer.'],'notes:class','Start class notes'],
 ['Own the rule','Take it apart',['Is it a list of parts, a set of factors, or a flexible standard?','For each part: what it means, facts that meet it, facts that do not.','When several cases touch one rule, write the one sentence that explains them all.'],'notes:rule','Break down a rule'],
 ['Plan the answer','Before you write a word',['Read the question first, then the facts.','Make every act or statement its own issue.','Sort the facts for and against each part of the rule.','Use about a quarter of your time here.'],'plan','Plan an answer'],
 ['Write it','One small answer for each part',['Your answer, the smaller rule, the facts, your answer again.','Use the rule’s own words, joined to a fact by “because.”','Give both sides on the close parts. Keep the easy parts short.','Hold each smaller rule until you use it.'],'write','Start writing'],
 ['Check yourself','Then do it again',['Go down the list before you turn it in.','Fix the first thing you missed, and look for it next time.'],'exam','Sit a practice exam']];
const way=()=>`<div class="vh hero h-write"><div class="ht"><h2>From the reading to the exam</h2><p>Seven steps that work in every class. Each one opens the tool for it.</p></div></div><ol class="mway">${WAY.map(([t,s,l,g,b],i)=>`<li class="panel"><h3><i>${i+1}</i>${t}</h3><p><b>${s}</b></p><ul class="wrul">${l.map(x=>`<li>${x}</li>`).join('')}</ul><div class="row"><button data-wr="way" data-id="${g}">${b}</button></div></li>`).join('')}</ol><p class="sub">Your professor’s own way comes first. If they want something different, do that.</p>`;
function go(g){const L=WEB.pages.library;if(g.startsWith('notes:')){const x=N.find(n=>n.id===g.slice(6));L.note('',{t:'',h:x.h()})}else if(g==='brief')L.brief();else if(g==='exam')A().go('exam');else WEB.pages.write.begin({use:'exam',cls:'',m:g==='plan'?'plan':''})}
const planBlocks=d=>{const P=d.plan,o=[],q=(l,x)=>x&&x.trim()&&o.push({k:'p',x:l+x.trim()});if(!P||!(P.call+P.claim+P.rule).trim()&&!P.els.some(used))return o;o.push({k:'h3',x:'Plan'});q('Asked: ',P.call);q('Who and what: ',P.claim);q('Rule: ',P.rule);P.els.filter(used).forEach((e,i)=>{q('Part '+(i+1)+': ',e.n||'Not named');q('Means: ',e.r);q('For: ',e.f);q('Against: ',e.a)});return o};
const SCRAP=()=>'WHAT IT ASKS: \nWHO v. WHO, FOR WHAT: \n\nTHE WHOLE RULE: \n\n'+[1,2,3,4].map(i=>`PART ${i}: \n  means: \n  for: \n  against: \n`).join('\n')+'\nWHO WINS: ';
return{planBlocks,N,layout,pickLayout,breakRule,briefChecks,briefBox,howRead,SELF,selfBox,plan,parts,planView,planClick,planInput,toDraft,facts,elOf,partsFor,share,way,go,SCRAP}}();
