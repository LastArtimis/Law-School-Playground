/* Website-only pages: Downloads, Account, and the owner's page. boot.js calls DeskPages once the person is signed in. */
window.DeskPages=function(sb,user,owner){
'use strict';
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const pl=(n,w)=>n+' '+w+(n===1?'':'s'),A=()=>window.APP,$=i=>document.getElementById(i);
const PAGES={today:'Today',notes:'Notes',briefs:'Case briefs',cabinet:'File cabinet',links:'Links',record:'Classes and GPA',handbook:'Student handbook',book:'Class page',exam:'Exam center',calendar:'Calendar',guide:'How to use this',cards:'Flash cards',practice:'Practice',write:'Writing hub',games:'Games',progress:'Progress',rules:'Rule books',settings:'More',files:'Downloads',account:'Account',owner:'Owner','did-download':'Downloaded work','did-backup':'Went back to a backup','did-usage':'Downloaded usage'};
const time=s=>s<60?'under 1 min':s<3600?Math.round(s/60)+' min':(s/3600).toFixed(1)+' h';
const day=t=>new Date(t).toLocaleDateString([],{weekday:'short',month:'short',day:'numeric'}),at=t=>new Date(t).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
const date=d=>new Date(d+'T12:00').toLocaleDateString([],{weekday:'short',month:'short',day:'numeric',year:'numeric'});
const redraw=k=>{if(A()&&A().view()===k)A().draw()};

/* ---- how long each page is open. Never what is written. ---- */
let use={},lastPage='',seenAt=Date.now(),sending=false;
['pointerdown','keydown','scroll','touchstart'].forEach(e=>addEventListener(e,()=>{seenAt=Date.now()},{passive:true,capture:true}));
const mark=(p,n,s)=>{const u=use[p]=use[p]||{n:0,s:0};u.n+=n;u.s+=s};
setInterval(()=>{if(!A()||document.visibilityState!=='visible'||Date.now()-seenAt>120000)return;
  const p=$('ws')&&$('ws').classList.contains('on')?'write':$('rbook')&&$('rbook').classList.contains('on')?'rules':A().view();
  if(p!==lastPage){lastPage=p;mark(p,1,0)}mark(p,0,1)},1000);
async function sendUse(){
  const k=Object.keys(use);if(!k.length||sending)return;sending=true;const was=use;use={};
  const {error}=await sb.rpc('log_use',{d:A()?A().today():null,items:k.map(p=>({page:p,n:was[p].n,s:was[p].s}))}).then(r=>r,e=>({error:e}));
  if(error)for(const p of k)mark(p,was[p].n,was[p].s);sending=false}
setInterval(sendUse,30000);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')sendUse()});
const did=w=>{mark('did-'+w,1,0);sendUse()};

/* ---- saved pill ---- */
const pill=document.createElement('div');pill.id='savedpill';pill.setAttribute('role','status');pill.hidden=true;document.body.append(pill);
let pillT=0,was='';
function watch(){GD.auto();Sync.watch(st=>{
  if(st===was)return;const first=was===''||was==='local';was=st;clearTimeout(pillT);
  const t={saving:'Saving…',saved:'Saved',retry:'Offline. Saved on this device',error:'Not saved to your account',full:'Your storage is full'}[st];
  if(first&&st==='saved'){let w='';try{w=localStorage.getItem('desk_want')||'';localStorage.removeItem('desk_want')}catch(e){}if(w)setTimeout(()=>{if(!A().classes().some(c=>c.n===w)){A().addClass(w);toast(w+' is on your shelf')}},400)}
  if(!t||first&&st==='saved'){pill.hidden=true;return}
  pill.textContent=t;pill.className=st;pill.hidden=false;if(st==='saved')pillT=setTimeout(()=>{pill.hidden=true},2000)})}

/* ====================================================================== DOWNLOADS
   Everything is first turned into one simple list of blocks {k:kind, x:text}, then written as Word, PDF or web text. **bold** is kept. */
const SETS={
  cards:{l:'Flash cards',n:c=>A().allCards().filter(x=>!c||x.cls===c).length,u:'card',make(c){const o=[];group(A().allCards().filter(x=>!c||x.cls===c),x=>x.cls,(cls,l)=>{if(!c)o.push({k:'h2',x:cls});group(l,x=>x.sec||'Other',(s,m)=>{o.push({k:'h3',x:s});m.forEach(x=>{o.push({k:'q',x:x.t+(x.q&&x.q!==x.t?' ('+x.q+')':'')});text(o,x.b)})})});return o}},
  practice:{l:'Practice questions and answers',n:c=>LB.cards().filter(x=>!c||x.cls===c).length,u:'question',make(c){const o=[];group(LB.cards().filter(x=>!c||x.cls===c),x=>x.cls,(cls,l)=>{if(!c)o.push({k:'h2',x:cls});group(l,x=>x.topic||'Other',(s,m)=>{o.push({k:'h3',x:s});m.forEach((x,i)=>{const p=String(x.q).split('\n').filter(t=>t.trim());o.push({k:'q',x:(i+1)+'. '+p[0]});text(o,p.slice(1).join('\n'));o.push({k:'lab',x:'Answer'});text(o,x.a||'No answer saved.');if(x.expl){o.push({k:'lab',x:'Why'});text(o,x.expl)}})})});return o}},
  essays:{l:'Your essays',n:c=>allEssays().filter(x=>!c||x.cls===c).length,u:'essay',make(c){const o=[];allEssays().filter(x=>!c||x.cls===c).forEach(e=>{o.push({k:'h2',x:e.title});o.push({k:'meta',x:[e.cls,e.prof,e.draft?'Not finished yet':'Handed in '+at(e.at),e.pct!=null?e.pct+'%':''].filter(Boolean).join(' · ')});o.push({k:'lab',x:'Question'});text(o,e.prompt);if(e.outline){o.push({k:'lab',x:'Your outline'});text(o,e.outline)}o.push({k:'lab',x:'Your answer'});text(o,e.answer||'Nothing written yet.')});return o}},
  rules:{l:'Rules by professor',n:c=>hubRuleBooks().filter(x=>!c||x.cls===c).reduce((n,b)=>n+b.secs.reduce((m,s)=>m+s.rules.length,0),0),u:'rule',make(c){const o=[];hubRuleBooks().filter(x=>!c||x.cls===c).forEach(b=>{o.push({k:'h2',x:b.cls+', '+b.prof});b.secs.forEach(s=>{o.push({k:'h3',x:s.t});s.rules.forEach(r=>{o.push({k:'q',x:r.t});text(o,r.b)})})});return o}},
  dates:{l:'Calendar and study plans',n:c=>Object.values(A().D.ev).filter(x=>!c||x.cls===c).length,u:'date',make(c){const o=[],D=A().D,ev=Object.values(D.ev).filter(x=>!c||x.cls===c).sort((a,b)=>a.date<b.date?-1:1),W=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];o.push({k:'h2',x:'Dates'});ev.forEach(e=>o.push({k:'li',x:'**'+((e.days||[]).length?'Every '+e.days.map(i=>W[i]).join(', ')+' from '+date(e.date)+(e.until?' to '+date(e.until):''):date(e.date)+(e.end&&e.end!==e.date?' to '+date(e.end):''))+'** '+e.title+[e.start?A().clock(e.start)+(e.end2?' to '+A().clock(e.end2):''):'',e.loc,e.cls].filter(Boolean).map(x=>' · '+x).join('')}));
    Object.values(D.pl).filter(p=>!c||(D.ev[p.ev]||{}).cls===c).forEach(p=>{o.push({k:'h2',x:'Study plan: '+p.title});p.tasks.slice().sort((a,b)=>a.d<b.d?-1:1).forEach(t=>o.push({k:'li',x:(t.done?'[done] ':'')+'**'+date(t.d)+'** '+t.t+(t.m?' · '+t.m+' min':'')}))});return o}}
};
const allEssays=()=>hubEssays().concat(window.EXAMS?EXAMS.essays():[]);
function group(l,f,go){const m=new Map();l.forEach(x=>{const k=f(x);if(!m.has(k))m.set(k,[]);m.get(k).push(x)});m.forEach((v,k)=>go(k,v))}
function text(o,t){String(t||'').split('\n').forEach(x=>{x=x.trim();if(!x)return;const m=x.match(/^[-•*]\s+(.*)$/);o.push(m?{k:'li',x:m[1]}:{k:'p',x})})}
const runs=(x,all)=>String(x).split(/(\*\*.+?\*\*|\uE000[^\uE001]*\uE001[^\uE002]*\uE002)/).filter(Boolean).map(s=>{const l=s.match(/^\uE000([^\uE001]*)\uE001([^\uE002]*)\uE002$/);return l?{b:all,u:l[1],x:l[2]}:/^\*\*.+\*\*$/.test(s)?{b:1,x:s.slice(2,-2)}:{b:all,x:s}});
const flat=x=>String(x).replace(/\uE000[^\uE001]*\uE001([^\uE002]*)\uE002/g,'$1').replace(/\*\*/g,'');

