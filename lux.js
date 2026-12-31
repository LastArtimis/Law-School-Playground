/* Movement for the whole site. It watches the pages the app draws and adds motion on top, so no page depends on it.
   Rules: under half a second for anything seen often, only transform and opacity move, nothing runs when the device asks for less motion. */
(function(){
'use strict';
const root=document.documentElement,$=i=>document.getElementById(i),calm=()=>matchMedia('(prefers-reduced-motion:reduce)').matches||root.dataset.still==='1';
const EO='cubic-bezier(.23,1,.32,1)';
/* Time of day for the room. "Automatic" follows the real hour (in the chosen time zone, via window.siteNow when the app provides it); the student can also lock it to a part of the day. The drawing is coloured by CSS keyed on data-tod, so changing it recolours at once. */
const TODS=[['auto','Automatic'],['morning','Morning'],['afternoon','Afternoon'],['evening','Evening'],['night','Night']];
const todPref=()=>{try{return localStorage.getItem('desk_tod')||'auto'}catch(e){return 'auto'}};
const byHour=d=>{const h=d.getHours();return h<5?'night':h<12?'morning':h<17?'afternoon':h<21?'evening':'night'};
const tod=()=>{const p=todPref(),now=(typeof window.siteNow==='function'?window.siteNow():new Date());root.dataset.tod=(p==='auto'?byHour(now):p)};tod();setInterval(tod,6e5);
/* the app's home settings call these: a list of choices, the current one, and set(), which recolours and repaints at once */
window.roomScene={options:()=>TODS.map(([id,label])=>({id,label})),get:todPref,set(id){if(!TODS.some(t=>t[0]===id))return;try{localStorage.setItem('desk_tod',id)}catch(e){}tod();paintRoom()}};
/* the app draws the student's own picture, or a plain wash, in place of the room when it sets data-homebg; get out of the way cleanly then */
/* Study-scene backgrounds. The app's home settings set html data-homebg to a scene id (room, office, white, cabin...), or "own"/"plain" for their own picture. data-live="1" turns on a scene's weather. The design here draws the scene and its weather; the app owns the picker, rotate and saving. */
const sceneId=()=>{const b=root.dataset.homebg;return(window.SCENES&&window.SCENES[b])?b:'room'};
function weather(id,r){const meta=(window.SCENE_META||[]).find(m=>m.id===id),on=root.dataset.live==='1'||root.dataset.live==='on';const want=(meta&&meta.wx&&on)?meta.wx:'';let wx=r.querySelector('.wx');if(!want){if(wx)wx.remove();return}if(wx&&wx.dataset.k===want)return;if(wx)wx.remove();wx=document.createElement('div');wx.className='wx wx-'+want;wx.dataset.k=want;const n=want==='snow'?70:96;let h='';for(let i=0;i<n;i++){const x=(i*53)%100,dur=want==='snow'?(6+i%5):(0.7+(i%4)*0.18),del=want==='snow'?((i*0.137)%1*9):((i*0.09)%1*1.1);h+=`<i style="left:${x}%;animation-duration:${dur.toFixed(2)}s;animation-delay:-${del.toFixed(2)}s;--o:${(0.3+(i%6)*0.1).toFixed(2)}"></i>`}wx.innerHTML=h;r.appendChild(wx)}
function sceneTone(id){const m=(window.SCENE_META||[]).find(x=>x.id===id);return (m&&m.tone&&id!=='room')?m.tone:''}
function paintRoom(r){r=r||document.querySelector('#v-today .room');if(!r)return;const b=root.dataset.homebg;if(b==='own'||b==='plain'){/* their own picture is put in by the app; only the drawing goes */[...r.childNodes].forEach(n=>{if(b==='plain'||n.nodeName!=='IMG')n.remove()});delete r.dataset.scene;root.dataset.sceneTone='';return}const id=sceneId();if(r.dataset.scene!==id){const fn=(window.SCENES&&window.SCENES[id])||window.ROOM;r.innerHTML=fn?fn():'';r.dataset.scene=id}root.dataset.sceneTone=sceneTone(id);weather(id,r)}
new MutationObserver(()=>paintRoom()).observe(root,{attributes:true,attributeFilter:['data-homebg','data-live','data-tod']});
/* the app's home picker calls these */
window.bgScenes={list:()=>(window.SCENE_META||[]).map(m=>({id:m.id,label:m.label,live:!!m.wx,ready:!!m.ready})),get:sceneId,
  set(id){root.dataset.homebg=(window.SCENES&&window.SCENES[id])?id:(id||'');paintRoom()},
  setLive(on){root.dataset.live=on?'1':'';paintRoom()},
  rotate(){const ids=Object.keys(window.SCENES||{});if(!ids.length)return;const cur=sceneId();let n=ids[Math.floor(Math.random()*ids.length)],g=0;while(n===cur&&ids.length>1&&g++<6)n=ids[Math.floor(Math.random()*ids.length)];root.dataset.homebg=n;paintRoom();return n}};
let ghost=null,shown='',arrived=false,opening=false;
const drop=()=>{if(ghost){ghost.remove();ghost=null}};

/* the menu marker travels to the page you pick */
let last=null;
function marker(){const s=$('side'),b=s.querySelector('[data-v][aria-current=true]');if(!b||!b.offsetHeight)return;const y=b.offsetTop,h=b.offsetHeight;
  if(last&&last.y!==y&&!calm()&&b.animate)try{b.animate([{transform:`translateY(${last.y-y}px) scaleY(${last.h/h})`},{transform:'none'}],{duration:320,easing:EO,pseudoElement:'::before'})}catch(e){}
  last={y,h}}
/* the picture and the lamp go in every time the desk is drawn; the lamp is lit once there is study time today */
function room(){const s=document.querySelector('#v-today .shelf');if(!s||!s.querySelector('.books,.nobk'))return;
  let r=s.querySelector('.room');if(!r){r=document.createElement('div');r.className='room';s.prepend(r)}paintRoom(r);
  if(s.querySelector('.books')&&!s.querySelector('.lamp')){const l=document.createElement('div'),m=parseInt((s.querySelectorAll('.stats b')[1]||{}).textContent,10);l.className='lamp'+(m>0?' lit':'');l.innerHTML=LAMP;s.insertBefore(l,s.querySelector('.shelfend'))}rows()}
function rows(){let y=-1;document.querySelectorAll('#v-today .books').forEach(b=>{b.classList.remove('cont');if(b.offsetTop===y)b.classList.add('cont');y=b.offsetTop});const l=document.querySelector('.lamp'),b=[...document.querySelectorAll('#v-today .books')].pop();if(l&&b){l.style.display='';if(Math.abs(l.offsetTop+l.offsetHeight-b.offsetTop-b.offsetHeight)>4)l.style.display='none'}}
addEventListener('resize',rows);

function countUp(el){el.querySelectorAll('.stats b').forEach(b=>{const n=parseInt(b.textContent,10);if(!(n>0)||String(n)!==b.textContent.trim())return;const t0=performance.now(),f=t=>{const p=Math.min(1,Math.max(0,(t-t0)/850));b.textContent=Math.round(n*(1-Math.pow(1-p,3)));if(p<1)requestAnimationFrame(f)};requestAnimationFrame(f)})}
const once=(el,c,ms)=>{el.classList.remove(c);void el.offsetWidth;el.classList.add(c);setTimeout(()=>el.classList.remove(c),ms)};
function arrive(v){v.querySelectorAll('.book').forEach((b,i)=>b.style.setProperty('--k',i));once(v,'mv-in',2600);countUp(v)}
function page(){room();const v=document.querySelector('#content>.view:not([hidden])');if(!v||!v.children.length)return;
  if(v.id===shown)return;shown=v.id;if(calm()||opening)return;
  if(v.id==='v-today'&&!arrived){arrived=true;arrive(v);return}
  once(v,'mv-page',560)}

/* a book leaves the shelf, turns to show its cover, and opens */
function box(cover,book,w,h){const g=document.createElement('div');g.className='mv-ghost';g.setAttribute('aria-hidden','true');g.inert=true;
  const c=cover.cloneNode(true),b=book.cloneNode(true),sp=cover.closest('.spread');c.style.setProperty('--c',sp.style.getPropertyValue('--c'));c.style.setProperty('--g',sp.style.getPropertyValue('--g'));
  g.style.cssText=`width:${w}px;height:${h}px`;b.className=b.className.replace(/\b(pull|mv-at)\b/g,'');b.style.visibility='visible';g.append(c,b);return g}
const slot=(from,to)=>{const k=from.height/to.height;return{k,x:from.right-to.left,y:from.top-to.top}};
function fly(g,to,from,back,done){const {k,x,y}=slot(from,to),m=to.height/2,at=(dx,dy,s,r)=>`translate(${dx}px,${dy+m*s}px) perspective(1500px) scale3d(${s},${s},${s}) rotateY(${r}deg) translateY(${-m}px)`;
  g.style.left=to.left+'px';g.style.top=to.top+'px';g.querySelector('.book').style.cssText+=`;width:${from.width/k}px`;
  const inner=g.querySelector('.book');inner.style.width=from.width+'px';inner.style.height=from.height+'px';inner.style.transform='';inner.style.setProperty('transform',`scale3d(${1/k},${1/k},${1/k}) rotateY(-90deg)`,'important');
  document.body.append(g);ghost=g;
  const K=[{transform:at(x,y,k,90),easing:'cubic-bezier(.3,0,.3,1)'},{transform:at(x,y-34,k*1.03,90),offset:.24,easing:'cubic-bezier(.45,0,.2,1)'},{transform:at(0,0,1,0)}];
  const a=g.animate(back?[{transform:at(0,0,1,0),easing:'cubic-bezier(.45,0,.3,1)'},{transform:at(x,y-26,k*1.02,90),offset:.76,easing:'ease-in'},{transform:at(x,y,k,90)}]:K,{duration:back?440:640,fill:'both'});
  const end=()=>{if(ghost===g)ghost=null;g.remove();done()};a.onfinish=end;a.oncancel=end}
/* the page you are leaving fades instead of vanishing */
function fade(v,hide){const r=v.getBoundingClientRect(),c=v.cloneNode(true),h=hide&&c.querySelector(hide);if(h)h.style.visibility='hidden';c.removeAttribute('id');c.querySelectorAll('[id]').forEach(x=>x.removeAttribute('id'));c.setAttribute('aria-hidden','true');c.inert=true;const bs=[...v.querySelectorAll('.books')].map(b=>b.scrollLeft);
  c.style.cssText+=`;position:fixed;margin:0;left:${r.left}px;top:${r.top}px;width:${r.width}px;z-index:3;pointer-events:none`;return()=>{document.body.append(c);c.querySelectorAll('.books').forEach((b,i)=>b.scrollLeft=bs[i]);const a=c.animate([{opacity:1},{opacity:0}],{duration:240,easing:'ease-out',fill:'both'});a.onfinish=a.oncancel=()=>c.remove()}}
function openBook(el){rest();el.style.visibility='';const from=el.getBoundingClientRect(),n=el.dataset.b,copy=el.cloneNode(true),out=fade($('v-today'),`.book[data-b="${CSS.escape(n)}"]`);drop();opening=true;WEB.pages.book(n);opening=false;shown='v-book';
  const sp=document.querySelector('#v-book .spread');if(!sp)return;sp.classList.remove('opening');const cover=sp.querySelector('.cover'),to=cover.getBoundingClientRect();
  sp.classList.add('mv-open');out();fly(box(cover,copy,to.width,to.height),to,from,false,()=>{cover.style.visibility='visible';setTimeout(()=>{sp.classList.remove('mv-open');cover.style.visibility=''},380)})}
function shutBook(){const cover=document.querySelector('#v-book .cover'),r=cover.getBoundingClientRect(),n=sessionStorage.getItem('desk_book'),seen=r.bottom>0&&r.top<innerHeight;const keep=document.querySelector('#v-book .spread').cloneNode(true),out=fade($('v-book'),'.cover');
  drop();opening=true;APP.go('today');opening=false;shown='v-today';room();const v=$('v-today');once(v,'mv-page',560);
  const el=[...v.querySelectorAll('.book')].find(b=>b.dataset.b===n);if(!el||!seen)return;
  const bs=el.closest('.books'),q=el.getBoundingClientRect(),w=bs.getBoundingClientRect();if(q.left<w.left||q.right>w.right)bs.scrollLeft+=q.left-w.left-w.width/2+q.width/2;
  v.classList.remove('mv-page');out();const t=el.getBoundingClientRect();if(t.top>innerHeight||!t.height)return;el.style.visibility='hidden';
  fly(box(keep.querySelector('.cover'),el,r.width,r.height),r,t,true,()=>{el.style.visibility=''})}
document.addEventListener('click',e=>{if(calm()||!window.APP||!e.isTrusted&&!e.detail&&!window.__mvtest)return;
  const b=e.target.closest('#v-today .shelf .book[data-b]');if(b){e.stopPropagation();e.preventDefault();openBook(b);return}
  if(e.target.closest('#v-book [data-m=to][data-id=today]')&&document.querySelector('#v-book .cover')){e.stopPropagation();e.preventDefault();shutBook();return}
  drop()},true);
addEventListener('resize',drop);

/* click behind anything that opens over the page and it closes, the way tapping the dark area does on a phone, so you never hunt for Cancel. A click on the panel itself, or inside a field you are typing in, is a child of the panel and never the backdrop, so nothing you have typed is lost. */
(function(){let down=false,typed=false;const off=(d,e)=>{const r=d.getBoundingClientRect();return e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom};
/* the press must start and end outside the panel, so dragging over words never closes it; once something is typed or picked, only the buttons close it */
document.addEventListener('pointerdown',e=>{const d=$('dlg');down=!!(d&&d.open&&e.target===d&&off(d,e))},true);
const mark=e=>{if(e.target.closest&&e.target.closest('#dlg'))typed=true};document.addEventListener('input',mark,true);document.addEventListener('change',mark,true);
const d0=$('dlg');if(d0)new MutationObserver(()=>{if(d0.open)typed=false}).observe(d0,{attributes:true,attributeFilter:['open']});
document.addEventListener('click',e=>{const d=$('dlg');if(!d||!d.open||e.target!==d||!down||typed||!off(d,e))return;const b=d.querySelector('[data-no]');if(b)b.click();else if(window.APP&&APP.shut)APP.shut();else d.close()},true)})();

/* On a computer, rest the mouse on a book and a quick card opens with what is inside; clicking still opens the class, and clicking away closes it. Touch screens have no hover, so a tap opens as before. */
(function(){if(!matchMedia('(hover:hover) and (pointer:fine)').matches)return;let peek,cur,openT,closeT;
const hide=()=>{clearTimeout(openT);clearTimeout(closeT);closeT=setTimeout(()=>{if(peek)peek.hidden=true;cur=null},200)};
const make=()=>{peek=document.createElement('div');peek.className='peek';peek.hidden=true;peek.addEventListener('pointerenter',()=>clearTimeout(closeT));peek.addEventListener('pointerleave',hide);document.body.appendChild(peek);return peek};
const show=b=>{cur=b;const p=peek||make();const al=(b.getAttribute('aria-label')||'').replace(/\s+/g,' ').trim(),c=al.indexOf(':');const t=c>=0?al.slice(0,c):((b.querySelector('b')||{}).textContent||al);const u=c>=0?al.slice(c+1).trim():'';p.innerHTML='<b></b>'+(u?'<span></span>':'')+'<button type="button">Open</button>';p.querySelector('b').textContent=t;if(u)p.querySelector('span').textContent=u;p.querySelector('button').onclick=()=>{p.hidden=true;cur=null;b.click()};p.hidden=false;const r=b.getBoundingClientRect(),pr=p.getBoundingClientRect();let x=r.left+r.width/2-pr.width/2,y=r.top-pr.height-10;x=Math.max(8,Math.min(x,innerWidth-pr.width-8));if(y<8)y=r.bottom+10;p.style.left=x+'px';p.style.top=y+'px'};
document.addEventListener('pointerover',e=>{if(!e.target.closest)return;const b=e.target.closest('.book');if(!b)return;if($('dlg')&&$('dlg').open)return;if(b===cur){clearTimeout(closeT);return}clearTimeout(openT);clearTimeout(closeT);openT=setTimeout(()=>show(b),170)});
document.addEventListener('pointerout',e=>{if(!e.target.closest)return;const b=e.target.closest('.book');if(b&&!b.contains(e.relatedTarget)&&(!peek||!peek.contains(e.relatedTarget)))hide()});
document.addEventListener('pointerdown',e=>{if(peek&&!peek.hidden&&!peek.contains(e.target)&&!(cur&&cur.contains(e.target)))hide()},true);
addEventListener('scroll',()=>{if(peek&&!peek.hidden)hide()},true);})();

/* Slide the menu out when the mouse reaches the screen edge, on a computer: only when the menu is hidden, or it's a top/bottom bar so there's no rail to aim at. The saved choice is left alone. It tucks back when you leave, but stays while you tab through it (keyboard focus) or a menu or drag is open (data-mhold). The edge is the right side when the bar lives on the right. */
(function(){if(!matchMedia('(hover:hover) and (pointer:fine)').matches)return;let lv;
  const canPeek=()=>{const b=root.dataset.bar,s=root.dataset.side;return s==='off'||b==='top'||b==='bottom'};
  const edge=()=>root.dataset.bar==='right'?'right':'left';
  const open=()=>{if(!canPeek())return;clearTimeout(lv);root.dataset.peek=edge()};
  const close=()=>{clearTimeout(lv);lv=setTimeout(()=>{if(root.dataset.mhold!=null&&root.dataset.mhold!=='')return;const sd=$('side');if(sd&&sd.contains(document.activeElement))return;delete root.dataset.peek},180)};
  document.addEventListener('pointermove',e=>{if(!canPeek()){if('peek'in root.dataset)close();return}const near=edge()==='right'?e.clientX>=innerWidth-5:e.clientX<=5;if(near&&e.clientY>54)open();else if('peek'in root.dataset){const sd=$('side');if(!sd||!sd.contains(e.target))close()}});
  const sd=$('side');if(sd){sd.addEventListener('pointerenter',()=>clearTimeout(lv));sd.addEventListener('pointerleave',close);sd.addEventListener('focusin',()=>clearTimeout(lv));sd.addEventListener('focusout',close)}})();

/* the row of books rises toward the mouse */
const fine=matchMedia('(hover:hover) and (pointer:fine)');let row=null,raf=0;
const rest=()=>{if(row){row.querySelectorAll('.book').forEach(b=>{b.style.transform='';b.classList.remove('mv-at')});row=null}};
document.addEventListener('pointermove',e=>{if(!fine.matches||calm()||raf)return;raf=requestAnimationFrame(()=>{raf=0;const t=document.elementFromPoint(e.clientX,e.clientY);if(!t)return;
  const r=t.closest('.books');if(r!==row)rest();
  if(r&&!t.closest('.plate')){row=r;const rr=r.getBoundingClientRect();r.querySelectorAll('.book').forEach(b=>{const x=rr.left+b.offsetLeft-r.offsetLeft-r.scrollLeft+b.offsetWidth/2,d=(e.clientX-x)/b.offsetWidth,a=Math.exp(-d*d*.8),at=Math.abs(d)<=.5;b.classList.toggle('mv-at',at);
      b.style.transform=a<.02?'':`perspective(700px) translateY(${(-22*a).toFixed(1)}px) rotateY(${at?(d*22).toFixed(1):0}deg)`;if(at){b.style.setProperty('--mx',(d+.5)*100+'%');b.style.setProperty('--my',(e.clientY-rr.top)/rr.height*100+'%')}})}
  else rest();
  const sh=t.closest('.shelf');if(sh){const x=e.clientX/innerWidth-.5,y=e.clientY/innerHeight-.5,m=(q,k)=>sh.querySelectorAll(q).forEach(n=>n.style.transform=`translate(${(-x*k).toFixed(1)}px,${(-y*k*.5).toFixed(1)}px)`);m('.room .wall',14);m('.room .far',38)}})},{passive:true});
document.addEventListener('pointerleave',rest);

/* gold sparks when something is checked off */
document.addEventListener('click',e=>{const i=e.target;if(calm()||i.type!=='checkbox'||!i.checked||!i.closest('.li,.tick'))return;const r=i.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
  for(let k=0;k<12;k++){const s=document.createElement('i'),a=k/12*6.283,d=26+k%3*13;s.className='mv-spark';s.style.left=x+'px';s.style.top=y+'px';document.body.append(s);s.animate([{transform:'none',opacity:1},{transform:`translate(${Math.cos(a)*d}px,${Math.sin(a)*d}px) scale(.2)`,opacity:0}],{duration:520+k%3*90,easing:EO}).onfinish=()=>s.remove()}},true);

/* flash cards turn over */
new MutationObserver(ms=>{if(calm())return;const nu=$('over').querySelector('.fc.back');if(!nu||nu.dataset.mv)return;nu.dataset.mv=1;let old=null;ms.forEach(m=>m.removedNodes.forEach(n=>{if(n.nodeType===1){const f=n.matches('.fc')?n:n.querySelector('.fc');if(f&&!f.classList.contains('back')&&f.id==='fcard')old=f}}));if(!old)return;
  const r=nu.getBoundingClientRect();nu.classList.add('mv-turn');setTimeout(()=>nu.classList.remove('mv-turn'),520);old.removeAttribute('id');old.setAttribute('aria-hidden','true');old.inert=true;old.style.cssText+=`;position:fixed;margin:0;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;max-width:none;z-index:40;overflow:hidden;pointer-events:none;animation:none;backface-visibility:hidden;-webkit-backface-visibility:hidden`;
  document.body.append(old);const P='perspective(1400px) ';const a=old.animate([{transform:P+'rotateY(0)'},{transform:P+'rotateY(-180deg)'}],{duration:500,easing:EO,fill:'both'});a.onfinish=a.oncancel=()=>old.remove()}).observe($('over'),{childList:true});

new MutationObserver(marker).observe($('side'),{childList:true});
new MutationObserver(page).observe($('content'),{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
marker();page();
})();
