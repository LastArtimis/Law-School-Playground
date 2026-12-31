/* Quotes on the Today page. Every student gets their own shuffled order, and the place in it is saved, so nothing repeats until all of them have been seen. */
window.QT=(function(){
'use strict';
const A=()=>window.APP,$=i=>document.getElementById(i),esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let Q=null,going=0,ord=null,key='',mine=null,timer=0;
const load=()=>{if(Q||going)return;going=1;fetch('quotes.json?v='+(window.DESK||{}).v).then(r=>{if(!r.ok)throw 0;return r.json()}).then(j=>{Q=j;paint()}).catch(()=>{going=0;const c=$('qtd');if(c)c.hidden=true})};
/* new quotes are only ever added at the end of the file, and get shuffled as their own block, so earlier places do not move. A quote that was taken out leaves a 0 in its slot, for the same reason, and the card steps over it */
const mix=(a,b,s)=>{const l=[];for(let i=a;i<b;i++)l.push(i);let x=(s+a)>>>0;const r=()=>{x=x+0x6D2B79F5|0;let t=Math.imul(x^x>>>15,1|x);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};for(let i=l.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[l[i],l[j]]=[l[j],l[i]]}return l};
function st(){const s=A().D.app.qt||{},t=A().today();if(!mine||(s.at||0)>mine.at)mine={s:s.s||Math.floor(Math.random()*1e9)+1,p:s.p||0,d:s.d||'',b:s.b||[],at:s.at||0};
  const n=mine.b.reduce((a,b)=>a+b,0);if(Q.n>n){mine.b=mine.b.concat(Q.n-n)}
  if(mine.d!==t){if(mine.d)mine.p++;mine.d=t;keep()}
  const k=mine.s+':'+mine.b;if(k!==key){key=k;ord=[];let a=0;mine.b.forEach(b=>{ord=ord.concat(mix(a,a+b,mine.s));a+=b});ord=ord.filter(i=>i<Q.n)}while(!live(mine.p))mine.p++;return mine}
const live=p=>!!Q.q[ord[p%ord.length]],step=d=>{let p=mine.p+d;while(p>=0&&!live(p))p+=d;return p};
const save=()=>{clearTimeout(timer);timer=0;if(mine){mine.at=Date.now();A().put('app','qt',{s:mine.s,p:mine.p,d:mine.d,b:mine.b,at:mine.at},true)}},keep=()=>{clearTimeout(timer);timer=setTimeout(save,250)};
addEventListener('pagehide',()=>{if(timer)save()});
const now=()=>{const m=st(),i=ord[m.p%ord.length],[q,b,s]=Q.q[i];return{q,b:Q.by[b],s:Q.src[s]}};
const inner=()=>{const x=now();return`<button type="button" class="qtn" data-qt="1"><q>${esc(x.q).split(' / ').join('<br>')}</q><span class="qtb">${esc(x.b)}</span><span class="qts">${esc(x.s)}</span><span class="qtx">Next quote</span></button>${step(-1)>=0?'<button type="button" class="qtp" data-qt="-1">Back</button>':''}`};
function paint(){const c=$('qtd');if(c&&Q&&A()&&A().loaded()){c.innerHTML=inner();c.hidden=false}}
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-qt]');if(!b||!Q)return;const d=+b.dataset.qt;st();{const p=step(d);if(p>=0)mine.p=p}keep();paint();const f=document.querySelector(`#qtd [data-qt="${d}"]`)||document.querySelector('#qtd .qtn');if(f)f.focus({preventScroll:true})});
return{card:()=>{if(!Q)load();return`<div class="qtd" id="qtd" role="region" aria-label="Quote" aria-live="polite">${Q?inner():''}</div>`},now,count:()=>Q?Q.q.filter(Boolean).length:0,place:()=>mine&&mine.p}})();