/* Word: a .docx is a zip of small text files, stored without compression */
const xml=s=>esc(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/[\ud800-\udbff][\udc00-\udfff]|[\ud800-\udfff]/g,m=>m.length>1?m:'');
function zip(files){
  const T=[];for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;T[n]=c>>>0}
  const crc=b=>{let c=-1;for(let i=0;i<b.length;i++)c=T[(c^b[i])&255]^(c>>>8);return(c^-1)>>>0},te=new TextEncoder(),out=[],dir=[];let pos=0;
  const head=(sig,n,len,c,extra)=>{const b=new DataView(new ArrayBuffer(extra?46:30));let i=0;const w2=v=>{b.setUint16(i,v,true);i+=2},w4=v=>{b.setUint32(i,v,true);i+=4};w4(sig);if(extra)w2(20);w2(20);w2(0x800);w2(0);w2(0);w2(0x5a21);w4(c);w4(len);w4(len);w2(n);w2(0);if(extra){w2(0);w2(0);w2(0);w4(0);w4(extra.pos)}return new Uint8Array(b.buffer)};
  for(const [name,body] of files){const n=te.encode(name),d=te.encode(body),c=crc(d);dir.push(head(0x02014b50,n.length,d.length,c,{pos}),n);const h=head(0x04034b50,n.length,d.length,c);out.push(h,n,d);pos+=h.length+n.length+d.length}
  const size=dir.reduce((a,b)=>a+b.length,0),e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,size,true);e.setUint32(16,pos,true);
  return new Blob([...out,...dir,new Uint8Array(e.buffer)])}
