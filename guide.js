/* How to use this: a page that opens after sign-in and walks through every part of the site on the real pages, with a card pointing at the real buttons.
   Saved in app-tour: seen {chapter:1}, at the chapter to pick up from, off 1 once the student stops it opening by itself. */
window.Guide=function(){
'use strict';
const A=()=>window.APP,D=()=>A().D,$=i=>document.getElementById(i),pl=(n,w)=>n+' '+w+(n===1?'':'s');
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const n=k=>Object.keys(D()[k]||{}).length,ev=t=>Object.values(D().ev).filter(e=>t.includes(e.type)).length,phone=()=>innerWidth<=860;
const cal=v=>()=>A().calView(v,A().today()),go=v=>()=>A().go(v);
/* s: what to point at (first one on the page wins), t: heading, b: what to do */
const C=[
['Set up',[
 {id:'around',t:'Find your way around',d:'The menu, your bookshelf and the search.',at:go('today'),steps:[
  {s:'#side,#tabs',t:'This is your menu',b:()=>phone()?'These buttons are always here. Everything else is under More. Hold one to change it, move the whole bar, or put your to-dos and reminders in it.':'Every page is in this list, grouped by what you are doing. It stays here wherever you go. Drag things around, make folders, or right-click anything to change it. The small buttons at the top shrink it, hide it and edit it. When it is hidden, move your mouse to the edge of the screen and it slides out.'},
  {s:'.shelf .books',t:'Your bookshelf',b:'Each class is a book. Press one to open that class, with its notes, briefs, files, cards and dates together.'},
  {s:'[data-t=five]',t:'No idea where to start?',b:'Press this. It gives you five minutes of cards, then stops.'},
  {s:'[data-t=timer]',t:'Study timer, with extra time',b:'Pick a time or set your own, then regular time, time and a half, double, or your own percent. It shows the new total, and the clock stays in the corner on every page. Tap it to pause or add time.'},
  {s:'#side [data-find],#tabs [data-v=settings]',t:'Find anything',b:()=>phone()?'Press More, then Find anything. It searches your notes, briefs, files, links and cards at once.':'Search your notes, briefs, files, links and cards at once.'}]},
 {id:'classes',t:'Add your classes',d:'Past, current and possible ones, with grades and your GPA.',st:()=>{const c=A().classes().filter(c=>c.on).length;return c?pl(c,'class').replace('classs','classes')+' on your shelf':''},at:go('record'),steps:[
  {s:'#v-record [data-m=radd]',t:'Add a class',b:'Put in the name, professor, semester and class times. It goes on your bookshelf and in your calendar.'},
  {s:'#v-record [data-m=rprog]',t:'Say how you are enrolled',b:'Full-Time Day, Part-Time Day, or Part-Time Evening. Each semester can have its own type, so a switch, or a plan to switch, is easy to add. Credit limits, handbook rules and registration notices follow it.'},
  {s:'#v-record [data-m=rtr]',t:'Have your transcript?',b:'Drop in the PDF, or a picture of only your grades, to fill in your classes and grades. You check it against the real one before anything is added.'},
  {s:'#v-record [data-m=rin]',t:'Already have a spreadsheet?',b:'Copy the rows from Google Sheets or Excel and paste them here. You check them before anything is saved.'},
  {s:'#v-record .rt,#v-record .blank',t:'Type right in the sheet',b:'Change any box and it saves. Pick a grade when it comes in, and set Status to Thinking or Wait-listed for classes you might take.'},
  {s:'#v-record .gtiles',t:'Your GPA',b:'It works itself out from your grades and credits. Press GPA rules to match how your school counts.'},
  {s:'#v-record [data-m=rchg]',t:'Switched a class?',b:'Press this to swap, drop or fix any class you are taking. Your notes and cards from the old one are kept.'}]},
 {id:'dates',t:'Never sign up late',d:'Registration days and school deadlines, with early warnings.',st:()=>(D().app.sd||{}).map?'School dates added':'',at:()=>{A().calView('month',A().today())},steps:[
  {s:'.sdp',t:'Registration and school dates',b:'Paste your school’s academic calendar page. Its dates go on your calendar, and you get a warning four weeks before registration, then again as it gets close.'},
  {s:'.sdp .row',t:'Alerts when the site is closed',b:'Once your dates are in, Put alerts on my phone saves a file your phone’s calendar can use, so it alerts you even with this site closed.'}]},
 {id:'handbook',t:'Add your student handbook',d:'It sets your GPA rules, warns you early, and answers questions.',st:()=>(D().app.hb||{}).v?'Handbook added':'',at:go('handbook'),steps:[
  {s:'#hbF,#hbU',t:'Your school’s own rules',b:()=>(D().app.hb||{}).v?'Ask a question in your own words. You get the handbook’s words back, with the page.':'Paste the page where your school posts its handbook, or upload the file. Then you can ask it questions.'},
  {s:'#rW .stand',at:go('record'),t:'Where you stand',b:'Once the handbook rules are on, this says if you are in good standing, what to retake, and what to do next.'},
  {s:'#v-record .rsec',at:go('record'),t:'Every semester is kept',b:'Semesters shows your GPA after each one. What if shows what a retake or a good semester would do.'}]},
 {id:'dates',t:'Put in your exams and due dates',d:'Each one gets a countdown and a study plan.',st:()=>{const c=ev(['exam','due']);return c?pl(c,'exam or due date').replace(/dates?$/,c===1?'date':'dates'):''},at:cal('month'),steps:[
  {s:'#v-calendar [data-k=add]',t:'Add a date',b:'Exams, papers, readings, office hours, work, birthdays. Pick what it is, and choose Repeats every week for things like a shift.'},
  {s:'.mo',t:'Press any day',b:'What is on that day shows beside the month, or under it on a phone.'},
  {s:'#v-calendar [data-k=mk],#v-calendar .cd,#v-calendar .g2+.g2 .panel:nth-child(1)',t:'Make a plan',b:'Every exam and due date you add is listed under Coming up. Press Make a plan and it spreads the studying over the days you have.'},
  {s:'#v-calendar [data-k=sems]',t:'Semester dates',b:'Tell it when your semesters start and end, so weekly things stop when classes do.'}]},
 {id:'blocks',t:'Block out your day',d:'Give each part of your day a start and an end.',st:()=>n('tb')?pl(n('tb'),'time block'):'',at:cal('blocks'),steps:[
  {s:'#tbG',t:'Press an empty time',b:()=>'That adds a block. Make it 15 minutes, an hour, or any length you type. '+(phone()?'Drag the dots on a block to move it, or the bar at its bottom edge to stretch it.':'Drag a block to move it, or its bottom edge to stretch it.')},
  {s:'[data-k=tb-tpl]',t:'Start from a template',b:'There is one for a day with classes, a free day, finals, a workday and more. It fits around the classes in your calendar.'},
  {s:'[data-k=tb-ex]',t:'See a full example',b:'A whole week, filled in. Look around, then copy it into your own week if you like it.'},
  {s:'#v-calendar .tbg .panel',t:'Tick blocks as you finish',b:'This adds up your day. Study tasks and to-dos with no time yet wait here, and Place puts one in your next free time.'}]},
 {id:'home',t:'Build your home page',d:'Clocks, countdowns, music, your own picture, and templates.',st:()=>(D().app.home||{}).w?'Changed':'',at:go('today'),steps:[
  {s:'#v-today [data-hx=edit]',t:'Edit your home page',b:()=>'Press this to add, move or remove anything on the page. You can also '+(phone()?'hold':'right-click')+' any part of it.'},
  {s:'.hwt,#v-today [data-hx=edit]',t:'Clocks and countdowns',b:'Count down to an exam, a paper or graduation, or count up from any date. Choose what it shows, from months to seconds.'},
  {s:'#hset',at:go('settings'),t:'Every setting in one place',b:'Time zone, clocks, background, day or night, templates, and where the tabs sit.'}]},
 {id:'look',t:'Make it yours',d:'Colors, daily goal and how many new cards you see.',at:go('settings'),steps:[
  {s:'.looks',t:'Pick a color look',b:'It changes the whole site, right away.'},
  {s:'#s_goal',t:'Your daily goal',b:'How many minutes you want to study each day. The number at the top of Today counts toward it.'},
  {s:'#s_newDay',t:'New flash cards a day',b:'Start low. Ten a day is seventy a week, and every one comes back for review.'}]}]],
['Every day',[
 {id:'todo',t:'Reminders and to-dos',d:'Type it the way you would say it.',st:()=>n('td')?pl(n('td'),'to-do'):'',at:cal('todo'),steps:[
  {s:'.tdq',t:'Type and press Add',b:'Try “Torts reading Tuesday 7pm”. It works out the class, the day and the time by itself.'},
  {s:'.tdls,#v-calendar .emp,.tdp',t:'Sorted for you',b:'To-dos are grouped and colored by class. Tick one when it is done, or swipe it to the right on a phone.'}]},
 {id:'notes',t:'Take class notes',d:'They save as you type.',st:()=>n('nt')?pl(n('nt'),'note'):'',at:go('notes'),steps:[
  {s:'[data-m=nnew]',t:'Start a note',b:'Pick the class and write. Headings, bold, highlights and lists are along the top. There is no save button because it saves by itself.'},
  {s:'.etb,[data-m=nnew]',t:'Write like a regular document',b:'Undo and redo are the two arrows at the top left. Select words to format them, link them or make a flash card. On a computer you can also right click. The plus sign adds a table, a chart or a checklist.'},
  {s:'[data-m=nlay],[data-m=nnew]',t:'Start from a layout',b:'Open a note and press Layouts. There is one for reading a case, class notes by topic, breaking down a rule, and turning several cases into one rule.'},
  {s:'[data-m=nup]',t:'Bring in old notes',b:'Upload a Word file and it becomes a note you can edit.'},
  {s:'#nQ',t:'Search them all',b:'It looks inside every note, not only the titles.'}]},
 {id:'briefs',t:'Brief your cases',d:'Your own template, in your own order.',st:()=>n('cb')?pl(n('cb'),'brief'):'',at:go('briefs'),steps:[
  {s:'[data-m=bnew]',t:'Brief a case',b:'It opens with the parts from your template. Below them, brief checks tell you what is still missing, such as a rule that is too broad or a holding that does not match your issue.'},
  {s:'[data-m=tpl]',t:'Change the template',b:'Rename parts, drag them into a new order, add or remove some. Each class can have its own.'},
  {s:'#v-briefs input[type=search]',t:'Your case library',b:'Every brief is kept here. Search by case name or any words, and narrow it by class, professor or type of law.'}]},
 {id:'outl',t:'Build outlines and maps',d:'Outlines, attack outlines, trees, checklists, flowcharts and mind maps.',st:()=>n('ol')?pl(n('ol'),'outline'):'',at:go('outlines'),steps:[
  {s:'#v-outlines [data-o=new]',t:'Start one',b:'Pick a folder and a template, or a blank page. Every class has its own set of folders.'},
  {s:'#v-outlines .olf,#v-outlines .hero',t:'Type a case name',b:'Inside an outline, type the name of a case you briefed and choose it. Its name becomes a link, with the rule and quick facts under it. Type @ to link a rule or a note.'}]},
 {id:'imp',t:'Catch what the professor says',d:'“This will be on the final.” Write it once and it keeps coming back.',st:()=>n('im')?pl(n('im'),'note'):'',at:go('important'),steps:[
  {s:'[data-im=new]',t:'Write it down fast',b:'Exam hints, Zoom days, no class, office hours, an email that is coming, or a note to yourself. It works out what kind it is. The round button with the mark on it opens this from any page.'},
  {s:'.imtb',t:'It does not let you forget',b:'Exam hints become a review list for that exam. Everything else reminds you until you put it in your notes, your outline or your calendar. Once a week you go down what is left.'}]},
 {id:'off',t:'Shut down for the day',d:'Close school, see what you finished, and pick the time it opens again.',st:()=>'',at:go('shutdown'),steps:[
  {s:'#v-shutdown .panel',t:'See what you got done',b:'Everything you finished today is listed. What is left can move to tomorrow in one press.'},
  {s:'[data-of=go]',t:'Close it',b:'Pick when school opens again. Until then nothing on this site reminds you. When it opens, it shows your day and the first thing to do.'}]},
 {id:'plan',t:'Plan your week, month and semester',d:'A set time to look ahead.',st:()=>n('ci')?pl(n('ci'),'plan'):'',at:go('plan'),steps:[
  {s:'#v-plan .pnc',t:'Pick the day and time',b:'Turn on the ones you want. It reminds you, shows what is coming, and puts what has to be done on your list.'}]},
 {id:'ppl',t:'Keep the people who help you',d:'Librarians, professors, classmates.',st:()=>n('ct')?pl(n('ct'),'person').replace('persons','people'):'',at:go('contacts'),steps:[
  {s:'[data-ct=new]',t:'Add a person',b:'Their name, how to reach them, what to remember, and a day to follow up.'}]},
 {id:'syl',t:'Add your syllabus',d:'It fills your calendar, and shows what changed when a new one comes out.',st:()=>n('sy')?pl(n('sy'),'copy').replace('copys','copies'):'',at:go('syllabus'),steps:[
  {s:'#v-syllabus .hero, #v-syllabus h1, #v-syllabus h2',t:'Your syllabi live here',b:'Use the newest one from your school’s course page. Upload the file or type it in. Typed is usually closer to right.'},
  {s:'#v-syllabus [data-y]',t:'You check everything first',b:'It shows every date it found so you can fix them before they go on your calendar. When you add a newer syllabus, it shows only what changed, and you say yes or no to each one.'}]},
 {id:'hist',t:'Go back to an older version',d:'Everything you write is saved as you type, and old versions are kept.',st:()=>'',at:go('history'),steps:[
  {s:'#v-history .hero, #v-history h1, #v-history h2',t:'Everything that changed',b:'What you added, changed, moved or deleted, by day. Open one to read the old version or bring it back.'},
  {s:'#v-history',t:'Nothing is deleted by accident',b:'Before a note, brief or draft is deleted or moved, you are asked to confirm. If you cut a big piece out, a bar offers to put it back.'}]},
 {id:'files',t:'Keep your files and links',d:'A drawer for each class, and one press to Westlaw or Lexis.',st:()=>n('fl')?pl(n('fl'),'file'):'',at:go('cabinet'),steps:[
  {s:'.drawer[data-id="!"]',t:'Deleted the wrong file?',b:'It waits in Recently deleted for 30 days. Open that drawer and press Put back.'},
  {s:'[data-m=fup]',t:'Upload files',b:'Casebook pages, slides, handouts, old exams. Up to 50 MB each, and only you can open them.'},
  {s:'.drawers',t:'One drawer for each class',b:'Open a drawer to see what is in it. Each class has a spot at the top for its outlines.'},
  {s:'.cabseg',t:'Past semesters',b:'When a semester ends, its classes move here by themselves. You can bring one back any time.'},
  {s:'[data-m=ladd]',at:go('links'),t:'Your links',b:'Westlaw, Lexis, free case law and study help are here already. Add your school’s Canvas page too. They open with your own sign-in.'}]}]],
['Study',[
 {id:'cards',t:'Flash cards',d:'They come back right before you would forget them.',st:()=>n('fc')?pl(n('fc'),'card')+' of your own':'',at:go('cards'),steps:[
  {s:'#v-cards [data-c=new]',t:'Make a card',b:'A question or rule name on the front, the answer on the back.'},
  {s:'#v-cards [data-c=paste]',t:'Or paste a whole list',b:'One card for each block of text. This is the fastest way to turn an outline into cards.'},
  {s:'#v-cards [data-c=all]',t:'Study today’s cards',b:'Press the card to flip it, then say how it went. You can swipe too: right for Got it, left for Missed it.'}]},
 {id:'practice',t:'Practice questions and games',d:'Questions you miss turn into flash cards.',at:go('practice'),steps:[
  {s:'#practice .manage',t:'Put questions in',b:'Open this to add one question or paste many.'},
  {s:'#startQuiz',t:'Start a quiz',b:'Pick a class and how many. You get the answer and the reason after each one.'},
  {s:'.games',at:go('games'),t:'Four short games',b:'Typing rules, matching, filling in blanks and beating the clock. They all use your own cards and questions.'}]},
 {id:'progress',t:'See what is sticking',d:'Weak topics, scores and your study streak.',at:go('progress'),steps:[
  {s:'#v-progress .g2 .panel',t:'Weakest topics first',b:'Once you have answered some questions, press Drill beside a topic to work on that one.'},
  {s:'#v-progress [data-p=add]',t:'Log a grade or score',b:'Midterms, finals and quizzes. A course grade also goes into your GPA.'}]}]],
['Exams and writing',[
 {id:'rules',t:'Look up a rule',d:'Civil Procedure, Evidence and Professional Responsibility, word for word.',st:()=>'',at:go('today'),steps:[
  {s:'[data-v=rules],[data-v=settings]',t:'Open Rule books',b:'On a phone it is under More. Switch between the three books at the top, search any words, and press “Add to my list” on the rules you need to know. “Break it down” turns a rule into a note with a row for each part. Find anything searches them too.'}]},
 {id:'exam',t:'Walk through a real exam',d:'Your professor’s format, a real clock and your accommodations.',st:()=>n('sit')?pl(n('sit'),'exam')+' taken':'',at:go('exam'),steps:[
  {s:'#v-exam [data-x=new]',t:'Set up an exam',b:'Paste what your professor said about it. It builds the parts and the timing from that.'},
  {s:'#v-exam [data-x=plan]',t:'Practice planning',b:'Planning is where the points are found. During an exam, scrap paper has a “Set up my plan” button too.'},
  {s:'#v-exam .g2>div:last-child .panel',t:'Your accommodations',b:'Set extra time, breaks, larger text or read aloud once, and every practice exam uses them.'}]},
 {id:'write',t:'Writing hub',d:'What you are writing decides how to write it. Lessons, practice, and each professor’s way.',st:()=>n('wd')?pl(n('wd'),'draft'):'',at:go('write'),steps:[
  {s:'#v-write [data-id=plan]',t:'Plan an answer first',b:'Take the rule apart and sort the facts for and against each part. Then it turns your plan into headings, and you write.'},
  {s:'#v-write [data-wr=method]',t:'The whole method',b:'Seven steps from the reading to the exam. Each one opens the tool for it.'},
  {s:'#v-write .wrg',t:'Start with what you are writing',b:'An exam, a take-home, a paper, a law review piece, a memo or a brief. Each one has its own structure, taught one part at a time.'},
  {s:'#v-write [data-wr=fmt]',t:'Learn IRAC, CRAC and CREAC',b:'The same example in each one, so you can see what changes.'},
  {s:'#v-write [data-wr=pref],#v-write [data-wr=hubs]',t:'Set how your professor wants it',b:'Pick a format, or type the professor’s own. It is used every time you write for that class.'},
  {s:'#v-write [data-wr=new]',t:'Write, one part at a time',b:'It checks the shape of your answer as you go. You can save it as a Word file, PDF or Google Doc.'},
  {s:'#v-write [data-wr=hubs]',t:'Professor hubs',b:()=>'Add a professor, then keep their writing style, rules, sample answers and rubric in one place, and write timed answers against it.'}]}]],
['Keep it safe',[
 {id:'safe',t:'Saving, downloads and your account',d:'Take your work with you at any time.',at:go('files'),steps:[
  {s:'#v-files .panel',t:'Download your work',b:'As a Word file, a PDF or a Google Doc. Pick what you want and press the button.'},
  {s:'#v-account .panel',at:go('account'),t:'Your account',b:'Change your password, see your usage, or delete your information. Your work saves to your account after every change, so you can sign in on another computer and carry on.'}]}]]];
const ALL=C.flatMap(g=>g[1]),T=()=>D().app.tour||{},save=o=>A().put('app','tour',Object.assign({},T(),o)),left=()=>ALL.filter(c=>!(T().seen||{})[c.id]);
const nextUp=()=>{const t=T(),i=ALL.findIndex(c=>c.id===t.at);return ALL.slice(Math.max(0,i)).concat(ALL).find(c=>!(t.seen||{})[c.id])||null};

function view(){const seen=T().seen||{},k=ALL.length-left().length,nx=nextUp(),name=D().app.prefs&&A().classes().length;
  return `<div class="vh hero h-guide"><div class="ht"><h2>How to use Study Desk</h2><p>${k===0?'A walk through the whole site on the real pages. It points at each button and says what it does. About eight minutes, and you can stop anywhere.':nx?`You have seen ${k} of ${ALL.length} parts. Next is ${esc(nx.t.charAt(0).toLowerCase()+nx.t.slice(1))}.`:'You have seen every part. Come back to any of them here.'}</p><div class="gbar" role="img" aria-label="${k} of ${ALL.length} parts seen"><i style="width:${k/ALL.length*100}%"></i></div></div><div class="row" style="margin:0"><button class="pri" data-m="gnext">${k===0?'Start the walkthrough':nx?'Keep going':'Start over'}</button><button data-m="gskip">${name?'Go to my shelf':'Skip for now'}</button></div></div>
  ${C.map(([g,l])=>`<section class="gsec"><h3>${g}</h3><div class="panel">${l.map(c=>{const st=c.st&&c.st();return `<div class="li gl${seen[c.id]?' seen':''}"><span class="gck" aria-hidden="true">${seen[c.id]?'<svg viewBox="0 0 24 24"><path d="m5 12.500 4.500 4.500L19 7.500"/></svg>':''}</span><div class="tx"><b>${esc(c.t)}</b><small>${esc(c.d)}</small>${st?`<small class="gst">${esc(st)}</small>`:''}</div><button class="sm" data-m="gshow" data-id="${c.id}" aria-label="${seen[c.id]?'Show me again':'Show me'}: ${esc(c.t)}">${seen[c.id]?'Again':'Show me'}</button></div>`}).join('')}</div></section>`).join('')}
  <label class="ck1 gopen"><input type="checkbox" data-m="gauto" ${T().off?'':'checked'}> Open this page when I sign in</label>`}
function click(e){const b=e.target.closest('[data-m]');if(!b)return;const m=b.dataset.m;
  if(m==='gnext'){let c=nextUp();if(!c){save({seen:{},at:''});c=ALL[0]}start(c,true)}
  else if(m==='gshow')start(ALL.find(c=>c.id===b.dataset.id),false);
  else if(m==='gskip')A().go('today');
  else if(m==='gauto')save({off:b.checked?0:1})}

/* ---------- the card and the ring ---------- */
let R=null;
function start(c,all){stop();R={c,i:0,all,prev:null,sb:A().sb()};if(R.sb)A().setSb('',1);const o=document.createElement('div');o.id='tour';o.innerHTML='<div class="ring" hidden></div><div class="tcard" role="dialog" aria-modal="false" aria-labelledby="tourT" tabindex="-1"></div>';document.body.append(o);R.o=o;step(0)}
function stop(){if(!R)return;cancelAnimationFrame(R.f);R.o.remove();if(R.sb)A().setSb(R.sb,1);R=null}
const spot=s=>[...document.querySelectorAll(s)].find(e=>{const r=e.getBoundingClientRect();return r.width>4&&r.height>4&&getComputedStyle(e).visibility!=='hidden'});
function step(i){const c=R.c,s=c.steps[i];R.i=i;let a=null;for(let k=i;k>=0&&!a;k--)a=c.steps[k].at;a=a||c.at;if(R.place!==a){R.place=a;a()}
  R.el=null;for(const q of s.s.split(',')){R.el=spot(q);if(R.el)break}
  if(R.el&&!R.el.closest('#side,#tabs')){const r=R.el.getBoundingClientRect(),big=r.height>innerHeight*.35||innerWidth<=640;R.el.scrollIntoView({block:big?'start':'center',behavior:'instant'});if(big)scrollBy(0,-90)}
  const last=i===c.steps.length-1,ci=ALL.indexOf(c),nx=R.all&&last?ALL.slice(ci+1).find(x=>!(T().seen||{})[x.id]):null,k=R.o.querySelector('.tcard');
  k.innerHTML=`<div class="tk"><span>${esc(c.t)}, ${i+1} of ${c.steps.length}</span><button data-g="x" aria-label="Close the walkthrough">×</button></div><h3 id="tourT">${esc(s.t)}</h3><p>${esc(typeof s.b==='function'?s.b():s.b)}</p>${R.el?'':'<p class="sub">This shows up once you have added something here.</p>'}<div class="row">${i?'<button data-g="b">Back</button>':''}<button class="pri" data-g="n">${!last?'Next':nx?'Next: '+esc(nx.t):'Done'}</button>${last?'<button data-g="t">Try it now</button>':''}</div>`;
  R.nx=nx;k.focus({preventScroll:true});place()}
/* follows the thing it points at, so scrolling and redraws do not leave the ring behind */
function place(){if(!R)return;const r0=R.o.querySelector('.ring'),k=R.o.querySelector('.tcard'),s=R.c.steps[R.i];if(!R.el||!R.el.isConnected){R.el=null;for(const q of s.s.split(',')){R.el=spot(q);if(R.el)break}}
  const dlg=document.querySelector('dialog[open]')||document.querySelector('.ws.on,.full:not([hidden])')&&spot('.ws.on,.full');R.o.style.display=dlg&&dlg.id!=='tour'?'none':'';
  if(R.el){const b=R.el.getBoundingClientRect(),p=6,y1=Math.max(4,b.top-p),y2=Math.min(innerHeight-4,b.bottom+p),x1=Math.max(4,b.left-p),x2=Math.min(innerWidth-4,b.right+p);r0.hidden=y2-y1<8;Object.assign(r0.style,{left:x1+'px',top:y1+'px',width:x2-x1+'px',height:y2-y1+'px'});
    const w=k.offsetWidth,h=k.offsetHeight,g=14;let x,y;
    if(innerWidth<=640){x=10;y=innerHeight-y2>=h+g+8?y2+g:y1>=h+g+8?y1-h-g:y1>innerHeight/2?10:innerHeight-h-86}
    else if(innerHeight-y2>=h+g+8){x=Math.min(Math.max(12,x1),innerWidth-w-12);y=y2+g}else if(y1>=h+g+8){x=Math.min(Math.max(12,x1),innerWidth-w-12);y=y1-h-g}else if(innerWidth-x2>=w+g+12){x=x2+g;y=Math.max(12,Math.min(y1,innerHeight-h-12))}else if(x1>=w+g+12){x=x1-w-g;y=Math.max(12,Math.min(y1,innerHeight-h-12))}else{x=innerWidth-w-24;y=innerHeight-h-24}
    y=Math.max(8,Math.min(y,innerHeight-h-8));k.style.left=x+'px';k.style.top=y+'px'}
  else{r0.hidden=true;k.style.left=Math.max(10,(innerWidth-k.offsetWidth)/2)+'px';k.style.top=Math.max(20,(innerHeight-k.offsetHeight)/2)+'px'}
  R.f=requestAnimationFrame(place)}
function done(c){const s=Object.assign({},T().seen,{[c.id]:1}),o={seen:s,at:c.id};if(ALL.every(x=>s[x.id])&&!T().fin){o.off=1;o.fin=1}save(o)}
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('#tour [data-g]');if(!b||!R)return;const g=b.dataset.g,c=R.c;
  if(g==='x'){save({at:c.id});stop();A().go('guide')}else if(g==='b')step(R.i-1);
  else if(g==='t'){done(c);stop();toast('Go ahead. The walkthrough is in the menu when you want it.')}
  else if(R.i<c.steps.length-1)step(R.i+1);
  else{done(c);const nx=R.nx,all=R.all;if(nx)start(nx,all);else{const fin=all&&!left().length;stop();A().go('guide');if(fin)toast('That is everything. This page will not open by itself any more.')}}});
document.addEventListener('keydown',e=>{if(!R||document.querySelector('dialog[open]'))return;if(e.key==='Escape'){save({at:R.c.id});stop();A().go('guide')}});

/* opens once for each sign-in, after the saved work has arrived, and never over something the student has started doing */
function auto(){let on=0;try{if(sessionStorage.getItem('desk_tour'))return;sessionStorage.setItem('desk_tour','1')}catch(e){return}
  const hit=()=>{on=1};addEventListener('pointerdown',hit,{once:true});addEventListener('keydown',hit,{once:true});let i=0;const t=setInterval(()=>{if(on||++i>80){clearInterval(t);return}if(!A()||!A().loaded())return;clearInterval(t);if(!T().off&&A().view()==='today')A().go('guide')},150)}
return{view:{k:'guide',l:'How to use this',ic:'<circle cx="12" cy="12" r="8.500"/><path d="M9.500 9.700a2.600 2.600 0 1 1 3.700 2.400c-.8.400-1.200.9-1.200 1.900M12 17h.1"/>',draw:view,open(){},click},auto,t:{ALL,start,stop,get R(){return R}}}};
