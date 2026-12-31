/* The writing editor used by Notes: toolbar, undo and redo, links, click menu, tables, checklists and charts.
   It only draws and changes the page. library.js owns what gets saved, and its clean() decides which tags survive.
   Charts are stored as <figure data-ch="{json}"> and drawn from that each time, so a saved note never holds drawing code. */
window.Editor=function(o){
'use strict';
const A=()=>window.APP,$=i=>document.getElementById(i),esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const toast=(m,a,f)=>window.toast(m,a,f),mac=/Mac|iPhone|iPad/.test(navigator.platform||''),KEY=mac?'⌘':'Ctrl+';
const S=d=>`<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const I={un:'<path d="M9 5L4 10l5 5M4 10h10a6 6 0 0 1 0 12h-3"/>',re:'<path d="M15 5l5 5-5 5M20 10H10a6 6 0 0 0 0 12h3"/>',m:'<path d="M9 14l-3 3v2h4l2-2M9 14l8-9 3.500 3.500-8.500 8zM4 22h16"/>',ul:'<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.500" cy="6" r=".8"/><circle cx="4.500" cy="12" r=".8"/><circle cx="4.500" cy="18" r=".8"/>',ol:'<path d="M10 6h10M10 12h10M10 18h10M3.500 4.500L5 4v5M3.500 14.500c.4-1.500 2.800-1.300 2.500.3-.2 1-2.500 2.200-2.500 3.200h2.700"/>',ck:'<path d="M4 5h5v5H4zM4 15l2 2 4-4M13 7.500h7M13 16h7"/>',link:'<path d="M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.700-5.700L12 7M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.700 5.700L12 17"/>',plus:'<path d="M12 5v14M5 12h14"/>',more:'<circle cx="5" cy="12" r="1.200"/><circle cx="12" cy="12" r="1.200"/><circle cx="19" cy="12" r="1.200"/>',tb:'<path d="M4 5h16v14H4zM4 10h16M4 14.500h16M10 5v14"/>',ch:'<path d="M4 20h16M7 20v-7M12 20V6M17 20v-10"/>',card:'<path d="M7 4h13v11H7zM4 8v12h13"/>',hr:'<path d="M4 12h16"/>',case:'<path d="M12 4v16M7 20h10M5 7h14M5 7l-3 7h6zM19 7l-3 7h6z"/>',send:'<path d="M4 12h13M12 6l6 6-6 6"/>',day:'<path d="M5 6h14v14H5zM5 10h14M9 3v4M15 3v4"/>'};
const HL=[['','Yellow'],['g','Green'],['b','Blue'],['p','Pink'],['o','Orange'],['v','Purple'],['t','Teal'],['r','Red']];
const btn=(k,l,x,c)=>`<button type="button" data-f="${k}" title="${l}" aria-label="${l}"${c?` class="${c}"`:''}>${x}</button>`;
const bar=()=>`<div class="etb" role="toolbar" aria-label="Writing tools">${btn('un','Undo ('+KEY+'Z)',S(I.un))}${btn('re','Redo ('+KEY+(mac?'Shift+Z':'Y')+')',S(I.re))}<select id="eSt" aria-label="Text style" title="Text style"><option value="P">Normal text</option><option value="H2">Title</option><option value="H3">Heading</option><option value="H4">Subheading</option><option value="BLOCKQUOTE">Quote</option></select>${btn('b','Bold ('+KEY+'B)','<b>B</b>')}${btn('i','Italic ('+KEY+'I)','<i>I</i>')}${btn('u','Underline ('+KEY+'U)','<u>U</u>')}${btn('m','Highlight',S(I.m))}${btn('ul','Bullets',S(I.ul))}${btn('ol','Numbered list',S(I.ol))}${btn('link','Link ('+KEY+'K)',S(I.link))}${btn('ins','Insert a table, chart or checklist',S(I.plus)+'<span>Insert</span>','wd')}${btn('more','More',S(I.more))}</div>`;

let busy=false,b=null,id='',H=null,last=0,keepR=null,hot=null,onLink=null;
/* ---------- where the cursor is, as a path that survives a redraw ---------- */
const path=(n,k)=>{const p=[];while(n&&n!==b){p.unshift([].indexOf.call(n.parentNode.childNodes,n));n=n.parentNode}return p.concat(k)};
const spot=p=>{let n=b;for(let i=0;i<p.length-1;i++){if(!n.childNodes[p[i]])return[n,Math.min(p[i],n.childNodes.length)];n=n.childNodes[p[i]]}const k=p[p.length-1];return[n,Math.min(k,n.nodeType===3?n.length:n.childNodes.length)]};
const inside=()=>{const s=getSelection();return !!(b&&s.rangeCount&&b.contains(s.anchorNode)&&b.contains(s.focusNode))};
const where=()=>{if(!inside())return null;const r=getSelection().getRangeAt(0);return{a:path(r.startContainer,r.startOffset),z:path(r.endContainer,r.endOffset)}};
function put(w){if(!w)return;const s=getSelection(),r=document.createRange();r.setStart(...spot(w.a));r.setEnd(...spot(w.z));s.removeAllRanges();s.addRange(r)}
const caretIn=(n,end)=>{const s=getSelection(),r=document.createRange();r.selectNodeContents(n);r.collapse(!end);s.removeAllRanges();s.addRange(r)};
/* a menu or a box takes the cursor away; this puts it back where it was */
function back(){if(inside()&&document.activeElement===b)return;b.focus({preventScroll:true});if(!inside()||keepR){if(keepR)put(keepR);else caretIn(b,true)}}
const up=(sel,n)=>{n=n||(inside()?getSelection().getRangeAt(0).startContainer:null);if(!n)return null;if(n.nodeType!==1)n=n.parentElement;const x=n&&n.closest(sel);return x&&b.contains(x)&&x!==b?x:null};

/* ---------- undo and redo: a copy of the note after each change, with the cursor ---------- */
const shot=()=>({h:b.innerHTML,w:where()});
function start(){const h=b.innerHTML;if(!H||H.id!==id)H={id,l:[{h,w:null}],i:0};else if(H.l[H.i].h!==h){H.l.length=H.i+1;H.l.push({h,w:null});H.i++}last=0}
function note(kind){if(H.l[H.i].h===b.innerHTML){H.l[H.i].w=where()||H.l[H.i].w;return}
  const t=Date.now(),join=kind==='type'&&last&&t-last<900&&H.i===H.l.length-1&&H.i>0;last=kind==='type'?t:0;
  if(join)H.l[H.i]=shot();else{H.l.length=H.i+1;H.l.push(shot());H.i++}
  let size=H.l.reduce((n,x)=>n+x.h.length,0);while(H.l.length>2&&(H.l.length>200||size>12e6)){size-=H.l.shift().h.length;H.i--}}
function step(d){const n=H.i+d;if(n<0||n>=H.l.length)return;const from=H.l[H.i];H.i=n;last=0;b.innerHTML=H.l[n].h;b.focus({preventScroll:true});put(H.l[n].w||from.w&&d<0&&null||{a:[0],z:[0]});hideB();o.save();state();
  const s=getSelection();if(s.rangeCount){let e=s.anchorNode;e=e&&e.nodeType===3?e.parentElement:e;if(e&&e!==b&&e.scrollIntoView){const r=e.getBoundingClientRect();if(r.top<90||r.bottom>innerHeight-40)e.scrollIntoView({block:'center'})}}}
/* every change made by a button ends here */
function done(){busy=false;tidyUp();note('do');o.save();state()}
const run=(c,v)=>document.execCommand(c,false,v);

/* moves pieces of the page about without losing the cursor */
function still(f){const s=getSelection(),k=inside()?[s.anchorNode,s.anchorOffset,s.focusNode,s.focusOffset]:null;f();if(k&&b.contains(k[0])&&b.contains(k[2]))try{s.setBaseAndExtent(...k)}catch(e){}}
/* keeps a line to type on after a table, chart or line, and boxes that can hold the cursor */
const BLK=/^(P|DIV|H[1-6]|UL|OL|BLOCKQUOTE|TABLE|FIGURE|HR)$/;
/* words sitting loose on the page get a paragraph of their own */
function wrapUp(){const s=getSelection(),at=s.anchorNode===b?b.childNodes[s.anchorOffset]||b.lastChild:null;let p=null,go=null;still(()=>{[...b.childNodes].forEach(n=>{if(n.nodeType===1&&BLK.test(n.tagName)){p=null;return}if(n.nodeType===3&&!n.nodeValue.trim()&&!p){if(b.childNodes.length>1&&n!==s.anchorNode)n.remove();return}if(!p){p=document.createElement('p');n.before(p)}if(n===at)go=p;p.append(n)})});if(go)caretIn(go,true)}
function tidyUp(){if(!busy&&[...b.childNodes].some(n=>n.nodeType!==1||!BLK.test(n.tagName)))wrapUp();
  if(b.querySelector('p:empty,ul>ul,ul>ol,ol>ul,ol>ol,p>ul,p>ol'))still(()=>{b.querySelectorAll('p>ul,p>ol').forEach(l=>{const p=l.parentNode;if(p.textContent===l.textContent)p.replaceWith(l);else{p.after(l)}});b.querySelectorAll('ul>ul,ul>ol,ol>ul,ol>ol').forEach(l=>{const p=l.previousElementSibling;if(p&&p.tagName==='LI')p.append(l)});b.querySelectorAll('p:empty').forEach(p=>p.remove())});
  const l=b.lastElementChild;if(l&&/^(TABLE|FIGURE|HR)$/.test(l.tagName)&&(!l.nextSibling||!l.nextSibling.nodeValue||!l.nextSibling.nodeValue.trim()))b.append(para());
  b.querySelectorAll('td:empty,th:empty').forEach(c=>c.append(document.createElement('br')));b.classList.toggle('em',!b.textContent.trim()&&!b.querySelector('table,figure,hr,ul,ol,blockquote,h2,h3,h4')&&b.children.length<2)}
const para=()=>{const p=document.createElement('p');p.append(document.createElement('br'));return p};
/* the piece of the page the cursor is in, one level under the note */
function block(){if(!inside())return b.lastChild;let n=getSelection().getRangeAt(0).endContainer;if(n===b)return b.childNodes[Math.max(0,getSelection().getRangeAt(0).endOffset-1)]||null;while(n.parentNode!==b)n=n.parentNode;return n}
function place(el){back();const x=block();if(x&&x.nodeType===1&&/^(P|DIV)$/.test(x.tagName)&&!x.textContent.trim()&&!x.querySelector('table,figure'))x.replaceWith(el);else if(x)x.after(el);else b.append(el);if(!el.nextElementSibling)el.after(para())}

/* ---------- highlight: wraps the words themselves, so lists and headings stay as they are ---------- */
function pieces(){const r=getSelection().getRangeAt(0),w=document.createTreeWalker(b,4),l=[];let n;while(n=w.nextNode())if(r.intersectsNode(n)&&!n.parentElement.closest('figure'))l.push(n);
  let a=r.startContainer,ao=r.startOffset,z=r.endContainer,zo=r.endOffset;
  return l.map(t=>{let x=t;if(t===z&&zo<x.length)x.splitText(zo);if(t===a){if(ao>=x.length)return null;if(ao)x=x.splitText(ao)}else if(t===z&&!zo)return null;return x}).filter(x=>x&&x.nodeValue.trim())}
function strip(t){let m;while(m=t.parentElement.closest('mark')){if(!b.contains(m))return;[[r=>{r.setStartBefore(m);r.setEndBefore(t)},f=>m.before(f)],[r=>{r.setStartAfter(t);r.setEndAfter(m)},f=>m.after(f)]].forEach(([set,add])=>{const r=document.createRange();set(r);const f=r.extractContents();if(f.textContent)add(f)});m.replaceWith(...m.childNodes)}}
function paint(c){back();const s=getSelection();if(s.isCollapsed){const m=up('mark');if(!m||c!=='x'){toast('Select some words first');return}s.selectAllChildren(m)}
  const l=pieces();if(!l.length)return;l.forEach(t=>{strip(t);if(c!=='x'){const m=document.createElement('mark');if(c)m.className=c;t.replaceWith(m);m.append(t)}});
  const r=document.createRange();r.setStart(l[0],0);r.setEnd(l[l.length-1],l[l.length-1].length);s.removeAllRanges();s.addRange(r);done()}

/* ---------- links ---------- */
const URLX=/^(https?:\/\/|www\.)[^\s<>"]+\.[^\s<>"]{2,}$/i;
function addr(u){u=String(u||'').trim();if(!u||/\s/.test(u))return'';if(/^[^@/\s]+@[^@/\s]+\.[a-z]{2,}$/i.test(u))return'mailto:'+u;if(!/^[a-z][a-z0-9+.-]*:/i.test(u))u='https://'+u;try{const x=new URL(u);return x.protocol==='mailto:'||/^https?:$/.test(x.protocol)&&/\./.test(x.hostname)?x.href:''}catch(e){return''}}
const anchor=(u,t)=>{const a=document.createElement('a');a.href=u;a.target='_blank';a.rel='noopener noreferrer';a.textContent=t;return a};
function setLink(){const a=onLink||up('a');if(a&&a.dataset.r){toast('This opens something of yours. Remove it first to link somewhere else.');return}back();keepR=where();const s=getSelection(),t=a?a.textContent:String(s).trim(),many=!a&&/\n/.test(String(s).trim());hideB();
  const f=A().dialog(`<h3>${a?'Change this link':'Add a link'}</h3>${many?'':`<label for="eT">Words to show</label><input id="eT" value="${esc(t)}" placeholder="Rule 801 on Cornell">`}<label for="eU">Web address</label><input id="eU" inputmode="url" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="Paste the address here" value="${esc(a?a.getAttribute('href'):URLX.test(t)?t:'')}"><p class="err" id="eE" hidden>That does not look like a web address. Copy it from the top of the page you want.</p><div class="row"><button type="button" class="pri" data-ok>${a?'Save':'Add link'}</button><button type="button" data-no>Cancel</button>${a?'<button type="button" class="danger" data-rm>Remove link</button>':''}</div>`);
  const q=x=>f.querySelector(x);setTimeout(()=>$('eU')&&$('eU').focus(),30);q('[data-no]').onclick=()=>{A().shut();back()};if(a)q('[data-rm]').onclick=()=>{A().shut();unlink(a)};
  q('[data-ok]').onclick=()=>{const u=addr($('eU').value);if(!u){$('eE').hidden=false;return}const w=$('eT')?$('eT').value.trim():'';A().shut();back();
    if(a){a.href=u;if(w&&w!==a.textContent)a.textContent=w;caretIn(a,true);done();return}
    const s=getSelection();if(!s.isCollapsed&&(!w||w===t)){run('createLink',u);b.querySelectorAll('a').forEach(x=>{x.target='_blank';x.rel='noopener noreferrer'});s.collapseToEnd()}
    else{const r=s.getRangeAt(0);r.deleteContents();const x=anchor(u,w||u.replace(/^(https?:\/\/(www\.)?|mailto:)/,'').replace(/\/$/,''));r.insertNode(x);const sp=document.createTextNode('\u00a0');x.after(sp);s.collapse(sp,1);if(x.parentNode===b){const p=document.createElement('p');x.before(p);p.append(x,sp);s.collapse(sp,1)}}
    done()}}
function unlink(a){const p=a.parentNode,f=a.firstChild;a.replaceWith(...a.childNodes);if(f&&b.contains(f)){const s=getSelection();b.focus({preventScroll:true});s.collapse(f,f.nodeType===3?f.length:0)}p.normalize();hideB();done()}
/* a web address typed or pasted on its own becomes a link by itself */
function auto(){const s=getSelection(),n=s.anchorNode;if(!s.isCollapsed||!n||n.nodeType!==3||n.parentElement.closest('a'))return;const m=n.nodeValue.slice(0,s.anchorOffset).match(/(\S+)$/);if(!m)return;const w=m[1].replace(/[.,;:!?)]+$/,'');if(!URLX.test(w))return;const u=addr(w);if(!u)return;
  const at=s.anchorOffset-m[1].length,off=s.anchorOffset-at-w.length,t=n.splitText(at),rest=t.splitText(w.length),x=anchor(u,w);t.replaceWith(x);s.collapse(rest,off)}

/* ---------- tables ---------- */
const PRE=[['Compare cases',['','Facts','Holding','Why it came out that way'],['Case 1','Case 2']],['Elements and facts',['Element','Facts that help','Facts that hurt'],['1.','2.','3.']],['Both sides',['Issue','Argument for','Argument against'],['','','']]];
function table(rows,cols,head,first){const t=document.createElement('table'),bd=document.createElement('tbody');t.append(bd);for(let r=0;r<rows;r++){const tr=document.createElement('tr');for(let c=0;c<cols;c++){const d=document.createElement(r?'td':'th'),x=r?(c?'':(first||[])[r-1]):(head||[])[c];if(x)d.textContent=x;else d.append(document.createElement('br'));tr.append(d)}bd.append(tr)}
  place(t);const go=head?[...t.querySelectorAll('td,th')].find(c=>!c.textContent)||t.querySelector('th'):t.querySelector('th');caretIn(go);done();show()}
const cell=()=>up('td,th');
function tableForm(){keepR=where()||keepR;let R=3,C=3;const f=A().dialog(`<h3>Add a table</h3><p class="sub">Tap a size, or start from one that is already labeled.</p><div class="egr" id="eG" role="group" aria-label="Table size">${Array.from({length:30},(_,i)=>`<button type="button" data-r="${(i/6|0)+1}" data-c="${i%6+1}" aria-label="${(i/6|0)+1} rows, ${i%6+1} columns"></button>`).join('')}</div><p id="eGt" class="eg1"></p><div class="row"><button type="button" class="pri" data-ok>Add table</button><button type="button" data-no>Cancel</button></div><h4>Ready made</h4><div class="stack">${PRE.map((p,i)=>`<button type="button" data-p="${i}"><b>${p[0]}</b><br><small>${p[1].filter(Boolean).join(', ')}</small></button>`).join('')}</div>`);
  const g=$('eG'),pt=()=>{g.querySelectorAll('button').forEach(x=>x.classList.toggle('on',+x.dataset.r<=R&&+x.dataset.c<=C));$('eGt').textContent=R+(R>1?' rows, ':' row, ')+C+(C>1?' columns':' column')};pt();
  g.onclick=e=>{const x=e.target.closest('button');if(x){R=+x.dataset.r;C=+x.dataset.c;pt()}};g.onpointerover=e=>{const x=e.target.closest('button');if(x&&e.pointerType==='mouse'){R=+x.dataset.r;C=+x.dataset.c;pt()}};g.ondblclick=()=>f.querySelector('[data-ok]').click();
  f.querySelector('[data-no]').onclick=()=>{A().shut();back()};f.querySelector('[data-ok]').onclick=()=>{A().shut();table(R,C)};f.querySelectorAll('[data-p]').forEach(x=>x.onclick=()=>{const p=PRE[+x.dataset.p];A().shut();table(p[2].length+1,p[1].length,p[1],p[2])})}
function tab(k){back();const c=cell();if(!c)return;const tr=c.parentNode,t=c.closest('table'),i=c.cellIndex,rows=[...t.rows],ri=rows.indexOf(tr),mk=g=>{const x=document.createElement(g);x.append(document.createElement('br'));return x};let to=null;
  if(k==='ra'||k==='rb'){const n=document.createElement('tr');for(let q=0;q<tr.cells.length;q++)n.append(mk('td'));tr[k==='ra'?'before':'after'](n);if(k==='ra'&&!ri&&tr.cells[0].tagName==='TH'){n.replaceChildren(...[...tr.cells].map(()=>mk('th')));[...tr.cells].forEach(x=>{const d=document.createElement('td');d.append(...x.childNodes);x.replaceWith(d)})}to=n.cells[Math.min(i,n.cells.length-1)]}
  else if(k==='cl'||k==='cr'){rows.forEach(r=>{const at=r.cells[Math.min(i,r.cells.length-1)],n=mk(at?at.tagName:'td');if(at)at[k==='cl'?'before':'after'](n);else r.append(n);if(r===tr)to=n})}
  else if(k==='dr'){const near=rows[ri+1]||rows[ri-1];tr.remove();if(!near)return rmTable(t);to=near.cells[Math.min(i,near.cells.length-1)]}
  else if(k==='dc'){rows.forEach(r=>{if(r.cells[i])r.cells[i].remove();if(!r.cells.length)r.remove()});if(!t.rows.length)return rmTable(t);const r=t.rows[Math.min(ri,t.rows.length-1)];to=r.cells[Math.min(i,r.cells.length-1)]}
  else if(k==='dt')return rmTable(t);
  if(to)caretIn(to);done();show()}
function rmTable(t){const n=t.nextElementSibling||t.previousElementSibling;t.remove();if(n)caretIn(n);hideB();done();toast('Table deleted','Undo',()=>step(-1))}
function hop(back1){const c=cell(),l=[...c.closest('table').querySelectorAll('td,th')],i=l.indexOf(c)+(back1?-1:1);if(i<0)return;if(l[i]){caretIn(l[i],true);show()}else{tab('rb');const r=cell();if(r)caretIn(r.parentNode.cells[0])}}

/* ---------- charts ---------- */
const PIE=6,num=v=>{const x=parseFloat(String(v).replace(/[$,%\s]/g,''));return isFinite(x)?x:null},say=v=>(Math.round(v*100)/100).toLocaleString('en-US');
function read(f){try{return Editor.chart(f.getAttribute('data-ch'))}catch(e){return null}}
const isCase=f=>f.hasAttribute('data-cb');
function draw(f){if(isCase(f)){f.contentEditable='false';f.className='cbx';f.innerHTML=o.box(f.getAttribute('data-cb'),f.getAttribute('data-t')||'');return}const c=read(f);if(!c){f.remove();return}f.contentEditable='false';f.innerHTML=picture(c,Math.max(240,Math.min(680,(f.clientWidth||b.clientWidth||600)-4)))+`<div class="ecb"><button type="button" data-ec="ed">Change chart</button><button type="button" data-ec="rm" class="danger">Delete chart</button></div>`}
const drawAll=()=>{if(b)b.querySelectorAll('figure[data-ch],figure[data-cb]').forEach(draw)};
function picture(c,W){const v=c.r.map(x=>x[1]),un=c.u||'',val=x=>un==='$'?(x<0?'-$':'$')+say(Math.abs(x)):say(x)+un,cap=c.t?`<figcaption>${esc(c.t)}</figcaption>`:'';if(!v.length)return cap+'<p class="emp">No numbers yet.</p>';
  if(c.k==='pie'){let l=c.r.filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1]);const sum=l.reduce((n,x)=>n+x[1],0);if(!sum)return cap+'<p class="emp">A pie needs numbers above zero.</p>';if(l.length>PIE)l=l.slice(0,PIE-1).concat([['Everything else',l.slice(PIE-1).reduce((n,x)=>n+x[1],0)]]);let a=-Math.PI/2;const P=t=>[(90+86*Math.cos(t)).toFixed(2),(90+86*Math.sin(t)).toFixed(2)];
    const sl=l.map(([n,x],i)=>{const z=a+x/sum*2*Math.PI,tip=`<title>${esc(n)}: ${esc(val(x))}</title>`,o=l.length===1?`<circle cx="90" cy="90" r="86" class="es${i}">${tip}</circle>`:`<path class="es${i}" d="M90 90L${P(a)}A86 86 0 ${z-a>Math.PI?1:0} 1 ${P(z)}Z">${tip}</path>`;a=z;return o}).join('');
    return cap+`<div class="epi"><svg viewBox="0 0 180 180" role="img" aria-label="${esc(c.t||'Pie chart')}">${sl}</svg><ul>${l.map(([n,x],i)=>`<li><i class="es${i}"></i><span>${esc(n)}</span><b>${esc(val(x))}</b><small>${Math.round(x/sum*100)}%</small></li>`).join('')}</ul></div>`}
  if(c.k==='line'){const h=230,L=8,R=8,T=26,B=34,lo=Math.min(0,...v),hi=Math.max(0,...v)||1,n=v.length,X=i=>n<2?W/2:L+24+i*(W-L-R-48)/(n-1),Y=x=>T+(hi-x)/(hi-lo||1)*(h-T-B),every=Math.ceil(n/Math.max(2,Math.floor(W/84))),pts=v.map((x,i)=>X(i).toFixed(1)+','+Y(x).toFixed(1)),cut=s=>s.length>12?s.slice(0,11)+'…':s;
    return cap+`<svg class="eln" viewBox="0 0 ${W} ${h}" width="${W}" height="${h}" role="img" aria-label="${esc((c.t||'Line chart')+': '+c.r.map(x=>x[0]+' '+val(x[1])).join(', '))}"><path class="ax" d="M${L} ${Y(0).toFixed(1)}H${W-R}"/>${[.5,1].map(q=>`<path class="gr" d="M${L} ${Y(hi*q).toFixed(1)}H${W-R}"/>`).join('')}<polyline points="${pts.join(' ')}"/>${v.map((x,i)=>`<circle cx="${X(i).toFixed(1)}" cy="${Y(x).toFixed(1)}" r="4.500"><title>${esc(c.r[i][0])}: ${esc(val(x))}</title></circle>${i%every?'':`<text class="v" x="${X(i).toFixed(1)}" y="${(Y(x)-11).toFixed(1)}">${esc(val(x))}</text><text x="${X(i).toFixed(1)}" y="${h-10}">${esc(cut(c.r[i][0]))}</text>`}`).join('')}</svg>`}
  const lo=Math.min(0,...v),hi=Math.max(0,...v),sp=hi-lo||1;return cap+`<div class="ebr">${c.r.map(([n,x])=>`<div><span>${esc(n)}</span><p><i class="${x<0?'neg':''}" style="left:${((Math.min(0,x)-lo)/sp*100).toFixed(2)}%;width:${(Math.abs(x)/sp*100).toFixed(2)}%"></i></p><b>${esc(val(x))}</b></div>`).join('')}</div>`}
function chartForm(f,seed){keepR=where()||keepR;const c=f?read(f):seed||{t:'',k:'bar',u:'',r:[['',''],['',''],['','']]};
  const F=A().dialog(`<h3>${f?'Change this chart':'Add a chart'}</h3><div class="seg2" id="eK">${[['bar','Bars'],['line','Line'],['pie','Pie']].map(([k,l])=>`<button type="button" data-k="${k}">${l}</button>`).join('')}</div><label for="eN">Title</label><input id="eN" value="${esc(c.t)}" placeholder="Hours I studied each week"><label for="eUn">Numbers are</label><select id="eUn">${[['','Plain numbers'],['%','Percent'],['$','Dollars'],[' h','Hours'],[' min','Minutes']].map(([v,l])=>`<option value="${v}"${v===c.u?' selected':''}>${l}</option>`).join('')}</select><label>What to show</label><div id="eR" class="erw"></div><button type="button" class="sm" id="eA">Add a row</button><figure class="ech pv" id="eP" aria-live="polite"></figure><p class="err" id="eE" hidden>Give at least one row a name and a number.</p><div class="row"><button type="button" class="pri" data-ok>${f?'Save chart':'Add chart'}</button><button type="button" data-no>Cancel</button></div>`),q=x=>F.querySelector(x);
  const rw=(a,v)=>{const d=document.createElement('div');d.innerHTML=`<input aria-label="Name" placeholder="Name" value="${esc(a)}"><input aria-label="Number" placeholder="Number" inputmode="decimal" value="${esc(v)}"><button type="button" class="ib2" aria-label="Remove this row">×</button>`;d.querySelector('button').onclick=()=>{d.remove();pv()};$('eR').append(d);return d};
  const got=()=>({t:$('eN').value.trim(),k:c.k,u:$('eUn').value,r:[...$('eR').children].map(d=>[d.children[0].value.trim(),num(d.children[1].value)]).filter(x=>x[1]!==null)}),pv=()=>{const g=got();q('#eK').querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x.dataset.k===c.k));$('eP').innerHTML=g.r.length?picture(g,Math.min(540,$('eP').clientWidth-4||300)):'<p class="emp">Your chart shows here as you type.</p>'};
  c.r.forEach(x=>rw(x[0],x[1]));pv();F.oninput=pv;q('#eK').onclick=e=>{const x=e.target.closest('button');if(x){c.k=x.dataset.k;pv()}};$('eA').onclick=()=>rw('','').querySelector('input').focus();
  /* rows copied from a spreadsheet can be pasted straight in */
  $('eR').onpaste=e=>{const t=e.clipboardData.getData('text/plain');if(!/[\t\n]/.test(t.trim()))return;const l=t.trim().split(/\r?\n/).map(x=>x.split(/\t|,(?=\s*[-$\d])/)).filter(x=>x.length>1&&num(x[1])!==null);if(!l.length)return;e.preventDefault();[...$('eR').children].forEach(d=>{if(!d.children[0].value&&!d.children[1].value)d.remove()});l.forEach(x=>rw(x[0].trim(),x[1].trim()));pv()};
  q('[data-no]').onclick=()=>{A().shut();back()};q('[data-ok]').onclick=()=>{const g=got();if(!g.r.length){$('eE').hidden=false;return}A().shut();let x=f;if(!x){x=document.createElement('figure');x.className='ech';place(x)}x.setAttribute('data-ch',JSON.stringify(g));draw(x);if(x.nextElementSibling)caretIn(x.nextElementSibling);done()}}
/* the table the cursor is in, as chart rows, when one of its columns is numbers */
function fromTable(){const c=cell();if(!c)return null;const rows=[...c.closest('table').rows].map(r=>[...r.cells].map(x=>x.textContent.trim())),n=Math.max(...rows.map(r=>r.length));for(let k=1;k<n;k++){const l=rows.filter(r=>r[k]&&/^[-$]?[\d,.]+\s*%?$/.test(r[k]));if(l.length>1)return{t:'',k:'bar',u:l.every(r=>/%/.test(r[k]))?'%':l.every(r=>/\$/.test(r[k]))?'$':'',r:l.map(r=>[r[0],num(r[k])])}}return null}

/* ---------- formatting ---------- */
const lists=()=>up('ul,ol');
function fmt(k,v){if(!b)return;if(k==='un')return step(-1);if(k==='re')return step(1);
  if(k==='card'){const t=String(getSelection()).replace(/\s+/g,' ').trim();if(!t||!inside()){toast('Select the words for the back of the card first');return}hideB();o.card(t);return}
  if(k==='case'||k==='any'){keepR=where()||keepR;return seek(k)}
  if(k==='send'){if(!inside()||getSelection().isCollapsed){toast('Select the words to send first');return}const d=document.createElement('div');d.append(getSelection().getRangeAt(0).cloneContents());const x=String(getSelection()).trim(),h=o.clean(d.innerHTML);hideB();o.send(x,/<(p|h\d|ul|ol|table|blockquote)[ >]/.test(h)?h:'');return}
  if(k==='link')return setLink();if(k==='tb')return tableForm();if(k==='ch')return chartForm();
  if(k==='m'){const s=getSelection();if(inside()&&s.isCollapsed&&up('mark'))return paint('x');if(!inside()||s.isCollapsed){toast('Select some words first');return}const m=up('mark');return paint(m?'x':HLc)}
  if(k==='hl'){if(v!=='x')HLc=v;return paint(v)}
  back();
  if(k==='b')run('bold');else if(k==='i')run('italic');else if(k==='u')run('underline');else if(k==='s')run('strikeThrough');
  else if(k==='ul'||k==='ol'){const l=lists();if(l&&l.className==='ck'){l.className='';l.querySelectorAll('li.dn').forEach(x=>x.className='');if(k==='ol')hold(()=>run('insertOrderedList'))}else hold(()=>run(k==='ul'?'insertUnorderedList':'insertOrderedList'))}
  else if(k==='ck'){let l=lists();if(l&&l.tagName==='UL')l.className=l.className==='ck'?'':'ck';else{hold(()=>run('insertUnorderedList'));l=lists();if(l)l.className='ck'}}
  else if(k==='st')hold(()=>run('formatBlock',v));
  else if(k==='in'||k==='out'){if(lists())hold(()=>run(k==='in'?'indent':'outdent'));else{toast('This moves list items in and out. Start a list first.');return}}
  else if(k==='ct'){const r=getSelection().getRangeAt(0),l=[...b.querySelectorAll('p,h2,h3,h4,div,li,blockquote')].filter(x=>r.intersectsNode(x)&&!x.querySelector('p,div,li')&&!x.closest('figure')),on=l.length&&l.every(x=>x.classList.contains('tc'));if(!l.length&&!up('td,th')){hold(()=>run('formatBlock','P'));const p=up('p');if(p)p.className='tc'}l.forEach(x=>x.classList.toggle('tc',!on))}
  else if(k==='hr'){place(document.createElement('hr'));const h=block();if(h&&h.nextElementSibling)caretIn(h.nextElementSibling)}
  else if(k==='day')run('insertText',new Date().toLocaleDateString([],{weekday:'long',month:'long',day:'numeric',year:'numeric'}));
  else if(k==='clr'){run('removeFormat');if(!getSelection().isCollapsed)pieces().forEach(strip)}
  else if(k==='all'){getSelection().selectAllChildren(b);show();return}
  done()}
let HLc='';
/* list and heading commands can throw the cursor back to the start of the line, so it is put back by counting letters */
function hold(f){const s=getSelection();if(!s.isCollapsed||!inside())return f();const bl=up('p,h2,h3,h4,li,blockquote,div,td,th');if(bl&&!bl.textContent.trim())return f();const r=document.createRange();r.setStart(b,0);r.setEnd(s.anchorNode,s.anchorOffset);let n=r.toString().length,first=false;if(bl){r.setStart(bl,0);first=!r.toString()}f();if(!n&&!first)return;
  const w=document.createTreeWalker(b,4);let t,z;while(t=w.nextNode()){if(t.parentNode.closest('figure'))continue;z=t;if(first?n<t.length:n<=t.length){s.collapse(t,n);return}n-=t.length}if(z)s.collapse(z,z.length)}

/* ---------- which buttons are on ---------- */
function state(){const t=document.querySelector('.etb');if(!t||!b)return;const set=(k,on)=>{const x=t.querySelector(`[data-f=${k}]`);if(x){x.setAttribute('aria-pressed',!!on)}},dis=(k,x)=>{const y=t.querySelector(`[data-f=${k}]`);if(y)y.disabled=x};dis('un',H.i<1);dis('re',H.i>=H.l.length-1);
  const w=$('eWc');if(w){const n=(o.words(b).match(/\S+/g)||[]).length;w.textContent=n===1?'1 word':n.toLocaleString('en-US')+' words'}
  if(!inside())return;const q=c=>{try{return document.queryCommandState(c)}catch(e){return false}};set('b',q('bold'));set('i',q('italic'));set('u',!up('a')&&q('underline'));set('m',up('mark'));const l=lists();set('ul',l&&l.tagName==='UL'&&l.className!=='ck');set('ol',l&&l.tagName==='OL');set('link',up('a'));const k=up('h2,h3,h4,blockquote'),st=$('eSt');if(st)st.value=k?k.tagName:'P'}

/* ---------- the small bar beside selected words, a link or a table, and the menus ---------- */
const box=(i,c)=>{let e=$(i);if(!e){e=document.createElement('div');e.id=i;e.className=c;document.body.append(e);e.addEventListener('mousedown',x=>{if(x.target.tagName!=='INPUT')x.preventDefault()});e.addEventListener('click',menuClick)}return e};
let mode='',touch=false;
function hideB(){const e=$('eBub');if(e)e.hidden=true;mode='';onLink=null}
function hideM(){const e=$('eMenu');if(e&&!e.hidden){e.hidden=true;hot=null}}
function seat(e,r,below){e.hidden=false;const V=window.visualViewport,vt=V?V.offsetTop:0,vl=V?V.offsetLeft:0,vh=V?V.height:innerHeight,vw=V?V.width:document.documentElement.clientWidth,w=e.offsetWidth,h=e.offsetHeight,g=below==='t'?16:8;let y=below?r.bottom+g:r.top-h-g;if(!below&&y<vt+60)y=r.bottom+g;if(y+h>vt+vh-6)y=below&&r.top-h-g>vt+60?r.top-h-g:vt+vh-h-6;e.style.top=Math.max(vt+6,y)+'px';e.style.left=Math.max(vl+6,Math.min(vl+vw-w-6,r.left+(r.width||0)/2-w/2))+'px'}
const it=(k,l,ic,x)=>`<button type="button" data-f="${k}"${x||''}>${ic?S(I[ic]||''):'<span class="noi"></span>'}<span>${l}</span></button>`;
function show(){if(SG)return hideB();if(!b||!document.contains(b))return hideB();if($('dlg').open)return hideB();const s=getSelection();if(!inside())return hideB();const e=box('eBub','ebub'),r=s.getRangeAt(0),a=up('a'),c=cell();
  if(!s.isCollapsed&&String(s).trim()){mode='sel';onLink=null;e.innerHTML=btn('b','Bold','<b>B</b>')+btn('i','Italic','<i>I</i>')+btn('m','Highlight',S(I.m))+btn('link','Link',S(I.link))+btn('card','Make a flash card',S(I.card))+btn('send','Send to my outline, notes or rule book',S(I.send))+btn('ctx','More',S(I.more));seat(e,r.getBoundingClientRect(),touch?'t':'');return}
  if(a){mode='a';onLink=a;if(a.dataset.r){const i=Connect.info(a.dataset.r);e.innerHTML=i?`<button type="button" data-l="open">Open ${{cb:'the case',rule:'the rule',ol:'the outline',nt:'the note'}[i.k]}</button><button type="button" data-l="rm">Remove link</button>`:'<button type="button" data-l="rm">Deleted. Remove link</button>';seat(e,a.getClientRects()[0]||a.getBoundingClientRect(),'b');return}const u=a.getAttribute('href')||'';e.innerHTML=`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(u.replace(/^(https?:\/\/(www\.)?|mailto:)/,'').replace(/\/$/,'').slice(0,34))||'Open'} ↗</a><button type="button" data-l="copy">Copy</button><button type="button" data-l="edit">Change</button><button type="button" data-l="rm">Remove</button>`;seat(e,a.getClientRects()[0]||a.getBoundingClientRect(),'b');return}
  if(c){mode='t';onLink=null;e.innerHTML=`<button type="button" data-t="rb">+ Row</button><button type="button" data-t="cr">+ Column</button><button type="button" data-t="tm" aria-haspopup="true">Table options</button>`;seat(e,c.closest('table').getBoundingClientRect(),'b');return}
  hideB()}
function menu(html,r,right){hideB();const e=box('eMenu','emenu');e.innerHTML=html;e.hidden=false;const w=e.offsetWidth,h=e.offsetHeight,vw=document.documentElement.clientWidth,V=window.visualViewport,vt=V?V.offsetTop:0,vh=V?V.height:innerHeight;e.style.maxHeight=(vh-16)+'px';let x=right?r.right-w:r.left,y=r.bottom+4;if(y+h>vt+vh-8)y=r.top-h-4>vt+8&&right!==0?r.top-h-4:vt+vh-Math.min(h,vh-16)-8;e.style.left=Math.max(8,Math.min(vw-w-8,x))+'px';e.style.top=Math.max(vt+8,y)+'px';e.scrollTop=0}
const TM=[['ra','Row above'],['rb','Row below'],['cl','Column to the left'],['cr','Column to the right'],['dr','Delete this row'],['dc','Delete this column'],['dt','Delete the whole table']];
const tms=()=>TM.map(([k,l])=>`<button type="button" data-t="${k}"${/^d/.test(k)?' class="danger"':''}><span class="noi"></span><span>${l}</span></button>`).join('')+(fromTable()?`<button type="button" data-t="ch">${S(I.ch)}<span>Make a chart from this table</span></button>`:'');
const hls=()=>`<div class="ehl" role="group" aria-label="Highlight">${HL.map(([k,l])=>`<button type="button" data-h="${k}" class="hl${k||'y'}" title="${l}" aria-label="${l} highlight"></button>`).join('')}<button type="button" data-h="x" title="No highlight" aria-label="No highlight">None</button></div>`;
function open(k,at){const r=at.getBoundingClientRect(),again=hot===k&&$('eMenu')&&!$('eMenu').hidden;keepR=where()||keepR;hideM();if(again)return;hot=k;
  if(k==='ins')menu(it('case','Case brief','case')+it('any','Rule, note or outline','link')+it('tb','Table','tb')+it('ch','Chart','ch')+it('ck','Checklist','ck')+it('link','Link','link')+it('hr','Line across the page','hr')+it('day','Today’s date','day'),r);
  else menu(it('s','Strikethrough')+it('ct','Center')+it('in','Move list item in')+it('out','Move list item out')+it('clr','Clear formatting')+'<hr>'+hls()+'<hr>'+it('card','Make a flash card','card')+it('send','Send to','send')+it('all','Select everything'),r,1)}
/* the menu on the text itself: right click with a mouse, or the three dots after selecting on a phone */
function context(r){const s=getSelection(),sel=!s.isCollapsed&&!!String(s).trim(),a=up('a'),c=cell(),K=x=>`<kbd>${KEY}${x}</kbd>`;keepR=where();const cp=(k,l,x,d)=>`<button type="button" data-c="${k}"${d?' disabled':''}><span class="noi"></span><span>${l}</span>${K(x)}</button>`;
  menu(cp('cut','Cut','X',!sel)+cp('copy','Copy','C',!sel)+cp('paste','Paste','V')+'<hr>'+(a&&a.dataset.r?`<button type="button" data-l="open">${S(I.link)}<span>Open it</span></button><button type="button" data-l="rm"><span class="noi"></span><span>Remove link</span></button>`:a?`<button type="button" data-l="open">${S(I.link)}<span>Open link</span></button><button type="button" data-l="edit"><span class="noi"></span><span>Change link</span></button><button type="button" data-l="rm"><span class="noi"></span><span>Remove link</span></button>`:`<button type="button" data-f="link">${S(I.link)}<span>${sel?'Make this a link':'Add a link'}</span>${K('K')}</button>`)+(sel?hls()+it('card','Make a flash card','card')+it('send','Send to','send'):'')+it('any',sel?'Link to a case, rule or note':'Link a case, rule or note','case')+'<hr>'+(c?tms():it('tb','Add a table','tb')+it('ch','Add a chart','ch'))+(touch?'':'<p>For spelling help, hold Shift and right click.</p>'),r,0);hot='ctx';onLink=a}
async function clip(k){back();if(k!=='paste'){if(!document.execCommand(k))toast('Your browser blocked that. Use '+KEY+(k==='cut'?'X':'C')+'.');else if(k==='cut')done();return}
  try{const l=await navigator.clipboard.read();for(const x of l){if(x.types.includes('text/html')){back();insert(await (await x.getType('text/html')).text());return}if(x.types.includes('text/plain')){back();plain(await (await x.getType('text/plain')).text());return}}toast('There are no words to paste')}catch(e){toast(touch?'Your browser blocked that. Press and hold on the page, then choose Paste.':'Your browser blocked that. Press '+KEY+'V to paste.')}}
const insert=h=>{run('insertHTML',o.clean(h));drawAll();done()};
function plain(t){t=t.replace(/\r/g,'');const u=t.trim(),s=getSelection();if(URLX.test(u)&&addr(u)){if(!s.isCollapsed&&!/\n/.test(String(s))){run('createLink',addr(u));s.collapseToEnd()}else run('insertHTML',anchor(addr(u),u).outerHTML);done();return}
  if(/\n/.test(t))run('insertHTML',t.split(/\n+/).filter(x=>x.trim()).map(x=>'<p>'+esc(x)+'</p>').join(''));else run('insertText',t);done()}
function menuClick(e){const x=e.target.closest('button');if(!x)return;const d=x.dataset;
  if(d.t==='tm'){keepR=where();const r=x.getBoundingClientRect();hot='tm';menu(tms(),r);return}
  if(d.f==='ctx'){const r=getSelection().getRangeAt(0).getBoundingClientRect();context(r);return}
  const l=onLink;hideM();if(d.f){back();fmt(d.f);return}if(d.h!=null){back();fmt('hl',d.h);return}if(d.c)return clip(d.c);
  if(d.t==='ch'){back();const s=fromTable();if(s)chartForm(null,s);return}if(d.t)return tab(d.t);
  if(d.l&&l){if(d.l==='open'){if(l.dataset.r)Connect.open(l.dataset.r);else window.open(l.href,'_blank','noopener')}else if(d.l==='copy'){const u=l.getAttribute('href');navigator.clipboard.writeText(u).then(()=>toast('Link copied'),()=>toast('Your browser blocked copying'))}else if(d.l==='edit'){onLink=l;setLink()}else unlink(l)}}

/* ---------- case names: type one and your briefs show up under the cursor. @ searches everything ---------- */
let SG=null;const hideS=()=>{SG=null;const e=$('eSug');if(e)e.hidden=true};
const COMMON=/^(the|state|states|united|people|city|county|bank|company|case|rule|court|when|that|this|with|from|what|commonwealth|in|re|matter|estate|board|department|commissioner|corp|inc)$/i;
const before1=()=>{const s=getSelection(),n=s.anchorNode;return s.isCollapsed&&n&&n.nodeType===3&&b.contains(n)&&!n.parentElement.closest('a,figure')?[n,s.anchorOffset]:null};
function suggest(){const at=before1();if(!at)return hideS();const t=at[0].nodeValue.slice(0,at[1]).replace(/\u00a0/g,' ');let m=t.match(/(?:^|[\s(])@([^@\n]{0,40})$/),l=[],n=0,q='';
  if(m){q=m[1];n=q.length+1;l=Connect.find(q,['cb','rule','ol','nt'],{not:o.self()}).slice(0,6);if(q)WEB.pages.rb.ready()}
  else if(m=t.match(/\b(?:Rule|FRCP|FRE)\s+\d[\w.]*$/i)){q=m[0];n=q.length;WEB.pages.rb.ready().then(()=>{if(SG&&SG.q===q&&!SG.l.length)suggest()});l=Connect.find(q,['rule']).slice(0,5);if(!l.length){SG={q,l:[],n};return}}
  else{const w=t.match(/[^\s]+/g)||[];if(!/\S$/.test(t))return hideS();for(let k=Math.min(6,w.length);k>0&&!l.length;k--){const ph=w.slice(-k).join(' ').replace(/^[("“]+/,''),nz=x=>x.toLowerCase().replace(/[’']/g,'').replace(/\bvs\b/g,'v').replace(/[^a-z0-9]+/g,' ').trim(),p=nz(ph);if(p.length<4||k===1&&COMMON.test(p))continue;
      l=o.cases().map(c=>[c,nz(c.t)]).filter(([c,x])=>x.startsWith(p)||x.split(' v ').some(y=>y.startsWith(p))).sort((a,b)=>b[1].startsWith(p)-a[1].startsWith(p)||b[0].ts-a[0].ts).slice(0,5).map(x=>'cb:'+x[0].id);if(l.length){q=ph;const i=t.lastIndexOf(ph);n=t.length-i}}
    if(!l.length)return hideS()}
  if(!l.length&&!(m&&t.slice(-n)[0]==='@'))return hideS();SG={q,l,n,i:t.slice(-n)[0]==='@'&&l.length?0:-1};hideB();drawS()}
function drawS(){const e=box('eSug','emenu esug');e.setAttribute('role','listbox');e.setAttribute('aria-label','Your matching case briefs and rules');e.onclick=x=>{const y=x.target.closest('[data-g]');if(y)choose(y.dataset.g)};
  e.innerHTML=SG.l.map((r,i)=>{const x=Connect.info(r);return x?`<button type="button" role="option" data-g="${i}" aria-selected="${i===SG.i}"><span><b>${esc(x.t)}</b><small>${esc(Connect.KIND[x.k]+(x.s?' · '+x.s:''))}</small></span></button>`:''}).join('')+`<button type="button" role="option" data-g="all" aria-selected="${SG.i===SG.l.length}">${S('<circle cx="11" cy="11" r="6.500"/><path d="m16 16 4.500 4.500"/>')}<span>Search all my cases${SG.q?'':' and rules'}</span></button>`+(touch||matchMedia('(pointer:coarse)').matches?'':'<p>Down arrow, then Enter. Or keep typing.</p>');e.hidden=false;seatS()}
function seatS(){if(!SG||!inside())return;const r=getSelection().getRangeAt(0).cloneRange(),n=r.startContainer;if(n.nodeType===3)r.setStart(n,Math.max(0,r.startOffset-1));const q=r.getClientRects()[0]||r.getBoundingClientRect();if(q.bottom)seat($('eSug'),q,'b')}
function sugKey(e){const n=SG.l.length+1;if($('eSug')==null||$('eSug').hidden)return false;if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();SG.i=(SG.i+(e.key==='ArrowDown'?1:SG.i<0?0:-1)+n)%n;drawS();return true}if(e.key==='Enter'&&SG.i>=0){e.preventDefault();choose(SG.i===SG.l.length?'all':SG.i);return true}if(e.key==='Escape'){e.preventDefault();e.stopPropagation();hideS();return true}return false}
/* takes out what was typed and puts the link in its place */
function choose(g){const s=SG,at=before1();hideS();if(!at)return;const r=document.createRange();r.setStart(at[0],Math.max(0,at[1]-s.n));r.setEnd(at[0],at[1]);
  if(g==='all'){getSelection().removeAllRanges();getSelection().addRange(r);keepR=where();return seek(s.q?'case':'any',s.q)}const ref=s.l[+g];getSelection().removeAllRanges();getSelection().addRange(r);drop(ref)}
function seek(k,q){const w=keepR,s=getSelection(),t=q!=null?q:inside()&&!s.isCollapsed?String(s).trim().slice(0,80):'';hideB();
  Connect.pick({t:k==='case'?'Which case?':'Link what?',kinds:k==='case'?['cb']:null,q:t,make:1,cls:o.cls(),not:o.self(),on:r=>{b.focus({preventScroll:true});if(w)put(w);drop(r,q==null&&t)},off:()=>{keepR=w;back()}})}
/* ref goes in at the cursor. keep: leave the selected words as they are and make them the link */
function drop(ref,keep){const i=Connect.info(ref);if(!i)return;back();const s=getSelection(),r=s.getRangeAt(0),words=keep&&!r.collapsed&&!/\n/.test(String(s))?String(s):i.t,a=document.createElement('a');a.setAttribute('data-r',ref);a.textContent=words;r.deleteContents();
  let bl=r.startContainer;if(bl===b){const p=document.createElement('p');r.insertNode(p);p.append(a)}else r.insertNode(a);const sp=document.createTextNode('\u00a0');a.after(sp);[...a.parentNode.childNodes].forEach(n=>{if(n.nodeType===3&&!n.nodeValue)n.remove()});if(sp.nextSibling&&sp.nextSibling.nodeName==='BR')sp.nextSibling.remove();
  if(i.k==='cb')caseBox(ref.slice(3),i.t,a);s.collapse(sp,1);done()}
/* the rule and quick facts go in a box of their own, under the line that names the case */
function caseBox(cid,t,a){if([...b.querySelectorAll('figure[data-cb]')].some(f=>f.getAttribute('data-cb')===cid)||a.closest('table'))return;const f=document.createElement('figure');f.setAttribute('data-cb',cid);f.setAttribute('data-t',t);const li=a.closest('li');if(li&&b.contains(li)){const u=[...li.children].find(x=>/^(UL|OL)$/.test(x.tagName));u?u.before(f):li.append(f)}else{let n=a;while(n.parentNode!==b)n=n.parentNode;n.after(f);if(!f.nextElementSibling)f.after(para())}draw(f)}
/* Enter in a list line that holds a case box starts the next line under the box, not inside it */
function newLine(){const s=getSelection(),l=up('li');if(!l||!s.isCollapsed)return false;const f=[...l.children].find(x=>x.tagName==='FIGURE');if(!f)return false;const r=document.createRange();r.setStart(s.anchorNode,s.anchorOffset);if(r.comparePoint(l,[...l.childNodes].indexOf(f))<0)return false;r.setEndBefore(f);const x=r.extractContents(),n=document.createElement('li');n.append(x);if(!n.textContent.trim())n.replaceChildren(document.createElement('br'));l.after(n);caretIn(n);tidyUp();note('do');o.save();state();return true}

/* ---------- typing ---------- */
function before(e){const k=e.inputType;if(k==='historyUndo'||k==='historyRedo'){e.preventDefault();step(k==='historyUndo'?-1:1);return}
  if(k==='insertText'&&e.data===' '){auto();const s=getSelection(),n=s.anchorNode;if(s.isCollapsed&&n&&n.nodeType===3){const t=n.nodeValue.slice(0,s.anchorOffset),m=t.match(/^\s*([-*•]|1[.)]|\[ ?\])$/),bl=up('p,div,h2,h3,h4,li,blockquote,td,th')||b;if(m&&!lists()&&!up('table')&&(()=>{const r=document.createRange();r.setStart(bl,0);r.setEnd(n,s.anchorOffset);return r.toString().trim()===m[1]})()){e.preventDefault();note('do');n.deleteData(0,s.anchorOffset);if(!n.length&&n.parentNode!==b&&!n.parentNode.textContent)n.parentNode.append(document.createElement('br'));fmt(/^1/.test(m[1])?'ol':/^\[/.test(m[1])?'ck':'ul')}}}
  else if(k==='insertParagraph'){hideS();auto();if(newLine()){e.preventDefault();return}const q=up('blockquote');if(q&&!q.textContent.trim()){e.preventDefault();fmt('st','P')}else{const l=up('li');if(l&&!l.textContent.trim()&&!l.querySelector('ul,ol')){e.preventDefault();fmt('out')}}}}
function typed(e){const k=e.inputType||'';busy=!!e.isComposing;
  if(k==='insertParagraph'){const l=up('li');if(l&&l.classList.contains('dn')&&!l.textContent.trim())l.className=''}
  tidyUp();note(/^(insertText|insertCompositionText|deleteContent)/.test(k)?'type':'do');o.save();state();if(!busy&&/^(insertText|insertCompositionText|deleteContentBackward)/.test(k))suggest();else hideS()}
function keys(e){if(SG&&sugKey(e))return;const m=mac?e.metaKey:e.ctrlKey,k=e.key.toLowerCase();if(e.key==='Escape'&&($('eMenu')&&!$('eMenu').hidden||mode)){hideM();hideB();e.preventDefault();e.stopPropagation();return}
  if(m&&!e.altKey){if(k==='z'){e.preventDefault();step(e.shiftKey?1:-1)}else if(k==='y'){e.preventDefault();step(1)}else if(k==='k'){e.preventDefault();e.stopPropagation();setLink()}return}
  if(e.key==='Tab'){if(cell()){e.preventDefault();hop(e.shiftKey)}else if(lists()){e.preventDefault();fmt(e.shiftKey?'out':'in')}}}

function attach(el,nid){b=el;id=nid;keepR=null;hideB();hideM();hideS();if(!b)return;try{run('defaultParagraphSeparator','p');run('styleWithCSS','false')}catch(e){}
  drawAll();tidyUp();start();b.addEventListener('beforeinput',before);b.addEventListener('input',typed);b.addEventListener('keydown',keys);b.addEventListener('compositionend',()=>{busy=false;tidyUp()});b.addEventListener('blur',()=>{keepR=where()||keepR});
  b.addEventListener('contextmenu',e=>{if(touch||e.shiftKey)return;const f=e.target.closest('figure');if(f)return;e.preventDefault();const s=getSelection();if(!inside())b.focus();const a=e.target.closest('a');if(a&&s.isCollapsed)caretIn(a,true);context({left:e.clientX,right:e.clientX,top:e.clientY,bottom:e.clientY-4,width:0})});
  b.addEventListener('paste',e=>{const d=e.clipboardData,h=d.getData('text/html'),t=d.getData('text/plain');if(!h&&!t)return;e.preventDefault();if(t&&URLX.test(t.trim())||!h)plain(t);else insert(h)});
  b.addEventListener('click',e=>{const c=e.target.closest('[data-ec]');if(c){const f=c.closest('figure');if(c.dataset.ec==='ed')chartForm(f);else if(c.dataset.ec==='open')Connect.open('cb:'+f.getAttribute('data-cb'));else if(c.dataset.ec==='sum')o.sum(f.getAttribute('data-cb'),()=>drawAll());else{const n=f.nextElementSibling;f.remove();if(n)caretIn(n);done();toast(isCase(f)?'Case box removed. The brief is still there.':'Chart deleted','Undo',()=>step(-1))}return}
    const a=e.target.closest('a');if(a&&a.dataset.r&&getSelection().isCollapsed){e.preventDefault();hideB();Connect.open(a.dataset.r);return}if(a&&(e.ctrlKey||e.metaKey)){window.open(a.href,'_blank','noopener');return}
    const l=e.target.closest('ul.ck>li');if(l&&e.clientX<l.getBoundingClientRect().left+30){l.classList.toggle('dn');if(!l.className)l.removeAttribute('class');done()}
    show()});
  const st=$('eSt');if(st)st.onchange=()=>{const v=st.value;back();fmt('st',v)};state()}
document.addEventListener('pointerdown',e=>{touch=e.pointerType==='touch'||e.pointerType==='pen';if(SG&&!$('eSug').contains(e.target))hideS();const m=$('eMenu');if(m&&!m.hidden&&!m.contains(e.target)&&!(e.target.closest&&e.target.closest('.etb')))hideM();const q=$('eBub');if(q&&!q.hidden&&!q.contains(e.target)&&b&&!b.contains(e.target))hideB()},true);
let selT;document.addEventListener('selectionchange',()=>{if(!b||!document.contains(b)){if(mode)hideB();return}clearTimeout(selT);selT=setTimeout(()=>{if(!document.contains(b)||$('eMenu')&&!$('eMenu').hidden)return;if(inside()){keepR=where();state()}if(document.activeElement===b||mode)show()},touch?260:120)});
const moved=()=>{if(SG)seatS();if(mode)show();if(hot&&hot!=='ctx')hideM()};addEventListener('scroll',e=>{const m=$('eMenu');if(m&&e.target===m)return;moved()},{passive:true,capture:true});let rw=0;addEventListener('resize',()=>{moved();if(b&&document.contains(b)&&b.clientWidth!==rw){rw=b.clientWidth;const w=where();drawAll();if(H&&H.l[H.i])H.l[H.i].h=b.innerHTML;if(w)put(w)}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('eMenu')&&!$('eMenu').hidden){hideM();e.stopPropagation()}},true);
return{bar,attach,fmt:(k,at)=>k==='ins'||k==='more'?open(k,at):(hideM(),fmt(k)),away(){hideB();hideM();hideS()},redraw:()=>drawAll(),setLink,add(h){if(!b)return;b.focus();const e=!b.textContent.trim()&&!b.querySelector('table,img,hr,figure'),r=document.createRange();r.selectNodeContents(b);if(!e)r.collapse(false);const s=getSelection();s.removeAllRanges();s.addRange(r);insert(h)}}};
/* checks a saved chart and returns only the parts it knows, or throws */
window.Editor.chart=function(s){const c=JSON.parse(s),r=(Array.isArray(c.r)?c.r:[]).slice(0,60).map(x=>[String(x[0]==null?'':x[0]).slice(0,80),+x[1]]).filter(x=>isFinite(x[1]));if(!r.length)throw 0;return{t:String(c.t||'').slice(0,160),k:['bar','line','pie'].includes(c.k)?c.k:'bar',u:['','%','$',' h',' min'].includes(c.u)?c.u:'',r}};