function docx(title,sub,blocks){
  const st={h1:'Title',h2:'Heading1',h3:'Heading2',q:'Question',lab:'Label',li:'Bullet',meta:'Meta',p:'Normal'},ns='xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  const LK=[],R1=r=>{const t=`<w:r>${r.b||r.u?`<w:rPr>${r.b?'<w:b/>':''}${r.u?'<w:color w:val="1B57B0"/><w:u w:val="single"/>':''}</w:rPr>`:''}<w:t xml:space="preserve">${xml(r.x)}</w:t></w:r>`;if(!r.u)return t;LK.push(r.u);return`<w:hyperlink r:id="h${LK.length}">${t}</w:hyperlink>`};
  const T=b=>{const n=Math.max(...b.rows.map(r=>r.length)),w=Math.floor(9360/n),e=['top','left','bottom','right','insideH','insideV'].map(k=>`<w:${k} w:val="single" w:sz="4" w:space="0" w:color="B9C2D3"/>`).join('');return`<w:tbl><w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblBorders>${e}</w:tblBorders><w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${`<w:gridCol w:w="${w}"/>`.repeat(n)}</w:tblGrid>${b.rows.map((r,i)=>`<w:tr>${Array.from({length:n},(_,j)=>`<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${b.hd&&!i?'<w:shd w:val="clear" w:color="auto" w:fill="EAF0FA"/>':''}</w:tcPr><w:p><w:pPr><w:spacing w:after="0"/></w:pPr>${runs(r[j]||'',b.hd&&!i).map(R1).join('')}</w:p></w:tc>`).join('')}</w:tr>`).join('')}</w:tbl><w:p/>`};
  const P=b=>b.k==='tb'?T(b):`<w:p><w:pPr><w:pStyle w:val="${st[b.k]}"/></w:pPr>${b.k==='li'?'<w:r><w:t xml:space="preserve">'+(b.n?b.n+'.':'•')+'</w:t></w:r><w:r><w:tab/></w:r>':''}${runs(b.x).map(R1).join('')}</w:p>`;
  const S=(id,name,p,r,x)=>`<w:style w:type="paragraph" ${x||''} w:styleId="${id}"><w:name w:val="${name}"/>${id==='Normal'?'':'<w:basedOn w:val="Normal"/>'}<w:qFormat/><w:pPr>${p}</w:pPr><w:rPr>${r}</w:rPr></w:style>`;
  const styles=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${ns}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Georgia" w:hAnsi="Georgia" w:cs="Georgia" w:eastAsia="Georgia"/><w:sz w:val="22"/></w:rPr></w:rPrDefault></w:docDefaults>`+
    S('Normal','Normal','<w:spacing w:after="100" w:line="276" w:lineRule="auto"/>','','w:default="1"')+S('Title','Title','<w:spacing w:after="40"/>','<w:b/><w:color w:val="3A1868"/><w:sz w:val="40"/>')+S('Heading1','heading 1','<w:keepNext/><w:spacing w:before="360" w:after="100"/><w:outlineLvl w:val="0"/>','<w:b/><w:color w:val="3A1868"/><w:sz w:val="30"/>')+S('Heading2','heading 2','<w:keepNext/><w:spacing w:before="260" w:after="80"/><w:outlineLvl w:val="1"/>','<w:b/><w:color w:val="4B2380"/><w:sz w:val="25"/>')+
    S('Question','Question','<w:keepNext/><w:spacing w:before="180" w:after="60"/>','<w:b/>')+S('Label','Label','<w:keepNext/><w:spacing w:before="100" w:after="30"/>','<w:b/><w:color w:val="685D7B"/><w:sz w:val="19"/>')+S('Bullet','Bullet','<w:tabs><w:tab w:val="left" w:pos="360"/></w:tabs><w:spacing w:after="60"/><w:ind w:left="360" w:hanging="360"/>','')+S('Meta','Meta','<w:spacing w:after="140"/>','<w:color w:val="685D7B"/><w:sz w:val="19"/>')+'</w:styles>';
  const body=[{k:'h1',x:title},{k:'meta',x:sub}].concat(blocks).map(P).join('');
  return zip([['[Content_Types].xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>'],
    ['_rels/.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
    ['word/_rels/document.xml.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'+LK.map((u,i)=>`<Relationship Id="h${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${xml(u)}" TargetMode="External"/>`).join('')+'</Relationships>'],
    ['word/styles.xml',styles],['word/document.xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${ns} xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>${body}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`]])}

function html(title,sub,blocks){const T={h1:'h1',h2:'h2',h3:'h3',q:'p',lab:'p',li:'li',meta:'p',p:'p'};let o='',ul='';const R=(x,w)=>runs(x,w).map(r=>{const t=r.b?'<b>'+esc(r.x)+'</b>':esc(r.x);return r.u?`<a href="${esc(r.u)}">${t}</a>`:t}).join('');[{k:'h1',x:title},{k:'meta',x:sub}].concat(blocks).forEach(b=>{const w=b.k==='li'?b.n?'ol':'ul':'';if(w!==ul||b.n===1&&ul){if(ul)o+='</'+ul+'>';if(w)o+='<'+w+'>';ul=w}if(b.k==='tb'){o+='<table style="border-collapse:collapse;width:100%">'+b.rows.map((r,i)=>'<tr>'+r.map(c=>`<td style="border:1px solid #b9c2d3;padding:5px 8px;vertical-align:top">${R(c,b.hd&&!i)}</td>`).join('')+'</tr>').join('')+'</table><br>';return}const bold=b.k==='q'||b.k==='lab';o+=`<${T[b.k]}>${R(b.x,bold)}</${T[b.k]}>`});return o+(ul?'</'+ul+'>':'')}

/* PDF: the built-in PDF fonts only cover Western letters, so anything else goes through the browser's own "Save as PDF" */
const SWAP={'→':'->','←':'<-','⇒':'=>','≥':'>=','≤':'<=','≠':'not =','↔':'<->','≈':'~','▶':'>','\u2005':' ','✓':'','✔':'','✗':'x','☐':'[ ]','☑':'[x]','−':'-','‑':'-','‐':'-','―':'-','\u2009':' ','\u202f':' ','\u200a':' ','\u2003':' ','\u2002':' ','\u200b':'','\u200d':'','\ufe0f':'','\ufeff':'','′':"'",'″':'"','▸':'-','►':'-','●':'•','◦':'•','▪':'•','■':'•','★':'*','☆':'*','\t':' ','Δ':'Defendant','π':'Plaintiff','∆':'Defendant'};
const west=s=>String(s).normalize('NFC').replace(/[^\x20-\x7e\xa0-\xff]/g,c=>c in SWAP?SWAP[c]:c).replace(/[\u0000-\u001f\u0080-\u009f]|\p{So}/gu,m=>/[™©®°¦]/.test(m)?m:''),ODD=/[^\x20-\x7e\xa0-\xff€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]/;
const load=f=>new Promise((ok,no)=>{const s=document.createElement('script');s.src=f+'?v='+DESK.v;s.onload=ok;s.onerror=()=>{s.remove();no(new Error('load'))};document.head.append(s)});
const pw=x=>String(x).split(/([\uE000-\uE002])/).map(s=>/^[\uE000-\uE002]$/.test(s)?s:west(s)).join('');
async function pdf(title,sub,blocks){
  const all=[{k:'h1',x:title},{k:'meta',x:sub}].concat(blocks).map(b=>Object.assign({},b,{x:pw(b.x)},b.rows&&{rows:b.rows.map(r=>r.map(pw))}));if(all.some(b=>ODD.test(b.x.replace(/[\uE000-\uE002]/g,''))))return null;
  if(!window.jspdf)await load('jspdf.js');
  const d=new jspdf.jsPDF({unit:'pt',format:'letter',compress:true}),L=72,R=540,B=716,Z={h1:[20,1,0,4,[58,24,104]],h2:[15,1,18,6,[58,24,104]],h3:[12.5,1,12,4,[75,35,128]],q:[11,1,9,3,[20,20,20]],lab:[9.5,1,5,2,[104,93,123]],li:[11,0,0,4,[20,20,20]],meta:[9.5,0,0,8,[104,93,123]],p:[11,0,0,6,[20,20,20]]};
  let y=72;const pages=()=>d.internal.getNumberOfPages();
  const grid=b=>{const n=Math.max(...b.rows.map(r=>r.length)),w=(R-L)/n,sz=10,lh=13.5;d.setFontSize(sz);d.setTextColor(20,20,20);d.setDrawColor(185,194,211);y+=4;b.rows.forEach((r,i)=>{d.setFont('times',b.hd&&!i?'bold':'normal');const c=Array.from({length:n},(_,j)=>d.splitTextToSize(flat(r[j]||''),w-12)),most=Math.max(1,...c.map(x=>x.length));let k=0;while(k<most){let fit=Math.floor((B-y-10)/lh);if(fit<Math.min(most-k,3)){d.addPage();y=72;fit=Math.floor((B-y-10)/lh)}const take=Math.min(fit,most-k),h=take*lh+8;c.forEach((x,j)=>{d.rect(L+j*w,y,w,h);x.slice(k,k+take).forEach((t,q)=>d.text(t,L+j*w+6,y+14+q*lh))});y+=h;k+=take}});y+=12};
  for(const b of all){if(b.k==='tb'){grid(b);continue}const [sz,bold,up,down,col]=Z[b.k],lh=sz*1.38,x0=b.k==='li'?L+16:L;
    if(y>72)y+=up;if(y+lh*(bold?3:1)>B){d.addPage();y=72}
    d.setFontSize(sz);d.setTextColor(...col);const font=w=>d.setFont('times',w?'bold':'normal');
    if(b.k==='li'){font(0);d.text(b.n?b.n+'.':'•',b.n?L+12:L+4,y+sz,b.n?{align:'right'}:undefined)}
    let x=x0;for(const r of runs(b.x,bold)){font(r.b);for(let w of r.x.split(/(\s+)/)){if(!w)continue;let n=d.getTextWidth(w);
      if(/^\s/.test(w)){if(x>x0)x+=n;continue}
      while(n>R-x0){let i=w.length;while(i>1&&d.getTextWidth(w.slice(0,i))>R-x)i--;d.text(w.slice(0,i),x,y+sz);w=w.slice(i);n=d.getTextWidth(w);x=x0;y+=lh;if(y+lh>B){d.addPage();y=72}}
      if(x+n>R&&x>x0){x=x0;y+=lh;if(y+lh>B){d.addPage();y=72}}if(r.u)d.setTextColor(27,87,176);d.text(w,x,y+sz);if(r.u){d.link(x,y,n,lh,{url:r.u});d.setTextColor(...col)}x+=n}}
    y+=lh+down}
  const n=pages();d.setFont('times','normal');d.setFontSize(9);d.setTextColor(95,105,125);for(let i=1;i<=n;i++){d.setPage(i);d.text(i+' of '+n,L+(R-L)/2,756,{align:'center'})}
  d.setProperties({title});return d.output('blob')}
function printIt(title,sub,blocks){const f=document.createElement('iframe');f.style.cssText='position:fixed;width:0;height:0;border:0;right:0;bottom:0';document.body.append(f);const w=f.contentWindow;w.document.write('<!doctype html><title>'+esc(title)+'</title><style>body{font:11pt/1.45 Georgia,serif}h1,h2,h3{color:#1b3a78;break-after:avoid}@page{margin:1in}</style>'+html(title,sub,blocks));w.document.close();w.focus();w.print();setTimeout(()=>f.remove(),60000)}

let pickd={set:'cards',cls:'',msg:'',doc:false};
function filesView(){
  const cs=A().classes().map(c=>c.n),S=SETS[pickd.set];if(pickd.cls&&!cs.includes(pickd.cls))pickd.cls='';const n=S.n(pickd.cls);
  return `<div class="vh"><div><h2>Downloads</h2><p>Take your work with you as a Word file, a PDF, or a Google Doc.</p></div></div>
  <div class="panel dl"><fieldset><legend>What do you want?</legend>${Object.entries(SETS).map(([k,s])=>{const m=s.n(pickd.cls);return `<label class="opt"><input type="radio" name="dlset" value="${k}" ${k===pickd.set?'checked':''}><span><b>${s.l}</b><small>${m?pl(m,s.u):'Nothing here yet'}</small></span></label>`}).join('')}</fieldset>
  <label for="dlcls">Class</label><select id="dlcls"><option value="">All classes</option>${A().clsOpts(pickd.cls)}</select>
  <div class="row"><button class="pri" data-m="docx" ${n?'':'disabled'}>Word file</button><button class="pri" data-m="pdf" ${n?'':'disabled'}>PDF</button><button class="pri" data-m="gdoc" ${n?'':'disabled'}>Google Doc</button></div>
  ${pickd.doc?'<div class="gd"><p><b>Copied.</b> Open a new Google Doc, click in the page, and paste (Ctrl+V, or Command+V on a Mac).</p><a class="btn" href="https://docs.google.com/document/create" target="_blank" rel="noopener">Open a new Google Doc</a></div>':''}</div>`}
async function exportAs(kind,b){
  const S=SETS[pickd.set],title=(pickd.cls?A().nm(pickd.cls)+': ':'')+S.l,sub='Study Desk · '+new Date().toLocaleDateString([],{month:'long',day:'numeric',year:'numeric'});
  if(await give(kind,title,sub,S.make(pickd.cls),b)&&kind==='gdoc'){pickd.doc=true;redraw('files')}}
async function give(kind,title,sub,list,b){
  let fine=false;const name=title.replace(/[^\w ]+/g,'').trim().replace(/\s+/g,'-').toLowerCase().slice(0,80)||'study-desk',blocks=list.filter(x=>String(x.x||'').trim()),old=b.textContent;b.disabled=true;b.textContent='Working…';await new Promise(r=>setTimeout(r,30));
  try{
    if(kind==='docx'){if(await A().saveFile(name+'.docx',docx(title,sub,blocks),'application/vnd.openxmlformats-officedocument.wordprocessingml.document'))toast('Word file saved to your downloads')}
    else if(kind==='pdf'){const p=await pdf(title,sub,blocks);if(p){if(await A().saveFile(name+'.pdf',p,'application/pdf'))toast('PDF saved to your downloads')}else{toast('Choose “Save as PDF” in the window that opens.');printIt(title,sub,blocks)}}
    else{const h=html(title,sub,blocks),t=blocks.map(x=>flat(x.x)).join('\n\n');await navigator.clipboard.write([new ClipboardItem({'text/html':new Blob([h],{type:'text/html'}),'text/plain':new Blob([t],{type:'text/plain'})})]);toast('Copied. Open a new Google Doc and paste.')}
    did('download');fine=true;
  }catch(e){console.error(e);toast(kind==='gdoc'?'Your browser blocked copying. Use the Word file instead, it opens in Google Docs.':'That did not work. Check your connection and try again.')}
  b.disabled=false;b.textContent=old;return fine}

/* ====================================================================== ACCOUNT */
let me=null,backs=null,usage=null;
async function loadAccount(){
  const [p,b,u]=await Promise.all([sb.from('docs').select('data').eq('id','me-profile').maybeSingle(),sb.from('backups').select('id,items,created_at').order('created_at',{ascending:false}),sb.from('activity').select('day,page,opens,seconds').eq('user_id',user.id).order('day',{ascending:false}).limit(1000)]).catch(()=>[{},{},{}]);
  if(p.error===null&&!meT)me=(p.data||{}).data||{};if(b.error===null)backs=b.data;if(u.error===null)usage=u.data;redraw('account')}
let meT=0;
function saveMe(){if(window.MENU)MENU.setWho(me.name);clearTimeout(meT);meT=setTimeout(async()=>{const s=$('meS');if(s)s.textContent='Saving…';const r=await sb.from('docs').upsert({user_id:user.id,id:'me-profile',data:me}).then(r=>r,e=>({error:e}));meT=0;const t=$('meS');if(t)t.textContent=r.error?'Not saved. Check your connection.':'Saved'},700)}
function accountView(){
  const m=me||{},wk=(usage||[]).filter(x=>x.day>A().plus(A().today(),-7)&&!/^did-/.test(x.page)),by={};wk.forEach(x=>by[x.page]=(by[x.page]||0)+x.seconds);const top=Object.entries(by).sort((a,b)=>b[1]-a[1]).slice(0,6);
  return `<div class="vh"><div><h2>Account</h2><p>Signed in as ${esc(user.email||'')}.</p></div><button data-m="out">Sign out</button></div>
  <div class="g2"><div><div class="panel"><h3>Your information</h3><label for="meN">Name</label><input id="meN" data-me="name" maxlength="80" autocomplete="name" value="${esc(m.name)}" ${me?'':'disabled'}><label for="meC">Law school</label><input id="meC" data-me="school" maxlength="80" autocomplete="organization" value="${esc(m.school)}" ${me?'':'disabled'}><label for="meY">Year</label><select id="meY" data-me="year" ${me?'':'disabled'}>${['','1L','2L','3L','4L (evening)','LL.M.','Studying for the bar','Other'].map(y=>`<option value="${y}" ${y===(m.year||'')?'selected':''}>${y||'Choose one'}</option>`).join('')}</select><p class="sub" id="meS" role="status">Saves as you type.</p></div>
  <div class="panel"><h3>Backups</h3><p class="sub">Your work saves by itself after every change. A full copy is also kept each day you study, for the last seven of those days.</p>${backs?backs.length?backs.map(b=>`<div class="li"><div class="tx"><b>${b.id==='before'?'Just before you last went back':day(b.created_at)}</b><small>${at(b.created_at)} · ${pl(b.items,'saved item')}</small></div><button class="sm" data-m="goback" data-id="${esc(b.id)}">Go back to this</button></div>`).join(''):'<p class="emp">Your first backup is made once you have added something.</p>':'<p class="emp">Loading…</p>'}<div class="row"><button data-m="file">Save a backup file</button></div></div></div>
  <div><div class="panel"><h3>Your usage</h3>${top.length?`<p class="sub">The last 7 days.</p><table class="ut">${top.map(([p,s])=>`<tr><td>${esc(PAGES[p]||p)}</td><td>${time(s)}</td></tr>`).join('')}</table>`:'<p class="sub">Time you spend on each page shows up here.</p>'}<div class="row"><button data-m="usage">Download my usage</button></div></div>
  <div class="panel"><h3>Change password</h3><label for="meP">New password, 8 characters or more</label><input id="meP" type="password" autocomplete="new-password"><label style="display:flex;gap:10px;align-items:center;margin-top:10px"><input type="checkbox" onchange="document.getElementById('meP').type=this.checked?'text':'password'"> Show password</label><div class="row"><button data-m="pass">Save password</button></div></div>
  <div class="panel"><h3>Privacy</h3><p class="sub">Other students cannot see anything you put in here. The site owner can see your name, email, school and year, which pages you use and for how long, and how many items you have saved. The owner’s page does not show what you write.</p></div>
  ${window.legalPanel?legalPanel():''}<div class="panel"><h3>Delete my information</h3><p class="sub">None of these can be undone.</p><div class="stack"><button data-m="nouse">Delete my usage history</button><button data-m="nowork">Delete all my work and backups</button><button class="danger" data-m="bye">Delete my account and everything in it</button></div></div></div></div>`}
function usageFile(){
  const q=s=>'"'+String(s).replace(/"/g,'""')+'"',L=[['Date','What','Times opened','Minutes'].map(q).join(',')];
  (usage||[]).forEach(x=>L.push([x.day,q(PAGES[x.page]||x.page),x.opens,Math.round(x.seconds/6)/10].join(',')));
  const S={cards:'Flash cards reviewed',q:'Practice questions answered',write:'Essays written',task:'Plan tasks finished',game:'Games played',min:'Study minutes'};
  Object.values(A().D.log).sort((a,b)=>a.id<b.id?1:-1).forEach(m=>Object.keys(m.d||{}).sort().reverse().forEach(d=>{for(const k in S)if(m.d[d][k])L.push([d,q(S[k]),k==='min'?'':m.d[d][k],k==='min'?Math.round(m.d[d][k]):''].join(','))}));
  return '\ufeff'+L.join('\r\n')}

/* ====================================================================== OWNER */
let rep=null,who='',repBad=false;
async function loadOwner(){await sendUse();const r=await sb.rpc('owner_report').then(r=>r,e=>({error:e}));repBad=!!r.error;if(!r.error)rep=r.data;redraw('owner')}
const nm=p=>(p.profile||{}).name||p.email||'No name';
function ownerView(){
  if(!rep)return `<div class="vh"><div><h2>Owner</h2><p>${repBad?'This page could not load. Check your connection.':'Loading…'}</p></div><button data-m="fresh">Refresh</button></div>`;
  const P=rep.people,Ac=rep.activity,by={},t=A().today(),wk=A().plus(t,-6);P.forEach(p=>by[p.id]=p);const real=Ac.filter(x=>!/^did-/.test(x.p)),act=d=>new Set(Ac.filter(x=>x.d>=d).map(x=>x.u)).size,sec=l=>l.reduce((n,x)=>n+x.s,0);
  const l=who?Ac.filter(x=>x.u===who):Ac,pg={};l.forEach(x=>{if(!/^did-/.test(x.p)&&x.d>=wk)pg[x.p]=(pg[x.p]||0)+x.s});const top=Object.entries(pg).sort((a,b)=>b[1]-a[1]),mx=(top[0]||[0,1])[1]||1,K={fc:'card',card:'question',run:'quiz run',ws:'writing hub item',nt:'note',cb:'case brief',fl:'file',ln:'link',pc:'possible class',ev:'date',tb:'time block',td:'to-do',pl:'study plan',ex:'exam setup',sit:'exam taken'};
  return `<div class="vh"><div><h2>Owner</h2><p>Only you can open this page. Sign-ups are ${rep.open?'open to everyone':'locked'}.</p></div><button data-m="fresh">Refresh</button></div>
  <div class="tiles">${[[P.length,P.length===1?'account':'accounts'],[act(t),'here today'],[act(wk),'here in 7 days'],[time(sec(real.filter(x=>x.d>=wk))),'used in 7 days'],[(rep.bytes/1048576).toFixed(0)+' MB','of 500 MB storage']].map(([a,b])=>`<div class="panel"><b>${a}</b><span>${b}</span></div>`).join('')}</div>
  <div class="panel" style="margin-bottom:16px"><h3>People</h3><div class="scroll"><table class="ut"><thead><tr><th>Person</th><th>School</th><th>Joined</th><th>Last here</th><th>7 days</th><th>Saved</th></tr></thead>${P.map(p=>`<tr class="${p.id===who?'on':''}"><td><button class="link" data-m="who" data-id="${esc(p.id)}">${esc(nm(p))}</button><small>${esc(p.email)}</small></td><td>${esc([(p.profile||{}).school,(p.profile||{}).year].filter(Boolean).join(', ')||'Not given')}</td><td>${day(p.created_at)}</td><td>${p.last_at?at(p.last_at):'Never'}</td><td>${time(sec(real.filter(x=>x.u===p.id&&x.d>=wk)))}</td><td>${Object.keys(K).filter(k=>p.counts[k]).map(k=>pl(p.counts[k],K[k])).join(', ').replace(/exam takens/g,'exams taken')||'Nothing yet'}<small>${(p.bytes/1048576).toFixed(1)} MB</small></td></tr>`).join('')}</table></div></div>
  ${who&&by[who]?`<div class="row" style="margin:0 0 12px;align-items:center"><b>Showing ${esc(nm(by[who]))}</b><button class="sm" data-m="who" data-id="">Show everyone</button></div>`:''}
  <div class="g2"><div><div class="panel"><h3>What happened</h3>${l.slice(0,60).map(x=>`<div class="li"><div class="tx"><b>${esc(by[x.u]?nm(by[x.u]):'Someone')}: ${esc(PAGES[x.p]||x.p)}</b><small>${at(x.at)}${/^did-/.test(x.p)?' · '+pl(x.n,'time'):' · '+time(x.s)+' that day, opened '+pl(x.n,'time')}</small></div></div>`).join('')||'<p class="emp">Nothing in the last 30 days.</p>'}</div></div>
  <div><div class="panel"><h3>Time on each page, 7 days</h3>${top.map(([p,s])=>`<div class="hb"><span>${esc(PAGES[p]||p)}</span><span>${time(s)}</span><i style="width:${Math.max(2,s/mx*100)}%"></i></div>`).join('')||'<p class="emp">No time recorded yet.</p>'}</div></div></div>`}

/* ---------- clicks and typing ---------- */
const sure=(b,t)=>{if(b.dataset.arm)return true;const o=b.textContent;b.dataset.arm=1;b.textContent=t;setTimeout(()=>{delete b.dataset.arm;b.textContent=o},5000);return false};
async function click(m,b){
  if(m==='docx'||m==='pdf'||m==='gdoc')return exportAs(m,b);
  if(m==='file')return A().backupFile();
  if(m==='fresh'){b.textContent='Loading…';return loadOwner()}
  if(m==='who'){who=b.dataset.id===who?'':b.dataset.id;return redraw('owner')}
  if(m==='usage'){await sendUse();await loadAccount();if(await A().saveFile('my-usage-'+A().today()+'.csv',usageFile(),'text/csv')){toast('Usage saved to your downloads. It opens in Excel or Google Sheets.');did('usage')}return}
  if(m==='pass'){const v=$('meP').value;if(v.length<8)return toast('Use 8 characters or more.');b.disabled=true;const {error}=await sb.auth.updateUser({password:v});b.disabled=false;if(!error)$('meP').value='';return toast(!error?'Password changed':error.code==='same_password'?'That is already your password.':error.code==='weak_password'?'Pick a longer or less common password.':error.code==='reauthentication_needed'?'Sign out, sign back in, then try again.':'That did not work. Try again in a minute.')}
  if(m==='goback'){if(!sure(b,'Tap again to go back'))return;if(!await WEB.settled())return toast('Some work is still saving. Try again in a moment.');did('backup');const {error}=await sb.rpc('restore_backup',{slot:b.dataset.id});if(error)return toast('That did not work. Nothing was changed.');return WEB.fresh()}
  if(m==='nouse'){if(!sure(b,'Tap again to delete'))return;use={};const {error}=await sb.rpc('erase_my_data',{what:'usage'});if(error)return toast('That did not work. Nothing was deleted.');usage=[];toast('Usage history deleted');return redraw('account')}
  if(m==='nowork'){if(!sure(b,'Tap again. This erases your work for good.'))return;try{await LIB.wipeFiles()}catch(e){return toast('Your files could not be deleted yet, so nothing was erased. Try again in a minute.')}const {error}=await sb.rpc('erase_my_data',{what:'work'});if(error)return toast('That did not work. Nothing was deleted.');return WEB.fresh()}
  WEB.click(m,b)}
function input(e){const k=e.target.dataset.me;if(k&&me){me[k]=e.target.value;const s=$('meS');if(s)s.textContent='Saving…';saveMe();return}
  if(e.type==='change'){if(e.target.name==='dlset'){pickd.set=e.target.value;pickd.doc=false;e.target.blur();redraw('files')}else if(e.target.id==='dlcls'){pickd.cls=e.target.value;pickd.doc=false;e.target.blur();redraw('files')}}}
window.EXAMS=ExamCenter();const LIB=Library(sb,user,give);Object.assign(SETS,LIB.SETS);const REC=ClassRecord(zip,xml,LIB),HBK=Handbook(sb,user,LIB);const SD=SchoolDates(HBK,REC.t),RB=RuleBooks(),TB=TimeBlocks(),GD=Guide(),WH=WritingHub(give);SETS.drafts=WH.set;const V=[WH.view,REC.view,HBK.view,GD.view].concat(LIB.views,[EXAMS.view,{k:'files',l:'Downloads',ic:'<path d="M12 4v11M7.5 11 12 15.5 16.5 11M5 20h14"/>',draw:filesView,open(){pickd.doc=false}},{k:'account',l:'Account',ic:'<circle cx="12" cy="8.5" r="4"/><path d="M4.5 20c1-4 4-6 7.5-6s6.500 2 7.500 6"/>',draw:accountView,open:loadAccount}]);
if(owner)V.push({k:'owner',l:'Owner',ic:'<path d="M12 3.500 20 7v5c0 4.500-3.200 7.500-8 9-4.800-1.500-8-4.500-8-9V7zM8.500 12l2.500 2.500 4.500-4.500"/>',draw:ownerView,open:loadOwner});
if(window.HOME)HOME.wire(sb,user);if(window.MENU)setTimeout(()=>sb.from('docs').select('data').eq('id','me-profile').maybeSingle().then(r=>{const d=r.data&&r.data.data;if(d&&d.name)MENU.setWho(d.name)},()=>{}),900);
return{views:V,click,input,watch,sendUse,quick:LIB.quick,find:LIB.find,book:LIB.book,wipeFiles:LIB.wipeFiles,lib:LIB.t,rec:REC.t,hb:HBK,sd:SD,tb:TB,guide:GD.t,write:WH.t,rb:RB,library:LIB}};

/* an open tab keeps running the version it started with, so it looks for a newer one and offers it */
(()=>{let t0=0,shown=false;const look=async()=>{if(shown||document.hidden||Date.now()-t0<60000)return;t0=Date.now();try{const s=await (await fetch('config.js?t='+t0,{cache:'no-store'})).text(),v=(s.match(/"v":"([^"]+)"/)||[])[1];if(!v||v===DESK.v)return;shown=true;const b=document.createElement('div');b.id='newv';b.setAttribute('role','status');b.innerHTML='<span><b>Your site was updated.</b> Refresh to get what is new.</span><button type="button" class="pri">Refresh</button><button type="button" aria-label="Not now">Later</button>';
  b.children[1].onclick=async()=>{b.children[1].disabled=true;b.children[1].textContent='Refreshing';try{await fetch(location.pathname,{cache:'reload'})}catch(e){}location.reload()};b.children[2].onclick=()=>{b.remove();shown=false;t0=Date.now()+1800000};document.body.append(b)}catch(e){}};
setTimeout(look,4000);setInterval(look,120000);addEventListener('focus',look);document.addEventListener('visibilitychange',look)})();
