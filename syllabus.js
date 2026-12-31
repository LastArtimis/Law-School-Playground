/* Syllabus: reads a class syllabus (Word, PDF, or typed text) on this device, lets the student check every date, then fills the calendar, the to-dos and a note.
   SylRead is the reader alone: lines in, dated items out. Nothing it finds is saved until the student says so. */
window.SylRead=(function(){
'use strict';
const p2=n=>String(n).padStart(2,'0'),MON='jan feb mar apr may jun jul aug sep oct nov dec'.split(' '),WD='sunday monday tuesday wednesday thursday friday saturday'.split(' ');
const MN='(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
const WN='(?:sun|mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?)(?:day)?\\.?';
/* one date, with an optional weekday before it and an optional second date after it */
const ONE='(?:('+MN+')\\s*(\\d{1,2})(?:st|nd|rd|th)?|(\\d{1,2})/(\\d{1,2}))(?:,?\\s*(20\\d\\d)|/(\\d{4}|\\d\\d))?';
const DATE=new RegExp('(^|[^\\w/.$§-])(?:\\(?\\s*('+WN+'),?\\s+)?'+ONE+'(?![\\w/%]|\\.\\d)(?:\\s*(?:-|–|—|to|through|thru|&)\\s*(?:'+WN+',?\\s+)?(?:('+MN+')\\s*)?(?:(\\d{1,2})/)?(\\d{1,2})(?!\\s*:\\d|\\d|\\s*[ap]\\.?m|/|\\s*(?:pages|pp)))?','i');
const iso=(y,m,d)=>{const x=new Date(y,m,d,12);return x.getMonth()===m&&x.getDate()===d?y+'-'+p2(m+1)+'-'+p2(d):''},plus=(d,n)=>{const p=d.split('-').map(Number);const x=new Date(p[0],p[1]-1,p[2]+n,12);return x.getFullYear()+'-'+p2(x.getMonth()+1)+'-'+p2(x.getDate())},dow=d=>new Date(d+'T12:00').getDay();
const tidy=s=>String(s||'').replace(/[\u00a0\t]+/g,' ').replace(/\s+/g,' ').replace(/\s+([,.;:)])/g,'$1').trim(),mon=s=>MON.indexOf(s.slice(0,3).toLowerCase());
const trim=s=>tidy(s).replace(/^[\s\-–—:;,.|)•*]+|[\s\-–—:;,|(•*]+$/g,'').trim();
/* the year comes from the semester, never from today */
function year(m,o){const a=+o.start.slice(0,4),b=+o.end.slice(0,4);if(a===b)return a;return m+1>=+o.start.slice(5,7)?a:b}
function dateIn(s,o){const m=s.match(DATE);if(!m)return null;let mo=m[3]?mon(m[3]):+m[5]-1,d=+(m[4]||m[6]);if(mo<0||mo>11||!d||d>31)return null;const Y=m[7]?+m[7]:m[8]?+(m[8].length===2?'20'+m[8]:m[8]):year(mo,o),x=iso(Y,mo,d);if(!x)return null;let e='';
  if(m[11]){const em=m[9]?mon(m[9]):m[10]?+m[10]-1:mo;e=iso(m[7]||m[8]?Y:year(em,o),em,+m[11]);if(e<=x)e=''}
  const i=m.index+m[1].length,w=m[2]?WD.findIndex(y=>y.startsWith(m[2].slice(0,3).toLowerCase())):-1;
  return{d:x,e,i,len:m[0].length-m[1].length,bad:w>=0&&w!==dow(x)?w:-1,num:!m[3]}}
const near=(x,o)=>x>=plus(o.start,-30)&&x<=plus(o.end,30);
function times(s){const g=(h,m,p,q)=>{h=+h;if(h>12||!h)return'';p=p||q;return p2(h%12+(/p/i.test(p)?12:0))+':'+(m||'00')};let m=s.match(/(\d{1,2})(?::(\d\d))?\s*(?:([ap])\.?\s?m\.?)?\s*(?:-|–|—|to|until)\s*(\d{1,2})(?::(\d\d))?\s*([ap])\.?\s?m\b\.?/i);
  if(m)return{a:g(m[1],m[2],m[3],m[6]),b:g(m[4],m[5],m[6]),x:m[0]};m=s.match(/(?:\b(?:by|at|before)\s+)?(\d{1,2})(?::(\d\d))?\s*([ap])\.?\s?m\b\.?/i);if(m)return{a:g(m[1],m[2],m[3]),b:'',x:m[0]};
  m=s.match(/(?:\b(?:by|at|before)\s+)?\b(noon|midnight)\b/i);return m?{a:/noon/i.test(m[1])?'12:00':'23:59',b:'',x:m[0]}:{a:'',b:'',x:''}}
const R={
  due:/\b(due|submit|turn in|hand in|deadline|upload|post (?:your|a|to))\b/i,
  exam:/\b(mid-?terms?|finals?|exam(?:ination)?s?|quiz(?:zes)?|(?:in-class|unit|chapter)\s+test|test\s+\d|mpre)\b/i,
  notexam:/\b(review|prep(?:aration)?|practice|workshop|outline|feedback|return|revis\w+|self-assess\w*|discuss\w*|paper|draft|accommodat\w*|project|grades?|q ?& ?a)\b/i,
  off:/\bno\s+class(?:es)?\b|\bclass(?:es)?\s+(?:is |are |will be )?cancell?ed\b|\bdoes not meet\b|\bwill not meet\b|\b(?:spring|fall|winter|thanksgiving|holiday)\s+(?:break|recess|holiday)\b|\bschool closed\b|\buniversity closed\b/i,
  make:/\bmake-?\s?up\b(?!\s+(?:exam|work|test|quiz|polic|assign))/i,
  zoom:/\b(?:zoom|remote(?:ly)?|virtual(?:ly)?|online|webex|teams)\b/i,
  head:/^(?:unit|part|module|chapter|section|topic)\s+[\divxlc]+\b/i,
  lead:/^(?:week|class|session|meeting|day|lecture)\s*#?\s*\d+\b\s*(?:[-–—:.|(]\s*)?/i,
  over:/^(?:attendance|grading|academic (?:integrity|support)|honor code|disabilit|accommodat|title ix|course polic|class polic|office hours|laptop|recording)/i};
const isExam=s=>{const m=s.replace(/\bfinal (?:draft|paper|project|outline|course outline|grade|class|version|week|day|review)/ig,' ');return R.exam.test(m)&&!R.notexam.test(m)};
const sent=t=>/^(?:•\s*)?(?:submit|turn in|hand in|upload|post|complete and submit|email)\b/i.test(t);
/* takes the date and the words around it out of a line, and leaves the name of the thing */
function name(s,x){let a=s.slice(0,x.i),b=s.slice(x.i+x.len);const t=times(a+' '+b);if(t.x){a=a.replace(t.x,' ');b=b.replace(t.x,' ')}
  const cl=v=>trim(v.replace(/\b(?:is\s+|are\s+)?due\b\s*(?:date|on|by)?\s*:?/ig,' ').replace(/\b(?:on|by|at|before|from)\s*$/i,' '));a=trim(cl(a).replace(R.lead,''));b=trim(cl(b).replace(/^(?:at|by|from|in)\s*$/i,''));
  a=a.replace(/^\d{1,2}\.\s+/,'');return trim(!a?b:!b?a:/^\(|^in class$/i.test(b)?a+' '+b:a+(/[:.]$/.test(a)?' ':', ')+b)}
const words=s=>[...new Set((String(s||'').toLowerCase().match(/[a-z0-9]+/g)||[]).filter(w=>!/^(the|a|an|of|and|to|for|in|on|by|due|submit|class|read|your|with|is|at|session|cont|continued|d|s|v)$/.test(w)))];
function like(a,b){const x=words(a),y=words(b);if(!x.length||!y.length)return x.length===y.length?1:0;const n=x.filter(w=>y.includes(w)).length;return n/Math.min(x.length,y.length)*.6+n/Math.max(x.length,y.length)*.4}

/* the same work under a short name: “LAP #2” and “Legal analysis problem #2”, or one case name in both */
function share(a,b){const c=s=>words(s).filter(w=>w.length>3&&!/^(case|brief|briefs|outline|quiz|problem|mandatory|optional|final|revised)$/.test(w)),x=c(a);if(c(b).some(w=>x.includes(w)))return true;const nums=s=>(s.match(/#\s*(\d+)/)||[])[1],ini=(s,t)=>(s.match(/\b[A-Z]{2,5}\b/g)||[]).some(k=>(t.match(/[A-Za-z]+/g)||[]).map(w=>w[0]).join('').toUpperCase().includes(k));return nums(a)===nums(b)&&(ini(a,b)||ini(b,a))}

/* L: [{t}] or [{row:[[line,line],[line]]}]   o: {start,end,days:[weekday numbers this class meets]} */
function read(L,o){
  const it=[],un=[];let cx=null,wk=null,unit='';const days=(o.days||[]).slice().sort((a,b)=>((a+6)%7)-((b+6)%7));
  const add=(k,d,t,x)=>{const q=Object.assign({k,d,t:trim(t),n:'',s:'',e:'',e2:'',raw:''},x);it.push(q);return q};
  const day=(d,t,raw,x)=>{cx=add('topic',d,t,Object.assign({raw},x));cx.l=[];if(unit)cx.un=unit;return cx};
  const kind=(s)=>R.off.test(s)?'off':isExam(s)&&!R.due.test(s)?'exam':R.make.test(s)?'make':R.due.test(s)?'due':'';
  const bad=x=>x.bad>=0?{w:'It says '+WD[x.bad][0].toUpperCase()+WD[x.bad].slice(1)+', but that date is a '+WD[dow(x.d)][0].toUpperCase()+WD[dow(x.d)].slice(1)+'.'}:{};
  const offT=s=>{const t=trim(s.replace(R.lead,'').replace(new RegExp('\\bweek of\\s+'+MN+'\\s*\\d+','i'),' ').replace(/\bno\s+class(?:es)?\b\s*(?:during\s+)?(?:week of)?|\bclass(?:es)?\s+(?:is |are |will be )?cancell?ed\b/ig,' '));return t&&t.length<70?'No class: '+t:'No class'};
  const detail=t=>{if(!cx||/^(?:readings?|assignments?|homework|due)\s*:?$|^due:?\s*tba$/i.test(t))return;if(t.length>420||cx.l.length>16){if(R.over.test(t))cx=null;return}
    if(sent(t)||/^(?:assignment|homework)?.{0,60}\bdue\b/i.test(t)&&t.length<140&&!/due process/i.test(t)){const q=times(t);add('due',cx.d,trim((q.x?t.replace(q.x,' '):t).replace(/^•\s*/,'').replace(/^due\b\s*:?/i,'').replace(/\bdue\b\s*$/i,'')),{s:q.a,raw:t,w:cx.w});return}
    cx.l.push(t.replace(/^[•●▪o]\s+/,''))};
  function line(t){
    if(R.over.test(t)&&t.length<60){cx=null;return}
    if(/^week\s*(?:#?\s*\d+|of)\b/i.test(t)&&t.length<60){const x=dateIn(t,o);if(x&&near(x.d,o))wk={d:x.d,e:x.e||plus(x.d,6)};if(x)cx=null;if(!x||/^week of/i.test(t)||x.e)return}
    if((R.head.test(t)&&t.length<90||/^[^a-z\d]{12,90}$/.test(t)&&/\s\S+\s/.test(t)&&!isExam(t))&&!dateIn(t,o)){unit=t;return}
    const x=dateIn(t,o);if(!x)return detail(t);if(!near(x.d,o)){if(t.length<160)un.push({d:x.d,t:name(t,x)||t,raw:t});return}
    const pre=trim(t.slice(0,x.i).replace(R.lead,'')),post=t.slice(x.i+x.len),front=!pre||/^(?:on|date)$/i.test(pre),kd=kind(pre+' '+post),nm=name(t,x),b=bad(x),q=times(pre+' '+post);
    if(x.num&&/\b(?:pages?|pp?|vol|nos?|§+|up to|rules?|approximately)\.?$/i.test(pre))return detail(t);
    if(front||t.length<170&&(kd&&pre.length<110||/^(?:class|session|meeting|lecture)\s*#?\d/i.test(t))){
      if(kd==='off'){add('off',x.d,offT(nm),Object.assign({e:x.e,raw:t},b));cx=null;return}
      if(kd==='exam'){add('exam',x.d,nm,Object.assign({s:q.a,e2:q.b,raw:t},b));cx=front?it[it.length-1]:cx;if(cx)cx.l=cx.l||[];return}
      if(kd==='due'){add('due',x.d,nm,Object.assign({s:q.a,raw:t},b));if(front){day(x.d,'',t,b);it.pop()}return}
      if(kd==='make'){cx=add('make',x.d,/make/i.test(nm)?nm:'Makeup class: '+nm,Object.assign({s:q.a,e2:q.b,raw:t},b));cx.l=[];return}
      day(x.d,nm,t,Object.assign(R.zoom.test(t)?{z:1}:{},b));return}
    if(R.off.test(t)||isExam(t)||R.make.test(t)||R.due.test(t))un.push({d:x.d,t:nm.length>140?t.slice(0,140):nm,raw:t,k:R.off.test(t)?'off':isExam(t)?'exam':R.make.test(t)?'make':'due',s:q.a});else if(t.length<420&&cx)detail(t)}
  /* a table row that covers a whole week, often split into Session 1 and Session 2 */
  function week(w,cells){const wd=days.map(n=>{const m=dow(w.d);return plus(w.d,(n-m+7)%7)}),by={};let mode;const sess=n=>{const d=wd[n-1]||wd[wd.length-1]||w.d;return by[n]||(by[n]={d,t:[],r:[],due:[],u:wd[n-1]?'':1})};
    cells.forEach(c=>{mode={k:'s',n:0};c.forEach(t=>{let m;if(!t)return;
      if((m=t.match(/^(?:due\s+(?:for|before|by)\s+)?(?:session|class)\s*#?\s*(\d)\b\s*[:.–-]?\s*(.*)$/i))){mode={k:/^due/i.test(t)?'r':'s',n:+m[1]};sess(mode.n);if(!m[2])return;t=trim(m[2]);if(!t)return}
      else if(/^due\b/i.test(t)&&t.length<70){const x=dateIn(t,o);if(x){mode={k:'d',d:x.d,b:bad(x),q:times(t)};return}mode={k:'b',h:t};return}
      else if(/^during the week\b/i.test(t)){mode={k:'b',h:t};return}
      if(R.off.test(t)){const g=mode.k==='s'&&mode.n?[sess(mode.n).d]:wd.length?wd:[w.d];g.forEach(d=>add('off',d,/finals?|exam/i.test(t)?'No class':offT(t),{raw:t}));if(mode.k==='s'&&!mode.n)mode={k:'x'};return}
      if(R.head.test(t)&&t.length<90){unit=t;return}
      const q=times(t),T=trim((q.x?t.replace(q.x,' '):t).replace(/^[•●▪]\s*/,''));if(!T||/^no assignments?\b/i.test(T))return;
      if(mode.k==='d'){if(sent(T)||/\bexam\b/i.test(T)&&isExam(T))add('due',mode.d,T,Object.assign({s:q.a||mode.q.a,raw:t},mode.b));else add('due',mode.d,T,Object.assign({s:q.a||mode.q.a,raw:t,soft:1},mode.b));return}
      if(mode.k==='b'){(mode.i=mode.i||add('read',/before conference/i.test(mode.h)?w.d:w.e,trim(mode.h.toLowerCase().replace(/^./,z=>z.toUpperCase())),{raw:mode.h,l:[],w:'The syllabus gives the week, not the day.'})).l.push(T);return}
      if(mode.k==='x')return;const s=sess(mode.n||1);if(!mode.n&&mode.k==='s'){if(!Object.keys(by).length||by[1]===s)s.any=1}
      if(mode.k==='s'){if(isExam(T)&&/exam|mid-?term|quiz/i.test(T)&&T.length<70)add('exam',s.d,T,{s:q.a,e2:q.b,raw:t,w:s.u?'The syllabus gives the week, not the day.':''});else s.t.push(T)}
      else if(sent(T))add('due',s.d,T,{s:q.a,raw:t,w:s.u?'The syllabus gives the week, not the day.':''});else s.r.push(T)})});
    Object.keys(by).forEach(n=>{const s=by[n];if(!s.t.length&&!s.r.length)return;add('topic',s.d,s.t.slice(0,3).join('; ')||'Class '+n+' of the week',{raw:s.t.concat(s.r).slice(0,3).join(' / '),l:s.r.length?s.r.slice():s.t.slice(3),w:s.u?'The syllabus gives the week, not the day.':'',tl:s.t,z:s.t.some(x=>R.zoom.test(x))?1:0})})}
  let cols=null;
  L.forEach(b=>{if(!b.row){String(b.t||'').split('\n').forEach(t=>{t=tidy(t);if(t)line(t)});return}
    const c=b.row.map(l=>l.map(tidy).filter(Boolean)),all=c.map(l=>l.join(' '));if(!all.join(''))return;
    if(!c.some(l=>l.some(t=>dateIn(t,o)))&&all.join(' ').length<140&&/date|week|topic|reading|assign/i.test(all.join(' '))){cols=all;return}
    const i=all.findIndex(t=>t.length<90&&dateIn(t,o));if(i<0){const j=c.length>1?c.slice(1):c;if(cx&&!/^week/i.test(all[0]))j.forEach(l=>l.forEach(detail));else if(/^week/i.test(all[0])&&wk){wk={d:plus(wk.d,7),e:plus(wk.d,13)};week(wk,c.slice(1))}else c.forEach(l=>l.forEach(t=>line(t)));return}
    const x=dateIn(all[i],o),rest=c.filter((l,j)=>j!==i);if(!near(x.d,o))return line(all.join(' '));
    if(/^due\b|\bdue\b/i.test(all[i])){const l=rest.map(v=>v.join(' ')).filter(Boolean),f=(rest.find(v=>v.length)||[''])[0],q=times(all[i]);add('due',x.d,f.replace(/^\d+\.\s*/,'')+(/mandatory|optional/i.test(all[i])?' ('+all[i].match(/mandatory|optional/i)[0].toLowerCase()+')':''),Object.assign({s:q.a,raw:l.join(' ').slice(0,200)+' '+all[i]},bad(x)));return}
    if(x.e||/week/i.test(all[i])){wk={d:x.d,e:x.e||plus(x.d,6)};cx=null;week(wk,rest);return}
    /* one row for one day: the first full cell is the topic, the rest is reading or work */
    const nm=trim(name(all[i],x)),k=kind(all.join(' ')),T=(rest[0]||[])[0]||'';let h=trim((nm&&!/^(class|week)?\s*\d*$/i.test(nm)?nm+' ':'')+(rest[0]||[]).slice(0,2).join('; '));
    if(R.off.test(all.join(' '))){add('off',x.d,offT(trim(name(all.join(' '),dateIn(all.join(' '),o)))),{raw:all.join(' | ').slice(0,300)});cx=null;return}
    if(isExam(nm+' '+T)){const q=times(all.join(' '));cx=add('exam',x.d,h,Object.assign({s:q.a,e2:q.b,raw:all.join(' | ').slice(0,300)},bad(x)));cx.l=[]}else day(x.d,h,all.join(' | ').slice(0,300),Object.assign(R.zoom.test(all.join(' '))?{z:1}:{},bad(x)));
    (rest[0]||[]).slice(2).forEach(detail);rest.slice(1).forEach(l=>l.forEach(detail))});
  /* finish: a day with reading becomes reading, a day without stays a topic */
  it.forEach(q=>{if(q.l){const l=q.l.filter(Boolean);if(q.k==='topic'&&l.length)q.k='read';q.n=l.join('\n')}delete q.l;delete q.tl;if(!q.w)delete q.w;if(q.un)q.u0=q.un;delete q.un;if(!q.t)q.t={off:'No class',exam:'Exam',due:'Due',read:'Reading',topic:'Class',make:'Makeup class'}[q.k]});
  /* the same assignment is often listed twice: once in a table of due dates, once in its week */
  const out=[];it.filter(q=>!(q.k==='topic'&&q.t==='Class'&&!q.n)).forEach(q=>{const j=out.findIndex(z=>z.d===q.d&&(z.k===q.k&&(like(z.t,q.t)>=.5||q.k==='off'||q.k==='exam'||q.k==='due'&&z.s&&z.s===q.s&&share(z.t,q.t))||z.k==='exam'&&q.k==='topic'&&like(z.t,q.t)>.6));if(j<0)return out.push(q);const z=out[j];if(!z.s&&q.s)z.s=q.s;if(q.k==='due'&&like(z.t,q.t)<.5)z.n=(z.n?z.n+'\n':'')+q.t;if(q.n&&!z.n.includes(q.n))z.n=trim(z.n?z.n+'\n'+q.n:q.n);if(q.k!=='topic'&&q.t.length>z.t.length&&q.t.length<110&&z.t.length<14)z.t=q.t});
  /* loose lines under one due date are steps, so they join what is really handed in */
  const f=[];out.forEach(q=>{if(q.soft){const m=out.find(z=>z!==q&&z.d===q.d&&z.k==='due'&&!z.soft);if(m){m.n=(m.n?m.n+'\n':'')+q.t;return}const g=f.find(z=>z.soft&&z.d===q.d);if(g){g.n=(g.n?g.n+'\n':'')+q.t;return}}f.push(q)});f.forEach(q=>{delete q.soft});
  f.sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:0);
  const seen=new Set(),U=un.filter(u=>{const k=u.d+u.t;if(seen.has(k)||f.some(q=>q.d===u.d&&like(q.t,u.t)>.6))return false;seen.add(k);return true});
  return{it:f,un:U.slice(0,20)}}

/* what is different between two readings. A: what the app has now, B: the newer syllabus */
function diff(A,B){const a=A.map((x,i)=>({x,i})),b=B.map((x,i)=>({x,i})),pairs=[],same=(p,q)=>p.k===q.k||(['read','topic'].includes(p.k)&&['read','topic'].includes(q.k));
  const take=(f)=>{const c=[];a.forEach(p=>{if(!p.m)b.forEach(q=>{if(!q.m){const s=f(p.x,q.x);if(s)c.push([s,p,q])}})});c.sort((u,v)=>v[0]-u[0]);c.forEach(([,p,q])=>{if(!p.m&&!q.m){p.m=q.m=1;pairs.push([p.x,q.x])}})};
  take((p,q)=>same(p,q)&&p.d===q.d&&like(p.t,q.t)>=.55?1+like(p.t,q.t):0);
  take((p,q)=>same(p,q)&&p.d!==q.d&&like(p.t,q.t)>=.7?like(p.t,q.t)+1/(2+Math.abs(new Date(p.d)-new Date(q.d))/864e5):0);
  take((p,q)=>p.k==='exam'&&q.k==='exam'&&/final/i.test(p.t)===/final/i.test(q.t)?1:0);
  take((p,q)=>same(p,q)&&p.d===q.d&&p.k!=='due'?1:0);
  const nz=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim(),ls=s=>String(s||'').split('\n').map(tidy).filter(Boolean),o=[];
  pairs.forEach(([p,q])=>{const c=[];if(p.d!==q.d||(p.e||'')!==(q.e||''))c.push('d');if((p.s||'')!==(q.s||'')||(p.e2||'')!==(q.e2||''))c.push('s');if(nz(p.t)!==nz(q.t))c.push('t');if(!!p.z!==!!q.z)c.push('z');
    const P=ls(p.n),Q=ls(q.n),np=P.map(nz),nq=Q.map(nz),plus=Q.filter(x=>!np.includes(nz(x))),minus=P.filter(x=>!nq.includes(nz(x)));if(plus.length||minus.length)c.push('n');if(c.length)o.push({w:c.includes('d')?'moved':'changed',c,a:p,b:q,plus,minus})});
  b.filter(q=>!q.m).forEach(q=>o.push({w:'new',c:[],b:q.x}));a.filter(p=>!p.m).forEach(p=>o.push({w:'gone',c:[],a:p.x}));
  const d=x=>(x.b||x.a).d;return o.sort((x,y)=>d(x)<d(y)?-1:d(x)>d(y)?1:0)}
return{read,diff,like,dateIn,times,plus,dow}})();

/* The page. Saved kind sy: one record for each copy of a syllabus. {cls, sem, days, v, at, name, src file|text, fl (file cabinet id), txt, it, log, no, cur}. An item keeps ev, the calendar entry it made. */
window.Syllabus=function(sb,user,hbk,lib){
'use strict';
const A=()=>window.APP,D=()=>A().D,$=i=>document.getElementById(i),R=window.SylRead,pl=(n,w)=>n+' '+w+(n===1?'':'s'),J=o=>JSON.parse(JSON.stringify(o));
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const KD={exam:['Exam or quiz','Exams','#c22f22'],due:['Due','Due','#b04a12'],read:['Reading','Reading','#2f6fd0'],topic:['Class topic','Class topics','#7a4fc4'],off:['No class','No class','#5c677d'],make:['Makeup class','Makeup classes','#0b7f78']};
const DW=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'],day=(d,o)=>A().nice(d,o||{weekday:'short',month:'short',day:'numeric'});
const all=()=>Object.values(D().sy||{}),of=c=>all().filter(x=>x.cls===c).sort((a,b)=>b.v-a.v),cur=c=>of(c)[0]||null,nm=c=>A().nm(c);
let S={v:'home',cls:'',tab:'file',f:'all'},T=null,F=null,busy='',err='';/* T is the reading being checked, F the file itself until it is saved */
const draw=()=>{if(A().view()==='syllabus'){const y=scrollY;A().draw();scrollTo(0,y)}},go=o=>{Object.assign(S,o);err='';A().draw();scrollTo(0,0)};
const say=(m,a,f)=>{const t=window.toast;if(t)t(m,a,f)};
/* the semester gives the year, and the class times give the days */
function span(c){const o=A().classes().find(x=>x.n===c)||{},t=A().term(o.sem)||A().nowTerm(),s=A().sems().find(x=>{const q=A().term(x.name);return q&&q.k===t.k});if(s)return{sem:t.name,start:s.start,end:s.end};const m=[['12-20','01-15'],['01-08','05-20'],['05-18','08-15'],['08-15','12-20']][t.t]||['01-08','05-20'];return{sem:t.name,start:(t.t===0?t.y-1:t.y)+'-'+m[0],end:t.y+'-'+m[1]}}
const meets=c=>Object.values(D().ev).filter(e=>e.type==='class'&&e.cls===c&&(e.days||[]).length&&!e.sy),wdays=c=>[...new Set(meets(c).flatMap(e=>e.days))];
const live=()=>A().classes().filter(c=>c.on&&!A().past(c));

/* ---------- getting the words out of a file, on this device ---------- */
/* a schedule in a PDF is often a table: columns are found from where the words start, and a new row starts at each date in the first one */
const at0=(t,o)=>{const x=R.dateIn(t,o);return x&&x.i<1?x:null};
async function pdf(f,say){let weeks=false;const pages=await hbk.t.readPdf(await f.arrayBuffer(),say,1),L=[],o=span(S.cls);if(!pages.some(p=>p.l.length>2))throw'scan';
  weeks=pages.reduce((n,p)=>n+p.l.filter(l=>/^week\s*\d/i.test(l.t)).length,0)>3;
  pages.forEach(p=>{const seg=p.raw.map(r=>{const g=[];r.p.slice().sort((a,b)=>a[1]-b[1]).forEach(i=>{const l=g[g.length-1],w=i[4]||i[0].length*i[3]*.45;if(l&&i[1]-l.e<Math.max(9,i[3]*.9)){l.t+=(i[1]-l.e>1?' ':'')+i[0];l.e=i[1]+w}else if(i[0].trim())g.push({x:i[1],e:i[1]+w,t:i[0]})});return g}).filter(g=>g.length);
    const bins={};seg.forEach(g=>g.forEach((s,i)=>{if(i||g.length>1){const b=Math.round(s.x/14);bins[b]=(bins[b]||0)+1}}));const first=Math.min(...seg.map(g=>g[0].x)),starts=seg.filter(g=>g[0].x<first+30&&g[0].t.length<34&&(/^week\s*\d/i.test(g[0].t.trim())||at0(g[0].t.trim(),o)));
    const col=Object.keys(bins).map(Number).filter(b=>bins[b]>=Math.max(3,seg.length*.14)&&b*14>first+40).sort((a,b)=>a-b).filter((b,i,l)=>!i||b-l[i-1]>4).map(b=>b*14-10);
    if(starts.length<2||!col.length){seg.forEach(g=>{const t=g.map(s=>s.t).join(' ').trim(),q=L[L.length-1];/* long lines that run on are one paragraph */if(q&&q.t&&q.w>78&&!/[.:;?!]$/.test(q.t)&&!at0(t,o)&&!/^([•●▪]|\d{1,2}\.\s)/.test(t)){q.t+=' '+t;q.w=t.length}else L.push({t,w:t.length})});return}
    let row=null,pend=false;seg.forEach(g=>{const c0=g[0].x<col[0]?g[0].t.trim():'',wk=/^week\s*\d/i.test(c0),dt=at0(c0,o);if(wk||dt&&!pend&&!weeks&&c0.length<34){row={row:Array.from({length:col.length+1},()=>[])};L.push(row);pend=wk&&!dt||/[-–—]$/.test(c0)}else if(dt)pend=/[-–—]$/.test(c0);
      if(!row){L.push({t:g.map(s=>s.t).join(' ')});return}g.forEach(s=>{let i=0;while(i<col.length&&s.x>=col[i])i++;const t=s.t.trim(),l=row.row[i];/* a line that carries on the one above is joined to it */if(l.length&&!/^[•●▪]|^o\s/.test(t)&&(/^[a-z(,]/.test(t)||/^[•●▪]/.test(l[l.length-1])&&!/^(due|session|unit|no class|week|during|review)\b/i.test(t)))l[l.length-1]+=' '+t;else l.push(t)})})});
  return L}
async function lines(f,say){if(/\.pdf$/i.test(f.name)||/pdf$/.test(f.type))return pdf(f,say);if(/\.doc$/i.test(f.name))throw'old';
  if(!/\.(docx|txt|md)$/i.test(f.name))throw'kind';const w=x=>{const d=document.createElement('div');d.innerHTML=x.replace(/<br\s*\/?>/g,'\n');return d.textContent};
  return(await lib.readDoc(f,1)).flatMap(b=>b.k==='tb'?b.R.map(r=>({row:r.map(c=>c.l.flatMap(x=>w(x.x).split('\n')))})):[{t:w(b.x)}])}
const text=L=>L.map(b=>b.row?b.row.map(c=>c.filter(Boolean).join('\n')).filter(Boolean).join('\n'):b.t).filter(x=>x.trim()).join('\n').slice(0,60000);
async function take(f){if(busy)return;if(f.size>5e7){err='That file is over 50 MB. Save a smaller PDF, or paste the text.';return draw()}keepIn();busy='Reading '+f.name;err='';draw();
  try{const L=await lines(f,m=>{busy=m;draw()});F=f;start(L,{src:'file',name:f.name})}catch(e){console.error(e);err=e==='scan'?'This PDF is a picture of the pages, so its words cannot be read. Open the syllabus on Canvas, copy the text, and paste it here.':e==='old'?'That is an older Word file (.doc). Open it, save it as .docx or PDF, and try again. Or paste the text.':e==='kind'?'Word (.docx), PDF and text files work here. For anything else, paste the text.':'That file could not be read. Try pasting the text instead.'}
  busy='';A().draw();if(T)scrollTo(0,0)}
function keepIn(){if($('syS')){S.start=$('syS').value;S.end=$('syE').value;S.days=[...document.querySelectorAll('#syW [aria-pressed=true]')].map(b=>+b.dataset.w)}if($('syT'))S.txt=$('syT').value}
function start(L,o){const s=span(S.cls),q={start:S.start||s.start,end:S.end||s.end,days:S.days||wdays(S.cls)};const r=R.read(L,q);
  if(!r.it.length&&!r.un.length){F=null;err='No dates were found. Check the semester dates below, or type the dates one on each line, like “March 3: Midterm”.';return}
  let n=0;const id=()=>'i'+Date.now().toString(36)+(n++).toString(36);r.it.forEach(x=>{x.id=id()});const un=r.un.map(u=>({id:id(),k:u.k||'due',d:u.d,t:u.t,n:'',s:u.s||'',e:'',e2:'',raw:u.raw,off:1,un:1}));
  const old=cur(S.cls);T=Object.assign({cls:S.cls,sem:s.sem,start:q.start,end:q.end,days:q.days,txt:text(L),it:r.it.concat(un),at:Date.now()},o);S.v='check';S.f='all';S.ok=0;save();if(old)T.old=old.id}
const save=()=>{if(T)A().put('app','syd',{T:J(T)},true)},clear=()=>{T=null;F=null;S.txt='';if(D().app.syd)A().drop('app','syd')};
const resume=()=>{const d=D().app.syd;if(!T&&d&&d.T)T=J(d.T);return T};

/* ---------- onto the calendar ---------- */
const evOf=(q,c)=>{const n=nm(c),zoom=q.z?' (on Zoom)':'',o={cls:c,date:q.d,end:q.e||'',start:q.s||'',end2:q.e2||'',days:[],until:'',loc:q.z?'Zoom':'',off:false,notes:q.n||''},cl=s=>q.z?s.replace(/\s*[(\[]?\b(?:via|on|by)?\s*zoom\b[)\]]?:?/ig,' ').trim():s;
  if(q.k==='exam')return Object.assign(o,{type:'exam',title:(/^(mid-?term|final|exam|quiz|test)/i.test(q.t)?n+': ':'')+cl(q.t)+zoom});if(q.k==='due')return Object.assign(o,{type:'due',title:cl(q.t)+zoom});if(q.k==='read')return Object.assign(o,{type:'reading',title:cl(q.t)+zoom});
  if(q.k==='make')return Object.assign(o,{type:'class',title:n+': '+cl(q.t)+zoom});if(q.k==='off')return Object.assign(o,{type:'school',title:n+': '+q.t});return Object.assign(o,{type:'class',title:n+zoom+': '+cl(q.t)})};
const onCal=q=>q.k!=='topic'||q.z;
/* a cancelled class comes off its regular time, and goes back if the student says no later */
function skip(q,c,on){for(let d=q.d,i=0;d<=(q.e||q.d)&&i<40;d=R.plus(d,1),i++)meets(c).forEach(e=>{if(!e.days.includes(R.dow(d)))return;const s=new Set(e.skip||[]);if(on===s.has(d))return;on?s.add(d):s.delete(d);A().put('ev',e.id,Object.assign({},e,{skip:[...s]}))})}
let N=0;
function putItem(q,c){if(q.k==='off')skip(q,c,true);if(!onCal(q)){if(q.ev)cut(q,c);return}const v=evOf(q,c);let e=q.ev&&D().ev[q.ev];
  if(!e&&!q.ev){/* already typed in by hand: use that one instead of making a second */const m=Object.values(D().ev).filter(x=>x.cls===c&&x.type===v.type&&x.date===q.d&&!(x.days||[]).length&&!x.sy),h=m.find(x=>R.like(x.title,q.t)>=.4)||(q.k==='exam'&&m.length===1?m[0]:null);if(h){q.ev=h.id;q.mine=1;A().put('ev',h.id,Object.assign({},h,{sy:1,start:h.start||v.start,end2:h.end2||v.end2,notes:h.notes||v.notes}));return}}
  const id=q.ev||'sy'+A().nid()+(N++).toString(36);q.ev=id;if(q.mine&&e)v.title=e.title;A().put('ev',id,Object.assign({},e||{},v,{sy:1,syd:q.d}))}
function cut(q,c){if(q.k==='off')skip(q,c,false);const p=q.ev&&Object.values(D().pl).find(x=>x.ev===q.ev);if(p)A().drop('pl',p.id);if(q.ev&&D().ev[q.ev])A().drop('ev',q.ev);delete q.ev}
/* the class schedule kept as a note. If the student has written in it, it is left alone and the news goes on top */
const hash=s=>{let h=0;for(let i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))|0;return h+'|'+s.length};
function sheet(o){const by={};o.it.forEach(q=>(by[q.d]=by[q.d]||[]).push(q));return '<p>From your syllabus, copy '+o.v+'. Check it against Canvas.</p><table><tr><th>Date</th><th>Class</th><th>Read and do</th><th>Due</th></tr>'+Object.keys(by).sort().map(d=>{const g=k=>by[d].filter(q=>k.includes(q.k)),br=s=>esc(s).replace(/\n/g,'<br>'),c=[day(d),g(['read','topic','exam','off','make']).map(q=>(q.k==='exam'?'<b>'+br(q.t)+'</b>':br(q.t))+(q.s?', '+A().clock(q.s):'')).join('<br>'),g(['read','topic','exam','make']).map(q=>br(q.n||'')).filter(Boolean).join('<br>'),g(['due']).map(q=>br(q.t)+(q.s?', '+A().clock(q.s):'')).join('<br>')];return '<tr>'+c.map(x=>'<td>'+(x||'<br>')+'</td>').join('')+'</tr>'}).join('')+'</table>'}
function note(o,news){const h=lib.clean(sheet(o)),id=o.note,n=id&&D().nt[id];if(n&&hash(n.h||'')!==o.nh){if(news.length){const add='<p><b>New syllabus, '+esc(day(A().today()))+'</b></p><ul>'+news.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>';A().put('nt',id,Object.assign({},n,{h:lib.clean(add+(n.h||''))}))}return}
  if(id&&!n)return;/* the student deleted it */const i=id||'sy'+A().nid();A().put('nt',i,Object.assign({cls:o.cls,t:nm(o.cls)+' schedule',top:'Syllabus',d:A().today()},n||{},{h}));o.note=i;o.nh=hash(D().nt[i].h)}
/* notes the student wrote for a class that moved go with it */
const notesFor=(q,c)=>Object.values(D().nt).filter(n=>n.cls===c&&n.d===q.d&&!/^sy/.test(n.id)&&R.like((n.t||'')+' '+(n.top||''),q.t)>=.45);
async function keepFile(c){if(!F)return'';const f=F,id=A().nid(),path=user.id+'/'+id+'/'+(f.name.normalize('NFKD').replace(/[^\w.() -]+/g,'').trim().slice(-90)||'syllabus');const {error}=await sb.storage.from('files').upload(path,f,{contentType:f.type||'application/octet-stream',cacheControl:'3600'}).then(r=>r,e=>({error:e}));
  if(error){console.error(error);return''}A().put('fl',id,{cls:c,n:f.name,size:f.size,type:f.type||'',path,fold:'Syllabus',at:Date.now()});return id}
const good=()=>T.it.filter(q=>!q.off&&q.d&&q.t.trim()),bare=q=>{const o={id:q.id,k:q.k,d:q.d,e:q.e||'',t:q.t.trim(),n:q.n||'',s:q.s||'',e2:q.e2||'',raw:(q.raw||'').slice(0,160)};if(q.z)o.z=1;if(q.ev)o.ev=q.ev;if(q.mine)o.mine=1;return o};
async function finish(it,log,no,news){const c=T.cls,old=cur(c),had=!!F;busy='Saving';draw();const fl=await keepFile(c),o={cls:c,sem:T.sem,start:T.start,end:T.end,days:T.days,v:old?old.v+1:1,at:Date.now(),name:T.name,src:T.src,fl,txt:T.txt,it,log,no:no||[],note:old?old.note:'',nh:old?old.nh:''},id='sy'+A().nid();
  note(o,news||[]);A().put('sy',id,o);busy='';const lost=had&&!fl;clear();go({v:'one',cls:c,ver:''});return lost}
async function first(){const it=good().map(bare),c=T.cls;if(!it.length)return say('Tick at least one date first');it.forEach(q=>putItem(q,c));const n=it.filter(onCal).length,w=D().app.sycan||{};if(!w[c]&&$('syC')&&$('syC').checked)canvas(c,true);
  const lost=await finish(it,[],[]);say(pl(n,'date')+' added to your calendar'+(lost?'. The file itself did not upload, so only its words were kept.':''))}
/* one weekly to-do for each class, so Canvas gets looked at even when nobody says it changed */
function canvas(c,on){const w=Object.assign({},D().app.sycan||{});if(on){const id='syc'+A().nid(),t=A().today(),d=R.plus(t,((7-R.dow(t))%7)||7);A().put('td',id,{t:'Check Canvas for a newer '+nm(c)+' syllabus',cls:c,top:'',d,at:'',rep:'week',n:'If it changed, upload it on the Syllabus page to see what is different.'});w[c]=id}else{if(w[c]&&D().td[w[c]])A().drop('td',w[c]);delete w[c]}A().put('app','sycan',w)}
const canOn=c=>{const i=(D().app.sycan||{})[c];return!!(i&&D().td[i])};

/* ---------- a newer copy ---------- */
const sig=x=>{const b=x.b||x.a;return[x.w,b.k,b.d,b.t,b.s,b.e2,hash(b.n||'')].join('|')};
function compare(){const o=cur(T.cls),n=new Set(o.no||[]);T.df=R.diff(o.it,good().map(bare)).map((x,i)=>Object.assign(x,{id:'d'+i,sg:sig(x)})).map(x=>{if(n.has(x.sg)){x.was=1;x.y=0}return x});S.v='diff';save();A().draw();scrollTo(0,0)}
const tm=q=>q.s?A().clock(q.s)+(q.e2?' to '+A().clock(q.e2):''):'';
const line=x=>{const q=x.b||x.a,k=KD[q.k][0].toLowerCase();return x.w==='new'?'New '+k+': '+q.t+', '+day(q.d):x.w==='gone'?'Taken out: '+q.t+', '+day(q.d):x.w==='moved'?q.t+' moved from '+day(x.a.d)+' to '+day(q.d):q.t+', '+day(q.d)+': '+[x.c.includes('s')&&'time',x.c.includes('t')&&'name',x.c.includes('n')&&'reading',x.c.includes('z')&&'Zoom'].filter(Boolean).join(' and ')+' changed'};
async function applyDiff(){const o=cur(T.cls),c=T.cls,yes=T.df.filter(x=>x.y===1),no=T.df.filter(x=>x.y===0);let it=o.it.map(J);const plans=[];
  yes.forEach(x=>{if(x.w==='new'){const q=J(x.b);it.push(q);putItem(q,c);return}const i=it.findIndex(q=>q.id===x.a.id),q=it[i];if(i<0)return;if(x.w==='gone'){cut(q,c);it.splice(i,1);return}
    if(x.w==='moved'){notesFor(q,c).forEach(n=>A().put('nt',n.id,Object.assign({},n,{d:x.b.d})));const p=q.ev&&Object.values(D().pl).find(z=>z.ev===q.ev);if(p)plans.push(q.ev)}
    if(q.k==='off')skip(q,c,false);const v=Object.assign(J(x.b),{id:q.id});if(q.ev)v.ev=q.ev;if(q.mine)v.mine=1;it[i]=v;putItem(v,c)});
  it.sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:0);const log=T.df.map(x=>({x:line(x),y:x.y?1:0}));const lost=await finish(it,log,no.map(x=>x.sg),yes.map(line));S.plans=plans;draw();
  say((yes.length?pl(yes.length,'change')+' made':'Nothing was changed')+(no.length?', '+no.length+' left as they were':'')+(lost?'. The file did not upload, so only its words were kept.':''))}

/* ---------- what shows ---------- */
const warn=t=>`<div class="sywarn" role="note"><b>${t?'You typed or pasted this, so it is usually closer to right. It can still be wrong.':'This reading can be wrong.'}</b><p>Check every date against the syllabus itself before you count on it. ${t?'':'Typing or pasting the text is usually more accurate than a file. '}Your professor can change a date at any time.</p></div>`;
const back=(l,v)=>`<div class="row" style="margin:0 0 12px"><button data-y="to" data-id="${v||'home'}">${l}</button></div>`;
function home(){const l=A().byName(live()),d=resume(),lp=A().byName(A().classes()).filter(c=>A().past(c)&&cur(c.n)),t=A().today();
  const card=c=>{const o=cur(c.n),nx=o&&o.it.find(q=>q.d>=t&&q.k!=='topic');return `<section class="panel syc" style="--c:${A().color(c.n)}"><h3>${esc(nm(c.n))}</h3>${o?`<p class="sub">Copy ${o.v}, added ${esc(day(new Date(o.at).toLocaleDateString('en-CA'),{month:'short',day:'numeric'}))} · ${pl(o.it.length,'date')}</p>${nx?`<p class="synx"><b>Next:</b> ${esc(nx.t)}, ${esc(day(nx.d))}</p>`:''}<div class="row"><button class="pri" data-y="open" data-c="${esc(c.n)}">Open</button><button data-y="add" data-c="${esc(c.n)}">Add a newer copy</button></div>`:`<p class="sub">No syllabus yet.</p><div class="row"><button class="pri" data-y="add" data-c="${esc(c.n)}">Upload it</button><button data-y="type" data-c="${esc(c.n)}">Paste or type it</button></div>`}</section>`};
  return `<div class="vh"><div><h2>Syllabus</h2><p class="sub">Add each syllabus once. Its exams, due dates, readings, makeup days and days off go on your calendar. When a newer one comes out, add it and see only what changed.</p></div></div>
  ${d?`<div class="hbn"><div><b>You were checking your ${esc(nm(d.cls))} syllabus.</b><p>Nothing from it is on your calendar yet.</p></div><div class="row" style="margin:0"><button class="pri" data-y="resume">Keep checking</button><button data-y="toss">Throw it out</button></div></div>`:''}
  <div class="sywarn"><b>Use the newest copy from Canvas.</b><p>Do not rely on one you added before. Professors change dates, and Canvas has the latest.</p></div>
  ${l.length?`<div class="sygrid">${l.map(card).join('')}</div>`:'<p class="emp">Add your classes first, then each one gets a place for its syllabus.</p><div class="row"><button class="pri" data-y="classes">Add my classes</button></div>'}
  ${lp.length?`<details class="panel"><summary>Past semesters</summary>${lp.map(c=>`<div class="li"><div class="tx"><b>${esc(nm(c.n))}</b><small>${esc(c.sem||'')}</small></div><button class="sm" data-y="open" data-c="${esc(c.n)}">Open</button></div>`).join('')}</details>`:''}`}
function inView(){const s=span(S.cls),d=S.days||wdays(S.cls),o=cur(S.cls);return back(o?'Back to this syllabus':'Back',o?'one':'home')+`<div class="vh"><div><h2>${o?'Add a newer syllabus':'Add your syllabus'}</h2><p class="sub">${esc(nm(S.cls))}${o?'. You will see each change and say yes or no before anything moves.':''}</p></div></div>
  <div class="panel"><div class="seg2" role="group" aria-label="How to add it"><button data-y="tab" data-id="file" aria-pressed="${S.tab==='file'}">Upload the file</button><button data-y="tab" data-id="text" aria-pressed="${S.tab==='text'}">Paste or type it</button></div>
  ${S.tab==='file'?(busy?`<p class="emp" role="status">${esc(busy)}</p>`:`<button class="sydrop" data-y="pick"><b>Choose the syllabus</b><span>or drop it here. Word (.docx) or PDF.</span></button>`):`<label for="syT">The syllabus, or just its schedule</label><textarea id="syT" rows="12" placeholder="January 11: Relevance. Read pages 1 to 40&#10;January 18: No class&#10;March 3: Midterm, 6 pm&#10;April 20: Paper due by 11:59 pm">${esc(S.txt||'')}</textarea><p class="sub">Copy it from Canvas and paste, or type one date on each line.</p><div class="row"><button class="pri" data-y="read">Find the dates</button></div>`}
  ${err?`<p class="err" role="alert">${esc(err)}</p>`:''}</div>
  <div class="panel"><h3>So the dates land in the right place</h3><div class="two"><div><label for="syS">Semester starts</label><input type="date" id="syS" value="${esc(S.start||s.start)}"></div><div><label for="syE">Semester ends</label><input type="date" id="syE" value="${esc(S.end||s.end)}"></div></div><p class="sylab" id="syWl">Days this class meets</p><div class="wdays" id="syW" role="group" aria-labelledby="syWl">${DW.map((x,i)=>`<button type="button" data-y="wd" data-w="${i}" aria-pressed="${d.includes(i)}">${x}</button>`).join('')}</div><p class="sub">Some syllabi only give the week. These days fill in the rest.</p></div>${warn(S.tab==='text')}<p class="sub">The file is read on your own device. The reader is a set of rules, not AI.</p>`}
const kOpt=k=>Object.keys(KD).map(x=>`<option value="${x}" ${x===k?'selected':''}>${KD[x][0]}</option>`).join('');
function row(q){return `<div class="syr${q.off?' no':''}" data-i="${esc(q.id)}" style="--c:${KD[q.k][2]}"><input type="checkbox" data-f="off" ${q.off?'':'checked'} aria-label="Keep ${esc(q.t)}"><div class="syf"><div class="sya"><input type="date" data-f="d" value="${esc(q.d)}" aria-label="Date"><select data-f="k" aria-label="Kind">${kOpt(q.k)}</select><input type="time" data-f="s" value="${esc(q.s||'')}" aria-label="Time"></div><input data-f="t" value="${esc(q.t)}" aria-label="Name" autocomplete="off">${q.w?`<p class="err">${esc(q.w)}</p>`:''}<details><summary>${q.n?'Reading and details':'Add details'}${q.z?' · on Zoom':''}</summary><textarea data-f="n" rows="${Math.min(8,2+(q.n||'').split('\n').length)}" aria-label="Details">${esc(q.n||'')}</textarea><label class="ck"><input type="checkbox" data-f="z" ${q.z?'checked':''}> On Zoom</label><p class="sub">${q.raw?'The syllabus says: “'+esc(q.raw.slice(0,260))+'”':''}</p><button type="button" class="sm danger" data-y="rm" data-id="${esc(q.id)}">Delete this one</button></details></div></div>`}
function checkView(){if(!resume())return home();const l=T.it,cnt=k=>l.filter(q=>!q.un&&q.k===k).length,un=l.filter(q=>q.un),w=l.filter(q=>q.w&&!q.off),f=S.f,sh=l.filter(q=>!q.un&&(f==='all'||f==='w'?f==='all'||q.w:q.k===f)).sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:0),nw=!!cur(T.cls);let m='';
  return back('Start over','add')+`<div class="vh"><div><h2>Check every date</h2><p class="sub">${esc(nm(T.cls))}${T.name?' · '+esc(T.name):''}. Fix what is wrong, and untick what you do not want. Nothing is on your calendar yet.</p></div></div>${warn(T.src==='text')}
  <div class="chips sych" role="group" aria-label="Show">${[['all','All',l.length-un.length]].concat(w.length?[['w','Look at these',w.length]]:[],Object.keys(KD).map(k=>[k,KD[k][1],cnt(k)]).filter(x=>x[2])).map(([k,t,n])=>`<button data-y="f" data-id="${k}" aria-pressed="${f===k}">${t} <b>${n}</b></button>`).join('')}</div>
  ${un.length&&f==='all'?`<div class="panel"><h3>Not sure about these</h3><p class="sub">These dates were in the middle of other writing. Tick the ones that belong.</p>${un.map(row).join('')}</div>`:''}
  <div class="syl">${sh.map(q=>{const h=day(q.d,{month:'long',year:'numeric'}),x=h!==m?`<h3 class="fold">${esc(h)}</h3>`:'';m=h;return x+row(q)}).join('')||'<p class="emp">None of these.</p>'}</div>
  <div class="row"><button data-y="plus">Add a date it missed</button></div>
  <div class="sybar"><label class="ck"><input type="checkbox" id="syO" ${S.ok?'checked':''}> I checked these against my syllabus</label>${nw||canOn(T.cls)?'':`<label class="ck"><input type="checkbox" id="syC" ${S.can===0?'':'checked'}> Remind me every Sunday to check Canvas for a newer copy</label>`}<div class="row"><button class="pri" data-y="${nw?'cmp':'keep'}" ${busy?'disabled':''}>${busy?esc(busy):nw?'Show me what changed':'Add '+pl(good().filter(onCal).length,'date')+' to my calendar'}</button><button data-y="toss">Throw it out</button></div></div>`}
function dCard(x){const a=x.a,b=x.b,q=b||a,W={new:'New',gone:'Taken out',moved:'Moved',changed:'Changed'}[x.w],e=a&&a.ev&&D().ev[a.ev],hand=e&&e.syd&&e.date!==e.syd,nt=x.w==='moved'?notesFor(a,T.cls):[],P=l=>l.map(esc).join('<br>');
  return `<article class="syd k-${x.w}" style="--c:${KD[q.k][2]}"><header><span class="sytag">${W}</span><small>${KD[q.k][0]}</small></header><h4>${esc(q.t)}</h4>${x.c.includes('t')?`<p>The name was: ${esc(a.t)}</p>`:''}
  <p class="sydt">${x.w==='moved'?`<s>${esc(day(a.d))}</s> <b>${esc(day(b.d))}${b.e?' to '+esc(day(b.e)):''}</b>`:`<b>${esc(day(q.d))}</b>`}${x.c.includes('s')?` · time: <s>${esc(tm(a)||'none')}</s> <b>${esc(tm(b)||'none')}</b>`:tm(q)?' · '+esc(tm(q)):''}${x.c.includes('z')?` · <b>${b.z?'now on Zoom':'no longer on Zoom'}</b>`:''}</p>
  ${x.c.includes('n')?`${x.plus.length?`<p class="syp"><b>Added</b><br>${P(x.plus)}</p>`:''}${x.minus.length?`<p class="sym"><b>Removed</b><br>${P(x.minus)}</p>`:''}`:x.w==='new'&&b.n?`<p class="syp">${P(b.n.split('\n'))}</p>`:''}
  ${hand?`<p class="err">You moved this to ${esc(day(e.date))} on your calendar. Yes puts it on the syllabus date.</p>`:''}${nt.length?`<p class="sub">Yes also moves your note “${esc(nt[0].t||'Untitled note')}” to the new date.</p>`:''}${x.was?'<p class="sub">You said no to this one last time.</p>':''}
  <div class="syyn" role="group" aria-label="Update ${esc(q.t)}?"><button data-y="y" data-id="${x.id}" aria-pressed="${x.y===1}">Yes, ${x.w==='gone'?'take it out':x.w==='new'?'add it':'update it'}</button><button data-y="n" data-id="${x.id}" aria-pressed="${x.y===0}">No, ${x.w==='new'?'skip it':'keep mine'}</button></div></article>`}
function diffView(){if(!resume()||!T.df)return checkView();const t=A().today(),dd=x=>(x.b?x.b.e||x.b.d:x.a.d),P=x=>dd(x)<t&&(!x.a||x.a.d<t),up=T.df.filter(x=>!P(x)),pa=T.df.filter(P),left=T.df.filter(x=>x.y==null).length,y=T.df.filter(x=>x.y===1).length,n=T.df.length;
  if(!n)return back('Back to the dates','check')+`<div class="vh"><div><h2>Nothing changed</h2><p class="sub">This ${esc(nm(T.cls))} syllabus matches what is already on your calendar.</p></div></div>${warn(T.src==='text')}<div class="row"><button class="pri" data-y="same" ${busy?'disabled':''}>${busy?esc(busy):'Keep it as my newest copy'}</button><button data-y="toss">Throw it out</button></div>`;
  return back('Back to the dates','check')+`<div class="vh"><div><h2>${pl(n,'change')} in this syllabus</h2><p class="sub">${esc(nm(T.cls))}. Say yes or no to each. A yes updates your calendar, its reminders and your class schedule note. Nothing changes until you press the button at the bottom.</p></div></div>${warn(T.src==='text')}
  <div class="row"><button class="sm" data-y="ally">Yes to the rest</button><button class="sm" data-y="alln">No to the rest</button></div>${up.map(dCard).join('')}${pa.length?`<details class="panel" ${up.length?'':'open'}><summary>${pl(pa.length,'change')} to days that have passed</summary>${pa.map(dCard).join('')}</details>`:''}
  <div class="sybar"><p role="status"><b>${y}</b> yes · <b>${n-left-y}</b> no · <b>${left}</b> left to answer</p><div class="row"><button class="pri" data-y="apply" ${busy?'disabled':''}>${busy?esc(busy):left?'Answer the last '+left:y?'Update my app':'Keep everything as it is'}</button><button data-y="toss">Throw it out</button></div></div>`}
function oneView(){const l=of(S.cls),o=l.find(x=>x.id===S.ver)||l[0],t=A().today();if(!o)return inView();const now=o===l[0],up=o.it.filter(q=>q.d>=t),pa=o.it.filter(q=>q.d<t),f=o.fl&&D().fl[o.fl]&&!D().fl[o.fl].del?D().fl[o.fl]:null,when=x=>day(new Date(x.at).toLocaleDateString('en-CA'),{month:'short',day:'numeric',year:'numeric'});
  const r=q=>`<div class="li syi" style="--c:${KD[q.k][2]}"><span class="when">${esc(day(q.d,{month:'short',day:'numeric'}))}<small>${esc(day(q.d,{weekday:'short'}))}</small></span><span class="dot"></span><div class="tx"><b>${esc(q.t)}</b><small>${KD[q.k][0]}${q.s?' · '+esc(tm(q)):''}${q.z?' · on Zoom':''}</small>${q.n?`<small class="syn">${esc(q.n).replace(/\n/g,'<br>')}</small>`:''}</div>${now?`<button class="sm" data-y="edit" data-id="${esc(q.id)}">Edit</button>`:''}</div>`;
  const plan=(S.plans||[]).map(i=>D().ev[i]).filter(Boolean);
  return back('All my syllabi')+`<div class="vh"><div><h2>${esc(nm(o.cls))}</h2><p class="sub">Copy ${o.v}, added ${esc(when(o))}${o.src==='text'?', typed or pasted':''}${now?'':' · an older copy'}</p></div>${now?`<button class="pri" data-y="add" data-c="${esc(o.cls)}">Add a newer copy</button>`:`<button class="pri" data-y="ver" data-id="">See the newest copy</button>`}</div>
  ${plan.map(e=>`<div class="hbn"><div><b>Your study plan for ${esc(e.title)} was made for the old date.</b></div><button data-y="plan" data-id="${esc(e.id)}">Open the plan</button></div>`).join('')}
  <div class="g2 syg"><div><div class="panel"><h3>${now?'Coming up':'Dates in this copy'}</h3>${(now?up:o.it).map(r).join('')||'<p class="emp">Nothing left on this syllabus.</p>'}${now?'<div class="row"><button class="sm" data-y="plus1">Add a date</button></div>':''}</div>${now&&pa.length?`<details class="panel"><summary>${pl(pa.length,'date')} already passed</summary>${pa.map(r).join('')}</details>`:''}</div>
  <div>${warn(o.src==='text')}<div class="panel"><h3>This copy</h3>${f?`<div class="row"><button data-y="file" data-id="${esc(f.id)}">Open the file</button></div>`:''}<details><summary>The words it was read from</summary><pre class="sytx">${esc(o.txt||'')}</pre></details>${o.note&&D().nt[o.note]?`<div class="row"><button class="sm" data-y="note" data-id="${esc(o.note)}">Open the schedule in my notes</button></div>`:''}${now?`<label class="ck"><input type="checkbox" data-y="can" ${canOn(o.cls)?'checked':''}> Remind me every Sunday to check Canvas for a newer copy</label>`:''}<div class="row"><button class="sm danger" data-y="del" data-id="${esc(o.id)}">Delete this copy</button></div>${now?`<p class="sub">Deleting your ${l.length>1?'newest':'only'} copy leaves its dates on your calendar. To take them off too, use the button below.</p><div class="row"><button class="sm danger" data-y="wipe">Delete every copy and its dates</button></div>`:''}</div>
  <div class="panel"><h3>What changed, and when</h3>${l.map(x=>`<div class="syh"><div class="li"><div class="tx"><b>Copy ${x.v}</b><small>${esc(when(x))}${x.name?' · '+esc(x.name):''}</small></div>${x===o?'<small>Showing</small>':`<button class="sm" data-y="ver" data-id="${esc(x.id)}">Look at it</button>`}</div>${x.log&&x.log.length?`<ul>${x.log.map(g=>`<li>${esc(g.x)} <small>${g.y?'You said yes':'You said no'}</small></li>`).join('')}</ul>`:x.v>1?'<p class="sub">Nothing changed from the copy before.</p>':'<p class="sub">The first copy.</p>'}</div>`).join('')}</div></div></div>`}
function view(){return S.v==='in'?inView():S.v==='check'?checkView():S.v==='diff'?diffView():S.v==='one'?oneView():home()}

/* change or add one date later, by hand */
function itemForm(o,q){const n=!q;q=J(q||{k:'due',d:A().today(),t:'',n:'',s:'',e:'',e2:''});A().dialog(`<h3>${n?'Add a date':'Edit this date'}</h3><label for="syk">What is it?</label><select id="syk">${kOpt(q.k)}</select><label for="syt">Name</label><input id="syt" value="${esc(q.t)}" autocomplete="off"><div class="two"><div><label for="sydd">Date</label><input type="date" id="sydd" value="${esc(q.d)}"></div><div><label for="syde">Last day, if longer</label><input type="date" id="syde" value="${esc(q.e||'')}"></div><div><label for="syts">Starts, or due at</label><input type="time" id="syts" value="${esc(q.s||'')}"></div><div><label for="syte">Ends</label><input type="time" id="syte" value="${esc(q.e2||'')}"></div></div><label class="ck"><input type="checkbox" id="syz" ${q.z?'checked':''}> On Zoom</label><label for="syn">Reading and details</label><textarea id="syn" rows="4">${esc(q.n||'')}</textarea><p class="err" id="sye" hidden></p><div class="row"><button type="button" class="pri" data-ok>Save</button><button type="button" data-no>Cancel</button>${n?'':'<button type="button" class="danger" data-rm>Delete</button>'}</div>`);
  const g=k=>$('dlg').querySelector(k),end=()=>{o.it.sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:0);if(o.sy){note(o,[]);A().put('sy',o.id,o)}else save();A().shut();draw()};g('[data-no]').onclick=A().shut;if(!n)g('[data-rm]').onclick=e=>{if(!A().sure(e.target,'Tap again to delete'))return;const i=o.it.findIndex(x=>x.id===q.id);cut(o.it[i],o.cls);o.it.splice(i,1);end()};
  g('[data-ok]').onclick=()=>{const t=$('syt').value.trim(),d=$('sydd').value,er=m=>{$('sye').hidden=false;$('sye').textContent=m};if(!t)return er('Give it a name.');if(!d)return er('Pick a date.');const v=Object.assign({},q,{k:$('syk').value,t,d,e:$('syde').value>d?$('syde').value:'',s:$('syts').value,e2:$('syte').value,n:$('syn').value.trim(),z:$('syz').checked?1:0});if(!v.z)delete v.z;
    const i=o.it.findIndex(x=>x.id===q.id);if(o.sy){if(i>=0&&o.it[i].k==='off')skip(o.it[i],o.cls,false);if(i<0)v.id='i'+A().nid();putItem(v,o.cls)}else if(i<0)v.id='i'+A().nid();if(i<0)o.it.push(v);else o.it[i]=v;end()}}
const whole=c=>{const o=J(cur(c));o.sy=1;return o};
function pick(){const i=document.createElement('input');i.type='file';i.accept='.pdf,.docx,.txt,.md';i.onchange=()=>{if(i.files[0])take(i.files[0])};i.click()}
async function del(o){if(o.fl&&D().fl[o.fl])A().put('fl',o.fl,Object.assign({},D().fl[o.fl],{del:Date.now()}));A().drop('sy',o.id)}
function click(e){const b=e.target.closest('[data-y]');if(!b||b.disabled)return;const m=b.dataset.y,id=b.dataset.id,c=b.dataset.c;
  const H={to:()=>{keepIn();if(id==='add'){S.start=T&&T.start;S.end=T&&T.end;S.days=T&&T.days;return go({v:'in'})}go({v:id,ver:''})},classes:()=>A().go('record'),open:()=>go({v:'one',cls:c,ver:''}),add:()=>{T=null;go({v:'in',cls:c,tab:'file',start:'',end:'',days:null,txt:''})},type:()=>go({v:'in',cls:c,tab:'text',start:'',end:'',days:null,txt:''}),
    tab:()=>{keepIn();go({tab:id})},wd:()=>b.setAttribute('aria-pressed',b.getAttribute('aria-pressed')!=='true'),pick,read:()=>{keepIn();const t=(S.txt||'').trim();if(!t){err='Paste or type your syllabus first.';return draw()}F=null;start(t.split(/\r?\n/).map(x=>/\t/.test(x)&&x.split('\t').filter(y=>y.trim()).length>1?{row:x.split('\t').map(y=>[y])}:{t:x}),{src:'text',name:''});A().draw();scrollTo(0,0)},
    resume:()=>{resume();S.cls=T.cls;go({v:T.df?'diff':'check'})},toss:()=>{if(!A().sure(b,'Tap again to throw it out'))return;clear();go({v:cur(S.cls)?'one':'home',ver:''});say('Thrown out. Your calendar was not touched.')},
    f:()=>{S.f=id;draw()},rm:()=>{const i=T.it.findIndex(q=>q.id===id),q=T.it.splice(i,1)[0];save();draw();say('Deleted','Undo',()=>{if(T){T.it.splice(i,0,q);save();draw()}})},plus:()=>itemForm(T),plus1:()=>itemForm(whole(S.cls)),edit:()=>{const o=whole(S.cls);itemForm(o,o.it.find(q=>q.id===id))},
    keep:()=>{if(!okd())return;first()},cmp:()=>{if(!okd())return;compare()},y:()=>{T.df.find(x=>x.id===id).y=1;save();draw()},n:()=>{T.df.find(x=>x.id===id).y=0;save();draw()},ally:()=>{T.df.forEach(x=>{if(x.y==null)x.y=1});save();draw()},alln:()=>{T.df.forEach(x=>{if(x.y==null)x.y=0});save();draw()},
    apply:()=>{const l=T.df.find(x=>x.y==null);if(l){const z=document.querySelector('[data-y=y][data-id='+l.id+']');if(z){const w=z.closest('details');if(w)w.open=true;z.closest('article').scrollIntoView({block:'center'});z.focus({preventScroll:true})}return}applyDiff()},same:()=>{const o=cur(T.cls);finish(J(o.it),[],o.no||[],[]).then(()=>say('Kept as your newest copy'))},
    ver:()=>go({ver:id}),file:()=>openFile(D().fl[id]),note:()=>WEB.pages.library.show('n',id),plan:()=>{S.plans=[];A().go('calendar');const x=Object.values(D().pl).find(p=>p.ev===id);if(x){const z=document.createElement('button');z.dataset.k='plan';z.dataset.id=x.id;$('v-calendar').append(z);z.click();z.remove()}},
    del:()=>{if(!A().sure(b,'Tap again to delete'))return;const o=D().sy[id];del(o);go({ver:'',v:cur(S.cls)?'one':'home'});say('Copy '+o.v+' deleted')},
    wipe:()=>{if(!A().sure(b,'Tap again. Its dates go too.'))return;const l=of(S.cls);l[0].it.forEach(q=>cut(q,S.cls));if(l[0].note&&D().nt[l[0].note]&&hash(D().nt[l[0].note].h||'')===l[0].nh)A().drop('nt',l[0].note);l.forEach(del);canvas(S.cls,false);go({v:'home'});say('Deleted, and its dates are off your calendar')}};
  if(H[m])H[m]()}
const okd=()=>{if($('syO').checked)return true;$('syO').focus();$('syO').closest('label').classList.add('look');say('First tick that you checked the dates against your syllabus');return false};
async function openFile(f){const w=window.open('','_blank');if(w)w.opener=null;const {data,error}=await sb.storage.from('files').createSignedUrl(f.path,3600).then(r=>r,e=>({error:e}));if(error||!data){if(w)w.close();return say('That file did not open. Check your connection and try again.')}if(w)w.location=data.signedUrl;else location.href=data.signedUrl}
function input(e){const t=e.target;if(t.id==='syO'){S.ok=t.checked?1:0;return}if(t.id==='syC'){S.can=t.checked?1:0;return}if(t.dataset.y==='can'){canvas(S.cls,t.checked);return say(t.checked?'You will get a to-do every Sunday':'Reminder turned off')}const r=t.closest('.syr');if(!r||!T)return;const q=T.it.find(x=>x.id===r.dataset.i),k=t.dataset.f;if(!q||!k)return;
  if(k==='off'){q.off=t.checked?0:1;r.classList.toggle('no',!t.checked)}else if(k==='z')q.z=t.checked?1:0;else if(k==='d'&&!t.value)return;else q[k]=t.value;if(k==='k')r.style.setProperty('--c',KD[q.k][2]);if(k==='d'&&q.w){delete q.w;const w=r.querySelector('.err');if(w)w.remove()}T.df=null;save();const b=document.querySelector('[data-y=keep]');if(b)b.textContent='Add '+pl(good().filter(onCal).length,'date')+' to my calendar'}
['dragover','drop'].forEach(k=>addEventListener(k,e=>{if(!window.APP||A().view()!=='syllabus'||S.v!=='in'||!e.dataTransfer||![...e.dataTransfer.types].includes('Files'))return;e.preventDefault();if(k==='drop'&&e.dataTransfer.files[0]){S.tab='file';take(e.dataTransfer.files[0])}}));
return{view:{k:'syllabus',l:'Syllabus',after:'calendar',ic:'<path d="M6 3.500h9l3.500 3.500v13.500H6zM15 3.500V7h3.500M9 11h6.500M9 14.500h6.500M9 18h4"/>',draw:view,open(){if(S.v!=='in')S.v='home'},click,input},open:c=>{A().go('syllabus');go({v:cur(c)?'one':'in',cls:c,ver:'',tab:'file',days:null,start:'',end:''})},cur,tile:c=>{const o=cur(c);return[o?o.it.filter(q=>q.d>=A().today()).length:'',o?'dates left':'Add it to fill your calendar']}}};
