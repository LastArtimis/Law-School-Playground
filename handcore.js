/* Reads a student handbook: turns its pages into passages, finds the GPA rules in them, and finds the passages that answer a question.
   Everything runs on the student's own device. No page is touched here, so it can be tested by itself. */
window.HandCore=function(){
'use strict';
/* ---------- pages to passages ---------- */
/* items: [text, x, y, height] from the PDF, in any order */
function linesOf(items){const l=[];items.filter(i=>i[0].trim()).forEach(i=>{let r=l.find(r=>Math.abs(r.y-i[2])<3);if(!r){r={y:i[2],h:0,p:[]};l.push(r)}r.p.push(i);r.h=Math.max(r.h,i[3])});
  l.sort((a,b)=>b.y-a.y);return l.map(r=>({y:r.y,h:r.h,x:Math.min(...r.p.map(i=>i[1])),t:r.p.sort((a,b)=>a[1]-b[1]).map(i=>i[0].trim()).join(' ').replace(/\s+/g,' ').replace(/ ([,.;:)])/g,'$1')}))}
const words=s=>String(s).split(/\s+/).filter(Boolean),TINY=/^(a|an|and|or|the|of|for|to|in|on|at|by|with|after|from|per|vs?\.?|i+|iv|vi*)$/i;
const looksHead=t=>t.length>2&&t.length<90&&!/[.;,!?]$/.test(t)&&!/^[•●▪o]\s/.test(t)&&!/^\d+$/.test(t)&&/[A-Za-z]{3}/.test(t)&&!/\d\.\d\d/.test(t)&&words(t).length<13&&new Set(words(t)).size===words(t).length&&/^[A-Z“"(\dIVX]/.test(t)&&words(t).filter(w=>!TINY.test(w)&&/^[a-z]/.test(w)).length<=(words(t).length<5?1:0);
/* pages: [{n, l:[{t,y,h,x}]}] or {n, l:[{t}]} for a Word file. Gives passages {p: page to open, pr: page number printed on it, h: heading, t: words} */
function passages(pages){
  const seen=new Map(),norm=t=>t.replace(/\d+/g,'#').toLowerCase();pages.forEach(g=>new Set(g.l.slice(0,3).concat(g.l.slice(-2)).map(x=>norm(x.t))).forEach(k=>seen.set(k,(seen.get(k)||0)+1)));
  const run=k=>pages.length>5&&seen.get(k)>pages.length*.4,out=[];let head='',cur=null;
  const push=()=>{if(cur&&cur.t.trim())out.push(cur);cur=null};
  pages.forEach(g=>{let pr='';const L=g.l.filter((x,i)=>{const edge=i<3||i>=g.l.length-2;if(edge&&/^(page\s*)?\d{1,3}$/i.test(x.t)){pr=x.t.replace(/\D/g,'');return false}return!(edge&&run(norm(x.t)))});
    if(L.filter(x=>/\.{5,}|(\. ){5,}/.test(x.t)).length>4)return;/* a table of contents answers nothing */
    const gaps=L.slice(1).map((x,i)=>L[i].y-x.y).filter(d=>d>4&&d<40).sort((a,b)=>a-b),step=gaps[Math.floor(gaps.length*.35)]||14;
    L.forEach((x,i)=>{const gap=i&&x.y!=null?L[i-1].y-x.y:0,brk=x.y==null||gap>step*1.28,nx=L[i+1],hd=looksHead(x.t)&&(brk||!i||x.hd)&&(x.hd||!nx||nx.y==null||!/^[a-z]/.test(nx.t));
      if(hd){push();head=x.t;return}
      const bul=/^[•●▪]\s|^o\s|^\(?[a-z0-9]{1,2}[.)]\s/i.test(x.t);
      if(!cur||cur.h!==head||(brk&&cur.t.length>240&&/[.:;]$/.test(cur.t))||cur.t.length>1100&&/[.]$/.test(cur.t)){push();cur={p:g.n,pr,h:head,t:''}}
      if(!cur.pg)cur.pg=[[0,g.n,pr]];if(cur.pg[cur.pg.length-1][1]!==g.n)cur.pg.push([cur.t.length+1,g.n,pr]);
      cur.t+=(cur.t?(brk&&!/^[a-z]/.test(x.t)||bul?'\n':/-$/.test(cur.t)&&/^[a-z]/.test(x.t)?'':' '):'')+x.t})});
  push();
  /* law school handbooks often end with a part for LL.M. and M.S. students. Its rules are not the J.D. rules */
  const g=new Map();out.forEach(p=>g.set(p.p,(g.get(p.p)||'')+' '+p.h+' '+p.t));const hit=n=>/LL\.?\s?M\b|\bM\.S\. in|graduate tax/i.test(g.get(n)||'');out.forEach(p=>{let k=0;for(let n=p.p-3;n<=p.p+3;n++)if(hit(n))k++;if(k>=3&&hit(p.p)||k>=4)p.x=1});
  return out}
/* the sentences of a passage, each with the page it is on */
function sents(p){const o=[];let at=0;p.t.split('\n').forEach(par=>{const re=/[^.!?]*(?:[.!?](?!\s+[A-Z“"(•]|\s*$)[^.!?]*)*[.!?]*(\s+|$)/g;let m;while((m=re.exec(par))&&m[0]){const t=m[0].trim();if(t){const w=(p.pg||[[0,p.p,p.pr]]).filter(g=>g[0]<=at+m.index).pop()||[0,p.p,p.pr];
    if(o.length&&/\b(J\.D|LL\.M|M\.S|No|Dr|Prof|e\.g|i\.e|vs?|U\.S|etc)\.$/i.test(o[o.length-1].t))o[o.length-1].t+=' '+t;else o.push({t,p:w[1],pr:w[2]})}if(re.lastIndex>=par.length)break}at+=par.length+1});return o}

/* ---------- the GPA rules ---------- */
const ORDER=['A+','A','A-','B+','B','B-','C+','C','C-','D+','D','D-','F'],NTH={first:1,second:2,third:3,fourth:4,'1st':1,'2nd':2,'3rd':3};
const GPA=/\b(?:GPAs?|grade[- ]point averages?|cumulative averages?|grade averages?|averages?)\b/i,tidy=s=>s.replace(/\s+/g,' ').trim();
function rules(P){
  const S=P.flatMap((p,i)=>p.x?[]:sents(p).map((s,j)=>Object.assign(s,{h:p.h,i,j}))),R={lines:[]},cite=s=>({q:tidy(s.t).replace(/^[•*].{0,70}\*\s+(?=[A-Z])/,'').replace(/^[•●▪*]\s*/,''),p:s.p,pr:s.pr});
  /* what each letter is worth: the first table with most of the letters in it */
  for(let i=0;i<P.length;i++){const t=P[i].t+'\n'+(P[i+1]&&P[i+1].h===P[i].h?P[i+1].t:'');if(/graduate tax|LL\.?M/i.test(P[i].h))continue;const f={};let m;const re=/(?:^|[\s(,])([A-D][+\-–−]?|F)(?:\s*,\s*[A-Z]{1,3})*\s*(?:=|:|\(|–|-)?\s*(\d\.\d{1,3})\b/g;
    while((m=re.exec(t))){const k=m[1].replace(/[–−]/,'-');if(!(k in f)&&+m[2]<=4.5)f[k]=+m[2]}
    const k=ORDER.filter(x=>x in f);if(k.length>=8&&f.A>=3.7&&k.every((x,n)=>!n||f[k[n-1]]>=f[x])){R.scale={v:f,q:k.map(x=>x+' '+f[x].toFixed(2)).join(', '),p:P[i].p,pr:P[i].pr};
      const o=t.match(/not (?:included|counted|computed|calculated)[^:.]{0,40}(?:GPA|average|grade)[^:.]{0,20}:\s*((?:[A-Z]{1,3}\s*,\s*)+[A-Z]{1,3})/i);if(o)R.skip={v:o[1].split(/\s*,\s*/),q:tidy(o[0]),p:P[i].p,pr:P[i].pr};
      const z=t.match(/\bF((?:\s*,\s*[A-Z]{1,3})+)\s*0?\.0/);if(z)R.fails={v:z[1].split(/\s*,\s*/).filter(Boolean)};break}}
  /* credits to graduate */
  const c1=S.map(s=>[s,s.t.match(/\b(\d{2,3})\s*(?:semester\s+|credit\s+|total\s+)*(?:credits?|hours|units)\b/i)]).filter(([s,m])=>m&&+m[1]>=75&&+m[1]<=130&&/complet|requir|minimum|graduat|degree|earn/i.test(s.t)&&!/tax|LL\.?M|exceed/i.test(s.t)).sort((a,b)=>(/minimum|must|require/i.test(b[0].t)?1:0)-(/minimum|must|require/i.test(a[0].t)?1:0))[0];
  if(c1)R.need=Object.assign({v:+c1[1][1]},cite(c1[0]));
  /* taking a class twice */
  const rt=S.filter(s=>/\b(repeat|retak|retook|multiple attempts|second (attempt|taking))/i.test(s.t)&&/grade|GPA|average/i.test(s.t)&&!/tax/i.test(s.h)&&!/LL\.\s?M|taxation/i.test(s.t)),pick=re=>rt.find(s=>re.test(s.t)),av=pick(/\baverag(ed?|ing)\b(?! of at)/i),la=pick(/\b(replac|supersed|only the (second|later|latest|most recent|higher|highest|new))/i),bo=pick(/\bboth\b.{0,90}\b(count|calculat|includ|comput|factor)/i);
  const w=av&&/averag.{0,60}(GPA|purpose|both|first)|shall be averaged|(grades|first and second).{0,60}averag/i.test(av.t)?['avg',av]:la?['last',la]:bo?['both',bo]:av?['avg',av]:null;if(w){R.retake=Object.assign({v:w[0]},cite(w[1]));const o=[av,la,bo].find(s=>s&&s!==w[1]);if(o)R.retake.also=cite(o)}
  const no=S.find(s=>/may not (repeat|retake)|not permitted to (repeat|retake) (a |any )?(course|class)/i.test(s.t));if(no)R.norep=cite(no);
  /* the lowest passing grade in required and other classes */
  const mg=re=>S.map(s=>[s,s.t.match(/grade of\s+(?:at least\s+)?(?:an?\s+)?[“"]?([A-D][+\-–−]?)(?![A-Za-z])[”"]?\s*(?:or (?:higher|better|above))?/i)||s.t.match(/(?:minimum|at least)\s+(?:grade of\s+)?(?:an?\s+)?[“"]?([A-D][+\-–−]?)(?![A-Za-z])/)]).find(([s,m])=>m&&re.test(s.t)&&!/transfer|tax/i.test(s.h+s.t));
  const q1=mg(/required (course|class)/i),q2=mg(/elective/i);if(q1)R.reqMin=Object.assign({v:q1[1][1].replace(/[–−]/,'-')},cite(q1[0]));if(q2&&q2!==q1)R.elMin=Object.assign({v:q2[1][1].replace(/[–−]/,'-')},cite(q2[0]));
  /* how many credits in a semester */
  S.forEach(s=>{const m=s.t.match(/summer\b.{0,40}course load\s*(?:maximum)?\s*is (\d{1,2}) credits for full[- ]?time.{0,20}?(\d{1,2}) credits for part/i);if(m&&!(R.load||{}).sum){R.load=R.load||{};R.load.sum=Object.assign({ft:+m[1],pt:+m[2]},cite(s))}});
  S.forEach(s=>{const m=s.t.match(/\b(\d{1,2})\s*(?:and|to|-|–)\s*(\d{1,2})\s*(?:credit|semester|hours)/i);if(!m||!/minimum and maximum|course load|semester load/i.test(s.t)||+m[2]>24||+m[1]>=+m[2])return;const k=/part[- ]time|evening/i.test(s.t)&&!/full[- ]time/i.test(s.t)?'pt':'ft';R.load=R.load||{};if(!R.load[k])R.load[k]=Object.assign({min:+m[1],max:+m[2]},cite(s))});
  /* moving between full-time and part-time */
  const sw=S.map(s=>[s,s.t.match(/switch(?:es)? divisions?.{0,60}remain.{0,30}for (two|three|\d) semesters/i)]).find(x=>x[1]);if(sw)R.swStay=Object.assign({v:{two:2,three:3}[sw[1][1].toLowerCase()]||+sw[1][1]},cite(sw[0]));
  const sm=S.map(s=>[s,s.t.match(/part[- ]time.{0,60}change divisions? only after completing the first (two|three|four) semesters/i)]).find(x=>x[1]);if(sm)R.swMin=Object.assign({v:{two:2,three:3,four:4}[sm[1][1].toLowerCase()]},cite(sm[0]));
  const sa=S.find(s=>/(division transfer|transfer (?:between|of) division).{0,30}must be approved/i.test(s.t));if(sa)R.swAsk=cite(sa);
  /* every line drawn at a GPA */
  const add=o=>{if(!R.lines.some(x=>x.k===o.k&&x.v===o.v&&(x.n||0)===(o.n||0)&&(x.div||'')===(o.div||'')&&(x.cr||0)===(o.cr||0)&&(o.k!=='other'&&o.k!=='must'||x.q===o.q)))R.lines.push(o)};
  S.forEach(s=>{const t=s.t;if(!GPA.test(t)||/graduate tax|LL\.?M|transfer/i.test(s.h)||/LL\.\s?M|taxation|estate planning|\bappeals of\b|^transfer students/i.test(t)||/section|curve|faculty member|shall average|enrolled/i.test(t)&&!/dismiss|probation/i.test(t))return;
    if(/magna|summa/i.test(t))return;
    let m;const re=/\b([1-4]\.\d{1,3})\b/g;while((m=re.exec(t))){const v=+m[1];if(v>4.4)continue;const b=t.slice(Math.max(0,m.index-110),m.index),a=t.slice(m.index,m.index+60),low=/(below|less than|under|lower than|fall(s|ing)? (below|under)|not (attain|achieve|maintain|earn))[^.]{0,40}$/i.test(b)||/^\S+\s*(or (lower|below|less))/i.test(a),high=/(at least|minimum|or (higher|better|above)|maintain|above|have an?)[^.]{0,60}$/i.test(b)||/^\S+\s*(?:cum(?:ulative)? |grade point average |GPA )*(or (higher|better|above|greater))/i.test(a);if(!low&&!high)continue;
      const o=Object.assign({v},cite(s)),T=t.toLowerCase();o.k=low&&/dismiss|exclu|disqualif/.test(T)&&!/not subject to/.test(T)?'out':/probation/.test(T)&&low?'prob':low&&/not subject to immediate/.test(T)&&!/probation/.test(T)?'must':/good standing|to remain in|to graduate|required (for|to) (the )?(degree|graduat)|complete a minimum/.test(T)&&!/award|honor|society|abroad|externship|clinic|leave of|to take|participate/.test(T)?'stand':low&&/\b(must|required|shall|will be)\b/.test(T)?'must':low?'must':'other';
      if(/dismiss/.test(T)&&/maintain/.test(T)&&/fail/.test(T))o.k='out';
      const n=t.match(/after (?:their|the|his or her|completing (?:their|the)|completion of (?:their|the))?\s*(first|second|third|fourth)\s+(semester|year|full year)/i);if(n&&(o.k==='out'))o.n=NTH[n[1].toLowerCase()]*(/year/i.test(n[2])?2:1);
      const cr=t.match(/(?:first|after|completed?)\s+(\d{2})\s+(?:attempted\s+|semester\s+|credit\s+)*(?:credits|hours)/i);if(cr&&+cr[1]<75)o.cr=+cr[1];
      const f=/full[- ]time/i.test(t),q=/part[- ]time/i.test(t);if(f!==q)o.div=f?'ft':'pt';
      if(o.k==='must'||o.k==='prob'){const nx=S.filter(x=>x.i===s.i&&x.j>s.j&&x.j<=s.j+4||x.i===s.i+1&&x.h===s.h&&x.j<3).filter(x=>/\b(must|may be placed|required|will be)\b/i.test(x.t)&&!(GPA.test(x.t)&&/\d\.\d/.test(x.t)&&!/must complete/i.test(x.t))).slice(0,3);if(nx.length)o.then=nx.map(cite)}
      add(o)}});
  /* one line for each kind and number: the wording that says when it counts, and covers everyone, wins */
  const wt=l=>(l.cr?2:0)+(l.div?0:1)+(l.then?1:0),bk=new Map();R.lines.forEach(l=>{const k=l.k+l.v+(l.k==='out'?'|'+(l.n||'')+(l.div||''):l.k==='other'?l.q:''),o=bk.get(k);if(!o)bk.set(k,l);else if(wt(l)>wt(o)){bk.set(k,l)}});R.lines=[...bk.values()];
  /* no school dismisses students who are above its own graduation GPA, so a higher line belongs to another program */
  const gr=R.lines.filter(l=>l.k==='stand').map(l=>l.v);if(gr.length){const g=Math.min(...gr);R.lines=R.lines.filter(l=>!(l.k==='out'||l.k==='prob')||l.v<=g+1e-9)}
  /* honors at graduation */
  const hs=S.find(s=>/cum laude/i.test(s.t)&&/magna/i.test(s.t)&&/\d\.\d/.test(s.t));if(hs){const v=[...hs.t.matchAll(/\b([34]\.\d{1,3})\b/g)].map(m=>+m[1]).sort((a,b)=>a-b);if(v.length>=3)R.honors=Object.assign({v:v.slice(0,3)},cite(hs))}
  /* the classes everyone must take, by the year a student started */
  R.req=[];let G=null;P.forEach(p=>p.t.split('\n').concat().forEach((ln,i)=>{const hd=i===0?p.h+'':'';[hd,ln].forEach(x=>{if(/^required courses?\b/i.test(x)&&x.length<110&&(!G||G.l!==x)){G={l:tidy(x),p:p.p,pr:p.pr,c:[]};R.req.push(G)}});
    const m=ln.match(/^[•●▪o\-*]?\s*([A-Z][A-Za-z,&’' ]+?(?: I{1,3}| IV)?)\s*(?:course)?\s*\((\d)(?:\s*-\s*\d)?\s*(?:credits?|cr\.?|hours)?\)/);const alt=ln.match(/^o\s+([A-Z][A-Za-z:,&’' ]+?(?:,| or )[A-Za-z:,&’' ]+?)\.?$/),pv=G&&G.c[G.c.length-1];if(alt&&pv&&!pv.any&&p.p-G.p<4&&!/\d/.test(ln))pv.any=alt[1].split(/,\s*(?:and |or )?| or /).map(x=>x.trim()).filter(x=>/^[A-Z]/.test(x)&&x.length>4);
    if(m&&G&&p.p-G.p<4&&/required courses?/i.test(p.h+G.l)&&!/^o\s/.test(ln)&&!G.c.some(c=>c.t===m[1].trim()))G.c.push({t:m[1].trim(),cr:+m[2]})}));
  R.req=R.req.filter(g=>g.c.length>4);
  return R}

/* ---------- questions ---------- */
const STOP=new Set('a an and are as at be been but by can could did do does for from get had has have having how i if im in into is it its just me my no not of on or our should so than that the their them then there these they this to too us was we were what when where which who whom why will with would you your am about happen happens tell much many need want law school student students handbook say says please'.split(' '));
const stem=w=>w.replace(/['’]s$/,'').replace(/(ies)$/,'y').replace(/(sses)$/,'ss').replace(/([^s])s$/,'$1').replace(/(ing|edly|ed|ly|ment|ations?|ions?)$/,(m,x,i)=>i>3?'':m).replace(/e$/,'');
const tok=s=>(String(s).toLowerCase().replace(/[’]/g,"'").match(/[a-z]+[+]?|\d+(?:\.\d+)?/g)||[]).filter(w=>w.length>1||/[\d]/.test(w)).map(stem);
const SYN=[['retake','repeat','redo','again','twice','multiple attempts'],['fail','failed','failing','f grade','below','dismissed','deficiency'],['kicked','kick','expelled','dismissal','dismissed','dismiss','academically'],['drop','withdraw','withdrawal'],['gpa','average','grade point average','cumulative'],['absent','absence','absences','miss','missed','missing','attendance','skip','skipping'],['sick','ill','illness','emergency','medical','deferral','reschedule','rescheduled'],['accommodation','accommodations','disability','disabilities','extra time','extended'],['cheat','cheating','plagiarism','plagiarize','honor code','misconduct'],['ai','chatgpt','artificial intelligence','generative'],['graduate','graduation','degree','commencement'],['honors','honor','laude','award'],['rank','ranking'],['appeal','petition','challenge','contest'],['probation','standing','warning'],['work','job','employment','hours per week'],['credits','credit','hours','load'],['incomplete','unfinished'],['leave','absence of leave','time off'],['transfer','visiting'],['pass','pass/fail','credit/no credit'],['abroad','foreign','study elsewhere'],['tuition','financial aid','aid','refund','pay','cost'],['late','tardy','punctual'],['pregnant','parental','birth'],['religious','holiday','observance'],['laptop','computer','examplify','examsoft'],['clinic','clinical','externship','experiential'],['curve','grading range','distribution','mandatory grading'],['professor','faculty','instructor'],['write','writing','paper','seminar','scholarly'],['bar','bar exam','examiners']];
/* questions people ask in plain words, and the heading a school files the answer under */
const HEAD=[[/\b(miss|absen|skip|attend)/,/attendance/i],[/\b(sick|ill|emergency|reschedul|move my (exam|final))/,/deferral|emergenc|failure to appear/i],[/\bappeal|challenge|unfair/,/appeal/i],[/\b(drop|withdraw)/,/withdraw|dropping/i],[/\b(retak|repeat|redo)/,/repeat/i],[/\b(ai|chatgpt|claude|cheat|plagiar)/,/prohibited|misuse|plagiar|artificial/i],[/\b(work|job)\b/,/student employment/i],[/\brank/,/rank/i],[/\bincomplete/,/incomplete|j\.?d\.? grading|grading scale|^grading$/i],[/\b(leave|time off|break from)/,/leave of absence/i],[/\bprobation/,/probation/i],[/\b(dismiss|kick|expel)/,/dismissal/i],[/\b(accommodat|disab|extra time)/,/accommodation/i],[/\b(laptop|computer)/,/computer|laptop/i],[/\bhonors?\b/,/honors/i]];
let IX=null;
function index(P){const df=new Map(),d=P.map(p=>{const T=tok(p.t),H=tok(p.h),f=new Map();T.forEach(w=>f.set(w,(f.get(w)||0)+1));H.forEach(w=>f.set(w,(f.get(w)||0)+2.5));f.forEach((_,w)=>df.set(w,(df.get(w)||0)+1));return{f,n:T.length+H.length,H:new Set(H)}});IX={P,d,df,av:d.reduce((n,x)=>n+x.n,0)/Math.max(1,d.length)};return IX}
function ask(q,P){if(!IX||IX.P!==P)index(P);const raw=tok(q),ql=' '+q.toLowerCase().replace(/[^a-z0-9.+/ ]/g,' ').replace(/\s+/g,' ')+' ',W=new Map(),own=new Set();
  raw.forEach(w=>{if(!STOP.has(w)&&!STOP.has(w+'e')){W.set(w,/^(class|clas|course|cours)$/.test(w)?.35:1);own.add(w)}});(q.match(/\b[A-DF][+-]?(?=\s|$|\?)/g)||[]).forEach(()=>0);
  SYN.forEach(g=>{if(g.some(x=>ql.includes(' '+x+' ')||own.has(stem(x)))){const none=g.some(x=>own.has(stem(x))&&!IX.df.has(stem(x)));g.forEach(x=>tok(x).forEach(w=>{if(!STOP.has(w)&&(W.get(w)||0)<(none?1.2:.45))W.set(w,own.has(w)?1:none?1.2:.45)}))}});
  if(!W.size)return[];const many=/how many|how much|maximum|minimum|limit/i.test(q),N=P.length,sc=IX.d.map((x,i)=>{let s=0,hit=0;W.forEach((wt,w)=>{const f=x.f.get(w);if(!f)return;const idf=Math.log(1+(N-IX.df.get(w)+.5)/(IX.df.get(w)+.5));s+=wt*idf*f*2.2/(f+1.2*(.4+.6*x.n/IX.av));if(own.has(w))hit++;if(x.H.has(w))s+=wt*idf*.8});if((P[i].x||/graduate tax|LL\.?M/i.test(P[i].h))&&!/tax|ll\.?m/i.test(q))s*=.35;HEAD.forEach(([a,b])=>{if(a.test(ql)&&b.test(P[i].h))s*=1.9});if(many)s*=(P[i].t.match(/\b\d{1,3}\b/g)||[]).length>1||/\b(two|three|four|five|six)\b/.test(P[i].t)?1.5:.6;return[s*(1+.35*hit/Math.max(1,own.size)),i]}).filter(x=>x[0]>0).sort((a,b)=>b[0]-a[0]);
  const num=/how many|how much|what (gpa|grade|average)|minimum|maximum|deadline|when|how long|limit/i.test(q),top=sc[0]?sc[0][0]:0;
  return sc.filter(x=>x[0]>top*.45).slice(0,5).map(([s,i])=>{const p=P[i],S=sents(p).map(x=>{let v=0;new Set(tok(x.t)).forEach(w=>{if(W.has(w))v+=W.get(w)*Math.log(1+N/IX.df.get(w))});v/=Math.sqrt(8+words(x.t).length)/4;if(num&&/\d/.test(x.t))v*=1.35;if(/\b(must|may not|required|shall|dismissed|will be)\b/i.test(x.t))v*=1.12;return Object.assign(x,{v})}),mx=Math.max(...S.map(x=>x.v)),best=S.filter(x=>x.v>=mx*.72&&x.v>0).slice(0,3);/* a lead-in like “for these reasons only:” is no use without its list */const e=S.findIndex(x=>best.includes(x)&&!/[.!?;]$/.test(x.t));if(e>=0)S.slice(e+1,e+6).forEach(x=>{if(!best.includes(x))best.push(x)});best.sort((a,b)=>S.indexOf(a)-S.indexOf(b));return{s,h:p.h,p:(best[0]||p).p,pr:(best[0]||p).pr,t:S,best,i}})}
/* rules already read from the handbook that answer a question outright */
function quick(q,R){const t=q.toLowerCase(),o=[],L=k=>R.lines.filter(l=>k.includes(l.k)),v=(t.match(/\b[0-4]\.\d+\b/)||[])[0],put=(...x)=>x.filter(Boolean).forEach(y=>{if(!o.some(z=>z.q===y.q))o.push(y)});
  if(v&&/gpa|average|below|under|fall|drop/.test(t))put(...L(['prob','out','must','stand']).filter(l=>+v<=l.v&&!l.n).sort((a,b)=>a.v-b.v));
  else if(/probation/.test(t))L(['prob']).forEach(l=>put(l,...(l.then||[])));
  else if(/kick|dismiss|expel|fail out|flunk/.test(t))put(...L(['out']));else if(/good standing|stay in/.test(t))put(...L(['stand','prob']));
  if(/laude|honors at grad|graduate with honors/.test(t))put(R.honors);
  if(/credit|hours/.test(t)){if(/graduat|degree|finish|total/.test(t))put(R.need);else if(/how many|max|most|least|min|semester|take/.test(t)&&R.load)put(R.load.ft,R.load.pt)}
  if(/retake|repeat|twice|again|redo/.test(t)&&!/exam|final|midterm/.test(t))put(R.retake,R.norep);if(/(lowest|minimum|passing) grade|grade.*(pass|required)|need to pass/.test(t))put(R.reqMin,R.elMin);
  if(/worth|grade points|quality points|scale/.test(t))put(R.scale);
  if(/(required|have to take|must take|need to take)/.test(t)&&/class|course/.test(t)&&R.req)R.req.slice(0,3).forEach(g=>put({q:g.l+': '+g.c.map(c=>c.t+' ('+c.cr+')').join(', ')+'.',p:g.p,pr:g.pr}));
  return o.slice(0,4)}
const missing=q=>{if(!IX)return[];return[...new Set(String(q).match(/[A-Za-z]{3,}/g)||[])].filter(w=>{const s=stem(w.toLowerCase());return!STOP.has(w.toLowerCase())&&!IX.df.has(s)&&!SYN.some(g=>g.some(x=>stem(x)===s)&&g.some(x=>tok(x).some(y=>IX.df.has(y))))})};
/* the school named most often in the handbook */
function school(P){const n=new Map(),re=/((?:University|College) of (?:the )?[A-Z][\w.’'-]+(?:,? (?:at )?[A-Z][\w.’'-]+){0,3}? (?:(?:School|College) of (?:the )?Law|Law School)|(?:[A-Z][\w.&’'-]+ ){1,4}(?:University |College )?(?:(?:School|College) of Law|Law School))\b/g;
  P.forEach(p=>(p.t.match(re)||[]).forEach(m=>{m=m.replace(/^(?:(?:The|At|In|From|For|By|Of|All|Any|Each|An?|This|That|Your|Our|Other|Another|Welcome|If|When|Students?) )+/,'').trim();if(!/^(?:(?:School|College) of Law|Law School|American|Graduate|Evening|First|ABA|AALS)/.test(m))n.set(m,(n.get(m)||0)+1)}));
  const l=[...n].sort((a,b)=>b[1]-a[1]);return l[0]&&l[0][1]>1?l[0][0]:''}
return{school,quick,missing,ORDER,linesOf,passages,sents,rules,ask,tok,looksHead}};
