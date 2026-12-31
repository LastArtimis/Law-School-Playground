/* Notes, case briefs, the file cabinet, links, and the page each book opens to. Everything here is saved per person: nt notes, cb briefs, fl file records, ln links, app-tpls the brief templates. */
window.Library=function(sb,user,out){
'use strict';
const A=()=>window.APP,D=()=>A().D,$=i=>document.getElementById(i),pl=(n,w)=>n+' '+w+(n===1?'':'s');
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const all=k=>Object.values(D()[k]),nid=()=>A().nid(),nm=n=>n?A().nm(n):'No class',col=n=>n?A().color(n):'#6a5f7d';
const ago=t=>{const s=(Date.now()-t)/1000;return s<90?'just now':s<3600?Math.round(s/60)+' min ago':s<86400?Math.round(s/3600)+' h ago':new Date(t).toLocaleDateString([],{month:'short',day:'numeric'})};
const chip=c=>`<span class="cchip" style="--c:${col(c)}">${esc(nm(c))}</span>`;
const redraw=()=>A().draw(),tidy=s=>String(s||'').replace(/\s+/g,' ').trim();
const live=()=>A().bySem(A().classes()).filter(c=>c.on);
/* the class meeting now, or the last one worked on, so a new note starts in the right place */
function likely(){const t=A().today(),h=new Date().toTimeString().slice(0,5),e=A().on(t).find(e=>e.type==='class'&&e.start&&e.start<=h&&(e.end2||'23:59')>=h);if(e)return e.cls;const l=all('nt').concat(all('cb')).sort((a,b)=>b.ts-a.ts)[0];return l&&D()&&A().classes().some(c=>c.n===l.cls&&!A().past(c))?l.cls:(live().find(c=>!A().past(c))||{}).n||''}
const filt=(cur,id)=>`<select id="${id}" aria-label="Class">${A().clsOpts(cur,'All classes')}</select>`;
const seg=v=>`<div class="seg2 lseg">${[['notes','Notes'],['briefs','Briefs'],['cabinet','Files'],['links','Links']].map(([k,l])=>`<button data-m="to" data-id="${k}" aria-pressed="${v===k}">${l}</button>`).join('')}</div>`;
const head=(k,t,p,btns)=>`<div class="vh hero m h-${k}"><div class="ht"><h2>${t}</h2><p>${p}</p></div><div class="row" style="margin:0">${btns}</div></div>${seg(k)}`;
const svg=p=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+p+'</svg>';
const P={notes:'<path d="M6 3.500h9l4 4V20.500H6zM15 3.500v4h4M9 12h7M9 16h7"/>',briefs:'<path d="M3.500 8h17v11.500h-17zM9 8V5h6v3M3.500 13h17M12 12v2.500"/>',cabinet:'<path d="M5 3.500h14v17H5zM5 9.200h14M5 14.900h14M10.500 6.300h3M10.500 12h3M10.500 17.700h3"/>',links:'<path d="M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.700-5.700L12 7M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.700 5.700L12 17"/>',book:'<path d="M12 6c-2-1.500-5-2-8-2v14c3 0 6 .5 8 2 2-1.500 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14"/>'};
const ICO=Object.fromEntries(Object.entries(P).map(([k,v])=>[k,svg(v)]));

/* ---------- safe formatted text: only these tags survive, with no attributes except web links ---------- */
const OKT=new Set('H2 H3 H4 P DIV BR UL OL LI B STRONG I EM U MARK BLOCKQUOTE A TABLE TBODY THEAD TR TD TH HR'.split(' ')),GONE=new Set('SCRIPT STYLE TITLE HEAD META LINK IFRAME OBJECT SVG MATH TEMPLATE NOSCRIPT TEXTAREA SELECT BUTTON INPUT'.split(' '));
function clean(h){
  const doc=new DOMParser().parseFromString('<body>'+String(h||'')+'</body>','text/html');
  const go=n=>{let o='';n.childNodes.forEach(c=>{
    if(c.nodeType===3){o+=esc(c.nodeValue);return}if(c.nodeType!==1)return;let t=c.tagName.toUpperCase();if(GONE.has(t))return;let x=go(c);
    if(t==='H1')t='H2';if(t==='H5'||t==='H6')t='H4';
    if(t==='SPAN'||t==='FONT'){const s=c.style;if(/^(bold|[6-9]00)$/.test(s.fontWeight)&&x.trim())x='<b>'+x+'</b>';if(s.fontStyle==='italic'&&x.trim())x='<i>'+x+'</i>';if(/underline/.test(s.textDecoration)&&x.trim())x='<u>'+x+'</u>';const b=s.backgroundColor;if(b&&!/^(transparent|white|initial|inherit|rgba\(0, 0, 0, 0\)|rgb\(255, 255, 255\))$/.test(b)&&x.trim())x='<mark>'+x+'</mark>';o+=x;return}
    if(t==='B'&&/normal|400/.test(c.style.fontWeight)){o+=x;return}
    if(!OKT.has(t)){o+=x;return}
    if(t==='BR'||t==='HR'){o+='<'+t.toLowerCase()+'>';return}
    if(t==='A'){const u=c.getAttribute('href')||'';o+=/^https?:\/\//i.test(u)?`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${x}</a>`:x;return}
    t=t.toLowerCase();o+=`<${t}>${x}</${t}>`});return o};
  return go(doc.body)}
const words=h=>{const d=document.createElement('div');d.innerHTML=clean(h).replace(/<(\/?(p|div|li|h\d|tr|br|td|blockquote))[ >]/g,' <$1>');return tidy(d.textContent)};
const memo=new Map();const text=n=>{const k=n.id+n.ts;let m=memo.get(n.id);if(!m||m.k!==k){m={k,x:words(n.h)};memo.set(n.id,m)}return m.x};
/* formatted text to the simple blocks the Word, PDF and Google Doc writers use */
function blocks(h){const d=document.createElement('div');d.innerHTML=clean(h);const o=[];
  const inl=n=>{let s='';n.childNodes.forEach(c=>{if(c.nodeType===3)s+=c.nodeValue;else if(c.tagName==='BR')s+='\n';else if(/^(UL|OL)$/.test(c.tagName))return;else{const x=inl(c);s+=/^(B|STRONG|MARK)$/.test(c.tagName)&&x.trim()&&!/\*\*/.test(x)?'**'+x.trim()+'**'+(/\s$/.test(x)?' ':''):x}});return s};
  const push=(k,s)=>s.split('\n').forEach(x=>{if(tidy(x))o.push({k,x:tidy(x)})});
  const go=n=>{let buf='';const fl=()=>{push('p',buf);buf=''};n.childNodes.forEach(c=>{
    if(c.nodeType===3){buf+=c.nodeValue;return}const t=c.tagName;
    if(/^H[234]$/.test(t)){fl();push(t==='H2'?'h2':'h3',inl(c).replace(/\*\*/g,''))}
    else if(/^(UL|OL)$/.test(t)){fl();[...c.children].forEach(li=>{push('li',inl(li));li.querySelectorAll(':scope>ul,:scope>ol').forEach(u=>go({childNodes:[u]}))})}
    else if(t==='TR'){fl();push('p',[...c.children].map(x=>tidy(inl(x))).join('  |  '))}
    else if(/^(P|DIV|BLOCKQUOTE|TABLE|TBODY|THEAD)$/.test(t)){fl();go(c)}
    else if(t==='BR')fl();else{const w=document.createElement('div');w.append(c.cloneNode(true));buf+=inl(w)}});fl()};
  go(d);return o}

/* ---------- reading a Word or text file, on this device only ---------- */
async function readDoc(f){
  if(f.size>3e7)throw 'big';
  if(!/\.docx$/i.test(f.name))return (await f.text()).split(/\r?\n/).map(x=>{const h=x.match(/^#+\s+(.*)/),l=x.match(/^\s*[-•*]\s+(.*)/);return h?{k:'h3',x:esc(h[1])}:l?{k:'li',x:esc(l[1])}:{k:'p',x:esc(x)}});
  const b=new Uint8Array(await f.arrayBuffer()),v=new DataView(b.buffer);let e=b.length-22;while(e>=0&&v.getUint32(e,true)!==0x06054b50)e--;if(e<0)throw 'bad';
  let p=v.getUint32(e+16,true),n=v.getUint16(e+10,true),xml='';
  while(n--){const m=v.getUint16(p+10,true),cs=v.getUint32(p+20,true),nl=v.getUint16(p+28,true),xl=v.getUint16(p+30,true),cl=v.getUint16(p+32,true),off=v.getUint32(p+42,true),name=new TextDecoder().decode(b.subarray(p+46,p+46+nl));
    if(name==='word/document.xml'){const s=off+30+v.getUint16(off+26,true)+v.getUint16(off+28,true),raw=b.subarray(s,s+cs);xml=m?await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text():new TextDecoder().decode(raw);break}p+=46+nl+xl+cl}
  if(!xml)throw 'bad';const doc=new DOMParser().parseFromString(xml,'application/xml'),W='http://schemas.openxmlformats.org/wordprocessingml/2006/main',o=[];
  for(const q of doc.getElementsByTagNameNS(W,'p')){const one=(n,t)=>n&&n.getElementsByTagNameNS(W,t)[0],pr=[...q.children].find(c=>c.localName==='pPr'),st=one(pr,'pStyle'),sv=st?st.getAttributeNS(W,'val')||'':'';let s='',plain=0,bold=0;
    for(const r of q.getElementsByTagNameNS(W,'r')){let t='';for(const c of r.children)t+=c.localName==='t'?c.textContent:c.localName==='tab'?' ':c.localName==='br'?'\n':'';if(!t)continue;const rp=[...r.children].find(c=>c.localName==='rPr'),is=k=>{const x=one(rp,k);return!!x&&!/^(0|false|none)$/.test(x.getAttributeNS(W,'val')||'')};let x=esc(t).replace(/\n/g,'<br>');if(t.trim()){if(is('b')){x='<b>'+x+'</b>';bold+=t.length}else plain+=t.length;if(is('i'))x='<i>'+x+'</i>';if(is('u'))x='<u>'+x+'</u>';if(is('highlight'))x='<mark>'+x+'</mark>'}s+=x}
    s=s.replace(/<\/(b|i|u|mark)>(\s*)<\1>/g,'$2');const bul=/^(<[biu]>)?\s*[•▪◦·]\s*/;if(bul.test(s)){o.push({k:'li',x:s.replace(bul,'$1')});continue}o.push({k:/^(Heading|Title)/i.test(sv)||bold&&!plain&&bold<90&&!one(pr,'numPr')?(/^(Title|Heading1)/i.test(sv)?'h2':'h3'):one(pr,'numPr')||/list/i.test(sv)?'li':'p',x:s})}
  return o}
const toHtml=l=>{let o='',u=false;l.forEach(b=>{if((b.k==='li')!==u){u=!u;o+=u?'<ul>':'</ul>'}if(!b.x.trim()&&b.k==='p')return;o+=b.k==='li'?`<li>${b.x}</li>`:b.k==='p'?`<p>${b.x}</p>`:`<${b.k}>${b.x.replace(/<\/?b>/g,'')}</${b.k}>`});return clean(o+(u?'</ul>':''))};
function pickFile(accept,multi,f){const i=document.createElement('input');i.type='file';i.accept=accept;i.multiple=!!multi;i.onchange=()=>f([...i.files]);i.click()}
const oops=e=>toast(e==='big'?'That file is too big to turn into a note. Put it in Files instead.':'That file could not be read. Word (.docx) and text files work here.');

/* ====================================================================== NOTES */
let N={id:'',cls:'',q:''};
const noteT=n=>n.t||text(n).slice(0,60)||'Untitled note';
function noteList(){const q=N.q.toLowerCase();return all('nt').filter(n=>(!N.cls||n.cls===N.cls)&&(!q||(n.t+' '+(n.top||'')+' '+text(n)).toLowerCase().includes(q))).sort((a,b)=>(b.pin||0)-(a.pin||0)||(b.d||'').localeCompare(a.d||'')||b.ts-a.ts)}
const bit=(x,q)=>{const i=q?x.toLowerCase().indexOf(q.toLowerCase()):-1;return i>40?'…'+x.slice(i-30,i+90):x.slice(0,110)};
const nRow=n=>`<button class="nrow${n.id===N.id?' on':''}" style="--c:${col(n.cls)}" data-m="nopen" data-id="${esc(n.id)}"><b>${n.pin?'★ ':''}${esc(noteT(n))}</b><small>${esc([nm(n.cls),n.top,n.d&&A().nice(n.d,{month:'short',day:'numeric'})].filter(Boolean).join(' · '))}</small><span>${esc(bit(text(n),N.q))}</span></button>`;
function notesView(){
  const l=noteList(),n=D().nt[N.id];
  return head('notes','Notes','Class notes and reading notes, sorted by class. They save as you type.',`<button class="pri" data-m="nnew">New note</button><button data-m="nup">Upload a Word file</button>`)+
  `<div class="split${n?' has':''}"><div class="lside"><div class="lbar"><input id="nQ" type="search" placeholder="Search your notes" aria-label="Search your notes" value="${esc(N.q)}">${filt(N.cls,'nF')}</div><div class="nlist" id="nL">${noteRows(l)}</div></div><div class="lmain">${n?noteEd(n):blank('notes','Pick a note, or start a new one.')}</div></div>`}
const noteRows=l=>l.map(nRow).join('')||`<p class="emp">${all('nt').length?'No notes match.':'Your notes will be listed here.'}</p>`;
const blank=(k,t,b)=>`<div class="blank h-${k}"><p>${t}</p>${b||''}</div>`;
const TB=[['h','Heading','H'],['b','Bold','<b>B</b>'],['i','Italic','<i>I</i>'],['m','Highlight','<mark>ab</mark>'],['ul','Bullets','•'],['ol','Numbered list','1.'],['q','Quote','“ ”'],['un','Undo','↶']];
function noteEd(n){return `<div class="paper" style="--c:${col(n.cls)}"><div class="pbar"><button class="sm bk" data-m="nback">All notes</button><select data-n="cls" aria-label="Class">${A().clsOpts(n.cls,'No class')}</select><input data-n="top" placeholder="Topic" aria-label="Topic" value="${esc(n.top||'')}"><input type="date" data-n="d" aria-label="Date" value="${esc(n.d||'')}"></div>
  <input class="ptitle" data-n="t" placeholder="Title" aria-label="Title" value="${esc(n.t||'')}">
  <div class="tools" role="toolbar" aria-label="Formatting">${TB.map(([k,l,x])=>`<button data-f="${k}" title="${l}" aria-label="${l}">${x}</button>`).join('')}<button data-f="card" class="wide">Make a flash card</button></div>
  <div class="pbody" id="nB" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Note" data-ph="Start typing. Select any words and press Make a flash card to study them later.">${clean(n.h)}</div></div>
  <div class="row"><button class="sm" data-m="npin">${n.pin?'Unpin':'Pin to top'}</button><button class="sm" data-m="save" data-id="docx">Word file</button><button class="sm" data-m="save" data-id="pdf">PDF</button><button class="sm" data-m="save" data-id="gdoc">Copy for Google Docs</button><button class="sm danger" data-m="ndel">Delete</button></div>`}
function setNote(o){const n=D().nt[N.id];if(n)A().put('nt',n.id,Object.assign({},n,o),true)}
function newNote(cls,o){const id=nid();A().put('nt',id,Object.assign({cls:cls||N.cls||likely(),t:'',top:'',d:A().today(),h:''},o));N.id=id;N.q='';A().go('notes');if(!o)setTimeout(()=>{const t=document.querySelector('#v-notes .ptitle');if(t)t.focus()},50);window.logStudy({write:.05})}
function keepBody(){const b=$('nB');if(!b)return;const h=clean(b.innerHTML);if(h.length>700000){toast('This note is very long. Start a second note so it keeps saving.');return}setNote({h});const r=document.querySelector('#nL .nrow.on');if(r){const n=D().nt[N.id];r.querySelector('b').textContent=(n.pin?'★ ':'')+noteT(n);r.querySelector('span').textContent=bit(text(n),'')}}
/* list and heading commands can throw the caret back to the start of the line, so it is put back by counting letters */
function hold(b,f){const s=getSelection();if(!s.isCollapsed||!b.contains(s.anchorNode))return f();const r=document.createRange();r.setStart(b,0);r.setEnd(s.anchorNode,s.anchorOffset);let n=r.toString().length;f();if(!n)return;const w=document.createTreeWalker(b,4);let t,last;while(t=w.nextNode()){last=t;if(n<=t.length){s.collapse(t,n);return}n-=t.length}if(last)s.collapse(last,last.length)}
function fmt(k){const b=$('nB');if(!b)return;const s=getSelection();if(!s.rangeCount||!b.contains(s.anchorNode)){b.focus()}
  const x=(c,v)=>document.execCommand(c,false,v),up=t=>{let e=getSelection().anchorNode;while(e&&e!==b){if(e.tagName===t)return e;e=e.parentNode}return null};
  if(['ul','ol','h','q'].includes(k))hold(b,()=>{if(k==='ul')x('insertUnorderedList');else if(k==='ol')x('insertOrderedList');else if(k==='h')x('formatBlock',up('H3')?'P':'H3');else x('formatBlock',up('BLOCKQUOTE')?'P':'BLOCKQUOTE')});
  else if(k==='b')x('bold');else if(k==='i')x('italic');else if(k==='un')x('undo');
  else if(k==='m'){const m=up('MARK');if(m){m.replaceWith(...m.childNodes);b.normalize()}else if(!getSelection().isCollapsed){const r=getSelection().getRangeAt(0),d=document.createElement('div');d.append(r.cloneContents());x('insertHTML','<mark>'+clean(d.innerHTML).replace(/<\/?(p|div|li|ul|ol|h\d|mark)>/g,m=>/^<\/(p|div|li|h)/.test(m)?' ':'')+'</mark>')}else toast('Select some words first')}
  else if(k==='card'){const t=tidy(String(getSelection())),n=D().nt[N.id];if(!t||!b.contains(getSelection().anchorNode)){toast('Select the words for the back of the card first');return}keepBody();A().newCard(n.cls,'',t,n.top||'');return}
  keepBody()}

/* ====================================================================== CASE BRIEFS */
const SEC={facts:['Facts','What happened, in the order it happened. Mark the facts the court relied on.'],proc:['Procedural history','Who sued, what each court did, and how it got here.'],issue:['Issue','The legal question, with the key facts in it.'],hold:['Holding','The court’s answer, yes or no, and why in one line.'],rule:['Rule of the case','The rule you would carry into an exam.'],reason:['Reasoning','How the court got from the rule to the answer.'],disp:['Disposition','Affirmed, reversed, or sent back.'],comm:['Comments','Questions, and what the professor stressed.'],parties:['Parties','Who they are and which side they are on.'],relief:['Relief sought','What each side wants.'],theory:['Legal theories','The claims and defenses.'],dicta:['Dictum','What the court said but did not need to decide.'],sep:['Concurrence and dissent','Who disagreed and why.'],prof:['Why my professor assigned it','How it fits with the cases around it.'],cls:['In class','Hypotheticals and changes of facts.'],anal:['Analysis','Apply the rule to the facts.'],concl:['Conclusion','']};
const PRE=[['full','Standard brief',['rule','facts','proc','issue','hold','reason','disp','comm']],['firac','Short brief (FIRAC)',['facts','issue','rule','anal','concl']],['deep','Deep brief',['parties','relief','proc','theory','facts','issue','hold','reason','dicta','sep','rule','prof','cls']]].map(([id,n,s])=>({id,n,secs:s.map(k=>({id:k,h:SEC[k][0],hint:SEC[k][1]}))}));
const TP=()=>{const t=D().app.tpls||{};return{l:(t.l||[]).concat(PRE.filter(p=>!(t.l||[]).some(x=>x.id===p.id)&&!(t.off||[]).includes(p.id))),by:t.by||{},off:t.off||[]}};
const saveTP=o=>{const t=D().app.tpls||{};A().put('app','tpls',Object.assign({},t,o))};
const tplFor=c=>{const t=TP();return t.l.find(x=>x.id===t.by[c])||t.l.find(x=>x.id===t.by['*'])||t.l[0]||PRE[0]};
let B={id:'',cls:'',q:'',read:false,tpl:null};
const secX=(b,re)=>{const s=(b.secs||[]).find(s=>re.test(s.h)&&s.x.trim());return s?s.x.trim():''},ruleOf=b=>secX(b,/rule/i)||secX(b,/holding/i);
const bT=b=>b.t||'Untitled case',bAll=b=>[b.t,b.cite,b.court,b.yr,b.top].concat((b.secs||[]).map(s=>s.x)).join(' ');
const filled=b=>{const s=b.secs||[];return[s.filter(x=>x.x.trim()).length,s.length]};
function briefList(){const q=B.q.toLowerCase();return all('cb').filter(b=>(!B.cls||b.cls===B.cls)&&(!q||bAll(b).toLowerCase().includes(q))).sort((a,b)=>(b.star||0)-(a.star||0)||b.ts-a.ts)}
const bCard=b=>{const[f,n]=filled(b);return `<button class="case" style="--c:${col(b.cls)}" data-m="bopen" data-id="${esc(b.id)}"><small>${esc(nm(b.cls))}</small><b>${b.star?'★ ':''}${esc(bT(b))}</b><i>${esc([b.court,b.yr].filter(Boolean).join(', ')||b.cite||'')}</i><span>${esc((ruleOf(b)||'No rule written yet.').slice(0,170))}</span><em>${f===n?'Finished':f+' of '+n+' parts'}</em></button>`};
const cases=l=>l.map(bCard).join('')||blank('briefs',all('cb').length?'No briefs match.':'Your library is empty. Brief your first case and it is filed here for good.');
function briefsView(){
  if(B.tpl)return tplView();const b=D().cb[B.id];if(b)return briefEd(b);
  return head('briefs','Case briefs','Your library of cases. Each brief follows your own template, in your order.',`<button class="pri" data-m="bnew">Brief a case</button><button data-m="tpl">My template</button><button data-m="bup">Upload a brief</button>`)+
  `<div class="lbar wide"><input id="bQ" type="search" placeholder="Search by case, rule or fact" aria-label="Search your briefs" value="${esc(B.q)}">${filt(B.cls,'bF')}</div><div class="cases" id="bL">${cases(briefList())}</div>`}
function briefEd(b){const n=(b.secs||[]).length;
  return `<div class="row" style="margin:0 0 14px"><button data-m="bback">All briefs</button><div class="seg2"><button data-m="bmode" data-id="" aria-pressed="${!B.read}">Write</button><button data-m="bmode" data-id="1" aria-pressed="${B.read}">Read</button></div><button data-m="bcard">Make a flash card from the rule</button></div>
  <article class="paper brief" style="--c:${col(b.cls)}">${B.read?`<div class="bhead">${chip(b.cls)}<h2>${esc(bT(b))}</h2><p>${esc([b.cite,b.court,b.yr].filter(Boolean).join(' · '))}</p></div>${b.secs.filter(s=>s.x.trim()).map(s=>`<section class="bsec"><h3>${esc(s.h)}</h3><div class="pre">${esc(s.x)}</div></section>`).join('')||'<p class="emp">Nothing written yet.</p>'}`:
  `<div class="pbar"><select data-b2="cls" aria-label="Class">${A().clsOpts(b.cls,'No class')}</select><input data-b2="top" placeholder="Topic" aria-label="Topic" value="${esc(b.top||'')}"></div><input class="ptitle" data-b2="t" placeholder="Case name, such as Palsgraf v. Long Island R.R." aria-label="Case name" value="${esc(b.t||'')}"><div class="pbar three"><input data-b2="cite" placeholder="Citation" aria-label="Citation" value="${esc(b.cite||'')}"><input data-b2="court" placeholder="Court" aria-label="Court" value="${esc(b.court||'')}"><input data-b2="yr" placeholder="Year" aria-label="Year" inputmode="numeric" value="${esc(b.yr||'')}"></div>
  <div id="bS">${b.secs.map((s,i)=>`<section class="bsec" data-i="${i}"><div class="bsh"><label for="bs${i}">${esc(s.h)}</label><span><button class="ib2" data-m="sup" data-i="${i}" ${i?'':'disabled'} aria-label="Move ${esc(s.h)} up">↑</button><button class="ib2" data-m="sdn" data-i="${i}" ${i<n-1?'':'disabled'} aria-label="Move ${esc(s.h)} down">↓</button></span></div><textarea id="bs${i}" data-s2="${i}" rows="2" placeholder="${esc(s.hint||'')}">${esc(s.x)}</textarea></section>`).join('')}</div><div class="row"><button class="sm" data-m="sadd">Add a part</button><label class="inl">Template <select data-b2="tpl">${TP().l.map(t=>`<option value="${esc(t.id)}" ${t.id===(b.tpl||'')?'selected':''}>${esc(t.n)}</option>`).join('')}</select></label></div>`}</article>
  <div class="row"><button class="sm" data-m="bstar">${b.star?'Remove star':'Star it'}</button><button class="sm" data-m="save" data-id="docx">Word file</button><button class="sm" data-m="save" data-id="pdf">PDF</button><button class="sm" data-m="save" data-id="gdoc">Copy for Google Docs</button><button class="sm danger" data-m="bdel">Delete</button></div>`}
function tplView(){const t=B.tpl;
  return `<div class="row" style="margin:0 0 14px"><button data-m="tback">Back to briefs</button></div><div class="vh hero h-briefs"><div class="ht"><h2>My brief template</h2><p>Drag a part by its handle, or use the arrows. Rename anything. New briefs follow this order.</p></div></div>
  <div class="g2"><div class="panel"><label for="tN">Template name</label><input id="tN" value="${esc(t.n)}"><div id="tL" class="tl">${t.secs.map((s,i)=>`<div class="tr" data-i="${i}"><span class="grip" data-grip aria-hidden="true">⠿</span><div><input data-th="${i}" value="${esc(s.h)}" aria-label="Name of part ${i+1}"><input class="hint" data-tq="${i}" value="${esc(s.hint||'')}" placeholder="Reminder to yourself" aria-label="Reminder for ${esc(s.h)}"></div><button class="ib2" data-m="tup" data-i="${i}" ${i?'':'disabled'} aria-label="Move ${esc(s.h)} up">↑</button><button class="ib2" data-m="tdn" data-i="${i}" ${i<t.secs.length-1?'':'disabled'} aria-label="Move ${esc(s.h)} down">↓</button><button class="ib2" data-m="trm" data-i="${i}" aria-label="Remove ${esc(s.h)}">×</button></div>`).join('')}</div>
  <label for="tA">Add a part</label><select id="tA"><option value="">Choose one, or make your own</option>${Object.keys(SEC).filter(k=>!t.secs.some(s=>s.h===SEC[k][0])).map(k=>`<option value="${k}">${esc(SEC[k][0])}</option>`).join('')}<option value="own">My own part</option></select>
  <div class="row"><button class="pri" data-m="tsave">Save my template</button></div></div>
  <div><div class="panel"><h3>Start from</h3>${TP().l.map(x=>`<div class="li"><div class="tx"><b>${esc(x.n)}</b><small>${esc(x.secs.map(s=>s.h).join(', '))}</small></div><button class="sm" data-m="tuse" data-id="${esc(x.id)}">Open</button></div>`).join('')}</div>
  <div class="panel"><h3>Use it for</h3><p class="sub">Professors want different things, so each class can have its own.</p><select id="tC" aria-label="Class for this template">${A().clsOpts(t.for||'','Every class')}</select></div></div></div>`}
const freshSecs=t=>t.secs.map(s=>({h:s.h,hint:s.hint||'',x:''}));
function newBrief(cls,o){const c=cls||B.cls||likely(),t=tplFor(c),id=nid();A().put('cb',id,Object.assign({cls:c,t:'',cite:'',court:'',yr:'',top:'',tpl:t.id,secs:freshSecs(t)},o));B.id=id;B.read=false;B.tpl=null;B.q='';A().go('briefs');if(!o)setTimeout(()=>{const i=document.querySelector('#v-briefs .ptitle');if(i)i.focus()},50);window.logStudy({write:.05})}
const curB=()=>D().cb[B.id];
function setB(o,now){const b=curB();if(b)A().put('cb',b.id,Object.assign({},b,o),!now)}
/* moving a brief to another template keeps every part that has words in it */
function reTpl(b,t){const left=b.secs.slice(),secs=freshSecs(t).map(s=>{const i=left.findIndex(x=>x.h.toLowerCase()===s.h.toLowerCase());if(i>=0)s.x=left.splice(i,1)[0].x;return s});return secs.concat(left.filter(s=>s.x.trim()))}
const ALIAS=[[/^(black.?letter |case )?rule|rule (of|for)/i,'Rule of the case'],[/fact/i,'Facts'],[/proc|posture|history/i,'Procedural history'],[/issue|question/i,'Issue'],[/hold/i,'Holding'],[/reason|rationale/i,'Reasoning'],[/analysis|application/i,'Analysis'],[/dispo|judgment|outcome/i,'Disposition'],[/dict/i,'Dictum'],[/dissent|concur|separate/i,'Concurrence and dissent'],[/comment|notes/i,'Comments'],[/part(y|ies)/i,'Parties'],[/relief/i,'Relief sought'],[/theor/i,'Legal theories'],[/conclu/i,'Conclusion'],[/class/i,'In class']];
/* sorts a brief someone already wrote into its parts by looking for lines that name one */
function sortBrief(lines,name){const o={t:'',cite:'',court:'',yr:'',secs:[]};let cur=null;const un=h=>h.replace(/<br>/g,'\n').replace(/<[^>]+>/g,'').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"');
  lines.forEach(b=>un(b.x).split('\n').forEach((x,j)=>{const t=x.trim();if(!t)return;
    const m=t.match(/^(?:[IVX\d]+[.)]\s*)?([A-Za-z][A-Za-z’' /()-]{2,44}?)\s*(?:[:—–]\s*|$)(.*)$/),h=m&&(t.includes(':')||b.k!=='p'||t.length<34)?m[1].trim():'';
    if(h&&/^(case( name)?|name|title)$/i.test(h)&&m[2]){o.t=o.t||m[2];return}if(h&&/^cit(e|ation)$/i.test(h)&&m[2]){o.cite=m[2];return}if(h&&/^court$/i.test(h)&&m[2]){o.court=m[2];return}if(h&&/^(date|year)$/i.test(h)&&m[2]){o.yr=(m[2].match(/\d{4}/)||[m[2]])[0];return}
    const a=h&&h.split(' ').length<6&&ALIAS.find(r=>r[0].test(h));
    if(a){const nmx=a[1];cur=o.secs.find(s=>s.h===nmx);if(!cur){cur={h:nmx,hint:'',x:''};o.secs.push(cur)}else if(m[2]||cur.x)cur.x+='\n'+h+': ';if(m[2])cur.x+=m[2];return}
    if(!cur){if(!o.t&&/\bv\.?\s/.test(t)&&t.length<140){o.t=t;return}cur={h:'Comments',hint:'',x:''};o.secs.push(cur)}
    cur.x+=(cur.x?'\n':'')+(b.k==='li'&&!j?'• ':'')+t}));
  if(!o.t)o.t=name.replace(/\.\w+$/,'').replace(/[_]+/g,' ');return o}
function takeBrief(o){const c=B.cls||likely(),t=tplFor(c);newBrief(c,Object.assign(o,{tpl:t.id,secs:reTpl(o,t)}));const i=B.id;toast('Sorted into your template. Check each part.','Wrong file? Delete',()=>{A().drop('cb',i);B.id='';redraw();toast('Brief deleted')})}

/* ====================================================================== FILE CABINET */
let F={cls:'*',q:'',busy:''};const MAXF=50*1048576;
const size=n=>n<1e6?Math.max(1,Math.round(n/1024))+' KB':(n/1048576).toFixed(n<1e7?1:0)+' MB';
const kind=n=>(String(n).match(/\.([a-z0-9]{1,5})$/i)||[0,'file'])[1].toUpperCase();
const fIn=c=>all('fl').filter(f=>c==='*'||f.cls===c);
function cabinetView(){const q=F.q.toLowerCase(),l=all('fl').filter(f=>q?(f.n+' '+(f.fold||'')+' '+nm(f.cls)).toLowerCase().includes(q):F.cls==='*'||f.cls===F.cls),used=all('fl').reduce((n,f)=>n+f.size,0);
  const ds=live().filter(c=>!A().past(c)||fIn(c.n).length||F.cls===c.n),fo={};l.sort((a,b)=>b.ts-a.ts).forEach(f=>{const k=F.cls==='*'||q?nm(f.cls)+(f.fold?' / '+f.fold:''):f.fold||'Loose papers';(fo[k]=fo[k]||[]).push(f)});
  return head('cabinet','File cabinet','Books, slides, handouts and old exams, in a drawer for each class. Only you can open them.',`<button class="pri" data-m="fup">Upload files</button>`)+
  `<div class="cab"><div class="drawers" role="group" aria-label="Drawers">${[{n:'*',l:'Everything',c:'var(--accent)'}].concat(ds.map(c=>({n:c.n,l:nm(c.n),c:c.color})),[{n:'',l:'General',c:'#6a5f7d'}]).map(d=>`<button class="drawer" style="--c:${d.c}" data-m="fdr" data-id="${esc(d.n)}" aria-pressed="${F.cls===d.n}"><span>${esc(d.l)}</span><i></i><small>${fIn(d.n).length}</small></button>`).join('')}</div>
  <div class="inside"><div class="lbar wide"><input id="fQ" type="search" placeholder="Search your files" aria-label="Search your files" value="${esc(F.q)}"></div><div class="dropz" id="fZ" data-m="fup">${F.busy?`<b>${esc(F.busy)}</b><span>Keep this page open.</span><button type="button" class="sm" data-m="fstop">Stop, that is the wrong one</button>`:`<b>Drop files here</b><span>or press to choose. Up to 50 MB each: PDF, Word, slides, pictures, recordings.</span>`}</div><div id="fL">${Object.keys(fo).map(k=>`<h3 class="fold">${esc(k)}</h3>${fo[k].map(fRow).join('')}`).join('')||'<p class="emp">'+(q?'No files match.':'This drawer is empty.')+'</p>'}</div><p class="sub">${size(used)} used</p></div></div>`}
const fRow=f=>`<div class="frow"><span class="ft" style="--c:${col(f.cls)}">${esc(kind(f.n))}</span><button class="fn" data-m="fopen" data-id="${esc(f.id)}"><b>${esc(f.n)}</b><small>${esc([size(f.size),ago(f.at),f.by?'read by '+A().nice(f.by,{month:'short',day:'numeric'}):''].filter(Boolean).join(' · '))}</small></button><button class="sm" data-m="fed" data-id="${esc(f.id)}">Edit</button><button class="sm danger" data-m="frm" data-id="${esc(f.id)}" aria-label="Delete ${esc(f.n)}">Delete</button></div>`;
const wipe=async f=>{const {error}=await sb.storage.from('files').remove([f.path]).then(r=>r,x=>({error:x}));if(error){toast('That did not work. '+f.n+' is still there.');return false}if(D().ev['f'+f.id])A().drop('ev','f'+f.id);A().drop('fl',f.id);return true};
async function upload(files,cls){
  if(F.busy)return toast('An upload is still going.');let ok=0,bad='';const put=[];F.stop=0;const c=cls==null?(F.cls==='*'?likely():F.cls):cls;
  for(let i=0;i<files.length&&!F.stop;i++){const f=files[i];if(f.size>MAXF){bad=f.name+' is over 50 MB. Save it as a smaller PDF, or keep it in Google Drive and add a link.';continue}
    F.busy='Uploading '+(files.length>1?(i+1)+' of '+files.length+': ':'')+f.name;if(A().view()==='cabinet')redraw();
    const id=nid(),path=user.id+'/'+id+'/'+(f.name.normalize('NFKD').replace(/[^\w.() -]+/g,'').trim().slice(-90)||'file');
    const {error}=await sb.storage.from('files').upload(path,f,{contentType:f.type||'application/octet-stream',cacheControl:'3600'}).then(r=>r,e=>({error:e}));
    if(error){console.error(error);bad=/exceeded|quota|too large/i.test(error.message||'')?f.name+' is too big for the space left.':f.name+' did not upload. Check your connection and try again.'}
    else{A().put('fl',id,{cls:c,n:f.name,size:f.size,type:f.type||'',path,fold:'',at:Date.now()});ok++;put.push(id)}}
  F.busy='';if(A().view()==='cabinet'||A().view()==='book')redraw();const undo=async()=>{let n=0;for(const i of put)if(D().fl[i]&&await wipe(D().fl[i]))n++;if(['cabinet','book'].includes(A().view()))redraw();return n};if(F.stop){F.stop=0;await undo();return toast('Stopped. Nothing was kept.')}if(bad)return toast(bad);toast(pl(ok,'file')+' filed'+(c?' in '+nm(c):''),'Wrong file? Delete',async()=>{if(await undo())toast(ok>1?'Files deleted':'File deleted')})}
async function openF(f){const w=window.open('','_blank');if(w)w.opener=null;const {data,error}=await sb.storage.from('files').createSignedUrl(f.path,3600).then(r=>r,e=>({error:e}));if(error||!data){if(w)w.close();return toast('That file did not open. Check your connection and try again.')}if(w)w.location=data.signedUrl;else location.href=data.signedUrl}
function fileForm(f){A().dialog(`<h3>File details</h3><label for="gN">Name</label><input id="gN" value="${esc(f.n)}"><label for="gC">Drawer</label><select id="gC">${A().clsOpts(f.cls,'General')}</select><label for="gF">Folder</label><input id="gF" list="gL" value="${esc(f.fold||'')}" placeholder="Slides, Old exams, Readings"><datalist id="gL">${[...new Set(all('fl').map(x=>x.fold).filter(Boolean).concat(['Readings','Slides','Handouts','Old exams','Outlines','Syllabus']))].map(x=>`<option value="${esc(x)}">`).join('')}</datalist><label for="gB">Read it by</label><input type="date" id="gB" value="${esc(f.by||'')}"><p class="sub" style="margin-top:6px">A date here also goes on your calendar.</p><div class="row"><button type="button" class="pri" data-ok>Save</button><button type="button" data-no>Cancel</button><button type="button" class="danger" data-rm>Delete file</button></div>`);
  const q=k=>$('dlg').querySelector(k);q('[data-no]').onclick=A().shut;
  q('[data-ok]').onclick=()=>{const o=Object.assign({},f,{n:$('gN').value.trim()||f.n,cls:$('gC').value,fold:$('gF').value.trim(),by:$('gB').value}),ev='f'+f.id;if(o.by)A().put('ev',ev,{type:'reading',title:'Read '+o.n.replace(/\.\w{1,5}$/,''),cls:o.cls,date:o.by,days:[]});else if(D().ev[ev])A().drop('ev',ev);A().put('fl',f.id,o);A().shut();redraw()};
  q('[data-rm]').onclick=async e=>{if(!A().sure(e.target,'Tap again to delete for good'))return;if(!await wipe(f))return;A().shut();redraw();toast('File deleted')}}
/* used before an account or its work is erased, because files live outside the database */
async function wipeFiles(){const s=sb.storage.from('files'),paths=new Set(all('fl').map(f=>f.path));for(let o=0;;o+=100){const {data,error}=await s.list(user.id,{limit:100,offset:o});if(error)throw error;for(const d of data){const r=await s.list(user.id+'/'+d.name,{limit:100});if(r.error)throw r.error;r.data.forEach(x=>paths.add(user.id+'/'+d.name+'/'+x.name))}if(data.length<100)break}
  const p=[...paths];for(let i=0;i<p.length;i+=100){const {error}=await s.remove(p.slice(i,i+100));if(error)throw error}}

/* ====================================================================== LINKS */
const WEBL=[['Research',[['Westlaw','https://lawschool.westlaw.com','Cases, statutes, KeyCite'],['Lexis','https://www.lexisnexis.com/lawschool','Cases, statutes, Shepard’s'],['Bloomberg Law','https://www.bloomberglaw.com','Dockets and news'],['HeinOnline','https://heinonline.org','Law reviews']]],['Free law',[['Google Scholar','https://scholar.google.com','Free case search'],['Cornell LII','https://www.law.cornell.edu','Codes, rules, plain definitions'],['CourtListener','https://www.courtlistener.com','Opinions and dockets'],['Oyez','https://www.oyez.org','Supreme Court audio'],['Congress.gov','https://www.congress.gov','Federal bills and laws'],['govinfo','https://www.govinfo.gov','Official federal documents']]],['Study help',[['CALI lessons','https://www.cali.org','Free if your school is a member'],['Justia','https://www.justia.com','Case summaries']]],['Where I write',[['Google Drive','https://drive.google.com','Docs and folders'],['New Google Doc','https://docs.google.com/document/create','Blank page'],['OneDrive','https://onedrive.live.com','Word files']]]];
const host=u=>{try{return new URL(u).hostname.replace(/^www\./,'')}catch(e){return u}};
const HUE=['#2f62d9','#0a8066','#c23a7e','#8a4fd0','#b8322e','#007e9c','#9a5a12'],hue=s=>HUE[[...s].reduce((n,c)=>n+c.charCodeAt(0),0)%HUE.length];
const tile=(t,u,s,c,ed)=>`<div class="ltile"><a href="${esc(u)}" target="_blank" rel="noopener noreferrer"><span class="ll" style="--c:${c}">${esc((t.match(/[A-Za-z0-9]/)||['?'])[0].toUpperCase())}</span><span><b>${esc(t)}</b><small>${esc(s)}</small></span></a>${ed||''}</div>`;
const own=l=>tile(l.t,l.u,l.cls?nm(l.cls):host(l.u),l.cls?col(l.cls):hue(l.t),`<button class="sm" data-m="led" data-id="${esc(l.id)}">Edit</button>`);
function linksView(){const h=(D().app.links||{}).hide||[],mine=all('ln').sort((a,b)=>a.t.localeCompare(b.t));
  return head('links','Links','One press to Westlaw, Lexis, and everywhere else you work. They open in a new tab with your own sign-in.',`<button class="pri" data-m="ladd">Add a link</button>`)+
  (window.WEB&&WEB.pages.hb?WEB.pages.hb.tiles():'')+[...new Set(mine.map(l=>l.g).filter(Boolean))].sort().map(g=>`<h3 class="fold">${esc(g)}</h3><div class="ltiles">${mine.filter(l=>l.g===g).map(own).join('')}</div>`).join('')+`<h3 class="fold">My links</h3><div class="ltiles">${mine.filter(l=>!l.g).map(own).join('')||'<p class="emp">Add your school’s Canvas page, your casebook, a shared outline. Anything with a web address.</p>'}</div>`+
  WEBL.map(([g,l])=>{const v=l.filter(x=>!h.includes(x[0]));return v.length?`<h3 class="fold">${g}</h3><div class="ltiles">${v.map(([t,u,s])=>tile(t,u,s,hue(t),`<button class="ib2" data-m="lhide" data-id="${esc(t)}" aria-label="Hide ${esc(t)}">×</button>`)).join('')}</div>`:''}).join('')+(h.length?`<div class="row"><button class="sm" data-m="lshow">Bring back ${pl(h.length,'hidden link')}</button></div>`:'')}
function linkForm(l,cls){A().dialog(`<h3>${l?'Edit link':'Add a link'}</h3><label for="hU">Web address</label><input id="hU" inputmode="url" value="${esc(l?l.u:'')}" placeholder="Paste it here"><label for="hT">Name</label><input id="hT" value="${esc(l?l.t:'')}" placeholder="My school’s Canvas"><label for="hC">Class</label><select id="hC">${A().clsOpts(l?l.cls:cls||'','All classes')}</select><p class="err" id="cE" hidden></p><div class="row"><button type="button" class="pri" data-ok>Save</button><button type="button" data-no>Cancel</button>${l?'<button type="button" class="danger" data-rm>Delete</button>':''}</div>`);
  const q=k=>$('dlg').querySelector(k);q('[data-no]').onclick=A().shut;if(l)q('[data-rm]').onclick=()=>{A().drop('ln',l.id);A().shut();redraw()};
  q('[data-ok]').onclick=()=>{let u=$('hU').value.trim();if(u&&!/^[a-z]+:/i.test(u))u='https://'+u;let ok=false;try{ok=/^https?:$/.test(new URL(u).protocol)&&/\./.test(host(u))}catch(e){}if(!ok){$('cE').hidden=false;$('cE').textContent='That does not look like a web address. Copy it from the top of the page you want.';return}A().put('ln',l?l.id:nid(),{g:l&&l.g||'',t:$('hT').value.trim()||host(u),u,cls:$('hC').value});A().shut();redraw();toast('Link saved')}}

/* ====================================================================== THE PAGE A BOOK OPENS TO */
let K='';try{K=sessionStorage.getItem('desk_book')||''}catch(e){}
function book(n,el){const calm=matchMedia('(prefers-reduced-motion:reduce)').matches,go=()=>{K=n;try{sessionStorage.setItem('desk_book',n)}catch(e){}A().go('book');const s=document.querySelector('.spread');if(s&&!calm)s.classList.add('opening')};if(!el||calm)return go();el.classList.add('pull');setTimeout(go,230)}
function bookView(){const c=A().classes().find(x=>x.n===K);if(!c)return '<p class="emp">Pick a book from your shelf.</p><div class="row"><button data-m="to" data-id="today">Go to my shelf</button></div>';
  const t=A().today(),tl=A().tally(K),g=A().gold(K),nt=all('nt').filter(n=>n.cls===K).sort((a,b)=>b.ts-a.ts),cb=all('cb').filter(b=>b.cls===K).sort((a,b)=>b.ts-a.ts),fl=fIn(K).sort((a,b)=>b.at-a.at),ln=all('ln').filter(l=>l.cls===K),q=LB.cards().filter(x=>x.cls===K).length;
  const mt=Object.values(D().ev).filter(e=>e.type==='class'&&e.cls===K&&(!e.until||e.until>=t)),up=Object.values(D().ev).filter(e=>e.cls===K&&!(e.days||[]).length&&(e.end||e.date)>=t).sort((a,b)=>a.date<b.date?-1:1).slice(0,5),td=A().openTd().filter(x=>x.cls===K).slice(0,5),DW=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const T=[['notes','Notes',nt.length,nt.length===1?'note':'notes'],['briefs','Case briefs',cb.length,cb.length===1?'case':'cases'],['cards','Flash cards',tl.due||tl.n,tl.due?'due now':'cards'],['practice','Practice',q,'questions'],['cabinet','Files',fl.length,fl.length===1?'file':'files'],['exam','Exam center','','Sit a timed exam']];
  return `<div class="row" style="margin:0 0 12px"><button data-m="to" data-id="today">Back to my shelf</button><button data-m="kedit">Change the cover</button></div>
  <div class="spread" style="--c:${c.color};--g:${g/100}"><div class="cover p-${A().patOf(c)}"><span class="pt"></span><div class="cem">${A().emSvg(A().emb(c))}</div><small>${esc(A().semL(c)||'')}</small><h2>${esc(A().nm(K))}</h2><p>${esc(c.prof?'Professor '+c.prof:'')}</p><div class="gbar" role="img" aria-label="${g}% gold"><i></i></div><span class="gl">${tl.n?g+'% gold':'Add cards to start turning this book gold'}</span></div>
  <div class="page"><div class="meet">${mt.map(e=>`<span>${(e.days||[]).map(d=>DW[d]).join(' and ')}${e.start?', '+A().clock(e.start)+(e.end2?' to '+A().clock(e.end2):''):''}${e.loc?' · '+esc(e.loc):''}</span>`).join('')||(c.meet?`<span>${esc(c.meet)}</span>`:A().past(c)?'':'<button class="link" data-m="kmeet">Add class times</button>')}</div><div class="ktiles">${T.map(([k,l,n,s])=>`<button data-m="kgo" data-id="${k}"><b>${l}</b><span>${n!==''?`<em>${n}</em> `:''}${s}</span></button>`).join('')}</div><div class="row"><button class="pri" data-m="knote">New note</button><button data-m="kbrief">Brief a case</button><button data-m="kup">Upload a file</button></div></div></div>
  <div class="g2" style="margin-top:16px"><div><div class="panel"><h3>Latest notes</h3>${nt.slice(0,4).map(nRow).join('')||'<p class="emp">No notes for this class yet.</p>'}</div><div class="panel"><h3>Cases</h3>${cb.length?`<div class="cases two">${cb.slice(0,4).map(bCard).join('')}</div>`:'<p class="emp">No case briefs for this class yet.</p>'}</div></div>
  <div><div class="panel"><h3>Dates and to-dos</h3>${up.map(e=>`<div class="li"><span class="when">${A().nice(e.date,{month:'short',day:'numeric'})}</span><div class="tx"><b>${esc(e.title)}</b></div></div>`).join('')}${td.map(x=>`<div class="li"><span class="when">${x.d?A().nice(x.d,{month:'short',day:'numeric'}):'To do'}</span><div class="tx"><b>${esc(x.t)}</b></div></div>`).join('')}${up.length+td.length?'':'<p class="emp">Nothing coming up.</p>'}<div class="row"><button class="sm" data-m="kdate">Add a date</button></div></div><div class="panel"><h3>Files and links</h3>${fl.slice(0,4).map(fRow).join('')}${ln.map(l=>`<div class="li"><div class="tx"><a href="${esc(l.u)}" target="_blank" rel="noopener noreferrer"><b>${esc(l.t)}</b></a><small>${esc(host(l.u))}</small></div></div>`).join('')}${fl.length+ln.length?'':'<p class="emp">Put the syllabus and casebook here.</p>'}<div class="row"><button class="sm" data-m="klink">Add a link</button></div></div></div></div>`}
const quick=()=>`<div class="quick">${[['nnew','notes','Write a note'],['bnew','briefs','Brief a case'],['fupq','cabinet','Upload a file'],['links','links','Westlaw, Lexis and links']].map(([m,k,l])=>`<button class="h-${k}" data-q="${m}"><span class="hi">${ICO[k]}</span>${l}</button>`).join('')}</div>`;

/* ---------- find anything ---------- */
function find(){A().dialog('<h3>Find anything</h3><input id="fa" type="search" placeholder="A case, a rule, a file, a date" aria-label="Find anything" autocomplete="off"><div id="fr" style="min-height:220px;margin-top:10px"></div><div class="row"><button type="button" data-no>Close</button></div>');
  $('dlg').querySelector('[data-no]').onclick=A().shut;const box=$('fr');let hits=[];const go=i=>{const h=hits[i];if(h){A().shut();h[3]()}};
  const run=()=>{const q=$('fa').value.trim().toLowerCase();hits=[];if(q.length<2){box.innerHTML='<p class="emp">Searches your notes, briefs, files, cards, dates and links.</p>';return}
    const add=(l,ty,f)=>l.slice(0,6).forEach(x=>hits.push([ty].concat(f(x)))),has=s=>String(s).toLowerCase().includes(q);
    add(A().classes().filter(c=>has(A().ttl(c)+' '+(c.prof||''))),'Class',c=>[A().nm(c.n),c.prof||'',()=>book(c.n)]);
    add(all('cb').filter(b=>has(bAll(b))),'Case brief',b=>[bT(b),nm(b.cls),()=>{B.id=b.id;B.tpl=null;B.read=true;A().go('briefs')}]);
    add(all('nt').filter(n=>has(n.t+' '+text(n))),'Note',n=>[noteT(n),bit(text(n),q),()=>{N.id=n.id;A().go('notes')}]);
    add(Object.values(D().wd).filter(d=>has(d.t+' '+d.q+' '+JSON.stringify(d.sec))),'Writing',d=>[d.t,nm(d.cls),()=>WEB.pages.write.to({v:'edit',id:d.id})]);
    add(all('fl').filter(f=>has(f.n+' '+(f.fold||''))),'File',f=>[f.n,nm(f.cls),()=>{F.cls=f.cls;F.q='';A().go('cabinet')}]);
    add(Object.values(D().ev).filter(e=>has(e.title||'')),'Date',e=>[e.title,A().nice(e.date),()=>A().evForm(e)]);
    add(all('ln').filter(l=>has(l.t+l.u)),'Link',l=>[l.t,host(l.u),()=>window.open(l.u,'_blank','noopener')]);
    add(A().allCards().filter(c=>has(c.t+' '+c.b)),'Flash card',c=>[c.t.slice(0,90),nm(c.cls)+(c.sec?' · '+c.sec:''),()=>A().study({cls:c.cls,ids:[c.id]})]);
    if(WEB.pages.hb&&WEB.pages.hb.state().v&&q.length>3)hits.push(['Handbook','Ask your handbook: '+$('fa').value.trim(),'Its own words, with the page',(t=>()=>WEB.pages.hb.ask(t))($('fa').value)]);
    box.innerHTML=hits.map((h,i)=>`<button type="button" class="hit" data-h="${i}"><small>${h[0]}</small><b>${esc(h[1])}</b><span>${esc(h[2])}</span></button>`).join('')||'<p class="emp">Nothing found.</p>'};
  $('fa').oninput=run;$('fa').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();go(0)}};box.onclick=e=>{const b=e.target.closest('[data-h]');if(b)go(+b.dataset.h)};run();$('fa').focus()}

/* ---------- presses ---------- */
const swap=(l,i,j)=>{const a=l.slice(),x=a.splice(i,1)[0];a.splice(j,0,x);return a};
function act(m,b){const id=b.dataset.id,i=+b.dataset.i,n=D().nt[N.id],c=curB(),t=B.tpl;({
  to:()=>A().go(id),nnew:()=>newNote(),nopen:()=>{N.id=id;A().go('notes')},nback:()=>{N.id='';redraw()},npin:()=>{A().put('nt',n.id,Object.assign({},n,{pin:n.pin?0:1}));redraw()},
  ndel:()=>{if(!A().sure(b,'Tap again to delete'))return;const o=n;A().drop('nt',n.id);N.id='';redraw();toast('Note deleted','Undo',()=>{A().put('nt',o.id,o);N.id=o.id;redraw()})},
  nup:()=>pickFile('.docx,.txt,.md',1,async l=>{const w=[];for(const f of l)try{newNote('',{t:f.name.replace(/\.\w+$/,''),h:toHtml(await readDoc(f))});w.push(N.id)}catch(e){oops(e);return}toast(pl(l.length,'note')+' added','Wrong file? Delete',()=>{w.forEach(i=>A().drop('nt',i));N.id='';redraw();toast(w.length>1?'Notes deleted':'Note deleted')})}),
  bnew:()=>newBrief(),bopen:()=>{B.id=id;B.tpl=null;B.read=false;A().go('briefs')},bback:()=>{B.id='';redraw()},bmode:()=>{B.read=!!id;redraw()},bstar:()=>{setB({star:c.star?0:1},1);redraw()},
  bdel:()=>{if(!A().sure(b,'Tap again to delete'))return;const o=c;A().drop('cb',o.id);B.id='';redraw();toast('Brief deleted','Undo',()=>{A().put('cb',o.id,o);redraw()})},
  bcard:()=>{const r=ruleOf(c);if(!r){toast('Write the rule first');return}A().newCard(c.cls,'What is the rule from '+bT(c)+'?',r,c.top||'Cases')},
  bup:()=>pickFile('.docx,.txt,.md',0,async l=>{try{takeBrief(sortBrief(await readDoc(l[0]),l[0].name))}catch(e){oops(e)}}),
  sup:()=>{setB({secs:swap(c.secs,i,i-1)},1);redraw()},sdn:()=>{setB({secs:swap(c.secs,i,i+1)},1);redraw()},
  sadd:()=>{A().dialog('<h3>Add a part</h3><label for="aP">Name</label><input id="aP" placeholder="Policy"><div class="row"><button type="button" class="pri" data-ok>Add</button><button type="button" data-no>Cancel</button></div>');$('dlg').querySelector('[data-no]').onclick=A().shut;$('dlg').querySelector('[data-ok]').onclick=()=>{const h=$('aP').value.trim();if(!h)return;setB({secs:curB().secs.concat({h,hint:'',x:''})},1);A().shut();redraw()}},
  tpl:()=>{const x=tplFor(B.cls);B.tpl=JSON.parse(JSON.stringify(x));B.tpl.for=B.cls;redraw();scrollTo(0,0)},tuse:()=>{const x=TP().l.find(x=>x.id===id);B.tpl=JSON.parse(JSON.stringify(x));redraw()},tback:()=>{B.tpl=null;redraw()},
  tup:()=>{t.secs=swap(t.secs,i,i-1);redraw()},tdn:()=>{t.secs=swap(t.secs,i,i+1);redraw()},trm:()=>{t.secs.splice(i,1);redraw()},
  tsave:()=>{if(!t.secs.length)return toast('Keep at least one part');const cls=$('tC').value,o={id:PRE.some(p=>p.id===t.id)?'t'+nid():t.id,n:$('tN').value.trim()||'My template',secs:t.secs.filter(s=>s.h.trim())},s=D().app.tpls||{};if(PRE.some(p=>p.id===t.id&&p.n===o.n))o.n='My '+o.n.toLowerCase();saveTP({l:[o].concat((s.l||[]).filter(x=>x.id!==o.id)),by:Object.assign({},s.by,{[cls||'*']:o.id})});B.tpl=null;redraw();toast('Saved. New briefs'+(cls?' for '+nm(cls):'')+' use it.')},
  fup:()=>pickFile('',1,l=>upload(l)),fdr:()=>{F.cls=id;F.q='';redraw()},fopen:()=>openF(D().fl[id]),fed:()=>fileForm(D().fl[id]),fstop:()=>{F.stop=1;F.busy='Stopping';redraw()},frm:async()=>{if(!A().sure(b,'Tap again'))return;if(await wipe(D().fl[id])){redraw();toast('File deleted')}},
  ladd:()=>linkForm(),led:()=>linkForm(D().ln[id]),lhide:()=>{const l=D().app.links||{};A().put('app','links',{hide:(l.hide||[]).concat(id)});redraw()},lshow:()=>{A().put('app','links',{hide:[]});redraw()},
  kedit:()=>A().classForm(A().classes().find(x=>x.n===K)),knote:()=>newNote(K),kbrief:()=>newBrief(K),kup:()=>pickFile('',1,l=>upload(l,K)),klink:()=>linkForm(null,K),kdate:()=>A().evForm({cls:K}),kmeet:()=>A().evForm({cls:K,type:'class',title:A().ttl(A().classes().find(x=>x.n===K))}),
  kgo:()=>{if(id==='notes'){N.cls=K;N.id='';N.q=''}else if(id==='briefs'){B.cls=K;B.id='';B.tpl=null;B.q=''}else if(id==='cabinet'){F.cls=K;F.q=''}else if(id==='cards')return A().openLib(K);else if(id==='practice')LB.setClass(K);A().go(id)},
  save:()=>{if(A().view()==='notes'){keepBody();const x=D().nt[N.id];out(id,noteT(x),[nm(x.cls),x.top,x.d&&A().nice(x.d)].filter(Boolean).join(' · '),blocks(x.h),b)}else out(id,bT(c),[nm(c.cls),c.cite,c.court,c.yr].filter(Boolean).join(' · '),briefBlocks(c),b)}
}[m]||(()=>{}))()}
const lines=x=>String(x).split('\n').map(tidy).filter(Boolean).map(t=>/^[•*-]\s/.test(t)?{k:'li',x:t.slice(2)}:{k:'p',x:t});
const briefBlocks=b=>(b.secs||[]).filter(s=>s.x.trim()).flatMap(s=>[{k:'h3',x:s.h}].concat(lines(s.x)));
function click(e){const f=e.target.closest('[data-f]');if(f){fmt(f.dataset.f);return}const a=e.target.closest('.pbody a');if(a&&(e.ctrlKey||e.metaKey||!a.closest('[contenteditable=true]')))return;const b=e.target.closest('[data-m]');if(b)act(b.dataset.m,b)}
const grow=t=>{t.style.height='auto';t.style.height=Math.max(64,t.scrollHeight+2)+'px'};
function input(e){const t=e.target,d=t.dataset,ch=e.type==='change',keep=(id,f)=>{const p=t.selectionStart;f();const x=$(id);if(x&&document.activeElement!==x){x.focus();x.setSelectionRange(p,p)}};
  /* a redraw makes the box being typed in report one last change, after things may have moved. Every edit already arrived as an input, so late ones are dropped */
  if(ch&&(/^(TEXTAREA)$/.test(t.tagName)||t.tagName==='INPUT'&&t.type!=='date'))return;
  if(t.id==='nB')keepBody();
  else if(d.n){if(!ch)setNote({[d.n]:t.value});if(ch&&(d.n==='cls'||d.n==='d')){t.blur();redraw()}else if(d.n==='t'){const r=document.querySelector('#nL .nrow.on b');if(r)r.textContent=t.value||'Untitled note'}}
  else if(d.b2==='tpl'){if(ch){const x=TP().l.find(x=>x.id===t.value);setB({tpl:x.id,secs:reTpl(curB(),x)},1);t.blur();redraw()}}
  else if(d.b2){if(!ch)setB({[d.b2]:t.value});if(ch&&d.b2==='cls'){t.blur();redraw()}}
  else if(d.s2!=null){const s=curB().secs.slice();s[+d.s2]=Object.assign({},s[+d.s2],{x:t.value});setB({secs:s});grow(t)}
  else if(d.th!=null)B.tpl.secs[+d.th].h=t.value;else if(d.tq!=null)B.tpl.secs[+d.tq].hint=t.value;else if(t.id==='tN')B.tpl.n=t.value;else if(t.id==='tC')B.tpl.for=t.value;
  else if(t.id==='tA'&&ch&&t.value){const s=SEC[t.value];B.tpl.secs.push(s?{id:t.value,h:s[0],hint:s[1]}:{id:nid(),h:'New part',hint:''});t.blur();redraw();const l=document.querySelectorAll('[data-th]');if(!s)l[l.length-1].select()}
  else if(t.id==='nQ'){N.q=t.value;$('nL').innerHTML=noteRows(noteList())}else if(t.id==='bQ'){B.q=t.value;$('bL').innerHTML=cases(briefList())}else if(t.id==='fQ'){keep('fQ',()=>{F.q=t.value;redraw()})}
  else if(ch&&t.id==='nF'){N.cls=t.value;N.id='';t.blur();redraw()}else if(ch&&t.id==='bF'){B.cls=t.value;t.blur();redraw()}}
/* pasted text keeps headings, bold and lists, and loses everything else */
document.addEventListener('paste',e=>{if(!e.target.closest||!e.target.closest('#nB'))return;const d=e.clipboardData,h=d.getData('text/html');if(!h)return;e.preventDefault();document.execCommand('insertHTML',false,clean(h))});
document.addEventListener('mousedown',e=>{if(e.target.closest&&e.target.closest('[data-f]'))e.preventDefault()});
/* dragging a template part by its handle */
document.addEventListener('pointerdown',e=>{const g=e.target.closest&&e.target.closest('[data-grip]');if(!g||!B.tpl)return;e.preventDefault();e.stopPropagation();const row=g.closest('.tr'),L=$('tL');row.classList.add('drag');
  const mv=x=>{const o=[...L.children].find(r=>r!==row&&x.clientY>r.getBoundingClientRect().top&&x.clientY<r.getBoundingClientRect().bottom);if(o){const a=[...L.children];a.indexOf(o)>a.indexOf(row)?o.after(row):o.before(row)}},up=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);removeEventListener('pointercancel',up);B.tpl.secs=[...L.children].map(r=>B.tpl.secs[+r.dataset.i]);redraw()};
  addEventListener('pointermove',mv);addEventListener('pointerup',up);addEventListener('pointercancel',up)},true);
['dragover','drop'].forEach(k=>addEventListener(k,e=>{if(!e.dataTransfer||![...e.dataTransfer.types].includes('Files'))return;e.preventDefault();const v=A()&&A().view();if(k==='drop'&&(v==='cabinet'||v==='book'))upload([...e.dataTransfer.files],v==='book'?K:null)}));
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-q]');if(!b)return;const q=b.dataset.q;if(q==='links')A().go('links');else if(q==='fupq'){F.cls='*';A().go('cabinet')}else if(q==='nnew')newNote();else newBrief()});
const page=(k,l,draw,x)=>Object.assign({k,l,ic:P[k],draw,open(){},click,input,after2(){if(k==='briefs')document.querySelectorAll('.bsec textarea').forEach(grow)}},x);
const SETS={
  notes:{l:'Notes',n:c=>all('nt').filter(x=>!c||x.cls===c).length,u:'note',make:c=>all('nt').filter(x=>!c||x.cls===c).sort((a,b)=>(a.cls||'').localeCompare(b.cls||'')||(a.d||'').localeCompare(b.d||'')).flatMap(n=>[{k:'h2',x:noteT(n)},{k:'meta',x:[nm(n.cls),n.top,n.d&&A().nice(n.d)].filter(Boolean).join(' · ')}].concat(blocks(n.h).map(b=>b.k==='h2'?{k:'h3',x:b.x}:b)))},
  briefs:{l:'Case briefs',n:c=>all('cb').filter(x=>!c||x.cls===c).length,u:'brief',make:c=>all('cb').filter(x=>!c||x.cls===c).sort((a,b)=>bT(a).localeCompare(bT(b))).flatMap(b=>[{k:'h2',x:bT(b)},{k:'meta',x:[nm(b.cls),b.cite,b.court,b.yr].filter(Boolean).join(' · ')}].concat(briefBlocks(b)))}};
return{views:[page('notes','Notes',notesView,{after:'calendar'}),page('briefs','Case briefs',briefsView,{after:'notes',open(){B.tpl=null}}),page('cabinet','File cabinet',cabinetView,{after:'briefs'}),page('links','Links',linksView,{after:'cabinet'}),page('book','Class page',bookView,{hid:1})],quick,find,book,note:n=>newNote(n),notes:n=>{N.cls=n;N.id='';N.q='';A().go('notes')},briefs:n=>{B.cls=n;B.id='';B.tpl=null;B.q='';A().go('briefs')},wipeFiles,SETS,t:{clean,blocks,sortBrief,readDoc,toHtml,reTpl}}};
