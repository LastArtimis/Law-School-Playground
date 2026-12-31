/* ---- Account saving. One private collection per person; every document id starts with its kind (card-, run-, ws-, srs-, ev-, ...). ---- */
var Sync=(function(){
  var PK='lb_pending_v1',col=null,state='local',subs={},docs={},live=false,q={},busy=false,last={},wait=0,watchers=[],savedAt=0,blank=false;
  try{q=JSON.parse(localStorage.getItem(PK)||'{}')||{}}catch(e){q={}}
  function stable(v){return JSON.stringify(v,function(k,x){if(x&&typeof x==='object'&&!Array.isArray(x)){var o={};Object.keys(x).sort().forEach(function(y){o[y]=x[y]});return o}return x})}
  function keep(){try{localStorage.setItem(PK,JSON.stringify(q))}catch(e){}}
  function set(s){if(s!==state){state=s}watchers.forEach(function(f){try{f(state,Object.keys(q).length)}catch(e){}})}
  function put(id,data){if(state==='off')return;q[id]=data===null?null:JSON.parse(JSON.stringify(data));keep();set(state);pump()}
  function pump(){
    if(!col||busy)return;var id=Object.keys(q)[0];if(!id){if(state==='saving')set('saved');return}
    busy=true;var data=q[id],body=stable(data);set('saving');last[id]=body;
    var p;try{p=data===null?col.doc(id).delete():col.doc(id).set(data)}catch(e){p=Promise.reject(e)}
    Promise.resolve(p).then(function(){
      if(q.hasOwnProperty(id)&&stable(q[id])===body)delete q[id];
      if(data===null)delete docs[id];else docs[id]=data;
      savedAt=Date.now();wait=0;busy=false;keep();setTimeout(pump,30);
    },function(e){
      busy=false;var c=e&&e.code;
      if(c==='invalid_argument'||e instanceof TypeError){delete q[id];keep();set('error');setTimeout(pump,200);return}
      if(c==='revoked'||c==='not_granted'||c==='capability_disabled'){set('error');return}
      if(c==='quota_exceeded'){set('full');return}
      wait=Math.min(60000,(wait||1000)*2);set('retry');setTimeout(pump,wait);
    });
  }
  function group(prefix){
    var out=[],p=prefix+'-';
    Object.keys(docs).forEach(function(k){if(k.indexOf(p)===0&&!q.hasOwnProperty(k))out.push(JSON.parse(JSON.stringify(docs[k])))});
    Object.keys(q).forEach(function(k){if(k.indexOf(p)===0&&q[k])out.push(JSON.parse(JSON.stringify(q[k])))});
    return out;
  }
  function deliver(prefix){var s=subs[prefix];if(!s||!live)return;var f=!s.seen;s.seen=true;try{s.cb(group(prefix),f)}catch(e){console.error(e)}}
  function start(){
    if(typeof claude==='undefined'||!claude.use){state='off';set('off');return}
    Promise.all([claude.use('db'),claude.use('user')]).then(function(r){
      var db=r[0],u=r[1];if(!db||!u){state='off';q={};keep();set('off');return}
      return u.id().then(function(id){
        if(!id){state='off';set('off');return}
        col=db.collection('data/users/'+id);
        col.onSnapshot(function(snap){
          if(snap.metadata&&snap.metadata.fromCache&&!live)return;
          var ch={},seen={};
          snap.docs.forEach(function(d){
            seen[d.id]=1;var v=d.data(),b=stable(v);
            if(live&&stable(docs[d.id])===b)return;
            docs[d.id]=v;if(live&&last[d.id]===b)return;ch[d.id.split('-')[0]]=1;
          });
          Object.keys(docs).forEach(function(k){if(!seen[k]&&!q.hasOwnProperty(k)){delete docs[k];ch[k.split('-')[0]]=1}});
          if(!live){live=true;blank=!snap.docs.length;set('saved');Object.keys(subs).forEach(deliver);pump()}
          else Object.keys(ch).forEach(deliver);
        },function(){set('error')});
      });
    }).catch(function(){state='off';set('off')});
  }
  return {
    start:start,
    /* true when the account held nothing at all: then this device's copy is uploaded, never treated as deleted elsewhere */
    blank:function(){return blank},
    sub:function(prefix){return {
      doc:function(id){return {set:function(d){put(prefix+'-'+id,d)},delete:function(){put(prefix+'-'+id,null)}}},
      has:function(id){var k=prefix+'-'+id;return docs.hasOwnProperty(k)||!!q[k]},
      onSnapshot:function(cb){subs[prefix]={cb:cb,seen:false};if(live)deliver(prefix)}
    }},
    watch:function(f){watchers.push(f);f(state,Object.keys(q).length)},
    text:function(){return {local:'Saved on this device. Connecting to your account…',off:'Saved on this device only.',saving:'Saving to your account…',saved:'Saved to your account.',retry:'Saved on this device. Will try your account again shortly.',error:'Saved on this device. Your account did not accept the last save.',full:'Your account storage is full. New work is saved on this device only.'}[state]}
  };
})();
;
var SEED=PACK.seed||[];
(function(){
var SEEDCLS=[];
var cards=[], extraClasses=[], current='All', revealed={}, editing=null, store=Sync.sub('card'), runStore=Sync.sub('run'), uid='local', seeded=false, seedSets=[], autoSeeded=false;
var LS='lawbank_v1', RLS='lawbank_runs_v1';
var runs=[];
function $(i){return document.getElementById(i)}
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}

/* A question is stored only where it differs from the built-in copy. del holds built-in questions the person removed (id: time; negative = put back). */
var del={},synced={},legacy=false,rsynced={};
function copy(o){return JSON.parse(JSON.stringify(o))}
function diffOf(c){
  var s=SEEDMAP[c.id],d={id:c.id},n=0;
  for(var k in c){if(k.indexOf('editing')===0||k==='id')continue;if(!s||JSON.stringify(c[k])!==JSON.stringify(s[k])){d[k]=c[k];if(k!=='ts')n++}}
  if(s&&s.status&&!c.status){d.status='';n++}
  return n||!s?d:null;
}
function whole(d){return Object.assign(copy(SEEDMAP[d.id]||{}),d)}
function setCards(diffs){
  var by={};diffs.forEach(function(d){by[d.id]=d});
  cards=SEED.filter(function(s){return !(del[s.id]>0)}).map(function(s){return by[s.id]?whole(by[s.id]):copy(s)});
  diffs.forEach(function(d){if(!SEEDMAP[d.id]&&d.q!==undefined)cards.push(d)});
}
function diffs(){return cards.map(diffOf).filter(Boolean)}
function lsLoad(){
  var d=null;try{d=JSON.parse(localStorage.getItem(LS)||'null')}catch(e){}
  if(d&&d.v===2){extraClasses=d.classes||[];del=d.del||{};synced=d.synced||{};setCards(d.diffs||[]);return}
  if(d&&d.cards&&d.cards.length){
    legacy=true;extraClasses=d.classes||[];cards=d.cards;sync();
    var have={},sets=d.seedSets||[];cards.forEach(function(c){have[c.id]=1;if(!c.ts)c.ts=1});
    if(d.seeded)SEED.forEach(function(s){if(!have[s.id]&&sets.indexOf(setOf(s.id))>=0)del[s.id]=1});
    var old=diffs();setCards(old);lsSave();return;
  }
  setCards([]);
}
function lsSave(){try{localStorage.setItem(LS,JSON.stringify({v:2,diffs:diffs(),classes:extraClasses,del:del,synced:synced}))}catch(e){}}
function rlsLoad(){try{var d=JSON.parse(localStorage.getItem(RLS)||'[]')||[];if(Array.isArray(d))runs=d;else{runs=d.runs||[];rsynced=d.synced||{}}}catch(e){runs=[]}}
function rlsSave(){try{localStorage.setItem(RLS,JSON.stringify({runs:runs,synced:rsynced}))}catch(e){}}
function uuid(){return 'c'+Date.now().toString(36)+Math.random().toString(36).slice(2,7)}
function findCard(id){return cards.filter(function(x){return x.id===id})[0]}

// ---- storage: private account database if available, else this browser ----

function dbSave(c){
  c.ts=Date.now();lsSave();var d=diffOf(c);
  if(d)store.doc(c.id).set(d);else if(store.has(c.id))store.doc(c.id).set({id:c.id,ts:c.ts});
}
function dbDel(id){if(SEEDMAP[id]){del[id]=Date.now();metaSave()}lsSave();if(store.has(id))store.doc(id).delete();delete synced[id]}
function saveMany(list){list.forEach(dbSave)}
function metaSave(){lsSave();store.doc('_meta').set({id:'_meta',classes:extraClasses,del:del})}
function ingest(docs,first){
  var by={},meta=null,ae=document.activeElement,aid=ae&&ae.classList&&ae.classList.contains('mineta')?ae.closest('.q').getAttribute('data-id'):null;
  docs.forEach(function(d){if(d.id==='_meta')meta=d;else by[d.id]=d});
  if(Sync.blank())synced={};
  var up=[],mch=false;
  if(meta){
    (meta.classes||[]).forEach(function(c){if(extraClasses.indexOf(c)<0)extraClasses.push(c)});
    var m=meta.del||{};for(var k in m)if(Math.abs(m[k])>=Math.abs(del[k]||0))del[k]=m[k];
    for(k in del)if(del[k]!==m[k])mch=true;if(extraClasses.length>(meta.classes||[]).length)mch=true;
  }else if(extraClasses.length||Object.keys(del).length)mch=true;
  diffs().forEach(function(l){
    var r=by[l.id];
    if(r){if(l.id===aid||(l.ts||0)>(r.ts||0)){by[l.id]=l;up.push(l)}}
    else if(!synced[l.id]){by[l.id]=l;up.push(l)}
  });
  synced={};var list=Object.keys(by).map(function(k){synced[k]=1;return by[k]});
  setCards(list);lsSave();
  if(first||aid)up.forEach(function(d){store.doc(d.id).set(d)});
  if(first&&mch)metaSave();
  render();
}
function ingestRuns(docs,first){
  var by={};docs.forEach(function(d){if(d&&d.startedAt)by[d.id]=d});
  if(Sync.blank())rsynced={};
  runs.forEach(function(l){var r=by[l.id];
    if(r){if((l.ts||0)>(r.ts||0)){by[l.id]=l;if(first)runStore.doc(l.id).set(l)}}
    else if(!rsynced[l.id]){by[l.id]=l;runStore.doc(l.id).set(l)}});
  rsynced={};runs=Object.keys(by).map(function(k){rsynced[k]=1;return by[k]}).sort(function(a,b){return a.startedAt-b.startedAt});
  var open=runs.filter(function(r){return !r.endedAt});open.slice(0,-1).forEach(function(r){r.endedAt=r.ts||r.startedAt});
  rlsSave();render();
}
function importSeed(){
  var n=0;for(var k in del)if(del[k]>0){del[k]=-Date.now();n++}
  if(!n){toast('No built-in questions are missing.');return}
  var d=diffs();setCards(d);metaSave();render();toast(n+(n===1?' question':' questions')+' put back');
}
// add newly shipped material sets (e.g. Torts) once, without re-adding cards you deleted
function setOf(id){return String(id).split('-')[0]}
// ---- quiz runs ----
function AR(){return runs.filter(function(r){return !r.endedAt})[0]||null}
var runSaveT={};
function runSave(r){r.ts=Date.now();rlsSave();clearTimeout(runSaveT[r.id]);runSaveT[r.id]=setTimeout(function(){if(runStore){try{runStore.doc(r.id).set(r)}catch(e){}}},400)}
function runDel(id){runs=runs.filter(function(x){return x.id!==id});rlsSave();clearTimeout(runSaveT[id]);if(runStore){try{runStore.doc(id).delete()}catch(e){}}}
function record(id,patch){
  var r=AR();if(!r||r.ids.indexOf(id)<0)return;
  r.answers[id]=Object.assign(r.answers[id]||{},patch,{ts:Date.now()});
  runSave(r);renderRunbar();
}
function scoreOf(r){
  var s={mcTotal:0,mcOk:0,wTotal:0,wGot:0,unanswered:0,answered:0,wrong:0},bad=[];
  (r.ids||[]).forEach(function(id){
    var q=(r.qs||{})[id]||{},a=(r.answers||{})[id]||{};
    if(q.c){s.mcTotal++;
      if(a.pick){s.answered++;if(a.ok)s.mcOk++;else{s.wrong++;bad.push(id)}}
      else{s.unanswered++;bad.push(id)}}
    else{s.wTotal++;
      if(a.mark==='got'){s.wGot++;s.answered++}
      else if(a.mark==='missed'){s.wrong++;s.answered++;bad.push(id)}
      else{s.unanswered++;bad.push(id)}}
  });
  s.bad=bad;return s;
}
function pct(a,b){return b?Math.round(100*a/b)+'%':'–'}
function scoreText(s){
  var p=[];
  if(s.mcTotal)p.push('Multiple choice '+s.mcOk+'/'+s.mcTotal+' ('+pct(s.mcOk,s.mcTotal)+')');
  if(s.wTotal)p.push('Written: '+s.wGot+' of '+s.wTotal+' marked “got it”');
  if(s.unanswered)p.push(s.unanswered+' not answered');
  return p.join(' · ');
}
function fmt(ts){try{return new Date(ts).toLocaleString([],{weekday:'short',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'})}catch(e){return String(ts)}}
function dur(r){var m=Math.max(1,Math.round(((r.endedAt||Date.now())-r.startedAt)/60000));return m>=60?Math.floor(m/60)+' h '+(m%60)+' min':m+' min'}
function sortCards(list){return list.sort(function(a,b){return a.cls.localeCompare(b.cls)||((a.tord||999)-(b.tord||999))||(a.topic||'').localeCompare(b.topic||'')||a.created-b.created})}
function scopeCards(cls,topic,which){
  return cards.filter(function(c){
    if(cls!=='All'&&c.cls!==cls)return false;
    if(topic!=='all'&&c.topic!==topic)return false;
    if(which==='missed'&&c.status!=='missed')return false;
    if(which==='new'&&c.status)return false;
    return true;
  });
}
function startRun(ids,name,scope){
  if(AR())finishRun(true);
  var qs={},changed=[];
  ids.forEach(function(id){
    var c=findCard(id);if(!c)return;
    qs[id]={t:c.q.replace(/\s+/g,' ').slice(0,170),c:isMC(c)?c.a.match(/^Correct answer: ([A-D])/)[1]:''};
    delete c.status;c.mine='';changed.push(c);
    delete picks[id];delete submitted[id];delete revealed[id];
  });
  var r={id:'r'+Date.now().toString(36),name:name,startedAt:Date.now(),endedAt:null,scope:scope,scoreMode:scope.scoreMode||'live',ids:ids.filter(function(id){return qs[id]}),qs:qs,answers:{}};
  runs.push(r);runSave(r);saveMany(changed);
  $('search').value='';render();window.scrollTo(0,0);
}
function finishRun(silent){
  var r=AR();if(!r)return;
  r.endedAt=Date.now();r.summary=scoreOf(r);runSave(r);
  if(!silent){if(window.cheer&&Object.keys(r.answers||{}).length)setTimeout(function(){cheer('Quiz done')},300);
    render();
    if(r.scoreMode==='hidden'){
      // show score-reveal modal instead of jumping to detail
      renderScoreReveal(r);$('mh').classList.add('on');
    }else{
      openHistory(r.id);
    }
  }
}
function renderScoreReveal(r){
  var s=r.summary||scoreOf(r);
  var body=$('mhBody');
  body.innerHTML='<h3 style="margin-top:0">Quiz finished: '+esc(r.name)+'</h3>'+
    '<div class="note" style="margin-top:0">'+esc(fmt(r.startedAt))+' · took '+esc(dur(r))+'<br>'+esc(scopeLabel(r.scope))+'</div>'+
    '<div style="margin:20px 0;text-align:center">'+
      '<div style="font-size:48px;font-weight:800;color:var(--accent)">'+esc(pct(s.mcOk+s.wGot,s.mcTotal+s.wTotal))+'</div>'+
      '<div style="font-size:15px;margin-top:4px">'+esc(scoreText(s)||'No answers recorded')+'</div>'+
    '</div>'+
    (s.bad.length?'<p style="color:var(--bad);font-weight:600">'+s.bad.length+' question'+(s.bad.length===1?'':'s')+' missed or skipped.</p>':
     '<p style="color:var(--ok);font-weight:600">All questions answered correctly!</p>')+
    '<div class="row"><button class="sm pri" data-h="view" data-id="'+esc(r.id)+'">See full breakdown</button>'+
    (s.bad.length?'<button class="sm" data-h="retake" data-id="'+esc(r.id)+'">Retake the '+s.bad.length+' I missed</button>':'')+
    '<button class="sm" data-h="close">Close</button></div>';
}
function scopeLabel(sc){
  sc=sc||{};
  return (sc.cls&&sc.cls!=='All'?CN(sc.cls):'All classes')+' · '+(sc.topic&&sc.topic!=='all'?sc.topic:'all sets')+' · '+({all:'all questions',missed:'missed only',new:'not tried only',retake:'retake of a past run'}[sc.which]||'')+(sc.shuffle?' · shuffled':'');
}
function renderRunbar(){
  var r=AR(),el=$('runbar');
  if(!r){el.className='runbar';el.innerHTML='';$('bar').style.display='';return}
  var s=scoreOf(r),hidden=r.scoreMode==='hidden';
  el.className='runbar on';$('bar').style.display='none';
  var progress=s.answered+' of '+r.ids.length+' answered';
  var tally=hidden?'<span style="color:var(--mute);font-style:italic">Score hidden until you finish.</span>':'✓ '+(s.mcOk+s.wGot)+' · ✗ '+s.wrong;
  el.innerHTML='<div><span class="t">Quiz in progress:</span> '+esc(r.name)+(hidden?' <span style="font-size:13px;color:var(--mute)">[score hidden]</span>':'')+
    '</div><div class="note" style="margin-top:4px">'+progress+' · '+tally+' · started '+esc(fmt(r.startedAt))+'. Filters are off until you finish.</div>'+
    '<div class="row"><button class="sm pri" data-rb="finish">Finish quiz</button><button class="sm" data-rb="cancel">Cancel quiz (don\'t save)</button></div>';
}
$('runbar').onclick=function(e){
  var b=e.target.closest('button');if(!b)return;
  var a=b.getAttribute('data-rb'),r=AR();if(!r)return;
  if(a==='finish'){
    var s=scoreOf(r);
    if(s.unanswered&&!b.getAttribute('data-sure')){b.textContent=s.unanswered+' unanswered – click again to finish';b.setAttribute('data-sure','1');return}
    finishRun(false);
  }else if(a==='reveal-score'){
    openHistory(b.getAttribute('data-id'));
  }else if(a==='cancel'){
    if(!b.getAttribute('data-sure')){b.textContent='Click again to discard this quiz';b.setAttribute('data-sure','1');return}
    runDel(r.id);render();
  }
};

// ---- start-quiz modal ----
function fillStartModal(){
  var names=byCN(classNames()),cur=$('rClass').value||current;
  $('rClass').innerHTML='<option value="All">All classes</option>'+names.map(function(n){return '<option value="'+esc(n)+'">'+esc(CN(n))+'</option>'}).join('');
  $('rClass').value=names.indexOf(cur)>=0||cur==='All'?cur:'All';
  fillTopics();
}
function fillTopics(){
  var cls=$('rClass').value,t={},prev=$('rTopic').value;
  cards.forEach(function(c){if((cls==='All'||c.cls===cls)&&c.topic)t[c.topic]=(c.tord||999)});
  var n=Object.keys(t).sort(function(a,b){return t[a]-t[b]||a.localeCompare(b)});
  $('rTopic').innerHTML='<option value="all">All sets</option>'+n.map(function(x){return '<option value="'+esc(x)+'">'+esc(x)+'</option>'}).join('');
  $('rTopic').value=n.indexOf(prev)>=0?prev:'all';
  updateCount();
}
function updateCount(){
  var k=scopeCards($('rClass').value,$('rTopic').value,$('rWhich').value).length;
  $('rCount').textContent=k+' question'+(k===1?'':'s')+' will be in this quiz.';
  $('rGo').disabled=!k;
}
$('startQuiz').onclick=function(){
  $('rWarn').textContent=AR()?'You have a quiz in progress. Starting a new one saves it to Past runs first (with whatever you\'ve answered so far).':'Starting fresh clears the “got it / missed” marks and written answers on the questions in this quiz. The previous marks are kept in Past runs only if you finished a run.';
  $('rClass').value=current;fillStartModal();
  var ts=$('topic').value;if(ts&&ts!=='all'){$('rTopic').value=ts}
  $('rName').value='';updateCount();$('mr').classList.add('on');
};
$('rClass').onchange=fillTopics;$('rTopic').onchange=updateCount;$('rWhich').onchange=updateCount;
$('rCancel').onclick=function(){$('mr').classList.remove('on')};
$('rGo').onclick=function(){
  var cls=$('rClass').value,tp=$('rTopic').value,wh=$('rWhich').value,sh=$('rShuffle').checked;
  var list=scopeCards(cls,tp,wh);if(!list.length)return;
  if(sh){list.sort(function(){return Math.random()-.5})}else sortCards(list);
  var nm=$('rName').value.trim()||('Quiz – '+(cls==='All'?'All classes':cls)+(tp!=='all'?' – '+tp:''));
  var sm=$('rScoreMode').value;
  $('mr').classList.remove('on');
  startRun(list.map(function(c){return c.id}),nm,{cls:cls,topic:tp,which:wh,shuffle:sh,scoreMode:sm});
};

// ---- past runs ----
function openHistory(detailId){renderHistory(detailId);$('mh').classList.add('on')}
$('history').onclick=function(){openHistory()};
$('mhClose').onclick=function(){$('mh').classList.remove('on')};
function renderHistory(detailId){
  var body=$('mhBody'),r,h;
  if(detailId&&(r=runs.filter(function(x){return x.id===detailId})[0])){
    var s=scoreOf(r);
    h='<button class="sm" data-h="back">← All runs</button><h3 style="margin:12px 0 4px">'+esc(r.name)+'</h3>'+
      '<div class="note" style="margin-top:0">'+esc(fmt(r.startedAt))+(r.endedAt?' · took '+esc(dur(r))+' · finished '+esc(fmt(r.endedAt)):' · in progress')+'<br>'+esc(scopeLabel(r.scope))+'</div>'+
      '<p style="margin:10px 0"><b>'+esc(scoreText(s)||'No answers yet')+'</b></p>'+
      (s.bad.length&&r.endedAt?'<div class="row" style="margin-top:0"><button class="sm pri" data-h="retake" data-id="'+esc(r.id)+'">Retake the '+s.bad.length+' I missed or skipped</button></div>':'');
    (r.ids||[]).forEach(function(id,i){
      var q=(r.qs||{})[id]||{},a=(r.answers||{})[id]||{},chip,extra='';
      if(q.c){
        if(a.pick){chip=a.ok?'<span class="chip ok">✓</span>':'<span class="chip no">✗</span>';extra='Your pick: '+esc(a.pick)+' · Correct: '+esc(q.c)}
        else{chip='<span class="chip na">–</span>';extra='Not answered · Correct: '+esc(q.c)}
      }else{
        if(a.mark==='got'){chip='<span class="chip ok">✓</span>';extra='You marked: got it'}
        else if(a.mark==='missed'){chip='<span class="chip no">✗</span>';extra='You marked: missed it'}
        else{chip='<span class="chip na">–</span>';extra='Not marked'}
      }
      h+='<div class="rq">'+chip+esc((i+1)+'. '+(q.t||''))+(q.t&&q.t.length>=170?'…':'')+'<div class="note" style="margin-top:4px">'+extra+'</div>'+
        (a.mine&&a.mine.trim()?'<details><summary>Your written answer</summary><div class="mine">'+esc(a.mine)+'</div></details>':'')+'</div>';
    });
    h+='<div class="row"><button class="sm" data-h="del" data-id="'+esc(r.id)+'">Delete this run</button></div>';
    body.innerHTML=h;return;
  }
  var list=runs.slice().sort(function(a,b){return b.startedAt-a.startedAt});
  h='<h3 style="margin-top:0">Past runs</h3>';
  if(!list.length)h+='<div class="empty">No runs yet. Click <b>Start quiz</b> to begin one. Each finished quiz is saved here with its date and time.</div>';
  else{
    var fin=list.filter(function(x){return x.endedAt});
    h+='<div class="note" style="margin-top:0">'+list.length+' run'+(list.length===1?'':'s')+' saved. Deleting a run removes its record only; your questions stay.</div>';
    list.forEach(function(r){
      var s=scoreOf(r);
      h+='<div class="run"><div class="h">'+esc(r.name)+(r.endedAt?'':' <span class="tag">in progress</span>')+'</div><div class="note" style="margin-top:2px">'+esc(fmt(r.startedAt))+' · '+esc(dur(r))+' · '+esc(scopeLabel(r.scope))+'</div><div style="margin-top:6px">'+esc(scoreText(s)||'No answers yet')+'</div>'+
        '<div class="row" style="margin-top:8px"><button class="sm" data-h="view" data-id="'+esc(r.id)+'">View</button>'+
        (r.endedAt&&s.bad.length?'<button class="sm" data-h="retake" data-id="'+esc(r.id)+'">Retake missed ('+s.bad.length+')</button>':'')+
        '<button class="sm" data-h="del" data-id="'+esc(r.id)+'">Delete</button></div></div>';
    });
    h+='<div class="row"><button class="sm" data-h="delall">Delete all history</button></div>';
  }
  body.innerHTML=h;
}
$('mhBody').onclick=function(e){
  var b=e.target.closest('button');if(!b)return;
  var a=b.getAttribute('data-h'),id=b.getAttribute('data-id');
  if(a==='close'){$('mh').classList.remove('on');return}
  if(a==='view')renderHistory(id);
  else if(a==='back')renderHistory();
  else if(a==='del'){
    if(!b.getAttribute('data-sure')){b.textContent='Click again to delete';b.setAttribute('data-sure','1');return}
    runDel(id);render();renderHistory();
  }else if(a==='delall'){
    if(!b.getAttribute('data-sure')){b.textContent='Click again to delete ALL runs';b.setAttribute('data-sure','1');return}
    runs.slice().forEach(function(r){runDel(r.id)});render();renderHistory();
  }else if(a==='retake'){
    var r=runs.filter(function(x){return x.id===id})[0];if(!r)return;
    var ids=scoreOf(r).bad.filter(function(x){return findCard(x)});if(!ids.length)return;
    $('mh').classList.remove('on');
    startRun(ids,'Retake: '+r.name,{cls:(r.scope||{}).cls||'All',topic:(r.scope||{}).topic||'all',which:'retake'});
  }
};

// ---- helpers ----
/* class names are shown in full, A to Z; the saved key stays as it is */
function CN(n){return window.APP&&APP.nm?APP.nm(n):n}
function byCN(l){return l.slice().sort(function(a,b){return CN(a).localeCompare(CN(b),'en',{numeric:true})})}
function classNames(){var s={};cards.forEach(function(c){s[c.cls]=1});extraClasses.concat(SEEDCLS,window.LBextra?LBextra():[]).forEach(function(c){s[c]=1});return Object.keys(s).sort()}
function renderClasses(){
  var names=byCN(classNames()),box=$('classes');
  box.innerHTML='<label class="cpk"><span>Class</span><select id="prCls"><option value="All">All classes ('+cards.length+')</option>'+names.map(function(n){var k=cards.filter(function(c){return c.cls===n}).length;return '<option value="'+esc(n)+'"'+(current===n?' selected':'')+'>'+esc(CN(n))+' ('+k+')</option>'}).join('')+'</select></label>';
  $('classList').innerHTML=names.map(function(n){return '<option value="'+esc(n)+'">'+esc(CN(n))+'</option>'}).join('');
  $('prCls').onchange=function(){if(AR()){renderClasses();return}current=this.value;$('topic').value='all';render()};
}
function renderTopics(){
  var sel=$('topic'),prev=sel.value,t={};
  cards.forEach(function(c){if(current==='All'||c.cls===current){if(c.topic)t[c.topic]=(c.tord==null?999:c.tord)}});
  var names=Object.keys(t).sort(function(a,b){return t[a]-t[b]||a.localeCompare(b)});
  sel.innerHTML='<option value="all">All sets</option>'+names.map(function(n){return '<option value="'+esc(n)+'">'+esc(n)+'</option>'}).join('');
  sel.value=names.indexOf(prev)>=0?prev:'all';
}
var AK={doc:"From your study notes",mine:"Your own answer from your notes",cl:"Written by Claude, not the professor",rb:"Rule book card",ls:"Study aid answer key, not the professor’s",key:"Professor’s answer key and explanation",prof:"Professor’s sample answer",sheet:"Professor’s grade sheet",student:"Student example answer, not the professor’s",none:"No answer provided"};
var AKS={doc:"Study doc answer",mine:"My notes answer",cl:"Claude",rb:"Rule book",ls:"Study aid key",key:"Professor's key",prof:"Professor's sample answer",sheet:"Professor's grade sheet",student:"Student example answer",none:"No answer provided"};
var SEEDMAP={};SEED.forEach(function(s){SEEDMAP[s.id]=s});
var PATCHES=[];
function sync(){
  cards.forEach(function(c){
    var s=SEEDMAP[c.id];if(!s)return;var ch=false;
    if(s.akind&&c.akind!==s.akind){c.akind=s.akind;ch=true}
    if(s.v&&(c.v||0)<s.v){c.q=s.q;c.a=s.a;c.topic=s.topic;c.tord=s.tord;c.v=s.v;ch=true}
    PATCHES.forEach(function(p){if(p.id===c.id&&c.a&&c.a.indexOf(p.from)>=0){c.a=c.a.split(p.from).join(p.to);ch=true}});
    // patch expl: seed in per-choice explanations for final MC if not already set
    if(s.expl&&Object.keys(s.expl).length){
      var missing=Object.keys(s.expl).some(function(k){return !(c.expl&&c.expl[k])});
      if(missing){if(!c.expl)c.expl={};Object.keys(s.expl).forEach(function(k){if(!c.expl[k])c.expl[k]=s.expl[k]});ch=true}
    }
    if(ch)c.ts=c.ts||1;
  });
}
var picks={},submitted={};
function isMC(c){return /^Correct answer: [A-D]/.test(c.a||'')&&/\n\n[A-D]\. /.test(c.q||'')}
function curPick(id){var r=AR();return picks[id]||(r&&r.answers[id]&&r.answers[id].pick)||undefined}
function curSub(id){var r=AR();return submitted[id]||(r&&r.answers[id]&&r.answers[id].pick?'done':undefined)}
function renderMC(c){
  var parts=c.q.split(/\n\n(?=[A-D]\. )/),stem=parts[0];
  var opts=parts.slice(1).map(function(p){return {l:p.charAt(0),t:p.slice(3)}});
  var correct=c.a.match(/^Correct answer: ([A-D])/)[1],sub=curSub(c.id),pick=curPick(c.id),inRun=!!AR();
  var h='<div class="q" data-id="'+esc(c.id)+'"><div class="meta"><span class="tag">'+esc(CN(c.cls))+'</span>'+(c.topic?'<span>'+esc(c.topic)+'</span>':'')+(c.akind?'<span class="ak '+c.akind+'">'+esc(AKS[c.akind])+'</span>':'')+
    (c.status==='got'?'<span class="got">✓ got it</span>':c.status==='missed'?'<span class="missed">✗ missed</span>':'')+'</div><div class="qt">'+esc(stem)+'</div>';
  opts.forEach(function(o){
    var cl='opt';
    if(sub){ if(o.l===correct)cl+=' right'; else if(sub==='done'&&o.l===pick)cl+=' wrong'; }
    else if(pick===o.l)cl+=' sel';
    h+='<button class="'+cl+'" data-a="pick" data-l="'+o.l+'"'+(sub?' disabled':'')+'><b>'+o.l+'.</b>'+esc(o.t)+'</button>';
  });
  if(c.cls==='Civ Pro I'&&1)h+='<div class="row"><button class="sm rbbtn" data-a="rulebook">Open rule book</button></div>';
  if(!sub){
    h+=(pick?'<div class="banner pk">You selected '+pick+'. Click it again to unselect, or lock it in below.</div>':'<div class="note">Click an answer choice.</div>')+
      '<div class="row"><button class="sm pri" data-a="submit"'+(pick?'':' disabled')+'>'+(pick?'Lock in '+pick+' and reveal':'Select an answer first')+'</button><button class="sm" data-a="edit">Edit</button></div>';
  }else{
    h+=(pick===correct?'<div class="banner ok">✓ Correct. You locked in '+pick+'.</div>':'<div class="banner no">✗ Not quite. You locked in '+pick+'; the correct answer is '+correct+'.</div>');
    // Box 1: correct answer explanation
    var aBody=c.a.replace(/^Correct answer: [A-D]\n*/,'').trim();
    h+='<div class="ans at '+(c.akind||'')+'">'+
      (c.akind?'<div class="alabel">'+esc(AK[c.akind])+'</div>':'')+
      '<div class="expbox" style="background:transparent;border:0;padding:0;margin:0">'+
        '<div class="exh" style="text-transform:none;letter-spacing:0;font-weight:700;font-size:13px;color:inherit">'+
          '<span>✓ Why '+esc(correct)+' is correct</span>'+
          '<button data-a="editexpl" data-k="why">Edit</button>'+
        '</div>'+
        (c.editingWhy?
          '<textarea class="exedit-why" data-id="'+esc(c.id)+'" style="width:100%;min-height:80px;margin-top:4px">'+esc(aBody)+'</textarea>'+
          '<div class="row" style="margin-top:6px"><button class="sm pri" data-a="saveWhy">Save</button><button class="sm" data-a="cancelWhy">Cancel</button></div>'
          :'<div class="et" style="white-space:pre-wrap">'+esc(aBody||'No explanation yet. Click Edit to add one.')+'</div>')+
      '</div>'+
    '</div>';
    // Box 2: per-choice breakdown
    var expl=c.expl||{};
    var hasExpl=opts.some(function(o){return expl[o.l]});
    h+='<div class="expbox">'+
      '<div class="exh"><span>Why each choice is right or wrong</span><button data-a="editexpl" data-k="choices">Edit all</button></div>';
    opts.forEach(function(o){
      h+='<div class="exchoice">'+
        '<b>'+esc(o.l)+'.</b> '+esc(o.t.slice(0,60))+(o.t.length>60?'…':'')+
        (o.l===correct?' <span style="color:var(--ok);font-size:13px">← correct</span>':'')+
        '<div class="'+(expl[o.l]?'et':'epmt')+'" style="margin-top:3px">'+
          esc(expl[o.l]||'(no explanation yet — click Edit all to add one)')+'</div>'+
        (c.editingChoices?'<textarea class="exedit-choice" data-id="'+esc(c.id)+'" data-l="'+esc(o.l)+'" style="width:100%;min-height:60px;margin-top:4px">'+esc(expl[o.l]||'')+'</textarea>':'')+'</div>';
    });
    if(c.editingChoices)h+='<div class="row" style="margin-top:6px"><button class="sm pri" data-a="saveChoices">Save</button><button class="sm" data-a="cancelChoices">Cancel</button></div>';
    h+='</div>';
    // Source box
    h+=renderSrcBox(c);
    h+='<div class="row">'+(inRun?'':'<button class="sm" data-a="retry">Try again</button>')+'<button class="sm" data-a="edit">Edit</button>'+(inRun?'':'<button class="sm" data-a="del">Delete</button>')+'</div>';
  }
  return h+'</div>';
}
function renderSrcBox(c){
  if(c.editingSrc)return '<div class="srcbox" style="align-items:center"><span class="srclabel">Source:</span>'+
    '<input class="srcedit" data-id="'+esc(c.id)+'" value="'+esc(c.source||'')+'" placeholder="e.g. Slide 12, Rule 1.6 comment 3, p.42…" style="flex:1;min-width:140px">'+
    '<button class="sm pri" data-a="saveSrc" style="font-size:13px;padding:2px 8px">Save</button>'+
    '<button class="sm" data-a="cancelSrc" style="font-size:13px;padding:2px 8px">Cancel</button></div>';
  return '<div class="srcbox"><span class="srclabel">Source:</span>'+
    '<span class="srcval">'+esc(c.source||'None added yet')+'</span>'+
    '<button data-a="editSrc" style="font-size:13px;padding:2px 8px;margin-left:auto">Edit</button></div>';
}
function wc(s){return (s||'').trim().split(/\s+/).filter(Boolean).length}
function mineBlock(c,open){
  if(open) return c.mine&&c.mine.trim()?'<div class="mine"><div class="alabel">Your answer ('+wc(c.mine)+' words)</div>'+esc(c.mine)+'</div>':'<div class="note">You didn\'t write an answer for this one.</div>';
  return '<textarea class="mineta" data-id="'+esc(c.id)+'" placeholder="Write your answer here – short or long. It saves automatically.">'+esc(c.mine||'')+'</textarea><div class="note"><span class="wc">'+wc(c.mine)+' words</span> · saved automatically</div>';
}
function grow(ta){ta.style.height='auto';ta.style.height=Math.max(110,ta.scrollHeight+2)+'px'}
var order=null,page=30,pageKey='';
$('moreQ').onclick=function(){page+=30;render()};
function render(){
  var ae0=document.activeElement,keep=null;
  if(ae0&&ae0.classList&&ae0.classList.contains('mineta')){keep={id:ae0.closest('.q').getAttribute('data-id'),s:ae0.selectionStart,e:ae0.selectionEnd}}
  renderClasses();renderTopics();renderRunbar();
  var run=AR(),list;
  if(run){
    list=run.ids.map(findCard).filter(Boolean);
    $('count').textContent=list.length+' question'+(list.length===1?'':'s')+' in this quiz';
  }else{
    var q=$('search').value.toLowerCase(),f=$('filter').value,tp=$('topic').value;
    list=cards.filter(function(c){
      if(current!=='All'&&c.cls!==current) return false;
      if(tp!=='all'&&c.topic!==tp) return false;
      if(f==='missed'&&c.status!=='missed') return false;
      if(f==='got'&&c.status!=='got') return false;
      if(f==='new'&&c.status) return false;
      if(q&&(c.q+' '+c.a+' '+(c.topic||'')).toLowerCase().indexOf(q)<0) return false;
      return true;
    });
    if(order){list.sort(function(a,b){return (order[a.id]||0)-(order[b.id]||0)})}else sortCards(list);
    $('count').textContent=list.length+' question'+(list.length===1?'':'s');
  }
  $('moreQ').hidden=true;if(!list.length){$('list').innerHTML='<div class="empty">'+(cards.length?'No questions match.':'No questions yet. Open <b>Add or edit questions</b> above to put in your own.')+'</div>';return}
  var key=current+'|'+$('topic').value+'|'+$('filter').value+'|'+$('search').value+'|'+(run?run.id:'');
  if(key!==pageKey){pageKey=key;page=30}
  $('moreQ').hidden=list.length<=page;$('moreQ').textContent='Show more ('+(list.length-page)+' left)';
  $('list').innerHTML=list.slice(0,page).map(function(c,i){
    if(isMC(c))return renderMC(c);
    var open=revealed[c.id];
    return '<div class="q" data-id="'+esc(c.id)+'"><div class="meta"><span class="tag">'+esc(CN(c.cls))+'</span>'+(c.topic?'<span>'+esc(c.topic)+'</span>':'')+(c.akind?'<span class="ak '+c.akind+'">'+esc(AKS[c.akind])+'</span>':'')+
      (c.status==='got'?'<span class="got">✓ got it</span>':c.status==='missed'?'<span class="missed">✗ missed</span>':'')+'</div>'+
      '<div class="qt">'+esc(c.q)+'</div>'+(c.cls==='Civ Pro I'&&1?'<div class="row"><button class="sm rbbtn" data-a="rulebook">Open rule book</button></div>':'')+mineBlock(c,open)+
      (open?'<div class="ans at '+(c.akind||'')+'">'+(c.akind?'<div class="alabel">'+esc(AK[c.akind])+'</div>':'')+esc(c.a||'(no answer saved)')+'</div>'+renderSrcBox(c)+'<div class="row"><button class="sm" data-a="got">Got it</button><button class="sm" data-a="missed">Missed it</button><button class="sm" data-a="hide">Hide</button><button class="sm" data-a="edit">Edit</button>'+(AR()?'':'<button class="sm" data-a="del">Delete</button>')+'</div>'
        :'<div class="row"><button class="sm pri" data-a="show">Show answer</button><button class="sm" data-a="edit">Edit</button></div>')+'</div>';
  }).join('');
  Array.prototype.forEach.call($('list').querySelectorAll('.mineta'),grow);
  if(keep){var ta=$('list').querySelector('.q[data-id="'+keep.id+'"] .mineta');if(ta){ta.focus();try{ta.setSelectionRange(keep.s,keep.e)}catch(e){}}}
}
var saveT={};
$('list').oninput=function(e){
  var ta=e.target;if(!ta.classList||!ta.classList.contains('mineta'))return;
  var q=ta.closest('.q'),id=q.getAttribute('data-id'),c=findCard(id);if(!c)return;
  c.mine=ta.value;lsSave();grow(ta);
  var w=q.querySelector('.wc');if(w)w.textContent=wc(c.mine)+' words';
  record(id,{mine:c.mine});
  clearTimeout(saveT[id]);saveT[id]=setTimeout(function(){dbSave(c)},700);
};
$('list').onclick=function(e){
  var b=e.target.closest('button');if(!b)return;
  if(b.getAttribute('data-a')==='rulebook'){openRB();return}
  var id=b.closest('.q').getAttribute('data-id'),c=findCard(id),a=b.getAttribute('data-a');
  if(!c)return;
  if(a==='pick'){if(!curSub(id)){var l=b.getAttribute('data-l');if(curPick(id)===l)delete picks[id];else picks[id]=l}render();return}
  if(a==='submit'){
    var cor=c.a.match(/^Correct answer: ([A-D])/)[1],pk=picks[id];if(!pk)return;
    submitted[id]='done';c.status=pk===cor?'got':'missed';dbSave(c);
    record(id,{pick:pk,ok:pk===cor});if(window.logStudy)logStudy({q:1,min:1.5});render();return}
  if(a==='retry'){delete picks[id];delete submitted[id];render();return}
  if(a==='show')revealed[id]=1;
  else if(a==='hide')delete revealed[id];
  else if(a==='got'||a==='missed'){c.status=a;dbSave(c);record(id,{mark:a,mine:c.mine||''});if(window.logStudy)logStudy({q:1,min:2})}
  else if(a==='edit'){openEdit(c);return}
  else if(a==='del'){if(b.getAttribute('data-sure')){cards=cards.filter(function(x){return x.id!==id});dbDel(id)}else{b.textContent='Click again to delete';b.setAttribute('data-sure','1');return}}
  // --- explanation editing ---
  else if(a==='editexpl'){var k=b.getAttribute('data-k');if(k==='why')c.editingWhy=true;else c.editingChoices=true;render();return}
  else if(a==='cancelWhy'){delete c.editingWhy;render();return}
  else if(a==='cancelChoices'){delete c.editingChoices;render();return}
  else if(a==='saveWhy'){
    var ta=e.target.closest('.q').querySelector('.exedit-why');if(!ta)return;
    var body=ta.value.trim();
    var prefix=c.a.match(/^Correct answer: [A-D]/)?c.a.match(/^Correct answer: [A-D]/)[0]:'';
    c.a=(prefix?prefix+'\n\n':'')+body;
    delete c.editingWhy;dbSave(c);render();return}
  else if(a==='saveChoices'){
    var qel=e.target.closest('.q');
    var tas=qel.querySelectorAll('.exedit-choice');
    if(!c.expl)c.expl={};
    Array.prototype.forEach.call(tas,function(ta){var l=ta.getAttribute('data-l');if(l)c.expl[l]=ta.value.trim()});
    delete c.editingChoices;dbSave(c);render();return}
  // --- source editing ---
  else if(a==='editSrc'){c.editingSrc=true;render();return}
  else if(a==='cancelSrc'){delete c.editingSrc;render();return}
  else if(a==='saveSrc'){
    var inp=e.target.closest('.q').querySelector('.srcedit');if(!inp)return;
    c.source=inp.value.trim();delete c.editingSrc;dbSave(c);render();return}
  render();
};
function openEdit(c){
  editing=c||null;$('mqTitle').textContent=c?'Edit question':'Add question';
  $('fClass').value=c?c.cls:(current!=='All'?current:'');$('fTopic').value=c?c.topic||'':'';$('fQ').value=c?c.q:'';$('fA').value=c?c.a:'';
  $('mq').classList.add('on');$('fQ').focus();
}
$('add').onclick=function(){openEdit(null)};
$('cancel').onclick=function(){$('mq').classList.remove('on')};
$('save').onclick=function(){
  var cls=$('fClass').value.trim()||'General',q=$('fQ').value.trim();if(!q){$('fQ').focus();return}
  if(editing){editing.cls=cls;editing.topic=$('fTopic').value.trim();editing.q=q;editing.a=$('fA').value.trim();dbSave(editing)}
  else{var c={id:uuid(),cls:cls,topic:$('fTopic').value.trim(),q:q,a:$('fA').value.trim(),status:'',created:Date.now()};cards.push(c);dbSave(c)}
  $('mq').classList.remove('on');render();
};
$('bulk').onclick=function(){$('bClass').value=current!=='All'?current:'';$('mb').classList.add('on')};
$('bCancel').onclick=function(){$('mb').classList.remove('on')};
$('bSave').onclick=function(){
  var cls=$('bClass').value.trim()||'General',topic=$('bTopic').value.trim(),txt=$('bText').value;
  var blocks=txt.split(/\n\s*\n/),n=0,t=Date.now();
  blocks.forEach(function(b){
    var m=b.match(/^\s*Q[:.)]\s*([\s\S]*?)\n\s*A[:.)]\s*([\s\S]*)$/i);
    if(m){var c={id:uuid(),cls:cls,topic:topic,q:m[1].trim(),a:m[2].trim(),status:'',created:t+n};cards.push(c);dbSave(c);n++}
  });
  if(!n){$('bText').placeholder='No Q:/A: pairs found. Check the format.';return}
  $('bText').value='';$('mb').classList.remove('on');render();
};
$('addClass').onclick=function(){$('fClass').value='';openEdit(null);$('mqTitle').textContent='Add first question for a new class'};

// ===================== GAMES =====================
var game={items:[],idx:0,blanks:[],answers:[],picked:null,score:0,wrong:0,done:false,cls:'All',log:[]};

// Legal "stop words" – common words we don't want as blanks
var STOPWORDS={'a':1,'an':1,'the':1,'and':1,'or':1,'of':1,'in':1,'to':1,'is':1,'are':1,'be':1,'by':1,'for':1,'if':1,'it':1,'its':1,'at':1,'as':1,'on':1,'not':1,'no':1,'any':1,'all':1,'may':1,'but':1,'has':1,'had':1,'have':1,'with':1,'that':1,'this':1,'from':1,'their':1,'they':1,'them':1,'was':1,'were':1,'been':1,'will':1,'can':1,'do':1,'did':1,'he':1,'she':1,'we':1,'his':1,'her':1,'our':1,'who':1,'which':1,'when':1,'what':1,'how':1,'must':1,'such':1,'than':1,'more':1,'also':1,'both':1,'each':1,'only':1,'other':1,'under':1,'about':1,'shall':1};

function extractBlanks(text){
  // Pick legal key terms: capitalized words, words 5+ chars, skip stopwords
  // Strip MC prefix if present
  var t=text.replace(/^Correct answer: [A-D]\s*/,'').replace(/Why the Other[\s\S]*/i,'').trim();
  // Split into sentences, work on first 3-4 sentences (the rule)
  var sents=t.split(/(?<=[.!?])\s+/);
  var rule=sents.slice(0,Math.min(5,sents.length)).join(' ');
  if(rule.length>600)rule=rule.slice(0,600)+'...';

  // Find candidate words: 4+ chars, not stopwords, not all-caps abbreviations, not numbers
  var words=[];
  var re=/\b([A-Za-z][a-z]{3,}(?:\s+[A-Z][a-z]+)*)\b/g;
  var m;
  while((m=re.exec(rule))!==null){
    var w=m[1];
    var lw=w.toLowerCase();
    if(STOPWORDS[lw])continue;
    if(w.length<4)continue;
    words.push({word:w,start:m.index,end:m.index+w.length});
  }
  // Deduplicate by word (case-insensitive), keep first occurrence
  var seen={},unique=[];
  words.forEach(function(w){var k=w.word.toLowerCase();if(!seen[k]){seen[k]=1;unique.push(w)}});
  // Pick 3-5 blanks evenly spread
  var target=Math.min(5,Math.max(3,Math.floor(unique.length/2)));
  if(unique.length<=target)return{rule:rule,blanks:unique};
  var step=unique.length/target,picked=[];
  for(var i=0;i<target;i++)picked.push(unique[Math.floor(i*step)]);
  return{rule:rule,blanks:picked};
}

function buildGameItems(cls){
  var pool=cards.filter(function(c){
    return (cls==='All'||c.cls===cls)&&(c.a||'').trim().length>30;
  });
  if(!pool.length)return[];
  // shuffle
  pool=pool.slice().sort(function(){return Math.random()-.5});
  var items=[];
  for(var i=0;i<pool.length&&items.length<15;i++){
    var c=pool[i];
    var ex=extractBlanks(c.a||c.q);
    if(ex.blanks.length>=2)items.push({card:c,rule:ex.rule,blanks:ex.blanks});
  }
  return items;
}

function startFillGame(cls){
  var items=buildGameItems(cls);
  if(!items.length){toast('Not enough cards with answer text to build a game. Add more answers first!');return}
  game={items:items,idx:0,blanks:[],answers:[],picked:null,score:0,wrong:0,done:false,cls:cls,log:[]};
  $('mgame').classList.add('on');
  renderGame();
}

function gameItem(){return game.items[game.idx]}

function renderGame(){
  var el=$('gameBody');
  if(game.done){renderGameFinish(el);return}
  var item=gameItem();
  var total=game.items.length;
  var blanks=item.blanks;
  game.answers=blanks.map(function(){return null});

  // Build word bank: correct words + distractors from other cards
  var correct=blanks.map(function(b){return b.word});
  var distractors=buildDistractors(correct,game.cls,4);
  var bank=correct.concat(distractors).sort(function(){return Math.random()-.5});

  // Build rule HTML with blanks
  var rule=item.rule;
  // Replace blank words in rule text with slot markers (from end to start to preserve indices)
  var sortedBlanks=blanks.slice().sort(function(a,b){return b.start-a.start});
  var ruleArr=rule.split('');
  sortedBlanks.forEach(function(b,ri){
    var idx=blanks.indexOf(b);
    var placeholder='___BLANK'+idx+'___';
    ruleArr.splice(b.start,b.end-b.start,...placeholder.split(''));
  });
  var ruleWithSlots=ruleArr.join('');
  var ruleHtml=esc(ruleWithSlots).replace(/___BLANK(\d+)___/g,function(_,i){
    var ans=game.answers[i];
    var cls2='blank'+(ans?' filled':' empty-slot');
    var txt=ans?esc(ans):'click a word';
    return '<span class="'+cls2+'" data-slot="'+i+'">'+txt+'</span>';
  });

  el.innerHTML=
    '<h3 style="margin-top:0">Fill the Rule</h3>'+
    '<div class="game-prog">Question '+(game.idx+1)+' of '+total+
      ' &nbsp;·&nbsp; ✓ '+game.score+' &nbsp;·&nbsp; ✗ '+game.wrong+
      (game.cls!=='All'?' &nbsp;·&nbsp; <span style="color:var(--mute)">'+esc(CN(game.cls))+'</span>':'')+
    '</div>'+
    '<div class="note" style="margin-top:0;margin-bottom:6px">Fill in the missing terms from the rule:</div>'+
    '<div class="game-rule">'+ruleHtml+'</div>'+
    '<div class="note" style="margin-bottom:4px">Word bank — click a word, then click a blank:</div>'+
    '<div class="wordbank" id="wordbank">'+
      bank.map(function(w,i){
        var used=game.answers.indexOf(w)>=0;
        return '<span class="word-chip'+(used?' used':'')+'" data-wi="'+i+'" data-word="'+esc(w)+'">'+esc(w)+'</span>';
      }).join('')+
    '</div>'+
    '<div class="row" id="gameCheckRow">'+
      '<button class="pri" id="gameCheck">Check answers</button>'+
      '<button id="gameSkip">Skip</button>'+
      '<button id="gameQuit">Quit game</button>'+
    '</div>';

  // wire up clicks
  $('wordbank').onclick=function(e){
    var chip=e.target.closest('.word-chip');
    if(!chip||chip.classList.contains('used'))return;
    // deselect previously active
    var prev=$('wordbank').querySelector('.game-active-word');
    if(prev){if(prev===chip){prev.classList.remove('game-active-word');game.picked=null;return}prev.classList.remove('game-active-word')}
    chip.classList.add('game-active-word');
    game.picked=chip.getAttribute('data-word');
    // if a slot is already focused, fill it
    var slotEl=el.querySelector('.blank[data-slot].focused-slot');
    if(slotEl)fillSlot(slotEl,parseInt(slotEl.getAttribute('data-slot')));
  };
  el.querySelector('.game-rule').onclick=function(e){
    var slot=e.target.closest('.blank[data-slot]');
    if(!slot)return;
    var si=parseInt(slot.getAttribute('data-slot'));
    if(game.picked){fillSlot(slot,si);return}
    // toggle clear
    if(game.answers[si]){
      var w=game.answers[si];game.answers[si]=null;
      // un-use chip
      var chip=$('wordbank').querySelector('[data-word="'+esc(w)+'"]');
      if(chip)chip.classList.remove('used');
      renderGame();
    }
  };
  $('gameCheck').onclick=checkAnswers;
  $('gameSkip').onclick=function(){
    game.log.push({card:gameItem().card,correct:false,skipped:true});
    game.wrong++;nextGameItem();
  };
  $('gameQuit').onclick=function(){
    if(game.idx>0||game.score||game.wrong){game.done=true;renderGame()}
    else{$('mgame').classList.remove('on');goView('games')}
  };
}

function fillSlot(slotEl,si){
  if(!game.picked)return;
  // free any previous word in this slot
  var old=game.answers[si];
  if(old){
    var oldChip=$('wordbank').querySelector('[data-word="'+esc(old)+'"]');
    if(oldChip)oldChip.classList.remove('used');
  }
  game.answers[si]=game.picked;
  // mark chip used
  var chip=$('wordbank').querySelector('.game-active-word');
  if(chip){chip.classList.remove('game-active-word');chip.classList.add('used')}
  game.picked=null;
  // update just the blank span
  slotEl.textContent=game.answers[si];
  slotEl.className='blank filled';
}

function checkAnswers(){
  var item=gameItem();
  var allFilled=game.answers.every(function(a){return a!==null});
  if(!allFilled){
    var el=$('gameBody');
    var note=el.querySelector('#gameCheckRow');
    if(note){var w=document.createElement('div');w.className='note';w.style.color='var(--bad)';w.textContent='Fill all blanks first.';note.after(w);setTimeout(function(){w.remove()},2000)}
    return;
  }
  // check each blank
  var allOk=true;
  var el=$('gameBody');
  var slots=el.querySelectorAll('.blank[data-slot]');
  slots.forEach(function(slot){
    var si=parseInt(slot.getAttribute('data-slot'));
    var correct=item.blanks[si].word.toLowerCase();
    var given=(game.answers[si]||'').toLowerCase();
    if(given===correct){slot.className='blank correct'}
    else{slot.className='blank wrong';allOk=false}
  });
  if(allOk){
    game.score++;
    game.log.push({card:item.card,correct:true,skipped:false});
    // show brief success then advance
    var row=$('gameCheckRow');
    if(row)row.innerHTML='<span style="color:var(--ok);font-weight:700;font-size:16px">✓ All correct!</span>';
    setTimeout(nextGameItem,1000);
  }else{
    game.wrong++;
    game.log.push({card:item.card,correct:false,skipped:false});
    var row=$('gameCheckRow');
    if(row){
      var correctWords=item.blanks.map(function(b){return b.word}).join(', ');
      row.innerHTML='<span style="color:var(--bad);font-weight:700">✗ Not quite.</span>'+
        '<span class="note" style="margin:0 0 0 8px">Correct: '+esc(correctWords)+'</span>'+
        '<button id="gameNext" class="sm pri">Next →</button>';
      $('gameNext').onclick=nextGameItem;
    }
  }
}

function nextGameItem(){
  game.idx++;
  if(game.idx>=game.items.length){game.done=true}
  renderGame();
}

function renderGameFinish(el){
  var total=game.items.length;
  var pct=total?Math.round(game.score/total*100):0;
  // save to runs
  var run={id:'g'+Date.now().toString(36),name:'Fill the Rule – '+game.cls,startedAt:Date.now()-total*30000,endedAt:Date.now(),
    type:'game',gameType:'fillrule',scope:{cls:game.cls},
    summary:{total:total,correct:game.score,wrong:game.wrong,pct:pct},
    scoreMode:'live',ids:[],qs:{},answers:{}};
  runs.push(run);runSave(run);if(window.logStudy)logStudy({game:1,min:Math.max(1,Math.round(total/2))});

  el.innerHTML=
    '<h3 style="margin-top:0">Fill the Rule – Finished!</h3>'+
    '<div class="game-score">'+pct+'%</div>'+
    '<div class="game-score-label">'+game.score+' correct out of '+total+'</div>'+
    '<div style="margin:12px 0">'+
      game.log.map(function(entry){
        var c=entry.card;
        var icon=entry.skipped?'–':'';
        if(!icon)icon=entry.correct?'✓':'✗';
        var col=entry.skipped?'var(--mute)':entry.correct?'var(--ok)':'var(--bad)';
        return '<div style="display:flex;gap:8px;padding:7px 0;border-top:1px solid var(--line);font-size:14px">'+
          '<span style="color:'+col+';font-weight:700;min-width:20px">'+icon+'</span>'+
          '<span style="flex:1">'+esc((c.q||'').slice(0,100))+'</span>'+
        '</div>';
      }).join('')+
    '</div>'+
    '<div class="row">'+
      '<button class="pri" id="gamePlayAgain">Play again</button>'+
      '<button id="gameBackHub">Back to Games</button>'+
      '<button id="gameDone">Done</button>'+
    '</div>';
  $('gamePlayAgain').onclick=function(){startFillGame(game.cls)};
  $('gameBackHub').onclick=function(){$('mgame').classList.remove('on');goView('games')};
  $('gameDone').onclick=function(){$('mgame').classList.remove('on')};
}

function buildDistractors(correct,cls,n){
  // Pull words from other cards' answer text to use as distractors
  var pool=[];
  cards.forEach(function(c){
    if(cls!=='All'&&c.cls!==cls)return;
    var t=(c.a||'').replace(/^Correct answer: [A-D]\s*/,'');
    var re=/\b([A-Za-z][a-z]{3,})\b/g,m;
    while((m=re.exec(t))!==null){
      var w=m[1];
      if(STOPWORDS[w.toLowerCase()])continue;
      if(correct.indexOf(w)>=0)continue;
      pool.push(w);
    }
  });
  // unique
  var seen={},unique=[];
  pool.forEach(function(w){if(!seen[w]){seen[w]=1;unique.push(w)}});
  unique.sort(function(){return Math.random()-.5});
  return unique.slice(0,n);
}

$('loadSeed').onclick=function(){importSeed()};
$('search').oninput=render;$('filter').onchange=render;$('topic').onchange=render;
$('shuffle').onclick=function(){order={};cards.forEach(function(c){order[c.id]=Math.random()});revealed={};picks={};submitted={};render();if(window.toast)toast('Questions shuffled')};
lsLoad();rlsLoad();

store.onSnapshot(ingest);runStore.onSnapshot(ingestRuns);
window.LB={cards:function(){return cards},runs:function(){return runs},running:AR,scoreOf:scoreOf,isMC:isMC,classNames:classNames,render:render,fill:startFillGame,
  setClass:function(c,t){if(AR())return;current=c;$('search').value='';$('filter').value='all';render();if(t){$('topic').value=t;render()}},
  mark:function(id,s){var c=findCard(id);if(c){c.status=s;dbSave(c);render()}},
  dump:function(){return {diffs:diffs(),runs:runs,classes:extraClasses,del:del}},
  load:function(o){if(!o)return;(o.classes||[]).forEach(function(c){if(extraClasses.indexOf(c)<0)extraClasses.push(c)});
    (o.diffs||[]).forEach(function(d){var c=findCard(d.id);if(c&&(c.ts||0)>=(d.ts||0))return;var w=whole(d);if(c)cards[cards.indexOf(c)]=w;else if(!SEEDMAP[d.id])cards.push(w);else return;dbSave(w)});
    var have={};runs.forEach(function(r){have[r.id]=1});(o.runs||[]).forEach(function(r){if(!have[r.id]){runs.push(r);runSave(r)}});metaSave();render()}};
render();
})();
;
(function(){
var WS={version:1,profiles:PACK.wsProfiles||[],items:PACK.wsItems||[]};
function $(i){return document.getElementById(i)}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function wc(s){return (s||'').trim().split(/\s+/).filter(Boolean).length}
function mmss(sec){var neg=sec<0;sec=Math.abs(Math.round(sec));var h=Math.floor(sec/3600),m=Math.floor(sec%3600/60),s=sec%60;return (neg?'+':'')+(h?h+':'+String(m).padStart(2,'0'):m)+':'+String(s).padStart(2,'0')}
function fmtDate(t){try{return new Date(t).toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}catch(e){return ''}}
function uid(p){return (p||'a')+Date.now().toString(36)+Math.random().toString(36).slice(2,6)}

// ---------- rich text: "- " bullets, **bold**, blank-line paragraphs ----------
function rich(t){
  var lines=String(t||'').split('\n'),out='',inList=false;
  function inl(s){return esc(s).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>')}
  lines.forEach(function(l){
    if(/^\s*-\s+/.test(l)){if(!inList){out+='<ul>';inList=true}out+='<li>'+inl(l.replace(/^\s*-\s+/,''))+'</li>'}
    else{if(inList){out+='</ul>';inList=false}if(l.trim())out+='<p>'+inl(l)+'</p>'}
  });
  if(inList)out+='</ul>';return '<div class="wtxt">'+out+'</div>';
}

// ---------- state ----------
var LSK='lawbank_ws_v1';
var st={edits:{},items:[],attempts:[],drafts:{},exam:null,ts:0,rb:{}};
try{var d0=JSON.parse(localStorage.getItem(LSK)||'null');if(d0)for(var k in d0)st[k]=d0[k]}catch(e){}
var col=null,stT=null;
function lsave(){try{localStorage.setItem(LSK,JSON.stringify(st))}catch(e){}}
function save(){st.ts=Date.now();lsave();if(col){clearTimeout(stT);stT=setTimeout(function(){try{col.doc('_state').set({id:'_state',edits:st.edits,items:st.items,profiles:st.profiles||[],rb:st.rb||{},rbMode:st.rbMode||'',ts:st.ts})}catch(e){}},600)}}
var drT={},drSeen={};
function saveDraft(id,now){var d=st.drafts[id];if(!d)return;clearTimeout(drT[id]);var f=function(){var x=st.drafts[id];if(x&&col){drSeen[id]=1;try{col.doc('d_'+id).set({id:'d_'+id,kind:'draft',d:x,ts:x.ts||Date.now()})}catch(e){}}};if(now)f();else drT[id]=setTimeout(f,1200)}
function dropDraft(id){clearTimeout(drT[id]);delete st.drafts[id];delete drSeen[id];if(col){try{col.doc('d_'+id).delete()}catch(e){}}}
function saveAttempt(a){lsave();if(col){try{col.doc(a.id).set(a)}catch(e){}}}
function delAttempt(id){st.attempts=st.attempts.filter(function(a){return a.id!==id});lsave();if(col){try{col.doc(id).delete()}catch(e){}}}
col=Sync.sub('ws');
col.onSnapshot(function(docs,first){
      var rs=null,atts=[],drs=[];
      docs.forEach(function(d){if(!d)return;if(d.id==='_state')rs=d;else if(d.kind==='attempt')atts.push(d);else if(d.kind==='draft')drs.push(d)});
      var hv={};drs.forEach(function(x){var id=x.id.slice(2),l=st.drafts[id];hv[id]=1;drSeen[id]=1;if(l&&(l.ts||0)>=(x.ts||0)){if((l.ts||0)>(x.ts||0))saveDraft(id);return}st.drafts[id]=x.d;st.drafts[id].ts=x.ts;if(isOpen()&&view&&view.name==='write'&&view.id===id){var ta=$('wAns'),to=$('wOut');if(ta)ta.value=x.d.answer||'';if(to)to.value=x.d.outline||'';updWc()}});
      Object.keys(st.drafts).forEach(function(id){if(hv[id])return;if(drSeen[id]&&!first){delete st.drafts[id];delete drSeen[id]}else if(first&&(st.drafts[id].answer||st.drafts[id].outline)){st.drafts[id].ts=st.drafts[id].ts||1;saveDraft(id,true)}});
      if(rs){var a=rs.rb||{},b=st.rb||{},best={};[a,b].forEach(function(m){for(var p in m){best[p]=best[p]||{};for(var r in m[p])best[p][r]=Math.max(best[p][r]||0,m[p][r])}});
        if((rs.ts||0)>=(st.ts||0)){st.edits=rs.edits||{};st.items=rs.items||[];st.profiles=rs.profiles||[];if(rs.rbMode)st.rbMode=rs.rbMode;st.ts=rs.ts||0;st.rb=best}else{st.rb=best;if(first)save()}}
      else if(first&&(st.ts||0)>0)save();
      var by={};st.attempts.forEach(function(x){by[x.id]=x});
      if(first)st.attempts.forEach(function(x){if(!atts.some(function(y){return y.id===x.id}))col.doc(x.id).set(x)});
      atts.forEach(function(x){if(!by[x.id]||(x.ts||0)>=(by[x.id].ts||0))by[x.id]=x});
      st.attempts=Object.keys(by).map(function(k){return by[k]}).sort(function(x,y){return (y.ts||0)-(x.ts||0)});
      lsave();if(isOpen()&&view&&['home','prof'].indexOf(view.name)>=0&&!view.editSec&&!view.editRule&&!view.editItem&&!view.recite)render();
});
window.openHub=function(cls){var p=profs().filter(function(x){return x.cls===cls&&x.ready})[0];$('ws').classList.add('on');if(p&&!(view&&view.name==='write')){stack=[{name:'home'}];view={name:'prof',id:p.id,tab:'practice'};render()}else open()};
window.hubStyles=function(){return profs().map(function(p){var s=(p.sections||[]).filter(function(x){return x.key==='framework'||x.key==='format'})[0]||(p.sections||[])[0],t=s?s.title+(s.body?'\n'+secBody(p,s):''):'',m=t.match(/\b(CRuPAC|CREAC|CRAC|IRAC)\b/);return{id:p.id,cls:p.cls,prof:p.prof,ready:p.ready,fmt:p.format||(m?m[1].toUpperCase():/issue\s*→\s*rule[^→]*→[^→]*→\s*conclusion/i.test(t)?'IRAC':''),fw:s?String(t).replace(/\*\*/g,'').replace(/^- /gm,'• '):''}})};
window.hubRules=function(){var o=[];(st.profiles||[]).forEach(function(p){(p.rulebook||[]).forEach(function(s){s.rules.forEach(function(r){o.push({id:'h-'+p.id+'-'+r.id,cls:p.cls,sec:s.section,t:r.title,q:'State the rule word for word.',b:rbText(p,r),src:p.prof+' rule book',r:1})})})});return o};
window.hubItems=function(){return WS.items.concat(st.items).map(function(it){var p=prof(it.prof)||{};return{id:it.id,cls:p.cls,qtype:it.qtype,prompt:F(it,'prompt'),minutes:F(it,'minutes'),words:F(it,'words'),outline:F(it,'outline'),model:F(it,'model'),modelLabel:F(it,'modelLabel'),rubric:(F(it,'rubric')||[]).filter(function(r){return r&&r.item}),tried:st.attempts.some(function(a){return a.itemId===it.id})}})};
window.hubExams=function(){return profs().map(function(p){return{id:p.id,cls:p.cls,prof:p.prof,exam:p.exam||{}}})};
window.hubEssays=function(){var o=[];function add(a,dr){var it=item(a.itemId);if(!it||dr&&!a.answer&&!a.outline)return;var p=prof(it.prof)||{};o.push({cls:p.cls||'',prof:p.prof||'',title:F(it,'title'),prompt:F(it,'prompt'),answer:a.answer,outline:a.outline,at:a.submittedAt||a.ts,draft:dr,pct:a.grade&&a.grade.pct!=null?Math.round(a.grade.pct):null})}Object.keys(st.drafts).forEach(function(k){add(st.drafts[k],true)});st.attempts.forEach(function(a){add(a,false)});return o};
window.hubRuleBooks=function(){return profs().filter(function(p){return(p.rulebook||[]).length}).map(function(p){return{cls:p.cls,prof:p.prof,secs:p.rulebook.map(function(s){return{t:s.section,rules:s.rules.map(function(r){return{t:r.title,b:rbText(p,r)}})}})}})};
window.hasHub=function(cls){return profs().some(function(x){return x.cls===cls&&x.ready})};
window.hubAttempts=function(){return st.attempts.map(function(a){var it=item(a.itemId);return {title:it?F(it,'title'):'Practice essay',grade:a.grade,submittedAt:a.submittedAt}})};
window.hubDump=function(){return {edits:st.edits,items:st.items,profiles:st.profiles||[],attempts:st.attempts,rb:st.rb,rbMode:st.rbMode,ts:st.ts}};
window.hubLoad=function(o){if(!o)return;if((o.ts||0)>(st.ts||0)){st.edits=o.edits||{};st.items=o.items||[];st.profiles=o.profiles||[];st.rb=o.rb||{};st.rbMode=o.rbMode}var h={};st.attempts.forEach(function(a){h[a.id]=1});(o.attempts||[]).forEach(function(a){if(!h[a.id]){st.attempts.push(a);saveAttempt(a)}});save()};

// ---------- data access ----------
function profs(){return WS.profiles.concat(st.profiles||[])}
function prof(id){return profs().filter(function(p){return p.id===id})[0]}
function E(pid){if(!st.edits[pid])st.edits[pid]={sec:{},item:{}};var e=st.edits[pid];e.sec=e.sec||{};e.item=e.item||{};return e}
function secBody(p,s){var v=((st.edits[p.id]||{}).sec||{})[s.key];return v!=null?v:s.body}
function allItems(pid){return WS.items.filter(function(i){return i.prof===pid}).concat(st.items.filter(function(i){return i.prof===pid}))}
function item(id){return WS.items.concat(st.items).filter(function(i){return i.id===id})[0]}
function F(it,f){var e=((st.edits[it.prof]||{}).item||{})[it.id];if(e&&e[f]!=null)return e[f];return it[f]}
function rubricOf(it){var r=F(it,'rubric');return Array.isArray(r)?r:parseRubric(r)}
function parseRubric(t){return String(t||'').split('\n').map(function(l){var m=l.match(/^\s*([\d.]+)\s*\|\s*(.+)$/);return m?{pts:parseFloat(m[1]),item:m[2].trim()}:null}).filter(Boolean)}
function rubricText(r){return r.map(function(x){return x.pts+' | '+x.item}).join('\n')}
function maxPts(it){return rubricOf(it).reduce(function(s,r){return s+r.pts},0)}
function attemptsFor(pid){return st.attempts.filter(function(a){return a.profId===pid})}
function daysTo(d){if(!d)return null;var t=new Date(d+'T09:00:00');return Math.ceil((t-Date.now())/86400000)}

// ---------- navigation ----------
var view=null,stack=[];
function isOpen(){return $('ws').classList.contains('on')}
function go(v,replace){if(view&&!replace)stack.push(view);view=v;render();$('wsBody').scrollTop=0}
function back(){if(stack.length){view=stack.pop();render()}else close()}
function open(){$('ws').classList.add('on');if(!view)go({name:'home'},true);else render()}
function close(){$('ws').classList.remove('on');if(window.goView&&!document.querySelector('#v-practice:not([hidden])'))goView(document.querySelector('.view:not([hidden])').id.slice(2))}
$('wsBack').onclick=function(){leaveWrite();back()};
$('wsClose').onclick=function(){leaveWrite();close()};


function render(){
  var b=$('wsBody'),h='';
  clock();
  if(view.name==='home')h=vHome();
  else if(view.name==='prof')h=vProf();
  else if(view.name==='write')h=vWrite();
  else if(view.name==='result')h=vResult();
  else if(view.name==='additem')h=vAddItem();
  else if(view.name==='profedit')h=vProfEdit();
  else if(view.name==='examres')h=vExamRes();
  b.innerHTML='<div class="wswrap">'+h+'</div>';
  after();
}

// ---------- HOME ----------
function vHome(){
  $('wsTitle').textContent='Writing Hub';
  var h='<div class="wsub" style="margin-bottom:10px">One hub per professor: their writing style, a template and labeled example for each question type, timed practice, and a rubric to score yourself.</div>';
  profs().slice().sort(function(a,b){return (a.exam&&a.exam.date||'z').localeCompare(b.exam&&b.exam.date||'z')}).forEach(function(p){
    var dd=daysTo(p.exam&&p.exam.date),att=attemptsFor(p.id).filter(function(a){return a.grade});
    var best=att.length?Math.round(Math.max.apply(null,att.map(function(a){return a.grade.pct||0}))):null;
    h+='<div class="wcard" '+(p.ready?'data-w="prof" data-id="'+esc(p.id)+'" style="cursor:pointer"':'style="opacity:.75"')+'>'+
      '<div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start"><div><h3>'+esc(CN(p.cls))+'</h3><div class="wsub">'+esc(p.prof)+'</div></div>'+
      (dd!=null?'<span class="pill '+(dd<=3?'no':'acc')+'">'+(dd>0?dd+' day'+(dd===1?'':'s'):dd>-1?'today':'done')+'</span>':'')+'</div>'+
      '<div class="wsub" style="margin-top:6px">Final: '+esc(p.exam&&p.exam.when||'')+'</div>'+
      (p.ready?'<div style="margin-top:8px"><span class="pill ok">Ready</span><span class="pill">'+allItems(p.id).length+' practice Qs</span>'+(att.length?'<span class="pill">'+att.length+' graded · best '+best+'%</span>':'')+'</div>'
        :'<div style="margin-top:8px"><span class="pill">Coming next</span> <span class="wsub">'+esc(p.note||'')+'</span></div>')+
      '</div>';
  });
  return h+'<div class="row"><button class="pri" data-w="addprof">Add a professor</button></div>';
}

// ---------- ADD YOUR OWN PROFESSOR ----------
function slugOf(s){return String(s).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,60)||'rule'}
function parseRules(t){
  var out=[],cur=null,used={};
  String(t||'').split(/\n\s*\n|\n(?=#)/).forEach(function(b){
    b=b.trim();if(!b)return;
    if(b.charAt(0)==='#'){var L=b.split('\n');cur={section:L[0].replace(/^#+\s*/,''),rules:[]};out.push(cur);b=L.slice(1).join('\n').trim();if(!b)return}
    if(!cur){cur={section:'Rules',rules:[]};out.push(cur)}
    b.split(/\n(?=[^\n:]{2,70}:\s)/).forEach(function(x){
      var m=x.match(/^([^\n:]{2,70}):\s*([\s\S]+)$/),title=m?m[1].trim():x.split(/\s+/).slice(0,6).join(' '),id=slugOf(title);
      while(used[id])id+='-2';used[id]=1;cur.rules.push({id:id,title:title,when:'',text:(m?m[2]:x).trim(),src:'Added by you'});
    });
  });
  return out.filter(function(s){return s.rules.length});
}
function rulesAsText(p){return (p.rulebook||[]).map(function(s){return '# '+s.section+'\n\n'+s.rules.map(function(r){return r.title+': '+rbText(p,r)}).join('\n\n')}).join('\n\n')}
var FORMATS={IRAC:['Issue','Rule','Application','Conclusion'],CRAC:['Conclusion','Rule','Application','Conclusion'],CREAC:['Conclusion','Rule','Explanation of the rule','Application','Conclusion']};
var HINT={Issue:'Whether [party] is liable for [claim] when [key fact].',Conclusion:'[Party] will likely [win / lose] because [the deciding fact].',Rule:'[State the rule and its elements in the professor’s words.]','Explanation of the rule':'[How courts have applied the rule. Cite the case.]',Application:'Here, [fact] shows [element] because [reason]. However, [other side’s best fact]. On balance, [who wins this element and why].'};
var DEMO={Issue:['roadmap','The issue is whether Dana committed battery by pulling away the chair as Pat was sitting down. '],Conclusion:['concl','Dana likely committed battery. '],Rule:['rule','Battery requires an act, intent to cause harmful or offensive contact, and a harmful or offensive contact that results. '],'Explanation of the rule':['rule','Intent exists when the actor knows with substantial certainty that the contact will follow. '],Application:['app','Here, Dana saw Pat bending to sit, so Dana knew Pat would hit the floor. '],};
function makeTypes(f){
  var parts=FORMATS[f]||FORMATS.IRAC,tpl=parts.map(function(x){return x.toUpperCase()+'\n'+HINT[x]}).join('\n\n');
  var segs=parts.map(function(x){return DEMO[x]});segs.splice(segs.length-1,0,['counter','Dana may say it was a joke, but a joke does not undo knowing the fall was certain. ']);
  var ck=['Read the call of the question first','State the full rule before using it','Tie a fact to every element','Argue the other side where it is close','Answer exactly what was asked'];
  var ex={title:'Short sample written by Claude, not by your professor',segs:segs};
  return [['long','Long essay','45 minutes or more'],['short','Short essay','Under 45 minutes'],['policy','Policy question','When you are asked what the law should be']].map(function(t){return {id:t[0],name:t[1],when:t[2],template:t[0]==='policy'?'POSITION\n[Say what the rule should be.]\n\nREASONS\n[Fairness, safety, cost, clear rules. Tie each one to a case or reading.]\n\nOTHER SIDE\n[The best argument against you, and your answer.]\n\nCONCLUSION\n[Restate your position in one sentence.]':tpl,checklist:ck,example:ex}});
}
function vProfEdit(){
  var p=view.id?prof(view.id):null,x=p&&p.exam||{},s=function(k){var y=p&&p.sections.filter(function(z){return z.key===k})[0];return y?secBody(p,y):''};
  $('wsTitle').textContent=p?'Edit '+p.prof:'Add a professor';
  function inp(id,l,v,ph,type){return '<label for="'+id+'">'+l+'</label><input id="'+id+'" '+(type?'type="'+type+'" ':'')+'value="'+esc(v||'')+'" placeholder="'+esc(ph||'')+'">'}
  function ta(id,l,v,ph,h){return '<label for="'+id+'">'+l+'</label><textarea id="'+id+'" style="min-height:'+h+'px" placeholder="'+esc(ph||'')+'">'+esc(v||'')+'</textarea>'}
  return '<div class="wcard wform">'+inp('pfC','Class',p&&p.cls||view.cls,'Contracts')+inp('pfN','Professor',p&&p.prof,'Prof. Lee')+
    '<label for="pfF">How should answers be organized?</label><select id="pfF">'+Object.keys(FORMATS).map(function(f){return '<option '+(p&&p.format===f?'selected':'')+'>'+f+'</option>'}).join('')+'</select></div>'+
    '<div class="wcard wform"><h4>The exam</h4>'+inp('pfD','Date',x.date,'','date')+inp('pfL','Length',x.length,'3 hours')+inp('pfT','Format',x.format,'2 essays and 20 multiple choice')+inp('pfM','What you can bring',x.materials,'Closed book')+inp('pfV','What it covers',x.coverage,'Everything since the midterm')+'</div>'+
    '<div class="wcard wform"><h4>What this professor wants</h4>'+ta('pfS','Writing style',s('style'),'- Wants the rule stated in full first\n- Likes case names',110)+ta('pfG','What earns and loses points',s('points'),'- Loses points for conclusions with no facts',90)+'</div>'+
    '<div class="wcard wform"><h4>Rule book</h4><div class="wsub">Start a topic with #. Then write one rule at a time as Name: rule, with a blank line between rules. Each rule also becomes a flash card.</div>'+ta('pfR','Rules',p?rulesAsText(p):'','# Formation\n\nOffer: An offer is...\n\nAcceptance: Acceptance is...',240)+'</div>'+
    '<div class="row"><button class="pri" data-w="saveprof">Save professor</button>'+(p?'<button data-w="delprof" data-id="'+esc(p.id)+'">Delete</button>':'')+'</div>';
}
function profClick(w,b){
  if(w==='addprof'){go({name:'profedit'});return true}
  if(w==='editprof'){go({name:'profedit',id:b.getAttribute('data-id')});return true}
  if(w==='delprof'){
    if(!confirmBtn(b,'Tap again to delete this professor'))return true;
    var id=b.getAttribute('data-id');st.profiles=(st.profiles||[]).filter(function(p){return p.id!==id});delete st.edits[id];save();stack=[];view={name:'home'};render();return true}
  if(w==='saveprof'){
    var c=$('pfC').value.trim(),n=$('pfN').value.trim();if(!c||!n){toast('Fill in the class and the professor.');return true}
    var old=view.id?prof(view.id):null,d=$('pfD').value,f=$('pfF').value;
    var p={id:old?old.id:uid('p'),user:true,ready:true,cls:c,prof:n,format:f,rbTitle:'Rule book',rbIntro:'Your rules, in the order you added them.',
      exam:{date:d,when:d?new Date(d+'T12:00').toLocaleDateString([],{weekday:'long',month:'long',day:'numeric'}):'Not set',length:$('pfL').value,format:$('pfT').value,materials:$('pfM').value,coverage:$('pfV').value,weighting:'',calibration:'',plan:.25},
      sections:[{key:'format',title:'Answer format',body:'Use **'+f+'**: '+FORMATS[f].join(', then ').toLowerCase()+'.',src:['Your choice']},{key:'style',title:'Writing style',body:$('pfS').value,src:['Added by you']},{key:'points',title:'What earns and loses points',body:$('pfG').value,src:['Added by you']}].filter(function(s){return s.body.trim()}),
      qtypes:makeTypes(f),presets:[],rulebook:parseRules($('pfR').value),sources:[]};
    if(st.edits[p.id]){delete st.edits[p.id].rule;delete st.edits[p.id].sec}
    st.profiles=(st.profiles||[]).filter(function(q){return q.id!==p.id}).concat(p);save();
    if(window.addClassFor)addClassFor(c,n,d);
    stack=[{name:'home'}];view={name:'prof',id:p.id,tab:'rules'};render();$('wsBody').scrollTop=0;toast('Professor saved');return true}
  return false;
}

// ---------- PROFESSOR HUB ----------
var TABS=[['rules','Rule book'],['style','Style profile'],['types','Question types'],['practice','Practice'],['exam','Exam mode'],['grades','My grades']];
function vProf(){
  var p=prof(view.id);$('wsTitle').textContent=CN(p.cls)+' · '+p.prof;
  var tab=view.tab||'rules',h='';
  var x=p.exam||{},dd=daysTo(x.date);
  h+='<div class="wcard"><div style="display:flex;justify-content:space-between;gap:8px"><h3>Final exam</h3>'+(dd!=null?'<span class="pill '+(dd<=3&&dd>=0?'no':'acc')+'">'+(dd>0?'in '+dd+' day'+(dd===1?'':'s'):dd>-1?'today':'done')+'</span>':'')+'</div>'+
    '<div class="examgrid">'+[['When',x.when],['Length',x.length],['Format',x.format],['Allowed',x.materials],['Covers',x.coverage],['Weight',x.weighting],['Scale',x.calibration]].filter(function(r){return r[1]}).map(function(r){return '<b>'+r[0]+'</b><span>'+esc(r[1])+'</span>'}).join('')+'</div></div>';
  var TB=TABS.slice();if(p.readings&&p.readings.length)TB.splice(4,0,['read','Readings']);
  h+='<div class="wtabs">'+TB.map(function(t){return '<button data-w="tab" data-t="'+t[0]+'" class="'+(tab===t[0]?'on':'')+'">'+t[1]+'</button>'}).join('')+'</div>';
  if(p.user)h+='<div class="row" style="margin:0 0 12px"><button class="sm" data-w="editprof" data-id="'+esc(p.id)+'">Edit professor and rules</button></div>';
  if(tab==='rules')h+=tRules(p);
  else if(tab==='style')h+=tStyle(p);
  else if(tab==='types')h+=tTypes(p);
  else if(tab==='practice')h+=tPractice(p);
  else if(tab==='exam')h+=tExam(p);
  else if(tab==='read')h+=tRead(p);
  else h+=tGrades(p);
  return h;
}
function tRead(p){
  var h='<div class="wcard"><h3>Policy readings</h3><div class="wsub">Full text of each assigned reading, plus what it argues, the short lines worth quoting, which policy prompts it answers, and the Rules it ties to. On the policy question, cite the reading by author and connect it to a Rule.</div></div>';
  p.readings.forEach(function(r){
    var paras=String(r.text).split(/\n\s*\n/).map(function(x){return x.trim()}).filter(Boolean);
    h+='<div class="wcard rdg" id="rd-'+esc(r.id)+'"><h3>'+esc(r.title)+'</h3><div class="wsub">'+esc(r.author)+' · '+esc(r.cite)+'</div>'+
    '<div class="rdl"><b>Use it for</b><div>'+r.fits.map(function(f){return '<span class="pill acc">'+esc(f)+'</span>'}).join(' ')+'</div></div>'+
    '<div class="rdl"><b>Key arguments</b><ul>'+r.points.map(function(x){return '<li>'+esc(x)+'</li>'}).join('')+'</ul></div>'+
    '<div class="rdl"><b>Short lines to quote</b><ul class="rdq">'+r.quotes.map(function(x){return '<li>'+esc(x)+'</li>'}).join('')+'</ul></div>'+
    '<div class="rdl"><b>Rules it connects to</b><div>'+r.rules.map(function(x){return '<span class="pill">'+esc(x)+'</span>'}).join(' ')+'</div></div>'+
    '<div class="rdl rduse"><b>How to use it on the exam</b><div>'+esc(r.use)+'</div></div>'+
    '<details class="rdtext"><summary>Read the full text ('+String(r.text).split(/\s+/).length.toLocaleString()+' words)</summary>'+paras.map(function(x){return '<p>'+esc(x).replace(/\n/g,'<br>')+'</p>'}).join('')+'</details></div>';
  });
  return h;
}
function tStyle(p){
  var h='<div class="wsub" style="margin-bottom:8px">Built from the professor’s own materials (sources under each card). Tap <b>Edit</b> to change anything — your edits are saved.</div>';
  p.sections.forEach(function(s,i){
    var editing=view.editSec===s.key,edited=((st.edits[p.id]||{}).sec||{})[s.key]!=null;
    h+='<div class="wcard"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><h4><span class="order">'+(i+1)+'</span>'+esc(s.title)+(edited?' <span class="pill acc">edited</span>':'')+'</h4>'+
      (editing?'':'<button class="sm" data-w="editsec" data-k="'+esc(s.key)+'">Edit</button>')+'</div>'+
      (editing?'<textarea class="wta" id="secTa" style="min-height:200px">'+esc(secBody(p,s))+'</textarea><div class="row"><button class="sm pri" data-w="savesec" data-k="'+esc(s.key)+'">Save</button><button class="sm" data-w="cancelsec">Cancel</button>'+(edited?'<button class="sm" data-w="resetsec" data-k="'+esc(s.key)+'">Reset to original</button>':'')+'</div><div class="wsub">Tip: start a line with "- " for a bullet; wrap words in **double stars** for bold.</div>'
        :rich(secBody(p,s)))+
      '<div class="wsrc">Source: '+esc((s.src||[]).join(' · '))+'</div></div>';
  });
  return h;
}
function tTypes(p){
  var h='<div class="wsub" style="margin-bottom:8px">Each question type gets its own template, labeled example, and checklist.</div>';
  p.qtypes.forEach(function(q){
    h+='<div class="wcard"><h3>'+esc(q.name)+'</h3><div class="wsub">'+esc(q.when)+'</div>'+
      '<details class="wd" style="margin-top:8px"><summary>Template (fill-in skeleton)</summary><div class="mono" id="tpl-'+esc(q.id)+'">'+esc(q.template)+'</div><div class="row"><button class="sm" data-w="copy" data-src="tpl-'+esc(q.id)+'">Copy template</button></div></details>'+
      '<details class="wd"><summary>Labeled example — '+esc(q.example.title)+'</summary>'+legend()+'<div class="pre" style="margin-top:6px">'+q.example.segs.map(function(s){return '<span class="seg seg-'+esc(s[0])+'">'+esc(s[1])+'</span>'}).join('')+'</div></details>'+
      '<details class="wd"><summary>Checklist before you submit</summary><div class="chk">'+q.checklist.map(function(c){return '<label><input type="checkbox"> '+esc(c)+'</label>'}).join('')+'</div></details>'+
      (q.coach?'<div class="note" style="background:light-dark(#fff9e8,#41371c);border-left:3px solid #e0b64a;padding:8px 10px;border-radius:6px;color:light-dark(#5c4400,#f4dc9a)"><b>Coach:</b> '+esc(q.coach)+'</div>':'')+
      '</div>';
  });
  return h;
}
function legend(){return '<div class="legend" style="margin-top:6px"><span class="seg-roadmap">Roadmap / issue</span><span class="seg-rule">Rule</span><span class="seg-app">Application (facts)</span><span class="seg-counter">Counterargument</span><span class="seg-concl">Conclusion</span></div>'}
function tPractice(p){
  var h='<div class="row" style="margin:0 0 10px"><button class="sm pri" data-w="additem">+ Add a practice question</button></div>';
  var qtName={};p.qtypes.forEach(function(q){qtName[q.id]=q.name});
  var groups=[],gmap={};
  allItems(p.id).forEach(function(it){var g=it.user?'Added by you':(it.group||'Other');if(!gmap[g]){gmap[g]=[];groups.push(g)}gmap[g].push(it)});
  var openG=view.group||groups[0];
  groups.forEach(function(g){
   h+='<details class="wd" '+(g===openG?'open':'')+' style="margin:6px 0 10px"><summary style="font-size:16px">'+esc(g)+' <span class="pill">'+gmap[g].length+'</span></summary>';
   gmap[g].forEach(function(it){
    var att=st.attempts.filter(function(a){return a.itemId===it.id&&a.grade});
    var best=att.length?Math.max.apply(null,att.map(function(a){return a.grade.pct||0})):null;
    var dr=st.drafts[it.id];
    h+='<div class="wcard"><h4>'+esc(F(it,'title'))+'</h4><div style="margin:4px 0 8px"><span class="pill acc">'+esc(qtName[it.qtype]||it.qtype)+'</span><span class="pill">'+F(it,'minutes')+' min</span>'+(F(it,'words')?'<span class="pill">≤ '+F(it,'words')+' words</span>':'')+'<span class="pill">'+maxPts(it)+' pts</span>'+(best!=null?'<span class="pill ok">best '+Math.round(best)+'%</span>':'')+(F(it,'full')?'<span class="pill" style="background:light-dark(#ece4ff,#271c41);color:light-dark(#4b2c9a,#b9a8e6)">full answer by Claude</span>':'')+(it.user?'<span class="pill">yours</span>':'')+'</div>'+
      '<div class="row" style="margin-top:0"><button class="sm pri" data-w="start" data-id="'+esc(it.id)+'">'+(dr?'Resume (timer running)':'Start timed')+'</button><button class="sm" data-w="peek" data-id="'+esc(it.id)+'">Study the answer</button>'+(att.length?'<button class="sm" data-w="openres" data-id="'+esc(att[0].id)+'">Last result</button>':'')+'</div></div>';
   });
   h+='</details>';
  });
  return h;
}
function tExam(p){
  var plan=Math.round((p.exam.plan||0.25)*100);
  var h='<div class="wcard"><h3>Exam mode</h3><div class="wsub">An overall exam clock plus a clock for each question set to its recommended time ('+plan+'% planning / '+(100-plan)+'% writing). You can switch between questions; time spent on each is tracked. At the end, you score each answer against the rubric.</div></div>';
  if(st.exam&&st.exam.profId===p.id&&!st.exam.done){h+='<div class="wcard" style="border-color:var(--accent)"><b>An exam is in progress.</b><div class="row"><button class="sm pri" data-w="resumeexam">Resume exam</button></div></div>'}
  (p.presets||[]).forEach(function(ps){
    h+='<div class="wcard"><h4>'+esc(ps.name)+'</h4><div class="wsub">'+esc(ps.note)+'</div><ol style="margin:6px 0;padding-left:20px;font-size:14px">'+ps.items.map(function(id){var it=item(id);return it?'<li>'+esc(F(it,'title'))+' — '+F(it,'minutes')+' min</li>':''}).join('')+'</ol><div class="row"><button class="sm pri" data-w="startexam" data-ids="'+esc(ps.items.join(','))+'">Start this exam</button></div></div>';
  });
  h+='<div class="wcard"><h4>Build your own</h4><div class="chk" id="exPick">'+allItems(p.id).map(function(it){return '<label><input type="checkbox" value="'+esc(it.id)+'"> '+esc(F(it,'title'))+' — '+F(it,'minutes')+' min</label>'}).join('')+'</div><div class="wsub" id="exTot">Pick questions above.</div><div class="row"><button class="sm pri" data-w="startcustom">Start custom exam</button></div></div>';
  return h;
}
function tGrades(p){
  var att=attemptsFor(p.id).filter(function(a){return a.submittedAt});
  if(!att.length)return '<div class="wcard"><div class="empty">No graded answers yet. Do a timed question in <b>Practice</b> or <b>Exam mode</b>.</div></div>';
  var g=att.filter(function(a){return a.grade}).slice().reverse();
  var h='';
  if(g.length){
    var avg=Math.round(g.reduce(function(s,a){return s+(a.grade.pct||0)},0)/g.length);
    h+='<div class="wcard"><h3>Trend</h3><div class="trend">'+g.map(function(a){return '<i title="'+esc(Math.round(a.grade.pct)+'%')+'" style="height:'+Math.max(3,a.grade.pct)+'%"></i>'}).join('')+'</div><div class="wsub">'+g.length+' graded · average '+avg+'% · latest '+Math.round(g[g.length-1].grade.pct)+'%. '+esc((p.exam||{}).calibration||'')+'</div></div>';
  }
  att.forEach(function(a){
    var it=item(a.itemId);
    h+='<div class="wcard" data-w="openres" data-id="'+esc(a.id)+'" style="cursor:pointer"><div style="display:flex;justify-content:space-between;gap:8px"><b>'+esc(it?F(it,'title'):a.itemId)+'</b>'+(a.grade?'<span class="pill '+(a.grade.pct>=60?'ok':a.grade.pct>=40?'acc':'no')+'">'+fmtPts(a.grade.total)+'/'+fmtPts(a.grade.max)+' · '+Math.round(a.grade.pct)+'%</span>':'<span class="pill">not graded</span>')+'</div>'+
      '<div class="wsub">'+esc(fmtDate(a.submittedAt))+' · '+wc(a.answer)+' words · '+mmss(a.secondsUsed||0)+' used'+(a.examId?' · exam mode':'')+'</div></div>';
  });
  return h;
}
function fmtPts(n){return (Math.round(n*2)/2).toString()}


// ---------- RULE BOOK ----------
function rbAll(p){var out=[];(p.rulebook||[]).forEach(function(sc){sc.rules.forEach(function(r){out.push(r)})});return out}
function rbText(p,r){var e=((st.edits[p.id]||{}).rule||{})[r.id];return e!=null?e:r.text}
function rbBest(p,id){return ((st.rb||{})[p.id]||{})[id]}
function words(t){return String(t||'').toLowerCase().replace(/[“”"‘’'`]/g,'').match(/[a-z0-9×<>&]+/g)||[]}
function recite(orig,typed){
  var O=String(orig).split(/(\s+)/),ow=[],idx=[];
  O.forEach(function(tok,i){var w=(tok.toLowerCase().replace(/[“”"‘’'`]/g,'').match(/[a-z0-9×<>&]+/g)||[]).join('');if(w){ow.push(w);idx.push(i)}});
  var tw=words(typed).map(function(w){return w}),n=ow.length,m=tw.length,L=[];
  for(var i=0;i<=n;i++){L.push(new Array(m+1).fill(0))}
  for(i=n-1;i>=0;i--)for(var j=m-1;j>=0;j--)L[i][j]=ow[i]===tw[j]?L[i+1][j+1]+1:Math.max(L[i+1][j],L[i][j+1]);
  var hit={};i=0;j=0;while(i<n&&j<m){if(ow[i]===tw[j]){hit[i]=1;i++;j++}else if(L[i+1][j]>=L[i][j+1])i++;else j++}
  var got=Object.keys(hit).length,html='',k=0;
  O.forEach(function(tok,ti){var pos=idx.indexOf(ti);if(pos<0){html+=esc(tok);return}html+=hit[pos]?esc(tok):'<span class="rbmiss">'+esc(tok)+'</span>'});
  return {pct:n?Math.round(got/n*100):0,html:html,got:got,n:n};
}
var RBM=[['orig','Original','rule word → fact'],['fill','1 · Fill-in','the sentence you write, with blanks'],['qs','2 · Questions','a checklist to answer from the facts'],['cols','3 · Columns','rule says / find in the facts + example']];
function blanks(t){return esc(t).replace(/\[([^\]]+)\]/g,'<span class="rbblank">$1</span>')}
function rbConn(r,mode){
  var c=r.connect||[];if(!c.length&&!r.fill&&!r.qs)return '';
  if(mode==='fill'&&r.fill)return '<div class="rbc"><b class="h">Fill in the blanks from the facts — this is what you write</b><div class="rbfill">'+blanks(r.fill)+'</div>'+(r.ex?'<details class="rbex"><summary>See it filled in</summary><div>'+esc(r.ex)+'</div></details>':'')+'</div>';
  if(mode==='qs'&&r.qs)return '<div class="rbc"><b class="h">Answer each question with a fact</b><ul class="rbqs">'+r.qs.map(function(q){return '<li>☐ '+esc(q)+'</li>'}).join('')+'</ul></div>';
  if(mode==='cols'&&c.length)return '<div class="rbc"><b class="h">Connect these words to the facts</b><table class="rbtab"><tr><th>Rule says</th><th>Find in the facts</th></tr>'+c.map(function(x){return '<tr><td>'+esc(x.w)+'</td><td>'+esc(x.f)+'</td></tr>'}).join('')+'</table>'+(r.ex?'<div class="rbexl"><b>Example:</b> '+esc(r.ex)+'</div>':'')+'</div>';
  return '<div class="rbc"><b class="h">Make sure to connect these words to the facts</b><ul>'+c.map(function(x){return '<li><span class="rbw">'+esc(x.w)+'</span> → '+esc(x.f)+'</li>'}).join('')+'</ul></div>';
}
function tRules(p){
  var all=rbAll(p),best=st.rb&&st.rb[p.id]||{},mastered=all.filter(function(r){return (best[r.id]||0)>=90}).length;
  var hide=!!view.rbHide,h='',mode=st.rbMode||'orig';
  h+='<div class="wcard"><h3>'+esc(p.rbTitle||'Rule book — word for word')+'</h3><div class="wsub">'+esc(p.rbIntro||('Every rule in '+p.prof+'’s own words, sub-rules in the order you write them on the exam.'))+(p.user?'':' Memorize the gray box; then use the yellow box: <b>connect these words to the facts</b> — the rule words only earn points when a fact is tied to each one.')+'</div>'+
    '<div style="margin:10px 0 4px;font-weight:700">'+mastered+' of '+all.length+' memorized <span class="wsub" style="font-weight:400">(90%+ word match)</span></div><div class="prog" style="max-width:none"><i style="width:'+(all.length?mastered/all.length*100:0)+'%"></i></div>'+
    '<div class="row"><button class="sm '+(hide?'pri':'')+'" data-w="rbhide">'+(hide?'Show all rules':'Hide all rules (memorize mode)')+'</button><button class="sm" data-w="rbquiz">Quiz me on a rule</button><button class="sm" data-w="rbcopy">Copy all (for your 1-page sheet)</button></div></div>';
  if(!p.user)h+='<div class="wcard"><b>How should the yellow “connect to the facts” box look?</b><div class="rbmodes">'+RBM.map(function(m){return '<button data-w="rbmode" data-t="'+m[0]+'" class="'+(mode===m[0]?'on':'')+'"><b>'+m[1]+'</b><span>'+m[2]+'</span></button>'}).join('')+'</div></div>';
  h+='<div class="rbnav">'+(p.rulebook||[]).map(function(sc,i){return '<button data-w="rbjump" data-i="'+i+'">'+esc(sc.section.replace(/^[IVX]+\.\s*/,''))+'</button>'}).join('')+'</div>';
  var n=0;
  (p.rulebook||[]).forEach(function(sc,si){
    h+='<h3 class="rbsec" id="rbs'+si+'">'+esc(sc.section)+'</h3>'+(sc.note?'<div class="wsub" style="margin-bottom:6px">'+esc(sc.note)+'</div>':'');
    sc.rules.forEach(function(r){
      n++;var b=best[r.id],rec=view.recite===r.id,ed=view.editRule===r.id,res=(view.rbRes||{})[r.id],edited=((st.edits[p.id]||{}).rule||{})[r.id]!=null;
      h+='<div class="wcard" id="rb-'+esc(r.id)+'"><div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start"><h4><span class="order">'+n+'</span>'+esc(r.title)+(edited?' <span class="pill acc">edited</span>':'')+'</h4>'+(b!=null?'<span class="pill '+(b>=90?'ok':b>=60?'acc':'no')+'">best '+b+'%</span>':'')+'</div>'+
        '<div class="wsub">Use: '+esc(r.when)+'</div>';
      if(ed){
        h+='<textarea class="wta" id="rbTa" style="min-height:160px">'+esc(rbText(p,r))+'</textarea><div class="row"><button class="sm pri" data-w="rbsave" data-id="'+esc(r.id)+'">Save</button><button class="sm" data-w="rbcancel">Cancel</button>'+(edited?'<button class="sm" data-w="rbreset" data-id="'+esc(r.id)+'">Reset to the original</button>':'')+'</div>';
      }else if(rec&&!res){
        h+='<textarea class="wta" id="rbRec" style="min-height:140px" placeholder="Type the rule from memory, word for word…"></textarea><div class="row"><button class="sm pri" data-w="rbcheck" data-id="'+esc(r.id)+'">Check</button><button class="sm" data-w="rbcancel">Cancel</button></div>';
      }else if(res){
        h+='<div style="margin-top:8px;font-weight:700;color:'+(res.pct>=90?'var(--ok)':res.pct>=60?'light-dark(#7a5800,#f4db9a)':'var(--bad)')+'">'+res.pct+'% — '+res.got+' of '+res.n+' words. <span class="wsub" style="font-weight:400">Red = words you missed.</span></div><div class="rbq">'+res.html+'</div><div class="row"><button class="sm pri" data-w="rbrecite" data-id="'+esc(r.id)+'">Try again</button><button class="sm" data-w="rbdone">Done</button></div>';
      }else{
        h+='<div class="rbq'+(hide?' hid':'')+'" data-w="rbpeek">'+esc(rbText(p,r))+'</div>';
      }
      h+=rbConn(r,mode)+
        '<div class="wsrc">Her words from: '+esc(r.src)+'</div>'+
        (ed||rec||res?'':'<div class="row"><button class="sm pri" data-w="rbrecite" data-id="'+esc(r.id)+'">Recite from memory</button><button class="sm" data-w="rbedit" data-id="'+esc(r.id)+'">Edit</button></div>')+'</div>';
    });
  });
  return h;
}
function rbCopyText(p){
  var out=[];(p.rulebook||[]).forEach(function(sc){out.push(sc.section.toUpperCase());sc.rules.forEach(function(r){out.push('• '+r.title+': '+rbText(p,r));out.push('   Connect → '+(r.connect||[]).map(function(c){return c.w}).join(' · '))});out.push('')});
  return out.join('\n');
}

// ---------- WRITE (timed) ----------
var tick=null;
function draftFor(id){
  var d=st.drafts[id];
  if(!d){d=st.drafts[id]={itemId:id,answer:'',outline:'',start:Date.now(),paused:0,pausedAt:null,x:XT()};lsave()}
  return d;
}
function XM(it,d){return Math.round(F(it,'minutes')*((d&&d.x)||1))}
function XT(){return window.xtra?window.xtra():1}
function usedSec(d){var now=d.pausedAt||Date.now();return Math.max(0,(now-d.start-d.paused)/1000)}
function vWrite(){
  var it=item(view.id),p=prof(it.prof),d=draftFor(it.id),ex=view.examId?st.exam:null;
  $('wsTitle').textContent=(ex?'Exam · ':'')+F(it,'title');
  var h='';
  if(ex){
    h+='<div class="qnav">'+ex.items.map(function(id,i){var q=item(id),dd=st.drafts[id];return '<button data-w="examq" data-id="'+esc(id)+'" class="'+(id===it.id?'on':'')+'">Q'+(i+1)+' · '+(q?XM(q,dd):'?')+'m'+(dd&&dd.answer?' ✓':'')+'</button>'}).join('')+'<button class="sm pri" data-w="endexam">End exam</button></div>';
  }
  h+='<div class="tbar" id="tbar"><span class="ph plan" id="tPh">PLAN</span><span class="big" id="tBig">0:00</span><div class="prog"><i id="tProg"></i><b style="left:'+Math.round((p.exam.plan||0.25)*100)+'%"></b></div><span class="wsub" id="tSub"></span>'+
    (ex?'':'<button class="sm" data-w="pause" id="tPause">'+(d.pausedAt?'Resume':'Pause')+'</button>')+'</div>';
  h+='<details class="wd wcard" open><summary>Question — '+XM(it,d)+' minutes'+(d.x>1?' with your extra time':'')+(F(it,'words')?' · '+F(it,'words')+' word limit':'')+'</summary><div class="pre" style="margin-top:6px">'+esc(F(it,'prompt'))+'</div></details>';
  h+='<div class="wcard"><h4>Scrap paper (plan here first)</h4><div class="wsub">Parties · call · issues · elements in order · mark the DISPUTED ones ★. Spend about '+Math.round(XM(it,d)*(p.exam.plan||0.25))+' minutes here.</div><textarea class="wta scrap" id="wOut" placeholder="CALL: …&#10;I. Claim — roadmap: …&#10;  1. … ★">'+esc(d.outline)+'</textarea></div>';
  h+='<div class="wcard"><div style="display:flex;justify-content:space-between;align-items:center"><h4>Your answer</h4><span class="wc" id="wWc"></span></div><textarea class="wta" id="wAns" placeholder="Write your answer here…">'+esc(d.answer)+'</textarea>'+
    '<div class="row">'+(ex?'':'<button class="pri" data-w="submit">Submit</button><button data-w="savedraft">Save & leave (timer keeps running)</button><button data-w="discard">Discard</button>')+'</div></div>';
  return h;
}
function updWc(){
  var it=item(view.id),ta=$('wAns'),el=$('wWc');if(!ta||!el)return;
  var n=wc(ta.value),lim=F(it,'words');el.textContent=n+(lim?' / '+lim:'')+' words';el.className='wc'+(lim&&n>lim?' over':'');
}
function tickWrite(){
  if(!view||view.name!=='write')return;
  var it=item(view.id),p=prof(it.prof),d=st.drafts[it.id];if(!d)return;
  var total=XM(it,d)*60,used=usedSec(d),plan=total*(p.exam.plan||0.25),left=total-used;
  var ph=$('tPh'),big=$('tBig'),bar=$('tbar'),pr=$('tProg'),sub=$('tSub');if(!ph)return;
  if(used<plan){ph.className='ph plan';ph.textContent='PLAN';sub.textContent='start writing in '+mmss(plan-used)}
  else if(left>=0){ph.className='ph write';ph.textContent='WRITE';sub.textContent='of '+mmss(total)+' total'}
  else{ph.className='ph over';ph.textContent='OVER TIME';sub.textContent='move on — spend only the time each question gets'}
  big.textContent=mmss(left);pr.style.width=Math.min(100,used/total*100)+'%';
  bar.className='tbar'+(left<0?' over':left<300?' warn':'');
  if(d.pausedAt){sub.textContent='paused'}
}
function clock(){
  var c=$('wsClock'),ex=st.exam;
  if(ex&&!ex.done&&view&&view.name==='write'&&view.examId){
    var left=ex.totalMin*60-(Date.now()-ex.start)/1000;c.textContent='Exam '+mmss(left);c.className='wsclock on'+(left<0?' over':left<600?' warn':'');
  }else{c.className='wsclock'}
}
function startTick(){if(tick)return;tick=setInterval(function(){if(!isOpen())return;tickWrite();clock();if(view&&view.name==='write'&&view.examId)examAccrue()},1000)}
startTick();
function leaveWrite(){if(view&&view.name==='write'){persistDraft();if(view.examId)examAccrue(true)}}
function persistDraft(){
  if(!view||view.name!=='write')return;var d=st.drafts[view.id];if(!d)return;
  var a=$('wAns'),o=$('wOut');var nA=a?a.value:d.answer,nO=o?o.value:d.outline,ch=nA!==d.answer||nO!==d.outline;d.answer=nA;d.outline=nO;if(ch){d.ts=Date.now();saveDraft(view.id)}lsave();
}

// ---------- EXAM ----------
function startExam(ids,p){
  ids=ids.filter(function(id){return item(id)});if(!ids.length)return;
  var tot=ids.reduce(function(s,id){return s+XM(item(id),{x:XT()})},0);
  ids.forEach(function(id){st.drafts[id]={itemId:id,answer:'',outline:'',start:Date.now(),paused:0,pausedAt:null,examSpent:0,x:XT()}});
  st.exam={id:uid('x'),profId:p.id,items:ids,start:Date.now(),totalMin:tot,cur:ids[0],curSince:Date.now(),done:false};lsave();
  go({name:'write',id:ids[0],examId:st.exam.id});
}
// exam per-question time: each draft's "start" is shifted so usedSec = time actually spent on it
function examAccrue(leaving){
  var ex=st.exam;if(!ex||ex.done)return;var d=st.drafts[ex.cur];if(!d)return;
  var now=Date.now();d.examSpent=(d.examSpent||0)+(now-ex.curSince)/1000;ex.curSince=now;
  d.start=now-d.examSpent*1000;d.paused=0;d.pausedAt=leaving?now:null;
  if(leaving)lsave();
}
function examSwitch(id){
  persistDraft();examAccrue();var ex=st.exam;ex.cur=id;ex.curSince=Date.now();
  var d=st.drafts[id];if(d){d.start=Date.now()-(d.examSpent||0)*1000;d.paused=0;d.pausedAt=null}
  lsave();go({name:'write',id:id,examId:ex.id},true);
}
async function endExam(){
  persistDraft();examAccrue();var ex=st.exam;ex.done=true;ex.end=Date.now();
  var ids=[];
  ex.items.forEach(function(id){var a=makeAttempt(id,ex.id);ids.push(a.id)});
  ex.attempts=ids;lsave();
  go({name:'examres',examId:ex.id},true);
  for(var i=0;i<ids.length;i++){var a=st.attempts.filter(function(x){return x.id===ids[i]})[0];if(a&&a.answer.trim()&&!a.grade){await runGrade(a)}}
}
function vExamRes(){
  var ex=st.exam;$('wsTitle').textContent='Exam results';
  if(!ex||ex.id!==view.examId)return '<div class="wcard">Exam not found.</div>';
  var atts=(ex.attempts||[]).map(function(id){return st.attempts.filter(function(a){return a.id===id})[0]}).filter(Boolean);
  var got=0,max=0,pending=0;atts.forEach(function(a){if(a.grade){got+=a.grade.total;max+=a.grade.max}else if(a.answer.trim())pending++;else{var it=item(a.itemId);max+=it?maxPts(it):0}});
  var h='<div class="wcard" style="text-align:center"><div class="wsub">Overall'+(pending?' (grading '+pending+' more…)':'')+'</div><div class="bignum">'+(max?Math.round(got/max*100):0)+'%</div><div class="wsub">'+fmtPts(got)+' of '+fmtPts(max)+' points · took '+mmss((ex.end-ex.start)/1000)+' of '+ex.totalMin+' min</div><div class="wsub" style="margin-top:6px">'+esc((prof(ex.profId).exam||{}).calibration||'')+'</div></div>';
  atts.forEach(function(a,i){var it=item(a.itemId);
    h+='<div class="wcard" data-w="openres" data-id="'+esc(a.id)+'" style="cursor:pointer"><div style="display:flex;justify-content:space-between;gap:8px"><b>Q'+(i+1)+' · '+esc(it?F(it,'title'):'')+'</b>'+
    (a.grade?'<span class="pill '+(a.grade.pct>=60?'ok':a.grade.pct>=40?'acc':'no')+'">'+fmtPts(a.grade.total)+'/'+fmtPts(a.grade.max)+'</span>':a.answer.trim()?(a.gradeErr?'<span class="pill no">not graded</span>':'<span class="pill">grading…</span>'):'<span class="pill no">blank · 0</span>')+'</div>'+
    '<div class="wsub">'+mmss(a.secondsUsed)+' used of '+(it?XM(it,a):'?')+' min · '+wc(a.answer)+' words</div></div>'});
  return h;
}

// ---------- SUBMIT / ATTEMPTS ----------
function makeAttempt(id,examId){
  var it=item(id),d=st.drafts[id]||{answer:'',outline:'',start:Date.now(),paused:0};
  var a={id:uid('w'),kind:'attempt',profId:it.prof,itemId:id,answer:d.answer||'',outline:d.outline||'',secondsUsed:Math.round(examId?(d.examSpent||0):usedSec(d)),x:d.x||1,submittedAt:Date.now(),ts:Date.now(),examId:examId||null,grade:null};
  dropDraft(id);st.attempts.unshift(a);saveAttempt(a);if(window.logStudy)logStudy({write:1,min:Math.round(Math.min(a.secondsUsed,14400)/60)});return a;
}
async function submit(){
  persistDraft();var d=st.drafts[view.id];
  if(!d||!d.answer.trim()){toast('Write an answer first.');return}
  var a=makeAttempt(view.id,null);
  go({name:'result',id:a.id},true);
  await runGrade(a);
}

// ---------- GRADING (asks Claude) ----------
var grading={};
function profStandards(p){return p.sections.map(function(s,i){return (i+1)+'. '+s.title.toUpperCase()+'\n'+secBody(p,s).replace(/\*\*/g,'')}).join('\n\n')}
function buildPrompt(a){
  var it=item(a.itemId),p=prof(a.profId),rub=rubricOf(it);
  return [
   'You are grading a law school exam answer exactly the way '+p.prof+' grades for '+p.cls+'. Be strict, specific and fair. You are the professor holding a red pen.',
   '',
   '=== THE PROFESSOR\'S STANDARDS (built from the professor\'s own materials: exam instructions, grade sheets, feedback, and example answers) ===',
   profStandards(p),
   '',
   '=== QUESTION ('+F(it,'minutes')+' minutes'+(F(it,'words')?', '+F(it,'words')+'-word limit':'')+') ===',
   F(it,'prompt'),
   '',
   '=== THE PROFESSOR\'S EXAMPLE ANSWER (what full credit looks like) ===',
   F(it,'model'),
   (F(it,'full')?'\n=== A COMPLETE FULL-CREDIT ANSWER (written by Claude in this professor\'s style because the professor posted only an outline — use it as the reference for full credit; the professor\'s outline above controls if they differ) ===\n'+F(it,'full'):''),
   '',
   '=== GRADING RUBRIC (points; total '+maxPts(it)+') ===',
   rub.map(function(r,i){return (i+1)+'. ['+r.pts+' pts] '+r.item}).join('\n'),
   (F(it,'gnotes')?'\n=== GRADING NOTES THAT COME WITH THIS RUBRIC ===\n'+F(it,'gnotes'):''),
   '',
   '=== STUDENT ANSWER ('+wc(a.answer)+' words; '+Math.round(a.secondsUsed/60)+' of '+XM(it,a)+' minutes used) ===',
   '<<<',a.answer,'>>>',
   '',
   'GRADING RULES:',
   '- Score every rubric item. Award points only for analysis actually written in the student answer. Partial credit in 0.5-point steps. Never exceed an item\'s points.',
   '- A naked conclusion (rule or conclusion with no facts tied to it) earns at most one third of that item. A disputed element argued from only one side earns at most about half. An issue that is spotted but whose rule is wrong or imprecise loses points.',
   '- Apply the professor\'s point killers and cite requirements listed in the standards above (for example, missing subsections, wrong-rule vocabulary, rule dumps, conclusory analysis). Deduct from the item they affect.',
   '- Do not reward length. If the answer exceeds the word limit, say so in "overall" and deduct 1-3 points from the most affected item.',
   '- Analysis outside the call earns nothing.',
   '- "marks": 8 to 18 red-pen comments placed in the student\'s text. Each "quote" MUST be copied character-for-character from the student answer: a contiguous span of 6 to 30 words, no ellipses, not overlapping another quote. "type" is "plus" (earned points), "minus" (wrong, missing, conclusory, misplaced) or "fix" (structure/wording change). "comment" is short, in the professor\'s voice, and concrete: e.g. "+2: safer alternative named", "Conclusory. WHY does this offend a reasonable sense of dignity?", "This is a counterargument, not a defense. Keep it inside breach."',
   '- "missed": issues/arguments from the rubric or the example answer that the student never raised (short phrases).',
   '- "top3": the three changes that would gain the most points next time, each one sentence, imperative.',
   '- "overall": 2-4 sentences in the professor\'s voice.',
   '',
   'Return ONLY valid JSON, no markdown fences:',
   '{"items":[{"n":1,"got":0,"comment":"why these points"}],"marks":[{"quote":"exact words","type":"minus","comment":"..."}],"missed":["..."],"top3":["...","...","..."],"overall":"..."}',
   'The "items" array must have exactly '+rub.length+' entries, n = rubric item number 1-'+rub.length+'.'
  ].join('\n');
}
function parseJSON(t){t=String(t||'').trim().replace(/^```(?:json)?\s*/i,'').replace(/```\s*$/,'');var i=t.indexOf('{'),j=t.lastIndexOf('}');if(i<0||j<0)throw new Error('No JSON in reply');return JSON.parse(t.slice(i,j+1))}
async function runGrade(a){
  if(!window.AI_ON){a.gradeErr=null;refreshIf(a);return}
  if(grading[a.id])return;grading[a.id]=true;a.gradeErr=null;refreshIf(a);
  try{
    var sample=await claude.use('sample');
    if(!sample)throw {code:'not_granted',message:'Grading by Claude is not available in this view.'};
    var prompt=buildPrompt(a),res;
    var r=await sample(prompt,{modelTier:'complex'});
    res=parseJSON(r&&r.text);
    var it=item(a.itemId),rub=rubricOf(it),items=rub.map(function(rr,i){
      var g=(res.items||[]).filter(function(x){return x&&(x.n===i+1||x.n===String(i+1))})[0]||(res.items||[])[i]||{};
      var got=Math.max(0,Math.min(rr.pts,Math.round((parseFloat(g.got)||0)*2)/2));
      return {item:rr.item,max:rr.pts,got:got,comment:String(g.comment||'')};
    });
    var total=items.reduce(function(s,x){return s+x.got},0),max=items.reduce(function(s,x){return s+x.max},0);
    a.grade={items:items,total:total,max:max,pct:max?total/max*100:0,
      marks:(Array.isArray(res.marks)?res.marks:[]).filter(function(m){return m&&m.quote}).map(function(m){return {quote:String(m.quote),type:['plus','minus','fix'].indexOf(m.type)>=0?m.type:'minus',comment:String(m.comment||'')}}),
      missed:(res.missed||[]).map(String),top3:(res.top3||[]).map(String),overall:String(res.overall||''),by:'Claude, grading as '+prof(a.profId).prof,at:Date.now()};
  }catch(e){
    a.gradeErr=(e&&e.code==='not_granted')?'Grading needs your OK to let this page ask Claude. Tap "Grade me" to try again, or score yourself below.'
      :(e&&e.code==='rate_limited')?'Too many grading requests right now — wait a minute and tap "Grade me".'
      :'Grading failed ('+esc((e&&(e.message||e.code))||'unknown')+'). Tap "Grade me" to retry, or score yourself below.';
  }
  a.ts=Date.now();grading[a.id]=false;saveAttempt(a);refreshIf(a);
}
function refreshIf(a){if(!isOpen()||!view)return;if((view.name==='result'&&view.id===a.id)||(view.name==='examres'))render()}

function fullBox(it,num){if(!F(it,'full'))return '';return '<details class="wd wcard fullans"><summary>'+(num?'<span class="order">'+num+'</span>':'')+esc(F(it,'fullLabel')||'Full answer written by Claude')+'</summary><div class="fullnote">'+esc(F(it,'fullNote')||'')+'</div><div class="pre" style="margin-top:6px">'+esc(F(it,'full'))+'</div></details>'}
// ---------- RESULT ----------
function vResult(){
  var a=st.attempts.filter(function(x){return x.id===view.id})[0];if(!a)return '<div class="wcard">Not found.</div>';
  var it=item(a.itemId),p=prof(a.profId);$('wsTitle').textContent='Result · '+F(it,'title');
  var g=a.grade,h='';
  // score header
  h+='<div class="wcard" style="display:flex;gap:16px;align-items:center;flex-wrap:wrap"><div class="bignum">'+(g?Math.round(g.pct)+'%':'—')+'</div><div style="flex:1;min-width:180px"><b>'+(g?fmtPts(g.total)+' / '+fmtPts(g.max)+' points':grading[a.id]?'Grading in progress…':'Not graded yet')+'</b><div class="wsub">'+esc(fmtDate(a.submittedAt))+' · '+wc(a.answer)+(F(it,'words')?' / '+F(it,'words'):'')+' words · '+mmss(a.secondsUsed)+' of '+XM(it,a)+':00 used</div><div class="wsub">'+esc((p.exam||{}).calibration||'')+'</div></div>'+
    '<div class="row" style="margin:0"><button class="sm" data-w="retry" data-id="'+esc(it.id)+'">Try again</button>'+(window.AI_ON&&!grading[a.id]?'<button class="sm" data-w="regrade" data-id="'+esc(a.id)+'">'+(g?'Regrade':'Grade me')+'</button>':'')+'</div></div>';
  if(grading[a.id])h+='<div class="wcard" style="border-color:#e0b64a;background:light-dark(#fffbf0,#3f361b)"><b>Grading against '+esc(p.prof)+'’s rubric…</b> <span class="wsub">usually 30–90 seconds. Read the outline and answer below meanwhile.</span></div>';
  if(a.gradeErr&&!grading[a.id])h+='<div class="wcard" style="border-color:var(--bad);background:light-dark(#fff6f5,#3e1e1b)">'+a.gradeErr+'</div>';
  // order the user asked for
  h+='<details class="wd wcard"><summary><span class="order">1</span>The question</summary><div class="pre" style="margin-top:6px">'+esc(F(it,'prompt'))+'</div></details>';
  if(a.outline&&a.outline.trim())h+='<details class="wd wcard"><summary><span class="order">2</span>Your scrap-paper outline</summary><div class="mono">'+esc(a.outline)+'</div></details>';
  if((F(it,'outline')||'').trim())h+='<details class="wd wcard" open><summary><span class="order">3</span>★ The outline the professor would make before writing — copy this method</summary><div class="mono">'+esc(F(it,'outline'))+'</div></details>';
  if((F(it,'model')||'').trim())h+='<details class="wd wcard"><summary><span class="order">4</span>'+esc(F(it,'modelLabel')||'Professor’s answer')+'</summary><div class="pre" style="margin-top:6px">'+esc(F(it,'model'))+'</div><div class="wsrc">Source: '+esc(it.src||'')+'</div></details>';
  h+=fullBox(it,'4b');
  h+='<details class="wd wcard"><summary><span class="order">5</span>Grading rubric ('+maxPts(it)+' pts)</summary><table class="stable"><tr><th>Item</th><th style="text-align:right">Pts</th></tr>'+rubricOf(it).map(function(r){return '<tr><td>'+esc(r.item)+'</td><td class="n">'+fmtPts(r.pts)+'</td></tr>'}).join('')+'</table><div class="wsub" style="margin-top:6px">'+esc(it.rubricNote||(/Law Scholar/.test(it.src||'')?'The Law Scholar’s diagnostic rubric from the practice exam.':/grade sheet/i.test(it.src||'')?'The professor’s own grade sheet, line by line.':'Built from the professor’s example answer and grading notes — not an official scoresheet.'))+' Edit it under “Study the answer.”</div>'+(F(it,'gnotes')?'<details style="margin-top:6px"><summary class="wsub">Grading notes (supported alternatives & common errors)</summary><div class="pre wsub">'+esc(F(it,'gnotes'))+'</div></details>':'')+'</details>';
  h+='<div class="wcard"><h4><span class="order">6</span>Your answer — red pen</h4>'+(g?'<div class="legend"><span class="rp-plus rp">earned points</span><span class="rp-minus rp">lost points</span><span class="rp-fix rp">fix the structure</span></div>'+markup(a.answer,g.marks):'<div class="redpen">'+esc(a.answer)+'</div>')+'</div>';
  if(g){
    h+='<div class="wcard"><h4><span class="order">7</span>Score sheet</h4><table class="stable"><tr><th>Rubric item</th><th style="text-align:right">Got</th></tr>'+g.items.map(function(x){return '<tr><td><div>'+esc(x.item)+'</div>'+(x.comment?'<div class="wsub" style="color:'+(x.got>=x.max?'var(--ok)':'light-dark(#8a2a1f,#eaaba3)')+'">'+esc(x.comment)+'</div>':'')+'</td><td class="n">'+fmtPts(x.got)+' / '+fmtPts(x.max)+'</td></tr>'}).join('')+'<tr><td><b>Total</b></td><td class="n">'+fmtPts(g.total)+' / '+fmtPts(g.max)+'</td></tr></table>'+
      (g.overall?'<p style="margin:12px 0 0"><b>Overall:</b> '+esc(g.overall)+'</p>':'')+
      (g.missed&&g.missed.length?'<p style="margin:10px 0 4px"><b>Missed entirely:</b></p><ul style="margin:0;padding-left:20px">'+g.missed.map(function(m){return '<li>'+esc(m)+'</li>'}).join('')+'</ul>':'')+
      (g.top3&&g.top3.length?'<div style="margin-top:12px;padding:10px 12px;background:light-dark(#fff9e8,#41371c);border-left:3px solid #e0b64a;border-radius:6px"><b>Top 3 fixes for next time</b><ol style="margin:6px 0 0;padding-left:20px">'+g.top3.map(function(m){return '<li>'+esc(m)+'</li>'}).join('')+'</ol></div>':'')+
      '<div class="wsrc">Graded by '+esc(g.by||'')+' · '+esc(fmtDate(g.at))+'. An AI estimate against the rubric — not the professor’s grade.</div></div>';
  }else if(!grading[a.id]){
    h+='<div class="wcard"><h4>Score yourself instead</h4><table class="stable">'+rubricOf(it).map(function(r,i){return '<tr><td>'+esc(r.item)+'</td><td class="n"><input type="number" min="0" max="'+r.pts+'" step="0.5" style="width:70px" data-self="'+i+'"> / '+fmtPts(r.pts)+'</td></tr>'}).join('')+'</table><div class="row"><button class="sm pri" data-w="selfscore" data-id="'+esc(a.id)+'">Save my score</button></div></div>';
  }
  h+='<div class="row"><button class="sm" data-w="delatt" data-id="'+esc(a.id)+'">Delete this attempt</button></div>';
  return h;
}
function markup(text,marks){
  var spans=[],loose=[],low=text.toLowerCase();
  (marks||[]).forEach(function(m){
    var q=m.quote.trim(),at=text.indexOf(q);
    if(at<0)at=low.indexOf(q.toLowerCase());
    if(at<0){var words=q.split(/\s+/);for(var n=Math.min(8,words.length);n>=4&&at<0;n--){var part=words.slice(0,n).join(' ');at=low.indexOf(part.toLowerCase());if(at>=0)q=text.substr(at,part.length)}}
    else q=text.substr(at,q.length);
    if(at<0){loose.push(m);return}
    spans.push({s:at,e:at+q.length,m:m});
  });
  spans.sort(function(a,b){return a.s-b.s});
  var out='',pos=0,n=0;
  spans.forEach(function(sp){
    if(sp.s<pos){loose.push(sp.m);return}
    n++;out+=esc(text.slice(pos,sp.s))+'<span class="rp rp-'+sp.m.type+'">'+esc(text.slice(sp.s,sp.e))+'</span><span class="rpc rpc-'+sp.m.type+'"><b>'+n+'</b>'+esc(sp.m.comment)+'</span>';pos=sp.e;
  });
  out+=esc(text.slice(pos));
  var h='<div class="redpen">'+out+'</div>';
  if(loose.length)h+='<div style="margin-top:10px"><b class="wsub">Margin notes</b>'+loose.map(function(m){return '<div class="rpc rpc-'+m.type+'" style="display:block;margin:4px 0">'+esc(m.comment)+(m.quote?' <span class="wsub" style="font-style:normal">(re: “'+esc(m.quote.slice(0,60))+'…”)</span>':'')+'</div>'}).join('')+'</div>';
  return h;
}

// ---------- STUDY / EDIT an item ----------
function vPeek(it){
  var e=view.editItem,h='';
  var fields=[['outline','★ The professor-style outline to write first','mono'],['model',F(it,'modelLabel')||'Professor’s answer','pre'],['rubric','Grading rubric (one line each: points | item)','mono']];
  h+='<details class="wd wcard" open><summary>The question</summary><div class="pre">'+esc(F(it,'prompt'))+'</div></details>';
  fields.forEach(function(f){
    if(f[0]==='rubric')h+=fullBox(it,'');
    var val=f[0]==='rubric'?rubricText(rubricOf(it)):F(it,f[0]);
    h+='<div class="wcard"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><h4>'+esc(f[1])+'</h4>'+(e===f[0]?'':'<button class="sm" data-w="editfield" data-f="'+f[0]+'">Edit</button>')+'</div>'+
      (e===f[0]?'<textarea class="wta" id="fieldTa" style="min-height:240px">'+esc(val)+'</textarea><div class="row"><button class="sm pri" data-w="savefield" data-f="'+f[0]+'">Save</button><button class="sm" data-w="cancelfield">Cancel</button></div>'
        :'<div class="'+f[2]+'">'+esc(val||'(empty — tap Edit to add)')+'</div>')+'</div>';
  });
  return h;
}

// ---------- ADD a practice question ----------
function vAddItem(){
  var p=prof(view.profId);$('wsTitle').textContent='Add practice question · '+CN(p.cls);
  return '<div class="wcard wform"><label>Title</label><input id="aT" placeholder="e.g. Canvas quiz 3 — landowner">'+
    '<label>Question type</label><select id="aQ">'+p.qtypes.filter(function(q){return q.id!=='mc'}).map(function(q){return '<option value="'+esc(q.id)+'">'+esc(q.name)+'</option>'}).join('')+'</select>'+
    '<div style="display:flex;gap:10px"><div style="flex:1"><label>Minutes</label><input id="aM" type="number" value="45"></div><div style="flex:1"><label>Word limit (0 = none)</label><input id="aW" type="number" value="0"></div></div>'+
    '<label>Question (facts + call)</label><textarea id="aP" style="min-height:180px"></textarea>'+
    '<label>Professor’s answer (paste if you have it)</label><textarea id="aA" style="min-height:140px"></textarea>'+
    '<label>Professor-style outline (optional)</label><textarea id="aO"></textarea>'+
    '<label>Rubric — one line each: points | item (leave blank and I’ll use a generic one)</label><textarea id="aR" placeholder="5 | Roadmap lists all elements&#10;10 | Breach: both sides argued"></textarea>'+
    '<div class="row"><button class="pri" data-w="saveitem">Save question</button></div></div>';
}

// ---------- events ----------
function after(){
  if(view.name==='write'){
    tickWrite();updWc();
    var a=$('wAns'),o=$('wOut'),t=null;
    function sv(){clearTimeout(t);t=setTimeout(persistDraft,500)}
    if(a)a.oninput=function(){updWc();sv()};if(o)o.oninput=sv;
  }
  var pick=$('exPick');
  if(pick)pick.onchange=function(){var ids=[].slice.call(pick.querySelectorAll('input:checked')).map(function(i){return i.value});var m=ids.reduce(function(s,id){return s+F(item(id),'minutes')},0);$('exTot').textContent=ids.length?ids.length+' questions · '+m+' minutes'+(XT()>1?' ('+Math.round(m*XT())+' with your extra time)':''):'Pick questions above.'};
}
$('wsBody').addEventListener('click',function(e){
  var b=e.target.closest('[data-w]');if(!b)return;
  var w=b.getAttribute('data-w'),id=b.getAttribute('data-id');
  var p=view&&view.id&&prof(view.id);
  if(profClick(w,b))return;
  if(w==='prof'){go({name:'prof',id:id,tab:'rules'});return}
  if(w==='rbmode'){st.rbMode=b.getAttribute('data-t');save();render();return}
  if(w==='rbhide'){view.rbHide=!view.rbHide;render();return}
  if(w==='rbpeek'){if(view.rbHide){b.classList.toggle('hid')}return}
  if(w==='rbjump'){var el=document.getElementById('rbs'+b.getAttribute('data-i'));if(el)el.scrollIntoView({behavior:'smooth'});return}
  if(w==='rbrecite'){view.recite=id;view.editRule=null;if(view.rbRes)delete view.rbRes[id];render();var t=$('rbRec');if(t){t.focus();t.scrollIntoView({block:'center'})}return}
  if(w==='rbquiz'){var P=prof(view.id),all=rbAll(P),bb=(st.rb||{})[P.id]||{},pool=all.filter(function(r){return (bb[r.id]||0)<90});if(!pool.length)pool=all;var pick=pool[Math.floor(Math.random()*pool.length)];view.rbHide=true;view.recite=pick.id;view.rbRes={};render();var t2=$('rbRec');if(t2){t2.scrollIntoView({block:'center'});t2.focus()}return}
  if(w==='rbcheck'){var P2=prof(view.id),rr=rbAll(P2).filter(function(x){return x.id===id})[0],res=recite(rbText(P2,rr),$('rbRec').value);view.rbRes=view.rbRes||{};view.rbRes[id]=res;st.rb=st.rb||{};st.rb[P2.id]=st.rb[P2.id]||{};if(res.pct>(st.rb[P2.id][id]||0))st.rb[P2.id][id]=res.pct;save();view.recite=null;render();var c=document.getElementById('rb-'+id);if(c)c.scrollIntoView({block:'start'});return}
  if(w==='rbdone'){if(view.rbRes)delete view.rbRes[id];view.rbRes={};render();return}
  if(w==='rbcancel'){view.recite=null;view.editRule=null;render();return}
  if(w==='rbedit'){view.editRule=id;view.recite=null;render();return}
  if(w==='rbsave'){var e2=E(view.id);e2.rule=e2.rule||{};e2.rule[id]=$('rbTa').value;view.editRule=null;save();render();return}
  if(w==='rbreset'){var e3=E(view.id);if(e3.rule)delete e3.rule[id];view.editRule=null;save();render();return}
  if(w==='rbcopy'){var txt=rbCopyText(prof(view.id));try{navigator.clipboard.writeText(txt);b.textContent='Copied ✓'}catch(x){};return}

  if(w==='tab'){view.tab=b.getAttribute('data-t');view.editSec=null;view.peek=null;render();return}
  if(w==='editsec'){view.editSec=b.getAttribute('data-k');render();return}
  if(w==='cancelsec'){view.editSec=null;render();return}
  if(w==='savesec'){E(view.id).sec[b.getAttribute('data-k')]=$('secTa').value;view.editSec=null;save();render();return}
  if(w==='resetsec'){delete E(view.id).sec[b.getAttribute('data-k')];view.editSec=null;save();render();return}
  if(w==='copy'){var el=$(b.getAttribute('data-src'));try{navigator.clipboard.writeText(el.textContent);b.textContent='Copied ✓'}catch(x){};return}
  if(w==='start'){if(view.name==='prof')view.group=item(id).group;go({name:'write',id:id});return}
  if(w==='peek'){view.group=item(id).group;go({name:'prof',id:item(id).prof,tab:'practice',peek:id,group:item(id).group});return}
  if(w==='editfield'){view.editItem=b.getAttribute('data-f');render();return}
  if(w==='cancelfield'){view.editItem=null;render();return}
  if(w==='savefield'){var f=b.getAttribute('data-f'),it=item(view.peek),v=$('fieldTa').value;var ed=E(it.prof).item;ed[it.id]=ed[it.id]||{};ed[it.id][f]=f==='rubric'?parseRubric(v):v;view.editItem=null;save();render();return}
  if(w==='additem'){go({name:'additem',profId:view.id});return}
  if(w==='saveitem'){
    var P=prof(view.profId),r=parseRubric($('aR').value),mins=parseInt($('aM').value)||45;
    if(!$('aP').value.trim()){toast('Paste the question first.');return}
    if(!r.length)r=[{pts:Math.round(mins*0.1),item:'Roadmap: claim + all elements listed'},{pts:Math.round(mins*0.5),item:'Element-by-element analysis: sub-rule + facts tied to each element'},{pts:Math.round(mins*0.25),item:'Disputed issues argued from both sides with a reasoned resolution'},{pts:mins-Math.round(mins*0.1)-Math.round(mins*0.5)-Math.round(mins*0.25),item:'Defenses (if raised) + conclusions answering the call'}];
    var ni={id:uid('u'),user:true,prof:P.id,qtype:$('aQ').value,title:$('aT').value.trim()||'My practice question',minutes:mins,words:parseInt($('aW').value)||0,prompt:$('aP').value,model:$('aA').value,outline:$('aO').value,rubric:r,modelLabel:'Professor’s answer',src:'Added by you'};
    st.items.push(ni);save();stack.pop();view={name:'prof',id:P.id,tab:'practice'};render();return}
  if(w==='startexam'){startExam(b.getAttribute('data-ids').split(','),prof(view.id));return}
  if(w==='startcustom'){var ids=[].slice.call(document.querySelectorAll('#exPick input:checked')).map(function(i){return i.value});if(!ids.length){toast('Pick at least one question.');return}startExam(ids,prof(view.id));return}
  if(w==='resumeexam'){var ex=st.exam;ex.curSince=Date.now();var dd=st.drafts[ex.cur];if(dd){dd.start=Date.now()-(dd.examSpent||0)*1000;dd.pausedAt=null}go({name:'write',id:ex.cur,examId:ex.id});return}
  if(w==='examq'){examSwitch(id);return}
  if(w==='endexam'){if(confirmBtn(b,'Tap again to end'))endExam();return}
  if(w==='pause'){var d=st.drafts[view.id];if(d.pausedAt){d.paused+=Date.now()-d.pausedAt;d.pausedAt=null}else d.pausedAt=Date.now();lsave();b.textContent=d.pausedAt?'Resume':'Pause';tickWrite();return}
  if(w==='submit'){submit();return}
  if(w==='savedraft'){persistDraft();back();return}
  if(w==='discard'){if(confirmBtn(b,'Tap again to discard')){dropDraft(view.id);lsave();back()}return}
  if(w==='openres'){go({name:'result',id:id});return}
  if(w==='retry'){dropDraft(id);lsave();go({name:'write',id:id});return}
  if(w==='regrade'){var at=st.attempts.filter(function(x){return x.id===id})[0];if(at)runGrade(at);return}
  if(w==='delatt'){if(confirmBtn(b,'Tap again to delete')){delAttempt(id);back()}return}
  if(w==='selfscore'){
    var at2=st.attempts.filter(function(x){return x.id===id})[0],it2=item(at2.itemId),rub=rubricOf(it2);
    var items=rub.map(function(r,i){var inp=document.querySelector('[data-self="'+i+'"]');var v=Math.max(0,Math.min(r.pts,parseFloat(inp&&inp.value)||0));return {item:r.item,max:r.pts,got:v,comment:''}});
    var tot=items.reduce(function(s,x){return s+x.got},0),mx=items.reduce(function(s,x){return s+x.max},0);
    at2.grade={items:items,total:tot,max:mx,pct:mx?tot/mx*100:0,marks:[],missed:[],top3:[],overall:'',by:'you (self-scored)',at:Date.now()};at2.gradeErr=null;at2.ts=Date.now();saveAttempt(at2);render();return}
});
function confirmBtn(b,txt){if(b.getAttribute('data-sure'))return true;b.setAttribute('data-sure','1');b.textContent=txt;setTimeout(function(){b.removeAttribute('data-sure')},4000);return false}

// "Study the answer" view lives inside the Practice tab
var _tPractice=tPractice;
tPractice=function(p){
  if(view.peek){var it=item(view.peek);if(it)return '<div class="row" style="margin:0 0 10px"><button class="sm" data-w="tab" data-t="practice">← All practice questions</button><button class="sm pri" data-w="start" data-id="'+esc(it.id)+'">Start timed</button></div><h3 style="margin:4px 0 10px">'+esc(F(it,'title'))+'</h3>'+vPeek(it)}
  return _tPractice(p);
};

window.addEventListener('beforeunload',function(){persistDraft();if(view&&view.name==='write'&&view.examId)examAccrue(true)});
})();
;
(function(){
  var RB=null,built=null,marks=[],mi=-1;
  function e(s){return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
  function lvl(line,prev){
    var m=line.match(/^\(([a-zA-Z]+|\d+)\)/);if(!m)return prev;var k=m[1];
    if(/^\d+$/.test(k))return 1;
    if(/^[A-Z]+$/.test(k))return 2;
    if(/^(i|ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii)$/.test(k)&&(prev>=2||k.length>1))return 3;
    if(/^[a-z]$/.test(k))return 0;
    return prev;
  }
  function data(){if(!RB)RB=PACK.rb||[];return RB}
  function build(q){
    var all=document.getElementById('rbAll').checked,h='',g='',re=null;
    if(q){try{re=new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'gi')}catch(x){re=null}}
    h+='<div class="rbpage"><div class="rbnote">'+(all?'Whole FRCP (Dec. 1, 2025 amendments noted), plus the statutes on the exam list.':'The rules on the exam list. Tick “Whole book” to see every FRCP rule.')+' Gold tag = on the exam list.</div>';
    data().forEach(function(r,i){
      if(!all&&!r.x)return;
      if(r.g!==g){g=r.g;h+='<div class="rbg">'+e(g==='FRCP'?'Federal Rules of Civil Procedure':g)+'</div>'}
      h+='<h2 id="rb'+i+'">'+e(r.n)+'. '+e(r.t)+(r.x?'<span class="rbx">on the final</span>':'')+'</h2>';
      var p=0;r.b.split('\n').forEach(function(line){p=lvl(line,p);var t=e(line);if(re)t=t.replace(re,function(m){return '<mark>'+m+'</mark>'});h+='<p class="l'+p+'">'+t+'</p>'});
    });
    document.getElementById('rbbody').innerHTML=h+'</div>';
    var sel='';data().forEach(function(r,i){if(all||r.x)sel+='<option value="'+i+'">'+e(r.n)+' — '+e(r.t.slice(0,48))+'</option>'});
    var j=document.getElementById('rbJump'),cv=j.value;j.innerHTML='<option value="">Jump to a rule…</option>'+sel;
    marks=[].slice.call(document.querySelectorAll('#rbbody mark'));mi=-1;
    document.getElementById('rbCount').textContent=q?(marks.length+' found'):'';
    built=q+'|'+all;
  }
  function go(d){if(!marks.length)return;if(mi>=0)marks[mi].classList.remove('cur');mi=(mi+d+marks.length)%marks.length;marks[mi].classList.add('cur');marks[mi].scrollIntoView({block:'center'});document.getElementById('rbCount').textContent=(mi+1)+' of '+marks.length}
  window.openRB0=function(){var q=document.getElementById('rbQ').value.trim();if(built!==q+'|'+document.getElementById('rbAll').checked)build(q);document.getElementById('rbook').classList.add('on')};
  document.getElementById('rbClose').onclick=function(){document.getElementById('rbook').classList.remove('on')};
  var t=null;document.getElementById('rbQ').oninput=function(){clearTimeout(t);var v=this.value.trim();t=setTimeout(function(){if(v.length===1)return;build(v);if(marks.length)go(1)},350)};
  document.getElementById('rbQ').onkeydown=function(ev){if(ev.key==='Enter'){ev.preventDefault();go(ev.shiftKey?-1:1)}};
  document.getElementById('rbNext').onclick=function(){go(1)};document.getElementById('rbPrev').onclick=function(){go(-1)};
  document.getElementById('rbAll').onchange=function(){build(document.getElementById('rbQ').value.trim())};
  document.getElementById('rbJump').onchange=function(){var el=document.getElementById('rb'+this.value);if(el)el.scrollIntoView({block:'start'});this.value=''};
  document.addEventListener('keydown',function(ev){if(ev.key==='Escape'&&document.getElementById('rbook').classList.contains('on'))document.getElementById('rbClose').onclick()});
})();
;
(function(){
'use strict';
const $=i=>document.getElementById(i);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0'),DAY=864e5;
const iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const dt=s=>{const p=String(s).split('-');return new Date(+p[0],p[1]-1,+p[2],12)};
const NOW=()=>window.siteNow?window.siteNow():new Date();
const today=()=>iso(NOW());
const plus=(s,n)=>{const d=dt(s);d.setDate(d.getDate()+n);return iso(d)};
const gap=(a,b)=>Math.round((dt(b)-dt(a))/DAY);
const nice=(s,o)=>dt(s).toLocaleDateString([],o||{weekday:'short',month:'short',day:'numeric'});
const clock=t=>{if(!t)return'';const[h,m]=t.split(':').map(Number);return(h%12||12)+(m?':'+pad(m):'')+(h<12?' am':' pm')};
const mins=t=>{const[h,m]=t.split(':').map(Number);return h*60+m};
const dur=m=>m>=60?Math.floor(m/60)+' h'+(m%60?' '+m%60+' min':''):m+' min';
const nid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const slug=s=>String(s).toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'')||'x';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const pl=(n,w)=>n+' '+w+(n===1?'':'s');
const mixUp=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const plain=t=>esc(t).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/“([^”]{12,}?)”/g,'“<mark>$1</mark>”');
const DOW=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const PAL=['#2f6fd0','#b8322e','#0a8066','#8a4fd0','#8f5230','#c23a7e','#007e9c','#5f7a12'];
const DECK=window.PACK?PACK.deck||[]:JSON.parse($('deckData').textContent);

/* ---------- saved data: every kind of record keeps a copy on the device and one in the account ---------- */
const LSK='lb_app_v2';
let D={app:{},ev:{},pl:{},fc:{},srs:{},log:{},gr:{},blt:{},ex:{},sit:{},td:{},nt:{},cb:{},ln:{},fl:{},pc:{},tb:{},wd:{},ol:{},rb:{},hl:{},lk:{},sy:{},im:{},ct:{},ci:{}},SY={};
try{const o=JSON.parse(localStorage.getItem(LSK)||'null');if(o){Object.assign(D,o.D||{});SY=o.SY||{}}}catch(e){}
let lsT=0;
function lsNow(){clearTimeout(lsT);try{localStorage.setItem(LSK,JSON.stringify({D,SY}))}catch(e){}}
function ls(){clearTimeout(lsT);lsT=setTimeout(lsNow,250)}
addEventListener('pagehide',lsNow);
const col={};
const wT={};
function put(k,id,o,lazy){o.id=id;o.ts=Date.now();D[k][id]=o;ls();if(window.HIST)HIST.saw(k,id,o);
  if(lazy){clearTimeout(wT[k+id]);wT[k+id]=setTimeout(()=>col[k].doc(id).set(D[k][id]),1500)}else{clearTimeout(wT[k+id]);col[k].doc(id).set(o)}}
function drop(k,id){if(window.HIST)HIST.gone(k,id,D[k][id]);delete D[k][id];clearTimeout(wT[k+id]);ls();col[k].doc(id).delete()}
function mergeIn(k,loc,rem){
  if(k==='srs'){const c=Object.assign({},rem.c);for(const i in loc.c)if(!c[i]||(loc.c[i].t||0)>(c[i].t||0))c[i]=loc.c[i];return{id:rem.id,ts:Math.max(loc.ts||0,rem.ts||0),c}}
  if(k==='log'){const d=JSON.parse(JSON.stringify(rem.d||{}));for(const x in loc.d){d[x]=d[x]||{};for(const f in loc.d[x])d[x][f]=Math.max(d[x][f]||0,loc.d[x][f])}return{id:rem.id,ts:Math.max(loc.ts||0,rem.ts||0),d}}
  return(loc.ts||0)>(rem.ts||0)?loc:rem;
}
Object.keys(D).forEach(k=>{col[k]=Sync.sub(k);col[k].onSnapshot(docs=>{
  const next={};SY[k]=Sync.blank()&&!docs.length?{}:SY[k]||{};
  docs.forEach(r=>{if(!r||!r.id)return;const l=D[k][r.id];next[r.id]=l?mergeIn(k,l,r):r;SY[k][r.id]=1;
    if(l&&JSON.stringify(next[r.id])!==JSON.stringify(r)&&(l.ts||0)>(r.ts||0))col[k].doc(r.id).set(next[r.id])});
  for(const id in D[k])if(!next[id]&&!SY[k][id]){next[id]=D[k][id];col[k].doc(id).set(D[k][id])}
  D[k]=next;if(window.HIST)HIST.loaded(k);ls();if(k==='blt')sendTyping();later()})});
let laterT=0;function later(){clearTimeout(laterT);laterT=setTimeout(()=>{if($('dlg').open||ST)return;if(G||$('v-'+view).querySelector('[data-sure],[data-arm]')){later();return}/* a button waiting for its second tap keeps waiting; redrawing under a finger would end the swipe */const a=document.activeElement;if(a&&(a.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))&&$('v-'+view).contains(a)){laterT=setTimeout(later,1500);return}/* this redraw is ours, not theirs, so whatever they opened stays open */const f=()=>[...$('v-'+view).querySelectorAll('details')],o=f().map(x=>x.open);draw();const n=f();if(n.length===o.length)n.forEach((x,i)=>{if(x.open!==o[i])x.open=o[i]})},120)}

/* ---------- preferences and classes ---------- */
const P0={swipe:1,newDay:10,maxDay:240,planMin:90,goal:45,days:[1,2,3,4,5,6],classes:[],sems:[]};
const prefs=()=>Object.assign({},P0,D.app.prefs||{});
function setPrefs(o){put('app','prefs',Object.assign({},D.app.prefs||{},o))}
function classes(){
  const p=prefs(),by={};p.classes.forEach(c=>by[c.n]=c);
  const seen=new Set(p.classes.map(c=>c.n)),out=p.classes.slice();
  LB.classNames().concat(DECK.map(c=>c.cls),Object.values(D.fc).map(c=>c.cls)).forEach(n=>{if(n&&!seen.has(n)){seen.add(n);out.push({n})}});
  return out.filter(c=>!c.gone).map((c,i)=>Object.assign({on:true,color:PAL[(i*3)%PAL.length]},c));
}
const color=n=>{const c=classes().find(x=>x.n===n);return c&&/^#[0-9a-f]{6}$/i.test(c.color)?c.color:'#6a5f7d'};
function saveClass(n,o){const cs=classes().map(c=>Object.assign({},c));let c=cs.find(x=>x.n===n);if(!c){c={n,color:PAL[cs.length%PAL.length],on:true};cs.push(c)}Object.assign(c,o);setPrefs({classes:cs.concat(prefs().classes.filter(x=>x.gone&&x.n!==n))})}
/* names: short forms are spelled out wherever a class is shown. The key a class is saved under never changes, so nothing it holds comes loose */
const SPELL=[[/\bciv\.? ?pro(cedure)?\b/gi,'Civil Procedure'],[/\bcon\.? ?crim\.? ?pro\b/gi,'Constitutional Criminal Procedure'],[/\bcrim\.? ?pro\b/gi,'Criminal Procedure'],[/\bcon\.? ?law\b/gi,'Constitutional Law'],[/\bcrim\.? ?law\b|^crim$/gi,'Criminal Law'],[/\badmin\.? ?law\b|^admin$/gi,'Administrative Law'],[/\bprof\.? ?resp\b\.?/gi,'Professional Responsibility'],[/\bbiz ?orgs?\b|\bbus\.? ?orgs?\b/gi,'Business Organizations'],[/\bfed\.? ?tax\b/gi,'Federal Income Tax'],[/\bfed\.? ?courts\b/gi,'Federal Courts'],[/\bIP\b/g,'Intellectual Property'],[/\bT ?& ?E\b/g,'Trusts and Estates'],[/^LRW$/,'Legal Research and Writing'],[/^PR$/,'Professional Responsibility'],[/^K$/,'Contracts'],[/\s*&\s*/g,' and ']];
const spell=n=>SPELL.reduce((x,[a,b])=>x.replace(a,b),String(n||'').trim());
const FULL=['Contracts','Torts','Property','Criminal Law','Civil Procedure I','Civil Procedure II','Constitutional Law I','Constitutional Law II','Introduction to Lawyering Skills','Introduction to Advocacy','Legal Research and Writing','Legal Research Workshop','Evidence','Professional Responsibility','Criminal Procedure','Constitutional Criminal Procedure I','Constitutional Criminal Procedure II','Administrative Law','Business Organizations','Family Law','Trusts and Estates','Federal Income Tax','Federal Courts','Intellectual Property','International Law','Comparative Law','Environmental Law','Employment Law','Labor Law','Health Law','Immigration Law','Bankruptcy','Secured Transactions','Sales','Remedies','Jurisprudence','Law and Economics','American Legal History','Antitrust','Securities Regulation','Trial Advocacy','Appellate Advocacy','Negotiation','Mediation','Clinic','Externship','Law Review'];
const ROMAN=/ (I{1,3}|IV|V)$/;
/* a class typed without its number gets the number the school uses: the one on their own list, or part I when the school splits the course */
const official=t=>{if(ROMAN.test(t)||FULL.includes(t))return t;const own=prefs().classes.filter(c=>!c.gone&&c.t&&c.t.replace(ROMAN,'')===t);return own.length?own[0].t:FULL.includes(t+' I')?t+' I':t};
const ttl=c=>c?c.t?official(spell(c.t)):official(spell(c.n)):'';
/* taken twice: both show their semester, like Torts (2LFall26) */
const semTag=c=>{const x=term(c&&c.sem);return x?semL(c).replace(' ','')+String(x.y).slice(2):''};
const nm=n=>{if(!n)return'';const l=classes(),c=l.find(x=>x.n===n);if(!c)return official(spell(n));const t=ttl(c);if(!l.some(x=>x.n!==n&&ttl(x)===t))return t;const g=semTag(c)||c.sem||(past(c)?'earlier':'');return g?t+' ('+g+')':t};
const byName=l=>l.map(c=>[nm(c.n),c]).sort((a,b)=>a[0].localeCompare(b[0],'en',{numeric:true})||((term(a[1].sem)||{k:0}).k-(term(b[1].sem)||{k:0}).k)).map(x=>x[1]);
/* semesters: a school year runs from fall to summer, so 1L is fall, spring, summer, then 2L starts */
const TERMS=['Winter','Spring','Summer','Fall'];
const term=s=>{const m=String(s||'').match(/(winter|spring|summer|fall|autumn)\D*(\d{4})/i);if(!m)return null;const t=/autumn/i.test(m[1])?3:TERMS.findIndex(x=>x.toLowerCase()===m[1].toLowerCase()),y=+m[2];return{t,y,k:y*4+t,ay:t===3?y:y-1,name:TERMS[t]+' '+y}};
function nowTerm(){const t=today(),s=sems().find(x=>x.end>=t),a=s&&term(s.name);if(a)return a;const d=NOW(),m=d.getMonth();return term((m<5?'Spring ':m<7?'Summer ':'Fall ')+d.getFullYear())}
const year1=()=>+prefs().y1||Math.min(...prefs().classes.filter(c=>!c.gone).map(c=>term(c.sem)).filter(Boolean).map(x=>x.ay).concat(nowTerm().ay));
const semL=c=>{const x=term(c&&c.sem);return x?Math.max(1,x.ay-year1()+1)+'L '+TERMS[x.t]:''};
const past=c=>{const x=term(c&&c.sem);return!!x&&x.k<nowTerm().k};
const bySem=l=>l.slice().sort((a,b)=>((term(a.sem)||{k:1e9}).k-(term(b.sem)||{k:1e9}).k));
/* every class menu on the site: full names, A to Z */
function clsOpts(sel,none){const l=byName(classes());return(none?`<option value="">${esc(none)}</option>`:'')+(sel&&!l.some(c=>c.n===sel)?`<option value="${esc(sel)}" selected>${esc(nm(sel))}</option>`:'')+l.map(c=>`<option value="${esc(c.n)}" ${c.n===sel?'selected':''}>${esc(nm(c.n))}</option>`).join('')}
/* the same menu as a filter for a page. What was picked lasts until the site is closed */
const CF={};const cfOpt=(k,all)=>{if(CF[k]&&!classes().some(c=>c.n===CF[k]))CF[k]='';return `<label class="cpk"><span>Class</span><select data-cf="${k}" aria-label="Show one class">${clsOpts(CF[k]||'',all||'All classes')}</select></label>`};
document.addEventListener('change',e=>{const k=e.target.dataset&&e.target.dataset.cf;if(k){CF[k]=e.target.value;draw();const n=document.querySelector('[data-cf="'+k+'"]');if(n)n.focus({preventScroll:true})}});
const clsPick=(id,cur,all)=>`<label class="cpk"><span>Class</span><select id="${id}">${clsOpts(cur,all||'All classes')}</select></label>`;

/* ---------- activity log ---------- */
function bump(o){const t=today(),was=active(t),m=t.slice(0,7),l=D.log[m]||{d:{}};l.d[t]=l.d[t]||{};for(const k in o)l.d[t][k]=Math.round(((l.d[t][k]||0)+o[k])*100)/100;put('log',m,l,true);if(!was&&active(t)){newDay=true;if(!busyNow())setTimeout(cheerDay,400)}}
const dayLog=d=>((D.log[d.slice(0,7)]||{}).d||{})[d]||{};
const active=d=>{const l=dayLog(d);return(l.cards||0)+(l.q||0)*2+(l.min||0)+(l.task||0)*10+(l.write||0)*20};
/* a streak survives one missed day in any seven. off is the latest day it forgave */
function streakInfo(){let n=0,d=today(),off='',last='',held='';if(!active(d))d=plus(d,-1);
  for(;;){if(active(d)){n++;if(held){off=off||held;last=held;held=''}}else{if(held||(last&&gap(d,last)<7))break;held=d}d=plus(d,-1)}
  return{n,off,free:!off||gap(off,today())>=7}}
const streak=()=>streakInfo().n;
const freeNote=()=>{const s=streakInfo();return!s.n?'':s.free?'1 free day ready':'Free day used. Next one '+nice(plus(s.off,7),{weekday:'short'})};
/* celebrations: gold bits for a finished set and the first study of the day. Nothing moves when the device asks for less motion */
let newDay=false;
const busyNow=()=>!!ST||!!$('xroom')||!!document.querySelector('#ws.on,#mgame.on');
function burst(){
  if(matchMedia('(prefers-reduced-motion:reduce)').matches||$('burst'))return;
  const c=document.createElement('canvas');c.id='burst';c.setAttribute('aria-hidden','true');document.body.append(c);const r=Math.min(2,devicePixelRatio||1),W=innerWidth,H=innerHeight;c.width=W*r;c.height=H*r;const x=c.getContext('2d');x.scale(r,r);
  const C=['#f0b93a','#ffe08a','#f7a52b','#ffffff','#c98a14'],P=Array.from({length:90},(_,i)=>{const a=-Math.PI/2+(Math.random()-.5)*2.3,v=(.45+Math.random()*.75)*Math.min(H,900)*1.35;return{x:W/2,y:H*.55,vx:Math.cos(a)*v,vy:Math.sin(a)*v,s:5+Math.random()*7,c:C[i%5],r:Math.random()*6,w:(Math.random()-.5)*14}});
  let t0=0,p=0;const f=t=>{t0=t0||t;const dt=Math.min(.04,(t-(p||t))/1000),k=(t-t0)/1700;p=t;x.clearRect(0,0,W,H);if(k>=1){c.remove();return}x.globalAlpha=k>.6?(1-k)/.4:1;P.forEach(o=>{o.vy+=1500*dt;o.vx*=1-1.1*dt;o.x+=o.vx*dt;o.y+=o.vy*dt;o.r+=o.w*dt;x.save();x.translate(o.x,o.y);x.rotate(o.r);x.scale(1,Math.cos(o.r*1.7));x.fillStyle=o.c;x.fillRect(-o.s/2,-o.s/3,o.s,o.s*.66);x.restore()});requestAnimationFrame(f)};requestAnimationFrame(f);setTimeout(()=>c.remove(),4000);
}
const dayLine=()=>{const n=streak();return n>1?'Day '+n+' of your streak':'Day 1. Your streak starts now'};
function cheerDay(){if(!newDay||busyNow())return;newDay=false;burst();toast(dayLine());if(view==='today')later()}
window.cheer=m=>{burst();const s=newDay?dayLine():'';newDay=false;if(m||s)toast([m,s].filter(Boolean).join('. '))};
window.logStudy=bump;

/* ---------- small ui ---------- */
let toastT=0;
function toast(m,act,fn){const t=$('toast2');t.innerHTML='<span></span>'+(act?`<button>${esc(act)}</button>`:'');t.firstChild.textContent=m;if(act)t.querySelector('button').onclick=()=>{t.hidden=true;fn()};t.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>t.hidden=true,act?7000:3200)}
window.toast=toast;
let dlgInfo=null;
function dialog(html,info){const d=$('dlg');d.innerHTML='<form method="dialog">'+html+'</form>';dlgInfo=info||null;delete d.dataset.dirty;if(!d.open)d.showModal();d.scrollTop=0;const f=d.querySelector('form');f.onsubmit=e=>{e.preventDefault();const b=d.querySelector('[data-ok]');if(b)b.click()};return f}
const shut=()=>{dlgInfo=null;if($('dlg').open)$('dlg').close()};
$('dlg').addEventListener('close',()=>{dlgInfo=null;later()});
const val=i=>$(i).value.trim();
function sure(b,t){if(b.dataset.sure)return true;const o=b.textContent;b.dataset.sure=1;b.textContent=t;setTimeout(()=>{delete b.dataset.sure;b.textContent=o},4000);return false}
const IC={today:'<path d="M4 11 12 4l8 7v9h-5v-6H9v6H4z"/>',practice:'<path d="M5 4h14v16H5zM8.5 9h7M8.5 13h7M8.5 17h4"/>',cards:'<path d="M7 8h13v11H7zM4 15V5h13"/>',calendar:'<path d="M4 6h16v14H4zM4 10.5h16M8.5 3.5v4M15.5 3.5v4"/>',games:'<path d="M3 7h18v11H3zM7 11h.1M11 11h.1M15 11h.1M8 14.5h8"/>',write:'<path d="M4 20l1-5L16 4l4 4L9 19z"/>',progress:'<path d="M5 20v-7M12 20V5M19 20v-11"/>',settings:'<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>',rules:'<path d="M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2zM5 18a2 2 0 0 1 2-2h12"/>',more:'<path d="M4 7h16M4 12h16M4 17h16"/>',find:'<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.500 4.500"/>'};
const ic=k=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+IC[k]+'</svg>';

/* ---------- moving between screens ---------- */
const RULES=true;
let NAV=[['today','Today'],['calendar','Calendar'],['cards','Flash cards'],['practice','Practice'],['write','Writing hub'],['games','Games'],['progress','Progress'],['rules',window.WEB?'Rule books':'Federal Rules'],['settings','Settings']].filter(x=>x[0]!=='rules'||RULES);
let view='today';
/* the left menu: full, small (icons only) or hidden. Each device remembers its own */
const SB=()=>document.documentElement.dataset.side||'';
function setSb(v,quiet){document.documentElement.dataset.side=v;if(!quiet)try{localStorage.setItem('desk_side',v)}catch(e){}nav();dispatchEvent(new Event('resize'))}
try{document.documentElement.dataset.side=['sm','off'].includes(localStorage.getItem('desk_side'))?localStorage.getItem('desk_side'):''}catch(e){}
const SBI={less:'<path d="M14 6l-6 6 6 6M19 6l-6 6 6 6"/>',more:'<path d="M10 6l6 6-6 6M5 6l6 6-6 6"/>',hide:'<path d="M4 5h16v14H4zM9 5v14M17 10l-3 2 3 2"/>',menu:'<path d="M4 7h16M4 12h16M4 17h16"/>'},sbi=k=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+SBI[k]+'</svg>';
function nav(){
  const sb=window.WEB&&WEB.pages&&WEB.pages.sd&&SY.app&&WEB.pages.sd.badge()?'<span class="n" aria-label="New">!</span>':'',due=dueCount(),n=due?`<span class="n">${due>99?'99+':due}</span>`:'';
  if(window.MENU&&window.WEB&&LIBON()){MENU.draw({nav:NAV,ic:IC,gr:GROUPS,due,sb:!!sb,sync:Sync.text()});return}
  $('side').innerHTML=(window.WEB?'<div class="brand">Study Desk<small>For law school</small></div>':'<div class="brand">2L_Fall26<small>Law school study desk</small></div>')+`<div class="sbc">${SB()==='sm'?`<button data-sb="" title="Make the menu bigger" aria-label="Make the menu bigger">${sbi('more')}</button>`:`<button data-sb="sm" title="Show only the icons">${sbi('less')}Smaller</button>`}<button data-sb="off" title="Hide the menu" aria-label="Hide the menu">${sbi('hide')}${SB()==='sm'?'':'Hide'}</button></div>`+(LIBON()?`<button data-find title="Find anything">${ic('find')}<span class="lb">Find anything</span></button>`:'')+GROUPS.map(([g,ks])=>{const it=ks.map(k=>NAV.find(x=>x[0]===k)).filter(Boolean);return it.length?(g?`<h6>${g}</h6>`:'')+it.map(([k,l])=>`<button data-v="${k}" class="h-${k}" title="${l}" aria-current="${view===k}">${ic(k)}<span class="lb">${l}</span>${k==='cards'?n:k==='calendar'?sb:''}</button>`).join(''):''}).join('')+'<div class="syncstat">'+esc(Sync.text())+'</div>';
  const T5=LIBON()?[['today','Today'],['calendar','Calendar'],['notes','Notes'],['cards','Cards'],['settings','More']]:[['today','Today'],['calendar','Calendar'],['cards','Cards'],['practice','Practice'],['settings','More']],at=['briefs','outlines','cabinet','links'].includes(view)?'notes':view==='book'?'today':T5.some(x=>x[0]===view)?view:'settings';
  $('tabs').innerHTML=T5.map(([k,l])=>`<button data-v="${k}" aria-current="${at===k}">${ic(k==='settings'?'more':k)}${l}${k==='cards'?n:k==='calendar'?sb:''}</button>`).join('');
}
function go(v,hist){
  if(v==='write'&&!PAGE('write')){openHub();return}if(v==='rules'){openRB();return}
  if(!$('v-'+v))v='today';
  view=v;document.querySelectorAll('.view').forEach(s=>s.hidden=s.id!=='v-'+v);if(PAGE(v))PAGE(v).open();draw();scrollTo(0,0);
  if(window.legalFoot)legalFoot(v);const h=$('v-'+v).querySelector('h2');if(h){h.setAttribute('role','heading');h.setAttribute('aria-level','1')}
  try{const u='#'+(v==='settings'?'more':v);history[hist===undefined&&went&&location.hash!==u?'pushState':'replaceState'](null,'',u);went=1}catch(e){}
}
/* The phone's or browser's Back button. It closes what is open first, then goes to the page before; it never leaves an exam or throws away typing. */
let went=0;
function backOne(){const seen=e=>e&&e.offsetWidth;
  if(window.MENU&&MENU.back())return true;if($('dlg').open){if($('dlg').dataset.dirty)toast('Save or cancel this first.');else shut();return true}
  if(document.querySelector('dialog[open]'))return true;
  const x=$('xroom');if(x&&!x.hidden){toast('You are in an exam. Use the buttons on the page to leave.');return true}
  const r=$('rbook');if(seen(r)){$('rbClose').click();return true}
  const m=document.querySelector('.modal.on');if(m){const b=[...m.querySelectorAll('button')].find(b=>/^(cancel|close|done|quit|×|✕|x)/i.test((b.ariaLabel||b.textContent).trim()));b?b.click():m.classList.remove('on');return true}
  const w=$('ws');if(seen(w)){$('wsClose').click();return true}
  if(ST){closeStudy();return true}
  const g=$('over').querySelector('[data-x]');if(g){g.click();return true}
  const b=[...$('v-'+view).querySelectorAll('[data-m=nback],[data-m=bback],[data-m=tback],[data-m=hback],.wrb [data-wr]')].find(seen);if(b){b.click();return true}
  return false}
addEventListener('popstate',()=>{const h=location.hash.slice(1),v=h==='more'?'settings':h,cur='#'+(view==='settings'?'more':view);if(backOne()){try{history.pushState(null,'',cur)}catch(e){}return}if(v&&v!==view&&$('v-'+v))go(v,0)});
window.goView=go;
$('sbs').innerHTML=sbi('menu')+'Show menu';$('sbs').onclick=()=>{setSb('');const b=$('side').querySelector('[data-v][aria-current=true]');if(b)b.focus()};
['side','tabs'].forEach(i=>$(i).onclick=e=>{const z=e.target.closest('[data-sb]');if(z){setSb(z.dataset.sb);(z.dataset.sb==='off'?$('sbs'):$('side').querySelector('[data-sb]')).focus();return}if(e.target.closest('[data-find]')){WEB.pages.find();return}const b=e.target.closest('[data-v]');if(b)go(b.dataset.v)});
const DRAW={};
(window.WEB&&WEB.pages?WEB.pages.views:[]).forEach(p=>{
  const af=NAV.findIndex(x=>x[0]===p.after);if(!p.hid)NAV.splice(af<0?NAV.length:af+1,0,[p.k,p.l]);IC[p.k]=p.ic;DRAW[p.k]=p.draw;const s=document.createElement('section');s.className='view';s.id='v-'+p.k;s.hidden=true;$('content').append(s);
  s.addEventListener('click',p.click||(e=>{const b=e.target.closest('[data-m]');if(b)WEB.pages.click(b.dataset.m,b)}));s.addEventListener('input',p.input||WEB.pages.input);s.addEventListener('change',p.input||WEB.pages.input);
});
const GROUPS=[['',['today','important','calendar','syllabus','plan','shutdown','record','handbook']],['Your work',['notes','briefs','outlines','cabinet','links','contacts','history']],['Study',['cards','practice','games','progress']],['Test and write',['exam','write','rules']],['You',['guide','files','account','owner','settings']]];
const LIBON=()=>!!PAGE('notes');
const PAGE=k=>((window.WEB&&WEB.pages||{}).views||[]).find(p=>p.k===k);
function draw(){look();nav();if(view==='practice'){LB.render();return}const f=DRAW[view];if(f){const el=$('v-'+view),sx=[...el.querySelectorAll('.books')].map(b=>b.scrollLeft);el.innerHTML=f();if(view==='today')el.querySelectorAll('.books').forEach((b,i)=>{const n=b.querySelector('.sem.now');b.scrollLeft=sx[i]!=null?sx[i]:n?n.offsetLeft-b.offsetLeft-16:0});const pg=PAGE(view);if(pg&&pg.after2)pg.after2();if(view==='calendar'&&cal.v==='blocks')TBX().after()}if(view==='progress')tipBind();if(view==='today'&&window.HOME&&LIBON()&&SY.app)HOME.after()}
Sync.watch(()=>{document.querySelectorAll('.syncstat').forEach(e=>e.textContent=Sync.text())});

/* ====================================================================== FLASH CARDS
   Each card has a memory record: x step (0 new, 1 learning, 2 review), i interval in days, e ease, d due time, r reviews, l lapses, t last seen.
   Intervals stretch after a success and collapse after a miss. With an exam on the calendar no interval may run past a third of the days left, so every card comes round again before the test. */
const rec=(cls,id)=>((D.srs[slug(cls)]||{}).c||{})[id];
function setRec(cls,id,r){const s=slug(cls),o=D.srs[s]||{c:{}};if(r)o.c[id]=r;else delete o.c[id];put('srs',s,o,true)}
let CC=null,CCk='';
function allCards(){
  const lb=LB.cards(),key=lb.length+'|'+lb.reduce((n,c)=>n+(c.status==='missed'?1:0),0)+'|'+Object.values(D.fc).reduce((n,c)=>n+c.ts%1e7,0)+'|'+Object.keys(D.fc).length+Object.values(D.srs).map(s=>s.ts).join()+'|'+hubDump().ts;
  if(CC&&key===CCk)return CC;
  const out=[];
  lb.forEach(c=>{const id='q.'+c.id;if(c.status==='missed'||rec(c.cls,id)){const p=c.q.split(/\n\n(?=[A-D]\. )/);out.push({id,cls:c.cls,sec:'Questions you missed',t:c.q,q:p.length>1?'Pick the answer and say why.':'Answer out loud.',b:c.a||'(no answer saved)',long:1,miss:1,src:c.topic||''})}});
  DECK.forEach(c=>{const o=D.fc[c.id];if(o){if(!o.off)out.push(Object.assign({},c,o))}else out.push(c)});
  hubRules().forEach(c=>{const o=D.fc[c.id];if(!o)out.push(c);else if(!o.off)out.push(Object.assign(c,o))});
  Object.values(D.fc).forEach(c=>{if(!c.base&&!c.off)out.push(Object.assign({q:'',mine:1},c))});
  CC=out;CCk=key;return out;
}
const deckOf=cls=>allCards().filter(c=>c.cls===cls);
function examFor(cls){const t=today();const l=Object.values(D.ev).filter(e=>e.type==='exam'&&e.cls===cls&&e.date>=t).sort((a,b)=>a.date<b.date?-1:1);return l[0]||null}
function tally(cls){const now=Date.now(),o={due:0,neu:0,learn:0,known:0,n:0,trouble:0};deckOf(cls).forEach(c=>{o.n++;const r=rec(cls,c.id);if(!r||!r.x){o.neu++;return}if(r.i>=21)o.known++;else o.learn++;if(r.l>=4)o.trouble++;if(r.d<=now)o.due++});return o}
/* gold: how much of a class has stuck. A card earns its share as its interval grows to three weeks */
function gold(cls){const l=deckOf(cls);if(!l.length)return 0;const x=l.reduce((n,c)=>{const r=rec(cls,c.id);return n+(!r||!r.x?0:r.x===1?.1:Math.min(1,.2+.8*r.i/21))},0)/l.length*100;return x>0&&x<1?1:Math.floor(x)}
const newLeft=()=>Math.max(0,prefs().newDay-(dayLog(today()).fresh||0));
function dueCount(){let n=0;const now=Date.now();classes().forEach(c=>{const s=(D.srs[slug(c.n)]||{}).c||{};for(const i in s)if(s[i].x&&s[i].d<=now)n++});return n}
function pace(cls){const e=examFor(cls);if(!e)return null;const d=gap(today(),e.date),t=tally(cls);return{e,d,per:Math.ceil(t.neu/Math.max(1,Math.floor(d*.7))),t}}
function endOf(days){const d=new Date();d.setHours(4,0,0,0);d.setDate(d.getDate()+days);return d.getTime()}
function capFor(cls){const e=examFor(cls);if(!e)return 365;return Math.max(1,Math.floor(gap(today(),e.date)/3))}
function next(r,g,cls){
  r=Object.assign({x:0,i:0,e:2.5,r:0,l:0},r||{});const now=Date.now(),cap=capFor(cls);let o=Object.assign({},r,{r:r.r+1,t:now});
  if(r.x<2){
    if(g===0){o.x=1;o.i=0;o.s=0;o.d=now+6e4}
    else if(g===1){o.x=1;o.d=now+6*6e4}
    else if(g===2){if(r.x===1&&r.s>=1){o.x=2;o.i=Math.min(cap,Math.max(1,r.back||1));o.d=endOf(o.i)}else{o.x=1;o.s=1;o.d=now+10*6e4}}
    else{o.x=2;o.i=Math.min(cap,4);o.d=endOf(o.i)}
    if(o.x===2){delete o.s;delete o.back}
  }else{
    if(g===0){o.l++;o.e=Math.max(1.3,r.e-.2);o.x=1;o.s=0;o.back=Math.max(1,Math.round(r.i*.25));o.i=0;o.d=now+6e4;return o}
    const late=Math.max(0,(now-r.d)/DAY);let i;
    if(g===1){i=Math.max(r.i+1,r.i*1.2);o.e=Math.max(1.3,r.e-.15)}
    else if(g===2)i=(r.i+late/2)*r.e;else{i=(r.i+late)*r.e*1.3;o.e=Math.min(3.2,r.e+.15)}
    o.i=Math.min(cap,Math.max(1,Math.round(i)));
    o.d=endOf(o.i);
  }
  return o;
}
function gapText(o){const ms=o.d-Date.now();if(o.x<2)return Math.max(1,Math.round(ms/6e4))+' min';return o.i<30?pl(o.i,'day'):o.i<365?Math.round(o.i/30)+' mo':'1 yr'}

/* study session */
let ST=null;
function queue(f){
  const now=Date.now(),on=classes().filter(c=>c.on).map(c=>c.n);
  let pool=allCards().filter(c=>f.cls?c.cls===f.cls:on.includes(c.cls));
  if(f.sec)pool=pool.filter(c=>c.sec===f.sec);
  if(f.trouble)pool=pool.filter(c=>{const r=rec(c.cls,c.id);return r&&r.l>=4});
  if(f.ids)pool=pool.filter(c=>f.ids.includes(c.id));
  if(f.any)return mixUp(pool).slice(0,40);
  if(f.cram||f.ids||f.trouble)return mixUp(pool).slice(0,60);
  const due=pool.filter(c=>{const r=rec(c.cls,c.id);return r&&r.x&&r.d<=now});
  due.sort((a,b)=>{const x=rec(a.cls,a.id),y=rec(b.cls,b.id);return(now-y.d)/Math.max(1,y.i)-(now-x.d)/Math.max(1,x.i)});
  const reviews=due.slice(0,120);
  let n=f.more?10:newLeft();const p=f.cls&&!f.more&&pace(f.cls);if(p&&!f.sec)n=Math.max(n,Math.min(30,p.per-(dayLog(today())['f_'+slug(f.cls)]||0)));
  let fresh=pool.filter(c=>{const r=rec(c.cls,c.id);return!r||!r.x});
  if(!f.cls&&!f.sec){const g={};fresh.forEach(c=>(g[c.cls]=g[c.cls]||[]).push(c));const ks=Object.keys(g);fresh=[];let i=0;while(ks.some(k=>g[k][i])){ks.forEach(k=>g[k][i]&&fresh.push(g[k][i]));i++}}
  fresh.sort((a,b)=>(b.miss||0)-(a.miss||0));fresh=fresh.slice(0,Math.max(0,n));
  const out=[];let k=0;mixUp(reviews).forEach((c,i)=>{out.push(c);if(i%3===2&&fresh[k])out.push(fresh[k++])});
  return out.concat(fresh.slice(k));
}
function study(f){
  const q=queue(f);if(!q.length){toast(f.cls||f.sec?'Nothing is due here right now.':'Nothing is due right now.','Learn 10 new',()=>{const r=Object.assign({},f,{more:1});queue(r).length?study(r):toast('You have started every card here.')});return}
  ST={f,q,again:[],done:0,total:q.length,ok:0,seen:0,hist:[],back:false,t0:Date.now(),type:ST0.type};showCard();
}
const ST0={type:false};
window.studyCards=study;
function pick(){
  const now=Date.now(),a=ST.again;a.sort((x,y)=>x.at-y.at);
  if(a.length&&(a[0].at<=now&&ST.sinceAgain>=3||!ST.q.length)){ST.sinceAgain=0;return a.shift().c}
  ST.sinceAgain=(ST.sinceAgain||0)+1;return ST.q.shift();
}
function showCard(){
  if(!ST.cur&&fiveUp())return doneCards();
  if(!ST.cur){ST.cur=pick();ST.back=false;ST.typed=null;ST.t1=Date.now()}
  const c=ST.cur,o=$('over');if(!c)return doneCards();
  const r=rec(c.cls,c.id),left=ST.q.length+ST.again.length;
  const tag=!r||!r.x?'New':r.l>=4?'Trouble card':r.x===1?'Learning':'Review';
  let body;
  if(!ST.back)body=`<div class="fc${c.long?' long':''}" style="--c:${color(c.cls)}" id="fcard"><div class="k"><span>${esc(nm(c.cls))} · ${esc(c.sec||'')}</span><span>${tag}</span></div><h3>${esc(c.t)}</h3><p class="ask">${esc(c.q||'')}</p>${ST.type?'<textarea id="tyAns" rows="5" aria-label="Type the answer" placeholder="Type it from memory, then check"></textarea>':''}</div>`;
  else{
    const t=ST.typed;
    body=`<div class="fc back" style="--c:${color(c.cls)}"><div class="k"><span>${esc(nm(c.cls))} · ${esc(c.sec||'')}</span><span>${tag}</span></div>${c.long?'':`<h3>${esc(c.t)}</h3>`}${t?`<div><b>${t.pct}% of the words.</b> Red words are the ones you left out.</div><div class="a">${t.html}</div>`:`<div class="a">${plain(c.b)}</div>`}${c.w?`<div class="sub">Use it: ${esc(c.w)}</div>`:''}${(c.c||[]).length?'<ul>'+c.c.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':''}${r&&r.l>=4?'<div class="sub">You keep missing this one. Rewriting it in your own words usually fixes that.</div>':''}<div class="sub">${esc(c.src||(c.mine?'Your card':''))}</div></div>`;
  }
  const g=ST.back?`<div class="gr">${['Missed it','Hard','Got it','Easy'].map((l,i)=>`<button class="${['g0','','g2b',''][i]}" data-g="${i}">${l}<small>${gapText(next(r,i,c.cls))}</small></button>`).join('')}</div>`:`<button class="pri" data-s="flip" style="width:100%;min-height:56px">${ST.type?'Check my answer':'Show answer'}</button>`;
  o.innerHTML=`<div class="full"><div class="fh"><button class="ib" data-s="x" aria-label="Close">×</button><div class="bar2"><i style="width:${ST.f.five?Math.min(100,(Date.now()-ST.t0)/3e3):ST.done/(ST.done+left+1)*100}%"></i></div><span>${ST.f.five?`About ${Math.max(1,Math.ceil(5-(Date.now()-ST.t0)/6e4))} min left`:left+1+' left'}</span></div><div class="stage">${body}</div><div class="fb">${prefs().swipe===0?'':`<p class="swh">${ST.back?'Swipe right if you got it, left if you missed it'+(c.long?'':', up for easy, down for hard'):'Tap or swipe the card to turn it over'}</p>`}${g}<div class="row" style="justify-content:space-between;margin-top:6px"><button class="link" data-s="undo" ${ST.hist.length?'':'disabled'}>Undo</button><button class="link" data-s="type">${ST.type?'Say it instead':'Type it instead'}</button><button class="link" data-s="edit">Edit card</button></div></div></div>`;
  const f=o.querySelector('.fc');if(f&&stageFits())f.classList.add('fits');
}
function wordCheck(orig,typed){
  const nm=w=>(w.toLowerCase().replace(/[“”"‘’'`*]/g,'').match(/[a-z0-9]+/g)||[]).join(''),O=orig.split(/(\s+)/),ow=[],ix=[];
  O.forEach((t,i)=>{const w=nm(t);if(w){ow.push(w);ix.push(i)}});
  const tw=typed.split(/\s+/).map(nm).filter(Boolean),n=ow.length,m=tw.length,L=Array.from({length:n+1},()=>new Uint16Array(m+1));
  for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)L[i][j]=ow[i]===tw[j]?L[i+1][j+1]+1:Math.max(L[i+1][j],L[i][j+1]);
  const hit=new Set();let i=0,j=0;while(i<n&&j<m){if(ow[i]===tw[j]){hit.add(ix[i]);i++;j++}else if(L[i+1][j]>=L[i][j+1])i++;else j++}
  return{pct:n?Math.round(hit.size/n*100):0,html:O.map((t,k)=>ix.includes(k)&&!hit.has(k)?`<span class="miss">${esc(t)}</span>`:esc(t)).join('')};
}
function flip(){if(ST.back)return;if(ST.type){const v=$('tyAns').value.trim();ST.typed=v?wordCheck(ST.cur.b.replace(/\*\*/g,''),v):null}ST.back=true;showCard()}
function grade(g){
  const c=ST.cur,old=rec(c.cls,c.id),wasNew=!old||!old.x,o=next(old,g,c.cls);
  const lg={cards:1,min:Math.min(2,(Date.now()-ST.t1)/6e4)};if(g>0)lg.ok=1;if(wasNew){lg.fresh=1;lg['f_'+slug(c.cls)]=1}
  ST.hist.push({c,old:old?Object.assign({},old):null,lg,q:ST.q.slice(),again:ST.again.slice(),done:ST.done});
  setRec(c.cls,c.id,o);bump(lg);ST.seen++;if(g>0)ST.ok++;
  if(o.x<2)ST.again.push({c,at:o.d});else ST.done++;
  ST.cur=null;showCard();
}
function undo(){const h=ST.hist.pop();if(!h)return;setRec(h.c.cls,h.c.id,h.old);const n={};for(const k in h.lg)n[k]=-h.lg[k];bump(n);ST.q=h.q;ST.again=h.again;ST.done=h.done;ST.cur=h.c;ST.back=true;ST.seen--;ST.typed=null;showCard()}
function doneCards(){
  const s=ST,won=s.seen>0,day=newDay&&won?dayLine():'';if(won){newDay=false;if(!s.cheered){s.cheered=1;if(s.f.five)bump({five:1});burst()}}
  const soon=Object.values(D.srs).flatMap(x=>Object.values(x.c)).filter(r=>r.x&&r.d>Date.now()&&r.d<endOf(1)+DAY/2).length;
  $('over').innerHTML=`<div class="full"><div class="stage"><div class="fc" style="--c:var(--accent)">${day?`<div class="won">${day}</div>`:''}<h3>${s.seen?(s.f.five?'Today’s 5 minutes, done':pl(s.done,'card')+' done'):'All clear'}</h3><p class="ask">${s.seen?`You remembered ${Math.round(s.ok/s.seen*100)}% of the time, in ${dur(Math.max(1,Math.round((Date.now()-s.t0)/6e4)))}. ${soon?pl(soon,'card')+' will be back tomorrow.':''}`:'Nothing left to study here.'}</p></div></div><div class="fb"><button class="pri" data-s="x" style="width:100%;min-height:56px">Done</button><div class="row">${s.f.five?'<button class="link" data-s="five">Do 5 more minutes</button>':'<button class="link" data-s="more">Learn 10 more new cards</button>'}</div></div></div>`;
}
function closeStudy(){ST=null;$('over').innerHTML='';lsNow();draw();cheerDay()}
$('over').addEventListener('click',e=>{
  if(!ST||ST.fly)return;const b=e.target.closest('button');if(!b){if(e.target.closest('#fcard')&&!e.target.closest('textarea'))flip();return}
  if(b.dataset.g){grade(+b.dataset.g);return}
  const s=b.dataset.s;if(s==='x')closeStudy();else if(s==='flip')flip();else if(s==='undo')undo();
  else if(s==='type'){ST.type=ST0.type=!ST.type;ST.back=false;ST.typed=null;showCard()}
  else if(s==='five'){ST=null;$('over').innerHTML='';five()}else if(s==='edit')cardForm(ST.cur);else if(s==='more'){const f=Object.assign({},ST.f,{more:1,cram:0,trouble:0,ids:null});ST=null;$('over').innerHTML='';study(f)}
});
addEventListener('keydown',e=>{
  if(!ST||$('dlg').open||/TEXTAREA|INPUT/.test((e.target||{}).tagName))return;
  if(e.key===' '||e.key==='Enter'){if(e.target.tagName==='BUTTON'&&ST.back)return;e.preventDefault();ST.cur&&(ST.back?grade(2):flip())}
  else if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();cardGo(e.key==='ArrowRight'?'right':'left')}
  else if((e.key==='ArrowUp'||e.key==='ArrowDown')&&stageFits()){e.preventDefault();cardGo(e.key==='ArrowUp'?'up':'down')}
  else if(ST.fly)return;
  else if(ST.back&&'1234'.includes(e.key))grade(+e.key-1);else if(e.key==='u')undo();else if(e.key==='Escape')closeStudy();
});

/* five minutes: what is due, then a few new ones, then anything at all, and stop at the next card once time is up */
function five(){
  let f={five:1};if(!queue(f).length)f={five:1,more:1};if(!queue(f).length)f={five:1,any:1};
  if(queue(f).length)return study(f);if(LB.cards().length){go('practice');toast('No cards yet. Try a few questions.');return}cardForm();
}
const fiveUp=()=>ST.f.five&&Date.now()-ST.t0>=3e5;

/* card library */
let lib={cls:'',sec:'',q:'',n:40};
DRAW.cards=function(){
  const due=dueCount(),nl=newLeft(),cs=classes();
  const has=c=>!past(c)||deckOf(c.n).length,one=c=>!CF.cards||c.n===CF.cards,act=byName(cs.filter(c=>c.on&&has(c)&&one(c))).sort((a,b)=>past(a)-past(b)),rest=byName(cs.filter(c=>!c.on&&has(c)&&one(c)));
  const deck=c=>{const t=tally(c.n),p=pace(c.n);return `<article class="deck" style="--c:${c.color}"><div class="hd"><h3>${esc(nm(c.n))}</h3><span>${c.prof?esc(c.prof):t.n?pl(t.n,'card'):'No cards yet'}</span></div><div class="bd">${t.n?`<div class="nums"><div class="h"><b>${t.due}</b><span>due now</span></div><div><b>${t.neu}</b><span>new</span></div><div><b>${t.known}</b><span>locked in</span></div></div><div class="bar2" title="${t.known} locked in, ${t.learn} in progress, ${t.neu} new"><i style="width:${t.known/t.n*100}%"></i><i class="l" style="width:${t.learn/t.n*100}%"></i></div>${p?`<div class="sub">Exam in ${pl(p.d,'day')}. ${p.t.neu?`Learn ${p.per} new a day to see them all in time.`:'You have started every card.'}</div>`:''}<div class="row"><button class="pri" data-c="study" data-n="${esc(c.n)}">Study</button><button data-c="open" data-n="${esc(c.n)}">Topics and cards</button></div>`:`<div class="sub">Add cards as you read, or paste many at once.</div><div class="row"><button data-c="new" data-n="${esc(c.n)}">Add a card</button><button data-c="paste">Paste many</button></div>`}</div></article>`};
  let h=`<div class="vh"><div><h2>Flash cards</h2><p>Cards you miss come back in a minute. Cards you know wait longer each time, and speed up again as an exam gets close.</p></div><div class="row" style="margin:0"><button class="pri" data-c="all">Study today’s cards</button><button data-c="new">Add a card</button><button data-c="paste">Paste many</button></div></div>`;
  if(lib.cls)return h+libHtml();
  h+=`<p class="sub" style="margin:-6px 0 14px"><b>${due}</b> due for review and up to <b>${nl}</b> new today. Questions you miss in Practice turn into cards on their own.</p>${cs.length>1?cfOpt('cards'):''}<div class="decks">${act.map(deck).join('')}</div>`;
  if(rest.length)h+=`<h3 style="margin:26px 0 10px">Resting</h3><p class="sub">Not mixed into the daily set. You can still open them, or switch them back on in Settings.</p><div class="decks">${rest.map(deck).join('')}</div>`;
  return h;
};
function libHtml(){
  const all=deckOf(lib.cls),secs={};all.forEach(c=>{const s=secs[c.sec||'Other']=secs[c.sec||'Other']||{n:0,k:0};s.n++;const r=rec(c.cls,c.id);if(r&&r.i>=21)s.k++});
  const q=lib.q.toLowerCase(),l=all.filter(c=>(!lib.sec||(c.sec||'Other')===lib.sec)&&(!q||(c.t+' '+c.b).toLowerCase().includes(q))),tr=tally(lib.cls).trouble;
  return `<div class="row" style="margin:0 0 14px"><button data-c="back">All decks</button>${tr?`<button data-c="trouble">Study ${pl(tr,'trouble card')}</button>`:''}<button data-c="cram" ${lib.sec?`data-s="${esc(lib.sec)}"`:''}>Shuffle ${lib.sec?'this topic':'them all'}, due or not</button></div><div class="g2"><div class="panel"><h3>${esc(lib.sec||nm(lib.cls))}</h3><input id="libq" placeholder="Search these cards" value="${esc(lib.q)}" aria-label="Search cards"><div>${l.slice(0,lib.n).map(c=>{const r=rec(c.cls,c.id);return `<div class="li"><div class="tx"><b>${esc(c.t.slice(0,150))}</b><small>${!r||!r.x?'New':r.x===1?'Learning':'Back '+nice(iso(new Date(r.d)))}${r&&r.l?' · missed '+r.l+' times':''}</small></div><button class="sm" data-c="edit" data-id="${esc(c.id)}">Edit</button></div>`}).join('')||'<div class="emp">No cards match.</div>'}</div>${l.length>lib.n?'<button data-c="morel">Show more</button>':''}</div><div><div class="panel"><h3>Topics</h3>${Object.keys(secs).map(s=>`<div class="li"><div class="tx"><b>${esc(s)}</b><small>${secs[s].k} of ${secs[s].n} locked in</small></div><button class="sm" data-c="sec" data-s="${esc(s)}">Cards</button><button class="sm pri" data-c="study" data-n="${esc(lib.cls)}" data-s="${esc(s)}">Study</button></div>`).join('')}</div></div></div>`;
}
$('v-cards').addEventListener('input',e=>{if(e.target.id==='libq'){lib.q=e.target.value;const p=e.target.selectionStart;$('v-cards').innerHTML=DRAW.cards();$('libq').focus();$('libq').setSelectionRange(p,p)}});
$('v-cards').addEventListener('click',e=>{
  const b=e.target.closest('[data-c]');if(!b)return;const n=b.dataset.n,s=b.dataset.s;
  ({all:()=>study({}),study:()=>study({cls:n,sec:s}),open:()=>{lib={cls:n,sec:'',q:'',n:40};draw()},back:()=>{lib.cls='';draw()},sec:()=>{lib.sec=lib.sec===s?'':s;lib.n=40;draw()},morel:()=>{lib.n+=60;draw()},
    cram:()=>study({cls:lib.cls,sec:s,cram:1}),trouble:()=>study({cls:lib.cls,trouble:1}),new:()=>cardForm(null,n||lib.cls),paste:()=>pasteForm(lib.cls),ai:()=>aiForm(n||lib.cls),edit:()=>cardForm(allCards().find(c=>c.id===b.dataset.id))}[b.dataset.c]||(()=>{}))();
});
function cardForm(c,cls){
  if(c&&c.miss){toast('This card comes from Practice. Edit the question there.');return}
  dialog(`<h3>${c?'Edit card':'New card'}</h3><div class="two"><div><label for="cC">Class</label><select id="cC">${clsOpts(c?c.cls:cls)}</select></div><div><label for="cS">Topic</label><input id="cS" value="${esc(c?c.sec:'')}" placeholder="Hearsay"></div></div><label for="cT">Front</label><textarea id="cT" rows="3">${esc(c?c.t:'')}</textarea><label for="cB">Back</label><textarea id="cB" rows="7">${esc(c?c.b:'')}</textarea><p class="err" id="cE" hidden></p><div class="row"><button type="button" class="pri" data-ok>Save card</button><button type="button" data-no>Cancel</button>${c?'<button type="button" data-del>Remove card</button>':''}</div>`,{k:'card',a:[cls]});
  const f=$('dlg');f.querySelector('[data-no]').onclick=()=>{shut();if(ST)showCard()};
  f.querySelector('[data-ok]').onclick=()=>{const t=val('cT'),b=val('cB');if(!t||!b){$('cE').hidden=false;$('cE').textContent='Fill in the front and the back.';return}
    const id=c?c.id:'u'+nid(),base=/^h-/.test(id)||DECK.some(x=>x.id===id),o=Object.assign({},D.fc[id],{cls:$('cC').value,sec:val('cS'),t,b});if(base)o.base=1;put('fc',id,o);
    if(ST&&ST.cur&&c){Object.assign(ST.cur=Object.assign({},ST.cur),o);shut();showCard()}else{shut();toast('Card saved');if(!c)cardForm(null,o.cls),$('cS').value=o.sec,$('cT').focus()}};
  const d=f.querySelector('[data-del]');if(d)d.onclick=()=>{if(!sure(d,'Tap again to remove'))return;if(/^h-/.test(c.id)||DECK.some(x=>x.id===c.id))put('fc',c.id,{base:1,off:1});else drop('fc',c.id);setRec(c.cls,c.id,null);shut();if(ST){ST.cur=null;showCard()}toast('Card removed')};
}
function pasteForm(cls){
  dialog(`<h3>Paste many cards</h3><p class="sub">One card per block, with a blank line between. Start the front with Q: and the back with A:, or put the front on the first line and the back under it.</p><label for="pC">Class</label><select id="pC">${clsOpts(cls)}</select><label for="pS">Topic</label><input id="pS"><label for="pT">Cards</label><textarea id="pT" rows="10" placeholder="Q: What is hearsay?&#10;A: An out-of-court statement offered to prove the truth of the matter asserted."></textarea><p class="err" id="cE" hidden></p><div class="row"><button type="button" class="pri" data-ok>Add cards</button><button type="button" data-no>Cancel</button></div>`,{k:'paste',a:[cls]});
  $('dlg').querySelector('[data-no]').onclick=shut;
  $('dlg').querySelector('[data-ok]').onclick=()=>{let n=0;val('pT').split(/\n\s*\n/).forEach(b=>{const m=b.match(/^\s*Q[:.)]\s*([\s\S]*?)\n\s*A[:.)]\s*([\s\S]*)$/i)||b.match(/^\s*([^\n]+)\n([\s\S]+)$/);if(m){put('fc','u'+nid()+n,{cls:$('pC').value,sec:val('pS'),t:m[1].trim(),b:m[2].trim()});n++}});
    if(!n){$('cE').hidden=false;$('cE').textContent='No cards found. Check that each block has a front and a back.';return}shut();toast(pl(n,'card')+' added')};
}
function aiForm(cls){
  dialog(`<h3>Make cards from your notes</h3><p class="sub">Paste notes, a case brief or slides. Claude drafts the cards, and you choose which ones to keep.</p><div class="two"><div><label for="aC">Class</label><select id="aC">${clsOpts(cls)}</select></div><div><label for="aS">Topic</label><input id="aS"></div></div><label for="aT">Notes</label><textarea id="aT" rows="9"></textarea><div id="aO"></div><p class="err" id="cE" hidden></p><div class="row"><button type="button" class="pri" data-ok>Draft cards</button><button type="button" data-no>Cancel</button></div>`,{k:'ai',a:[cls]});
  const ok=$('dlg').querySelector('[data-ok]');let got=null;$('dlg').querySelector('[data-no]').onclick=shut;
  const er=m=>{$('cE').hidden=!m;$('cE').textContent=m||''};
  ok.onclick=async()=>{
    if(got){let n=0;got.forEach((c,i)=>{if($('ak'+i).checked){put('fc','u'+nid()+i,{cls:$('aC').value,sec:val('aS'),t:c.t,b:c.b,src:'Drafted by Claude from your notes'});n++}});shut();toast(pl(n,'card')+' added');return}
    const t=val('aT');if(t.length<40){er('Paste a little more text first.');return}er('');ok.disabled=true;ok.textContent='Drafting…';
    try{
      const s=typeof claude!=='undefined'?await claude.use('sample'):null;if(!s)throw{code:'not_granted'};
      const r=await s.json(`Write flash cards for a law student in ${$('aC').value}. Use only the notes below. Keep any rule wording exactly as the notes give it. One idea per card. The front is a short prompt (rule name, element, case name, or a question). The back is the rule, holding or answer in at most 70 words. Make 6 to 20 cards. Return only JSON: [{"t":"front","b":"back"}]\n\nNOTES:\n${t.slice(0,24000)}`);
      got=(Array.isArray(r)?r:r.cards||[]).filter(c=>c&&c.t&&c.b).map(c=>({t:String(c.t),b:String(c.b)}));if(!got.length)throw{};
      $('aO').innerHTML='<label>Untick any you don’t want</label>'+got.map((c,i)=>`<label class="li" style="color:var(--ink);margin:0;font-weight:400"><input type="checkbox" id="ak${i}" checked><span class="tx"><b>${esc(c.t)}</b><small>${esc(c.b)}</small></span></label>`).join('');ok.textContent='Add these cards';
    }catch(e){got=null;ok.textContent='Draft cards';er(e&&e.code==='not_granted'?'This needs your OK to let the app ask Claude, and only works inside Claude.':e&&e.code==='rate_limited'?'Too many requests just now. Wait a minute and try again.':'That did not work. Try again with a shorter piece of notes.')}
    ok.disabled=false;
  };
}

/* ====================================================================== CALENDAR */
const TYPES={exam:['Exam','#c22f22'],due:['Paper or assignment due','#b04a12'],reading:['Reading','#2f6fd0'],class:['Class','#7a4fc4'],school:['School date','#1b3a78'],meet:['Meeting or office hours','#0b7f78'],work:['Work','#23804a'],life:['Personal','#c23a7e'],off:['Day off or travel','#6a5f7d']};
const evColor=e=>e.type==='class'||(e.cls&&['reading','meet'].includes(e.type))?color(e.cls):(TYPES[e.type]||TYPES.life)[1];
const KEY=e=>['exam','due','school'].includes(e.type);
let cal={v:'month',d:today(),sem:null};
try{cal.v=localStorage.getItem('lb_calv')||'month'}catch(e){}
const offDay=d=>Object.values(D.ev).some(e=>(e.off||e.type==='off')&&e.date<=d&&(e.end||e.date)>=d);
const noClass=d=>Object.values(D.ev).some(e=>e.off&&e.date<=d&&(e.end||e.date)>=d);
function on(d){
  const w=dt(d).getDay(),nc=noClass(d),out=[];
  for(const e of Object.values(D.ev)){
    if((e.days||[]).length){if(e.date<=d&&(!e.until||e.until>=d)&&e.days.includes(w)&&!(e.skip||[]).includes(d)&&!(nc&&e.type==='class'))out.push(e)}
    else if(e.date<=d&&(e.end||e.date)>=d)out.push(e);
  }
  return out.sort((a,b)=>(a.start||'')<(b.start||'')?-1:(a.start||'')>(b.start||'')?1:KEY(b)-KEY(a));
}
function tasksOn(d){const o=[];Object.values(D.pl).forEach(p=>(p.tasks||[]).forEach(t=>{if(t.d===d)o.push([p,t])}));return o}
const planOf=ev=>Object.values(D.pl).find(p=>p.ev===ev);
const when=e=>e.start?clock(e.start)+(e.end2?' to '+clock(e.end2):''):'All day';
function upcoming(n){const t=today();return Object.values(D.ev).filter(e=>KEY(e)&&!e.done&&(e.end||e.date)>=t).sort((a,b)=>a.date<b.date?-1:1).slice(0,n)}
function cdRow(e){const n=gap(today(),e.date),p=planOf(e.id),can=['exam','due'].includes(e.type);let s=nice(e.date)+(e.start?', '+clock(e.start):'')+(e.cls?' · '+nm(e.cls):'');
  if(p){const d=p.tasks.filter(t=>t.done).length;s+=` · plan ${d} of ${p.tasks.length} done`}
  return `<div class="cd${n<=7?' soon':''}"><div class="d">${n<=0?'Now':n}<small>${n<=0?'':n===1?'day':'days'}</small></div><div><b>${esc(e.title)}</b><small>${esc(s)}</small></div>${p?`<button class="sm" data-k="plan" data-id="${esc(p.id)}">Plan</button>`:can?`<button class="sm pri" data-k="mk" data-id="${esc(e.id)}">Make a plan</button>`:`<button class="sm" data-k="ev" data-id="${esc(e.id)}">Open</button>`}</div>`}
function taskRow(p,t,late){return `<div class="swr" data-sw="task"><div class="li${t.done?' done':''}"><input type="checkbox" data-k="tick" data-p="${esc(p.id)}" data-t="${esc(t.id)}" ${t.done?'checked':''} aria-label="Done"><div class="tx"><b>${esc(t.t)}</b><small>${late?'From '+nice(t.d)+' · ':''}${t.m} min · ${esc(p.title)}${p.day1?', day '+(gap(p.day1,t.d)+1):''}</small></div>${t.go&&!t.done?`<button class="sm" data-k="go" data-go="${esc(t.go)}">Start</button>`:''}</div></div>`}
function evRow(e,d){return `<div class="li"><span class="when">${e.start?clock(e.start):'All day'}</span><span class="dot" style="--c:${evColor(e)}"></span><div class="tx"><b>${esc(e.title)}</b><small>${esc([e.end2?'until '+clock(e.end2):'',e.loc,e.type==='class'?'':(TYPES[e.type]||[''])[0]].filter(Boolean).join(' · '))}</small></div><button class="sm" data-k="ev" data-id="${esc(e.id)}" data-d="${d}">Open</button></div>`}
const evC=d=>on(d).filter(e=>!CF.cal||e.cls===CF.cal),tkC=d=>tasksOn(d).filter(([p])=>!CF.cal||(p.cls||(D.ev[p.ev]||{}).cls)===CF.cal),tdC=d=>tdOn(d).filter(x=>!CF.cal||x.cls===CF.cal);
function dayPanel(d){const ev=evC(d),ts=tkC(d),td=tdC(d);return `<div class="panel"><div class="vh" style="margin-bottom:6px;align-items:center"><h3 style="margin:0">${nice(d,{weekday:'long',month:'long',day:'numeric'})}</h3><button class="sm" data-k="add" data-d="${d}">Add</button></div>${ev.map(e=>evRow(e,d)).join('')}${ts.map(([p,t])=>taskRow(p,t)).join('')}${td.map(x=>tdRow(x,{noDate:1})).join('')}${ev.length+ts.length+td.length?'':'<div class="emp">Nothing planned.</div>'}</div>`}
function sems(){const s=prefs().sems.slice();if(!s.length){const y=NOW().getFullYear(),m=NOW().getMonth();s.push(m<5?{name:'Spring '+y,start:y+'-01-10',end:y+'-05-15'}:m<7?{name:'Summer '+y,start:y+'-05-20',end:y+'-08-10'}:{name:'Fall '+y,start:y+'-08-18',end:y+'-12-15'})}return s.sort((a,b)=>a.start<b.start?-1:1)}
function weekStart(d){return plus(d,-dt(d).getDay())}
const TBX=()=>window.WEB&&WEB.pages&&WEB.pages.tb,SDX=()=>window.WEB&&WEB.pages&&WEB.pages.sd;
DRAW.calendar=function(){
  if(cal.v==='blocks'&&!TBX())cal.v='month';const v=cal.v,t=today();let title,body;
  if(v==='todo'){title='';body=todoView()}
  else if(v==='blocks'){body=TBX().view(cal.d);title=TBX().title()}
  else if(v==='week'){
    const s=weekStart(cal.d);title=nice(s,{month:'short',day:'numeric'})+' to '+nice(plus(s,6),{month:'short',day:'numeric'});
    body='<div class="wk calswipe">'+[0,1,2,3,4,5,6].map(i=>{const d=plus(s,i),ev=evC(d),ts=tkC(d);return `<div class="day${d===t?' today':''}"><div class="dh"><span>${DOW[i]}</span><b>${dt(d).getDate()}</b><button data-k="add" data-d="${d}" aria-label="Add on ${nice(d)}">+</button></div><div>${ev.map(e=>`<button class="chip2${KEY(e)?' big':''}" style="--c:${evColor(e)}" data-k="ev" data-id="${esc(e.id)}" data-d="${d}">${esc(e.title)}<small>${e.start?when(e):''}${e.start&&e.loc?' · ':''}${esc(e.loc||'')}</small></button>`).join('')}${ts.map(([p,x])=>`<button class="chip2 t${x.done?' done':''}" style="--c:${color(p.cls)}" data-k="plan" data-id="${esc(p.id)}">${esc(x.t)}<small>${x.m} min</small></button>`).join('')}${tdC(d).map(x=>`<button class="chip2 t td${x.done?' done':''}" style="--c:${tdColor(x)}" data-k="tde" data-id="${esc(x.id)}">${esc(x.t)}${x.at?`<small>${clock(x.at)}</small>`:''}</button>`).join('')}</div></div>`}).join('')+'</div>';
  }else if(v==='month'){
    const m=cal.d.slice(0,7),f=weekStart(m+'-01');title=nice(m+'-01',{month:'long',year:'numeric'});let cells='';
    for(let i=0;i<42;i++){const d=plus(f,i);if(i===35&&d.slice(0,7)!==m)break;const ev=evC(d),ts=tkC(d),td=tdC(d).filter(x=>!x.done),big=ev.filter(KEY),sm=ev.filter(e=>!KEY(e)),l=big.concat(sm);
      cells+=`<button class="mc${d.slice(0,7)!==m?' out':''}${d===t?' today':''}${d===cal.d?' sel':''}" data-k="day" data-d="${d}" aria-label="${nice(d)}, ${pl(l.length+ts.length+td.length,'item')}"><span class="no">${dt(d).getDate()}</span>${l.slice(0,3).map(e=>`<span class="e${KEY(e)?' big':''}" style="--c:${evColor(e)}">${esc(e.title)}</span>`).join('')}${ts.length?`<span class="e" style="--c:var(--accent)">${pl(ts.length,'study task')}</span>`:''}${td.slice(0,2).map(x=>`<span class="e td" style="--c:${tdColor(x)}">${esc(x.t)}</span>`).join('')}<span class="dots">${big.map(e=>`<i class="big" style="--c:${evColor(e)}"></i>`).join('')}${sm.slice(0,4).map(e=>`<i style="--c:${evColor(e)}"></i>`).join('')}${ts.length?'<i style="--c:var(--accent)"></i>':''}${td.slice(0,3).map(x=>`<i class="o" style="--c:${tdColor(x)}"></i>`).join('')}</span></button>`}
    body='<div class="g2"><div><div class="mo calswipe">'+DOW.map(x=>`<div class="wd">${x}</div>`).join('')+cells+'</div></div><div>'+dayPanel(cal.d)+'</div></div>';
  }else{
    const S=sems();let i=cal.sem;if(i==null||!S[i]){i=S.findIndex(s=>s.end>=t);if(i<0)i=S.length-1}cal.sem=i;const s=S[i];title=s.name;let r='',w=weekStart(s.start),n=1;
    while(w<=s.end&&n<40){const ks=[],ids=new Set();let c='';for(let k=0;k<7;k++){const d=plus(w,k),ev=evC(d).filter(KEY);ev.forEach(e=>{if(!ids.has(e.id)){ids.add(e.id);ks.push([e,d])}});const x=ev.find(e=>e.type==='exam')||ev[0];c+=`<button data-k="gow" data-d="${d}" class="${x?'x':''}${offDay(d)&&!x?' off':''}${d===t?' now':''}" style="${x?'--c:'+evColor(x):''}" aria-label="${nice(d)}">${dt(d).getDate()}</button>`}
      const load=[0,1,2,3,4,5,6].reduce((a,k)=>a+tkC(plus(w,k)).reduce((b,[,x])=>b+x.m,0),0);
      r+=`<div class="sw${w<=t&&plus(w,6)>=t?' now':''}"><div class="w"><b>Week ${n}</b><small>${nice(w,{month:'short',day:'numeric'})}</small></div><div class="cells">${c}</div><div class="ks">${ks.map(([e,d])=>`<button style="--c:${evColor(e)}" data-k="ev" data-id="${esc(e.id)}" data-d="${d}">${nice(d,{month:'short',day:'numeric'})}: ${esc(e.title)}</button>`).join('')}${load?`<span class="sub">${dur(Math.round(load/15)*15)} of study planned</span>`:''}</div></div>`;w=plus(w,7);n++}
    body='<div class="panel calswipe">'+r+'</div>';
  }
  const up=upcoming(60).filter(e=>!CF.cal||e.cls===CF.cal).slice(0,6),ps=Object.values(D.pl).filter(p=>!CF.cal||(p.cls||(D.ev[p.ev]||{}).cls)===CF.cal);
  return `<div class="vh"><div><h2>Calendar</h2><p>${v==='blocks'?'Give each part of your day a start and an end. Your classes are here already.':'Put in school dates and your own life. Add an exam or a due date and it builds a study plan around both.'}</p></div><div class="row" style="margin:0">${v==='blocks'?'<button class="pri" data-k="tb-add">Add a time block</button>':'<button class="pri" data-k="add">Add a date</button>'}</div></div>
  ${SDX()?SDX().notice():''}<div class="calbar"><div class="seg2">${(TBX()?[['blocks','Time blocks']]:[]).concat([['week','Week'],['month','Month'],['sem','Semester'],['todo','To-do']]).map(([k,l])=>`<button data-k="v" data-v="${k}" aria-pressed="${v===k}">${l}</button>`).join('')}</div>${v==='todo'?'':`<div class="calnow"><h3>${esc(title)}</h3><button class="ib" data-k="mv" data-n="-1" aria-label="Earlier">‹</button><button data-k="now">Today</button><button class="ib" data-k="mv" data-n="1" aria-label="Later">›</button></div>`}${v==='blocks'?'':cfOpt(v==='todo'?'todo':'cal')}</div>${body}
  ${v==='todo'||v==='blocks'?'':`<div class="g2" style="margin-top:16px"><div>${todoPanel(CF.cal)}</div><div>${SDX()?SDX().panel():''}<div class="panel"><h3>Coming up</h3>${up.map(cdRow).join('')||'<div class="emp">No exams or due dates yet.<br><button class="pri" data-k="add">Add your first date</button></div>'}</div><div class="panel"><h3>Study plans</h3>${ps.map(planRow).join('')||'<div class="emp">Add an exam or due date, then press Make a plan.</div>'}<div class="row"><button class="sm" data-k="ics">Export to phone calendar</button><button class="sm" data-k="sems">Semester dates</button></div></div></div></div>`}`;
};
function planRow(p){const d=p.tasks.filter(t=>t.done).length,late=p.tasks.filter(t=>!t.done&&t.d<today()).length;return `<div class="li"><div class="tx"><b>${esc(p.title)}</b><small>${d} of ${p.tasks.length} done${late?' · '+late+' behind':''}</small><div class="bar2" style="margin-top:7px"><i style="width:${p.tasks.length?d/p.tasks.length*100:0}%"></i></div></div>${late?`<button class="sm pri" data-k="catch" data-id="${esc(p.id)}">Catch me up</button>`:''}<button class="sm" data-k="plan" data-id="${esc(p.id)}">Open</button></div>`}
function follow(g){const i=g.indexOf(':'),k=g.slice(0,i),c=g.slice(i+1);shut();if(k==='cards')study({cls:c});else if(k==='quiz'){LB.setClass(c);go('practice')}else if(k==='write'){window.openHub(c)}}
function calClick(e){
  const b=e.target.closest('[data-k]');if(!b)return;const k=b.dataset.k,id=b.dataset.id,d=b.dataset.d;
  if(k.startsWith('sd-')){SDX().click(k.slice(3),b);return}
  if(k.startsWith('tb-')){TBX().click(k.slice(3),b);return}
  if(k==='tdx')tdTick(id,b.checked);
  else if(k==='tde'){const x=tdOf(id);if(x&&x.im&&D.im[x.im])IMP.form({id:x.im});else if(x&&/^a_im_/.test(x.id))IMP.go(/_week_/.test(x.id)?'week':/^a_im_t/.test(x.id)?'test':'open');else if(x&&x.go)go(x.go);else tdForm(x)}
  else if(k==='tdf'){tdF=b.dataset.v;draw()}
  else if(k==='tdc'){tdD.cls=b.dataset.c;draw();const q=$('v-calendar').querySelector('.tdq');q.scrollIntoView({block:'center'});q.focus()}
  else if(k==='tda')setPrefs({autoRem:b.checked?1:0}),draw();
  else if(k==='tdn')Notification.requestPermission().then(draw);
  else if(k==='tdv'){cal.v='todo';tdF='open';go('calendar')}
  else if(k==='v'){cal.v=b.dataset.v;try{localStorage.setItem('lb_calv',cal.v)}catch(x){}draw()}
  else if(k==='mv'){const n=+b.dataset.n;if(cal.v==='week'||cal.v==='blocks')cal.d=plus(cal.d,(cal.v==='week'||TBX().week()?7:1)*n);else if(cal.v==='month'){const x=dt(cal.d.slice(0,7)+'-01');x.setMonth(x.getMonth()+n);cal.d=iso(x);if(cal.d.slice(0,7)===today().slice(0,7))cal.d=today()}else cal.sem=clamp(cal.sem+n,0,sems().length-1);draw()}
  else if(k==='now'){cal.d=today();cal.sem=null;draw()}
  else if(k==='day'){cal.d=d;draw()}
  else if(k==='gow'){cal.d=d;cal.v='week';draw()}
  else if(k==='add')evForm(null,d||cal.d);
  else if(k==='ev')evForm(D.ev[id],d);
  else if(k==='mk')planForm(D.ev[id]);
  else if(k==='plan')planView(id);
  else if(k==='catch')catchUp(id);
  else if(k==='go')follow(b.dataset.go);
  else if(k==='ics')ics();
  else if(k==='sems')semForm();
  else if(k==='tick'){const p=D.pl[b.dataset.p],t=p.tasks.find(x=>x.id===b.dataset.t);t.done=b.checked?Date.now():0;put('pl',p.id,p);bump({task:b.checked?1:-1,min:b.checked?t.m:-t.m});if($('dlg').open)b.closest('.li').classList.toggle('done',b.checked);else draw()}
}
['v-calendar','v-today','dlg'].forEach(i=>$(i).addEventListener('click',calClick));
function evForm(e,d){
  const n=!e||!e.id;e=Object.assign({type:'exam',date:d||today(),days:[]},e);const o=Object.assign({},e),rep=(e.days||[]).length>0;
  dialog(`<h3>${n?'Add a date':'Edit date'}</h3><label for="eY">What is it?</label><select id="eY">${Object.keys(TYPES).map(k=>`<option value="${k}" ${k===e.type?'selected':''}>${TYPES[k][0]}</option>`).join('')}</select><label for="eT">Name</label><input id="eT" value="${esc(e.title||'')}" autocomplete="off"><div id="eCw"><label for="eC">Class</label><select id="eC">${clsOpts(e.cls,'None')}</select></div><div class="two"><div><label for="eD">Date</label><input type="date" id="eD" value="${e.date}"></div><div><label for="eN">Last day, if it runs longer</label><input type="date" id="eN" value="${e.end||''}"></div><div><label for="eS">Starts</label><input type="time" id="eS" value="${e.start||''}"></div><div><label for="eE">Ends</label><input type="time" id="eE" value="${e.end2||''}"></div></div><label for="eL">Place</label><input id="eL" value="${esc(e.loc||'')}"><label class="ck"><input type="checkbox" id="eR" ${rep?'checked':''}> Repeats every week</label><div id="eRw" ${rep?'':'hidden'}><div class="wdays" id="eW">${DOW.map((x,i)=>`<button type="button" data-w="${i}" aria-pressed="${(e.days||[]).includes(i)}">${x}</button>`).join('')}</div><label for="eU">Until</label><input type="date" id="eU" value="${e.until||''}"></div><label class="ck" id="eOw"><input type="checkbox" id="eO" ${e.off?'checked':''}> No classes these days</label><label for="eX">Notes</label><textarea id="eX" rows="2">${esc(e.notes||'')}</textarea><p class="err" id="cE" hidden></p><div class="row"><button type="button" class="pri" data-ok>Save</button><button type="button" id="ePl">Save and make a study plan</button><button type="button" data-no>Cancel</button></div>${n?'':`<div class="row">${rep&&d?`<button type="button" id="eSk">Skip only ${nice(d)}</button>`:''}<button type="button" id="eDl">Delete</button></div>`}`,{k:'ev',a:[n?null:e.id,d]});
  const sync=()=>{const y=$('eY').value;$('ePl').hidden=!['exam','due','reading'].includes(y);$('eOw').hidden=y!=='school';$('eCw').hidden=['work','life','off','school'].includes(y);$('eT').placeholder={exam:'Evidence final',due:'Seminar paper draft',reading:'Pages 101 to 140',class:'Evidence',school:'Spring break',meet:'Office hours',work:'Shift',life:'Dentist, birthday, gym',off:'Trip home'}[y]};
  $('eY').onchange=sync;sync();$('eR').onchange=()=>$('eRw').hidden=!$('eR').checked;
  $('eW').onclick=x=>{const b=x.target.closest('button');if(b)b.setAttribute('aria-pressed',b.getAttribute('aria-pressed')!=='true')};
  const save=()=>{
    const y=$('eY').value,er=m=>{$('cE').hidden=false;$('cE').textContent=m;$('cE').scrollIntoView({block:'nearest'})};
    if(!$('eD').value){er('Pick a date.');return}
    const cl=$('eCw').hidden?'':$('eC').value,days=$('eR').checked?[...$('eW').querySelectorAll('[aria-pressed=true]')].map(b=>+b.dataset.w):[];
    if($('eR').checked&&!days.length){er('Pick at least one day of the week.');return}
    if($('eN').value&&$('eN').value<$('eD').value){er('The last day is before the first day.');return}
    if($('eS').value&&$('eE').value&&$('eE').value<=$('eS').value){er('The end time is before the start time.');return}
    Object.assign(o,{type:y,title:val('eT')||(cl?ttl({n:cl,t:(classes().find(c=>c.n===cl)||{}).t})+' '+TYPES[y][0].toLowerCase():TYPES[y][0]),cls:cl,date:$('eD').value,end:$('eN').value,start:$('eS').value,end2:$('eE').value,loc:val('eL'),days,until:$('eU').value,off:y==='school'&&$('eO').checked,notes:val('eX')});
    const id=o.id||nid();const moved=e.id&&e.date!==o.date&&planOf(e.id);put('ev',id,o);cal.d=days.length?cal.d:o.date;return[D.ev[id],moved];
  };
  $('dlg').querySelector('[data-no]').onclick=shut;
  $('dlg').querySelector('[data-ok]').onclick=()=>{const r=save();if(!r)return;shut();draw();if(r[1])toast('Date moved. Rebuild its study plan?','Rebuild',()=>planForm(r[0]));else if(n&&['exam','due'].includes(r[0].type))toast('Saved. Want a study plan for it?','Make a plan',()=>planForm(r[0]));else toast('Saved')};
  $('ePl').onclick=()=>{const r=save();if(r){shut();planForm(r[0])}};
  if(!n){const x=$('eDl');x.onclick=()=>{if(!sure(x,planOf(e.id)?'Tap again. Its study plan goes too.':'Tap again to delete'))return;const p=planOf(e.id);if(p)drop('pl',p.id);drop('ev',e.id);shut();draw()};
    if($('eSk'))$('eSk').onclick=()=>{put('ev',e.id,Object.assign({},e,{skip:(e.skip||[]).concat(d)}));shut();draw();toast('Skipped that day')}}
}
function semForm(){
  const s=sems();const row=x=>`<div class="li" style="display:block"><input class="sN" value="${esc(x.name)}" aria-label="Name" placeholder="Fall 2027"><div class="two" style="margin-top:6px"><input type="date" class="sS" value="${x.start}" aria-label="Starts"><input type="date" class="sE" value="${x.end}" aria-label="Ends"></div></div>`;
  dialog(`<h3>Semester dates</h3><p class="sub">Clear a name to remove a semester.</p><div id="sR">${s.map(row).join('')}</div><div class="row"><button type="button" id="sA">Add semester</button></div><div class="row"><button type="button" class="pri" data-ok>Save</button><button type="button" data-no>Cancel</button></div>`);
  $('sA').onclick=()=>$('sR').insertAdjacentHTML('beforeend',row({name:'',start:'',end:''}));$('dlg').querySelector('[data-no]').onclick=shut;
  $('dlg').querySelector('[data-ok]').onclick=()=>{const l=[...$('sR').children].map(r=>({name:r.querySelector('.sN').value.trim(),start:r.querySelector('.sS').value,end:r.querySelector('.sE').value})).filter(x=>x.name&&x.start&&x.end>x.start);setPrefs({sems:l});cal.sem=null;shut();draw()};
}
async function ics(only){only=typeof only==='function'?only:null;
  const f=(d,t)=>d.replace(/-/g,'')+(t?'T'+t.replace(':','')+'00':''),x=s=>String(s||'').replace(/([\\;,])/g,'\\$1').replace(/\n/g,'\\n'),U=(d,t)=>new Date(d+'T'+t).toISOString().replace(/[-:]|\.\d+/g,''),L=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Study desk//EN'],st=f(today(),'00:00');
  const add=(id,t,d,e,al)=>{L.push('BEGIN:VEVENT','UID:'+id+'@studydesk','DTSTAMP:'+st,'SUMMARY:'+x(t));if(e.start&&e.utc)L.push('DTSTART:'+U(d,e.start),'DURATION:PT1H');else if(e.start){L.push('DTSTART:'+f(d,e.start),'DTEND:'+f(d,e.end2||pad(Math.min(23,+e.start.slice(0,2)+1))+e.start.slice(2)))}else L.push('DTSTART;VALUE=DATE:'+f(d),'DTEND;VALUE=DATE:'+f(plus(e.end||d,1)));if(e.loc)L.push('LOCATION:'+x(e.loc));if(al)L.push('BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+x(t),'TRIGGER:'+(e.start?'PT0S':'PT9H'),'END:VALARM');L.push('END:VEVENT')};
  Object.values(D.ev).forEach(e=>{if(only&&(!only(e)||(e.end||e.date)<today()))return;if((e.days||[]).length){const last=e.until||plus(e.date,180);for(let d=e.date,i=0;d<=last&&i<400;d=plus(d,1),i++)if(on(d).includes(e))add(e.id+d,e.title,d,Object.assign({},e,{end:''}))}else add(e.id,e.title,e.date,e)});
  if(!only)Object.values(D.pl).forEach(p=>p.tasks.forEach(t=>{if(!t.done&&t.d>=today())add(t.id,'Study: '+t.t+' ('+t.m+' min)',t.d,{})}));
  openTd().forEach(t=>{if(only&&!(t.ev&&D.ev[t.ev]&&only(D.ev[t.ev])))return;if(t.d&&t.d>=today())for(let i=0,d=t.d;i<(t.rep==='day'?60:t.rep?20:1);i++,d=plus(d,t.rep==='day'?1:7))add('td'+t.id+i,(t.cls&&!t.t.includes(t.cls)?t.cls+': ':'')+t.t,d,{start:t.at||'',utc:t.ev&&D.ev[t.ev]&&D.ev[t.ev].utc},1)});
  if(TBX()&&!only)TBX().dates(today(),56).forEach(([b,d,s,e],i)=>add('tb'+b.id+d,b.t,d,{start:s,end2:e}));
  L.push('END:VCALENDAR');await saveFile(only?'school-dates.ics':'study-calendar.ics',L.join('\r\n'),'text/calendar');
}
async function saveFile(name,text,type){
  try{const d=typeof claude!=='undefined'?await claude.use('downloads'):null;if(d){await d.save({filename:name,data:new Blob([text],{type})});return true}
    if(typeof claude==='undefined'){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;a.click();return true}toast('Downloads are not available here.')}catch(e){toast('The file was not saved.')}return false}

/* ====================================================================== REMINDERS AND TO-DOS
   One kind of record: t text, cls class, top topic, d date, at time, rep '' | day | week, n note, done time ticked.
   Class, topic, date and time are read from what is typed. Reminders for exams, papers and readings come from the calendar and are saved only once touched. */
const CLSWORDS=[/\bciv(il)?\.? ?pro(cedure)?\b/i,/\bcon(stitutional)?\.? ?law\b/i,/\bcrim(inal)?\.? ?pro(cedure)?\b/i,/\bcrim(inal law)?\b(?! ?pro)/i,/\bcontracts?\b/i,/\bproperty\b/i,/\btorts?\b/i,/\bevidence\b/i,/\b(legal|law) (research|writing)\b/i,/\b(professional responsibility|legal ethics|ethics)\b/i,/\bbus(iness)?\.? ?(orgs?|organizations|associations)\b/i,/\badmin(istrative)?\.? ?law\b/i,/\bwills\b|\btrusts\b/i,/\bfamily law\b/i,/\b(fed(eral)?\.? )?(income )?tax(ation)?\b/i];
/* common topics for each subject in CLSWORDS order, so a new class is sorted before it has any cards */
const TOPICS=['personal jurisdiction,subject matter jurisdiction,diversity jurisdiction,erie,venue,joinder,discovery,summary judgment,claim preclusion,issue preclusion,removal,pleading,class actions','equal protection,due process,commerce clause,first amendment,free speech,free exercise,establishment clause,strict scrutiny,judicial review,dormant commerce clause,separation of powers,standing','miranda,fourth amendment,search and seizure,exclusionary rule,right to counsel,warrant','mens rea,actus reus,homicide,felony murder,manslaughter,self-defense,conspiracy,accomplice liability,burglary,larceny','offer and acceptance,consideration,promissory estoppel,parol evidence,statute of frauds,ucc,breach,expectation damages,unconscionability','adverse possession,easement,future interests,estates in land,landlord-tenant,covenants,zoning,takings,recording act,rule against perpetuities','negligence,duty,causation,proximate cause,strict liability,battery,assault,false imprisonment,products liability,comparative negligence,res ipsa loquitur,defamation,nuisance','hearsay,character evidence,impeachment,best evidence,authentication,relevance,expert testimony,privilege,confrontation clause,present sense impression,excited utterance','memo,appellate brief,bluebook,legal citation','conflict of interest,conflicts of interest,confidentiality,competence,attorney-client privilege,candor,model rules,fee agreement','fiduciary duty,business judgment rule,piercing the veil,partnership,llc,derivative suit','chevron,rulemaking,arbitrary and capricious,apa','intestacy,holographic will,will contest,spendthrift','child custody,alimony,divorce,adoption','capital gains,deductions,gross income,tax basis'].map(l=>l.split(',').map(s=>[s,new RegExp('(^|[^a-z0-9])'+s+'([^a-z0-9]|$)')]).sort((a,b)=>b[0].length-a[0].length));
const DULL=/^(law|laws|legal|rules?|advanced|intro|introduction|seminar|clinic|school|first|second|class|course|study|studies|practice|writing|reading)$/i;
const rx=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
let TOPC=null,TOPk='';
function topicList(){
  const cs=classes(),k=cs.map(c=>c.n).join('|')+allCards().length;if(TOPC&&k===TOPk)return TOPC;const by={};
  allCards().forEach(c=>{const add=(s,w)=>{s=String(s||'').replace(/^\s*(\d+|[IVX]+)[.)]\s*/,'').trim();if(s.length<5||s.length>46||/[?:]|cards$|^Questions you missed|^Which rule|^Terminology|^Start every/.test(s)||DULL.test(s))return;const l=s.toLowerCase(),o=by[l]||(by[l]={s,w,c:new Set(),top:c.sec&&!/cards$/.test(c.sec)?c.sec:s});o.c.add(c.cls);o.w=Math.max(o.w,w)};add(c.sec,2);add(c.t,1)});
  TOPk=k;return TOPC=Object.values(by).map(o=>Object.assign(o,{re:new RegExp('(^|[^a-z0-9])'+rx(o.s.toLowerCase())+'(e?s)?([^a-z0-9]|$)')})).sort((a,b)=>b.s.length-a.s.length||b.w-a.w);
}
function guess(text){
  const cs=classes().filter(c=>!past(c)||deckOf(c.n).length),low=text.toLowerCase();let best='',sc=0,top='';
  cs.forEach(c=>{let s=0;const n=ttl(c).toLowerCase();if(low.includes(n))s=100+n.length;
    if(!s&&CLSWORDS.some(r=>r.test(c.n)&&r.test(text)))s=60;
    const ws=c.n.split(/[^A-Za-z&]+/).filter(w=>w&&!/^(of|and|the|in|to|for|I+|IV|V)$/i.test(w)),ini=ws.filter(w=>w!=='&').map(w=>w[0].toUpperCase()).join('');
    if(!s&&ini.length>1&&(new RegExp('\\b'+ini+'\\b').test(text)||new RegExp('\\b'+ini.split('').join('&')+'\\b').test(text)))s=50;
    if(!s&&ws.some(w=>w.length>4&&!DULL.test(w)&&new RegExp('\\b'+rx(w)+'\\b','i').test(text)))s=40;
    if(!s&&c.prof){const p=c.prof.trim().split(/\s+/).pop();if(p.length>3&&new RegExp('\\b'+rx(p)+'\\b','i').test(text))s=30}
    if(s&&c.on)s+=5;if(s>sc){sc=s;best=c.n}});
  const hit=topicList().find(o=>(best?o.c.has(best)&&o.s.toLowerCase()!==best.toLowerCase():o.c.size===1)&&o.re.test(low));
  if(hit){top=hit.s;if(!best)best=[...hit.c][0]}
  if(!hit){
    const ok=cs.filter(c=>best?c.n===best:c.on),found=[];ok.forEach(c=>CLSWORDS.forEach((r,i)=>{if(!r.test(c.n))return;const w=TOPICS[i].find(o=>o[1].test(low));if(w&&w[0]!==c.n.toLowerCase())found.push([c.n,w[0]])}));
    if(found.length&&found.every(f=>f[0]===found[0][0])){best=found[0][0];top=found[0][1].replace(/^(ucc|apa|llc)$/,x=>x.toUpperCase());top=top[0].toUpperCase()+top.slice(1)}
  }
  return{cls:best,top};
}
const WD='sunday monday tuesday wednesday thursday friday saturday'.split(' '),MO='jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
function readTodo(s){
  let x=' '+s+' ',d='',at='',rep='';const t=today(),lead='(?:\\b(?:due|by|on|before|this)\\s+)*';
  const cut=(re,f)=>{const m=x.match(new RegExp(re,'i'));if(m&&f(m)!==false)x=x.replace(m[0],' ')};
  const wd=w=>WD.findIndex(y=>y.startsWith(w.toLowerCase().slice(0,3))),WR='(sunday|monday|tuesday|wednesday|thursday|friday|saturday|mon|tues?|wed|thurs?|fri)s?';
  const ahead=i=>plus(t,((i-dt(t).getDay()+7)%7)||7);
  const setT=(h,m,ap)=>{h=+h;m=+(m||0);if(h>23||m>59||(ap&&(h>12||!h)))return false;if(ap)h=h%12+(/p/i.test(ap)?12:0);else if(h<8)h+=12;at=pad(h)+':'+pad(m)};
  cut('\\bevery\\s+'+WR+'\\b',m=>{rep='week';d=ahead(wd(m[1]))});
  if(!rep)cut('\\b(?:every ?day|daily|each day)\\b',()=>{rep='day';d=t});
  if(!rep)cut('\\b(?:every week|weekly)\\b',()=>{rep='week'});
  cut('(?:\\b(?:at|by)\\s+|@\\s*)?\\b(\\d{1,2})(?::(\\d\\d))?\\s*(am|pm|a\\.m\\.|p\\.m\\.)(?![a-z])',m=>setT(m[1],m[2],m[3]));
  if(!at)cut('(?:\\bat\\s+|@\\s*)(\\d{1,2})(?::(\\d\\d))?(?![\\d/:.-])\\b',m=>setT(m[1],m[2]));
  if(!at)cut('(?:\\b(?:at|by)\\s+)?\\bnoon\\b',()=>{at='12:00'});
  if(!d||rep==='week'&&!d){
    cut(lead+'\\btonight\\b',()=>{d=t;at=at||'20:00'});
    if(!d)cut(lead+'\\btoday\\b',()=>{d=t});
    if(!d)cut(lead+'\\b(?:tomorrow|tmrw|tmr)\\b',()=>{d=plus(t,1)});
    if(!d)cut('\\bin\\s+(\\d{1,2})\\s+(day|week)s?\\b',m=>{d=plus(t,m[1]*(/w/i.test(m[2])?7:1))});
    if(!d)cut(lead+'\\bnext week\\b',()=>{d=plus(weekStart(t),8)});
    if(!d)cut(lead+'\\bnext\\s+'+WR+'\\b',m=>{d=plus(weekStart(t),7+wd(m[1]))});
    if(!d)cut(lead+'\\b'+WR+'\\b',m=>{d=ahead(wd(m[1]))});
    const day=(mo,n,y)=>{if(mo<0||mo>11||n<1||n>31)return false;y=y?+(String(y).length===2?'20'+y:y):+t.slice(0,4);let r=iso(new Date(y,mo,n,12));if(+r.slice(8)!==+n)return false;if(r<t&&y===+t.slice(0,4))r=iso(new Date(y+1,mo,n,12));d=r};
    if(!d)cut(lead+'\\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(20\\d\\d))?\\b',m=>day(MO.indexOf(m[1].toLowerCase()),+m[2],m[3]));
    if(!d)cut(lead+'\\b(\\d{1,2})/(\\d{1,2})(?:/(\\d{2,4}))?\\b',m=>day(m[1]-1,+m[2],m[3]));
  }
  if(at&&!d){const n=NOW();d=pad(n.getHours())+':'+pad(n.getMinutes())<at?t:plus(t,1)}
  if(rep&&!d)d=t;
  x=x.replace(/^\s*(?:please\s+)?remind me (?:to|about|that)?\s*/i,'').replace(/\s+/g,' ').replace(/\s+([,.;])/g,'$1').replace(/^[\s,;.-]+|[\s,;-]+$|\s+(?:due|by|on|at)$/gi,'').trim()||s.trim();
  return{t:x[0]?x[0].toUpperCase()+x.slice(1):'',d,at,rep};
}
const autoOn=()=>prefs().autoRem!==0;
function autoTodos(){
  if(!autoOn())return[];const t=today(),o=[];
  Object.values(D.ev).forEach(e=>{if((e.days||[]).length||e.date<t||e.done)return;
    const L={exam:[[14,'2 weeks until '],[7,'1 week until '],[1,'1 day until ']],due:[[7,'1 week until due: '],[2,'2 days until due: '],[1,'1 day until due: ']],reading:[[1,'Read: ']]}[e.type]||e.rm||[];
    L.forEach(([n,w,at])=>{let d=plus(e.date,-n);if(d<t){if(e.type!=='reading')return;d=t}const id='a_'+e.id+'_'+n;if(!D.td[id])o.push({id,auto:1,ev:e.id,t:e.rm&&!['exam','due','reading'].includes(e.type)?w:w+e.title,cls:e.cls||'',d,at:at||''})})});
  return o;
}
/* important notes, planning check-ins and contacts add their own reminders to the same list */
const moreTd=()=>!window.WEB?[]:[window.IMP,window.PLAN,window.CONT].flatMap(m=>{try{return m?m.todos():[]}catch(e){console.error(e);return[]}});
const todos=()=>Object.values(D.td).filter(x=>!x.gone).concat(autoTodos(),moreTd());
const tdOf=id=>D.td[id]||autoTodos().concat(moreTd()).find(x=>x.id===id);
const tdSort=(a,b)=>{const k=x=>(x.d||'9999')+(x.at||'99');return k(a)<k(b)?-1:k(a)>k(b)?1:(a.ts||0)-(b.ts||0)};
const openTd=()=>todos().filter(x=>!x.done).sort(tdSort);
const tdOn=d=>todos().filter(x=>x.d===d).sort(tdSort);
const tdColor=x=>x.cls?color(x.cls):'#6a5f7d';
const dayWord=d=>{const n=gap(today(),d);return n===0?'Today':n===1?'Tomorrow':n===-1?'Yesterday':n>1&&n<7?nice(d,{weekday:'long'}):nice(d)};
function tdRow(x,o){
  o=o||{};const late=!x.done&&x.d&&x.d<today(),bits=[];
  if(x.d&&!o.noDate)bits.push(`<span class="${late?'late':''}">${dayWord(x.d)}${x.at?', '+clock(x.at):''}</span>`);else if(x.at)bits.push(clock(x.at));
  if(x.cls&&!o.noCls)bits.push(esc(nm(x.cls)));if(x.top)bits.push(`<span class="topic">${esc(x.top)}</span>`);if(x.rep)bits.push(x.rep==='day'?'Every day':'Every week');if(x.auto)bits.push(x.src||'From your calendar');
  return `<div class="swr" data-sw="td"><div class="li td${x.done?' done':''}" style="--c:${tdColor(x)}"><input type="checkbox" class="rb" data-k="tdx" data-id="${esc(x.id)}" ${x.done?'checked':''} aria-label="Done: ${esc(x.t)}"><button class="tx" data-k="tde" data-id="${esc(x.id)}"><b>${esc(x.t)}</b><small>${bits.join(' · ')}</small>${x.n?`<small>${esc(x.n)}</small>`:''}</button></div></div>`;
}
let tdD={t:'',cls:null},tdF='open';
function tdGuess(){const r=readTodo(tdD.t),g=guess(tdD.t);return Object.assign(r,{cls:tdD.cls==null?g.cls:tdD.cls,top:tdD.cls==null||tdD.cls===g.cls?g.top:''})}
function tdHint(){
  if(!tdD.t.trim())return tdD.cls?`<span class="chipc" style="--c:${color(tdD.cls)}">${esc(nm(tdD.cls))}</span>`:'Name the class, topic or day and it sorts itself out.';
  const g=tdGuess();return `<label class="chipc" style="--c:${g.cls?color(g.cls):'#6a5f7d'}"><select data-tdc aria-label="Class">${clsOpts(g.cls,'No class')}</select></label>${g.top?`<span class="chipc" style="--c:${color(g.cls)}">${esc(g.top)}</span>`:''}${g.d?`<span>${dayWord(g.d)}${g.at?', '+clock(g.at):''}</span>`:'<span>No date</span>'}${g.rep?`<span>${g.rep==='day'?'Every day':'Every week'}</span>`:''}`;
}
const tdAdd=()=>`<form class="tdadd"><div class="row" style="margin:0;flex-wrap:nowrap"><input class="tdq" value="${esc(tdD.t)}" placeholder="Add a to-do or reminder" aria-label="Add a to-do or reminder" autocomplete="off" enterkeyhint="done"><button class="pri">Add</button></div><div class="tdh">${tdHint()}</div></form>`;
document.addEventListener('input',e=>{
  const f=e.target.closest&&e.target.closest('.tdadd');if(!f)return;
  if(e.target.dataset.tdc!=null)tdD.cls=e.target.value;else tdD.t=e.target.value;f.querySelector('.tdh').innerHTML=tdHint();
});
document.addEventListener('submit',e=>{
  if(!e.target.matches('.tdadd'))return;e.preventDefault();if(!tdD.t.trim()){e.target.querySelector('.tdq').focus();return}
  const g=tdGuess(),id=nid();put('td',id,g);tdD={t:'',cls:null};draw();const q=$('v-'+view).querySelector('.tdq');if(q&&!(window.MENU&&$('msh')&&$('msh').open))q.focus({preventScroll:true});
  toast((g.cls?'Added to '+nm(g.cls):'Added')+(g.d?', '+dayWord(g.d)+(g.at?' at '+clock(g.at):''):''),'Undo',()=>{drop('td',id);draw()});
});
function tdTick(id,on){
  const x=tdOf(id);if(!x)return;const was=Object.assign({},x),fresh=!D.td[id];
  if(on&&x.rep){let d=x.d||today();do{d=plus(d,x.rep==='day'?1:7)}while(d<=today());put('td',id,Object.assign({},x,{d}));toast('Done. Next one: '+dayWord(d),'Undo',()=>{put('td',id,was);bump({task:-1});draw()})}
  else{put('td',id,Object.assign({},x,{done:on?Date.now():0}));if(on)toast('Done','Undo',()=>{fresh?drop('td',id):put('td',id,was);bump({task:-1});draw()})}
  bump({task:on?1:-1});draw();
}
function tdKill(id){const x=tdOf(id);if(!x)return;const was=Object.assign({},x);if(x.auto)put('td',id,Object.assign({},x,{gone:1}));else drop('td',id);draw();toast('Deleted','Undo',()=>{x.auto?drop('td',id):put('td',id,was);draw()})}
function tdForm(x){
  dialog(`<h3>Edit to-do</h3><label for="tT">What</label><input id="tT" value="${esc(x.t)}" autocomplete="off"><label for="tC">Class</label><select id="tC">${clsOpts(x.cls,'No class')}</select><div class="two"><div><label for="tD">Date</label><input type="date" id="tD" value="${x.d||''}"></div><div><label for="tA">Remind me at</label><input type="time" id="tA" value="${x.at||''}"></div></div><label for="tR">Repeat</label><select id="tR">${[['','Never'],['day','Every day'],['week','Every week']].map(([v,l])=>`<option value="${v}" ${v===(x.rep||'')?'selected':''}>${l}</option>`).join('')}</select><label for="tN">Notes</label><textarea id="tN" rows="2">${esc(x.n||'')}</textarea><div class="row"><button type="button" class="pri" data-ok>Save</button><button type="button" data-no>Cancel</button><button type="button" id="tX">Delete</button></div>`);
  const q=s=>$('dlg').querySelector(s);q('[data-no]').onclick=shut;$('tX').onclick=()=>{shut();tdKill(x.id)};
  q('[data-ok]').onclick=()=>{const t=val('tT');if(!t){$('tT').focus();return}const at=$('tA').value,rep=$('tR').value,c=$('tC').value;put('td',x.id,Object.assign({},x,{t,cls:c,top:c===x.cls?x.top||'':'',at,rep,d:$('tD').value||(at||rep?today():''),n:val('tN')}));shut();draw();toast('Saved')};
}
function todoView(){
  const t=today(),all=todos(),op=openTd(),F={today:op.filter(x=>x.d&&x.d<=t),open:op.filter(x=>!x.auto||x.d<=plus(t,14)),done:all.filter(x=>x.done).sort((a,b)=>b.done-a.done).slice(0,80)};if(CF.todo)for(const k in F)F[k]=F[k].filter(x=>x.cls===CF.todo);const l=F[tdF],by={};
  l.forEach(x=>(by[x.cls||'']=by[x.cls||'']||[]).push(x));
  const names=byName(classes().filter(c=>by[c.n]||(tdF==='open'&&c.on&&!past(c)&&(!CF.todo||c.n===CF.todo)))).map(c=>c.n);Object.keys(by).forEach(n=>{if(n&&!names.includes(n))names.push(n)});names.sort((a,b)=>!!by[b]-!!by[a]);if(!CF.todo&&(by['']||tdF==='open'))names.push('');
  return `<div class="panel" style="margin-bottom:14px">${tdAdd()}</div><div class="tdf">${[['open','To do'],['today','Today'],['done','Done']].map(([k,n])=>`<button data-k="tdf" data-v="${k}" aria-pressed="${tdF===k}"><b>${F[k].length}</b>${n}</button>`).join('')}</div>
  ${names.length?`<div class="tdls">${names.map(n=>{const r=by[n]||[];return `<section class="tdl" style="--c:${n?color(n):'#6a5f7d'}"><header><h3>${esc(nm(n)||'Everything else')}</h3><span>${r.length||''}</span>${tdF==='open'?`<button data-k="tdc" data-c="${esc(n)}" aria-label="Add to ${esc(nm(n)||'Everything else')}">+</button>`:''}</header>${r.map(x=>tdRow(x,{noCls:1})).join('')||'<div class="emp">All clear</div>'}</section>`}).join('')}</div>`:`<div class="emp">${tdF==='done'?'Nothing ticked off yet.':'Nothing due today.'}</div>`}
  <div class="panel" style="margin-top:14px"><label class="ck1"><input type="checkbox" data-k="tda" ${autoOn()?'checked':''}> Make reminders from my exams, papers and readings</label>${'Notification' in window&&window.WEB?(Notification.permission==='granted'?'<p class="sub">Timed reminders pop up on this device while the site is open.</p>':Notification.permission==='default'?'<div class="row"><button class="sm" data-k="tdn">Pop up timed reminders on this device</button></div>':''):''}<p class="sub">To get alerts when the site is closed, send them to your phone’s calendar.</p><div class="row"><button class="sm" data-k="ics">Export to phone calendar</button></div></div>`;
}
function todoPanel(only){
  const t=today(),l=openTd().filter(x=>!only||x.cls===only).filter(x=>!x.auto||x.d<=plus(t,7)),s=l.slice(0,6);
  return `<div class="panel tdp"><div class="vh" style="margin-bottom:8px;align-items:center"><h3 style="margin:0">Reminders and to-dos</h3><button class="sm" data-k="tdv">See all${l.length>6?' '+l.length:''}</button></div>${tdAdd()}${s.map(x=>tdRow(x)).join('')}</div>`;
}
/* a timed reminder shows on screen when its minute comes, once per device */
let rung={};try{rung=JSON.parse(localStorage.getItem('lb_rung')||'{}')}catch(e){}
function ring(){
  const n=NOW(),t=today(),hm=pad(n.getHours())+':'+pad(n.getMinutes()),hush=window.OFF&&OFF.quiet();/* while school is shut down nothing rings; what came in is listed when it opens again */
  todos().forEach(x=>{if(x.done||x.gone||!x.at||x.d!==t||x.at>hm||mins(hm)-mins(x.at)>60||rung[x.id]===t+x.at)return;
    rung[x.id]=t+x.at;for(const k in rung)if(!tdOf(k))delete rung[k];try{localStorage.setItem('lb_rung',JSON.stringify(rung))}catch(e){}
    if(hush)return;toast('Reminder: '+x.t,'Done',()=>tdTick(x.id,true));
    try{if('Notification' in window&&Notification.permission==='granted')new Notification(x.t,{body:nm(x.cls)||'Study Desk',tag:x.id})}catch(e){}});
}
setInterval(ring,20000);setTimeout(ring,4000);

/* ---------- study plans ---------- */
const GO={cards:c=>'cards:'+c,quiz:c=>LB.cards().some(x=>x.cls===c)?'quiz:'+c:'',write:c=>window.hasHub(c)?'write:'+c:''};
function busyOn(d){return on(d).reduce((n,e)=>n+(e.start&&e.end2?mins(e.end2)-mins(e.start):0),0)}
function roomOn(d,o,skip){if(!o.days.includes(dt(d).getDay())||offDay(d)&&!(o.ev.type==='exam'&&Object.values(D.ev).some(e=>e.off&&e.date<=d&&(e.end||e.date)>=d)&&!Object.values(D.ev).some(e=>e.type==='off'&&e.date<=d&&(e.end||e.date)>=d)))return 0;
  const b=busyOn(d);let m=o.min;if(b>480)m*=.4;else if(b>300)m*=.65;const used=tasksOn(d).reduce((n,[p,t])=>n+(p.id===skip?0:t.m),0);return Math.floor(Math.min(m,prefs().maxDay-used)/5)*5}
function topicsFor(cls){const s=[];deckOf(cls).forEach(c=>{if(c.sec&&!c.miss&&!s.includes(c.sec)&&!/cards$|^Which rule|^Terminology|^Start every/.test(c.sec))s.push(c.sec)});return s}
function build(o){
  const T=[],ev=o.ev,c=ev.cls||'',days=[];const old=planOf(ev.id);
  for(let d=o.start;d<ev.date;d=plus(d,1)){const r=roomOn(d,o,old&&old.id);if(r>=15)days.push({d,r,f:r})}
  const N=days.length;if(!N)return{T,phases:[],N};
  const add=(i,t,m,k,go)=>{const x=days[clamp(i,0,N-1)];m=Math.max(10,Math.round(m/5)*5);if(x.f<m)m=Math.max(10,x.f);x.f-=m;T.push({id:nid()+T.length,d:x.d,t,m,k,go:go||''})};
  const phases=[],ph=(n,a,b)=>{if(b>=a&&days[a])phases.push([n,days[a].d,days[Math.min(b,N-1)].d])};
  if(ev.type==='exam'){
    const cut=plus(ev.date,-28);let s=days.findIndex(x=>x.d>=cut);if(s<0)s=N;if(gap(o.start,ev.date)<=42)s=0;
    /* keep-up phase: from day one until four weeks out, tied to the class timetable */
    if(s>0){
      ph('Keep up each week',0,s-1);const meets=d=>on(d).some(e=>e.type==='class'&&e.cls===c);let wk={};
      days.slice(0,s).forEach((x,i)=>{const w=weekStart(x.d);(wk[w]=wk[w]||[]).push(i)});
      const timetabled=Object.values(D.ev).some(e=>e.type==='class'&&e.cls===c);
      Object.keys(wk).forEach(w=>{const l=wk[w],end=l[l.length-1];
        if(timetabled){let m=[];for(let k=0;k<7;k++)if(meets(plus(w,k)))m.push(plus(w,k));
          m.forEach(d=>{let i=-1;days.forEach((x,j)=>{if(x.d<d&&j<s&&gap(x.d,d)<=3)i=j});if(i>=0)add(i,`Read and brief for ${DOW[dt(d).getDay()]} class`,o.min*.6,'read');const j=days.findIndex(x=>x.d>=d);if(j>=0&&j<s&&gap(d,days[j].d)<=2)add(j,`Clean up ${DOW[dt(d).getDay()]} class notes`,20,'notes')})
          if(!m.length)return}
        else l.slice(0,-1).slice(0,2).forEach(i=>add(i,'Read and brief this week’s cases',o.min*.6,'read'));
        add(end,'Add this week to your outline',35,'outline');add(end,'Turn this week’s rules into flash cards, then study them',20,'cards',GO.cards(c))});
    }
    const n=N-s;if(n>0){
      const t=o.topics.length?o.topics:topicsFor(c);const top=t.length?t:Array.from({length:clamp(Math.round(n/3),1,8)},(_,i)=>'part '+(i+1)+' of your outline');
      let fin=n>=10?2:n>=3?1:0,sim=n>=6?Math.max(1,Math.round(n*.18)):0,learn=Math.max(1,Math.round((n-fin-sim)*.6)),drill=n-fin-sim-learn;if(drill<0)drill=0;
      let a=s;ph('Learn the rules',a,a+learn-1);
      top.forEach((x,i)=>{const at=a+Math.min(learn-1,Math.floor(i*learn/top.length)),share=Math.max(1,Math.ceil(top.length/learn));add(at,'Learn and outline: '+x,Math.min(60,o.min*.6/share),'learn');
        [2,6,13].forEach(g=>{const j=days.findIndex(y=>y.d>=plus(days[at].d,g));if(j>0&&j<N-1&&days[j].f>=10&&j>at)add(j,'Quick recall: '+x,10,'recall')})});
      a+=learn;if(drill){ph('Drill questions',a,a+drill-1);for(let i=0;i<drill;i++){const x=top[i%top.length];if(i%3===2)add(a+i,'Timed essay: '+x,o.min*.6,'write',GO.write(c));else add(a+i,'Practice questions: '+x,o.min*.55,'quiz',GO.quiz(c))}a+=drill}
      if(sim){ph('Practice exams',a,a+sim-1);for(let i=0;i<sim;i++)i%2?add(a+i,'Grade your practice exam and fix the weak spots',o.min*.7,'fix'):add(a+i,'Full practice exam under exam conditions',o.min*.85,'sim',GO.write(c)||GO.quiz(c));a+=sim}
      if(fin){ph('Final review',a,N-1);if(fin>1)add(a,'Write your rule sheet from memory, then check it',o.min*.6,'final');add(N-1,'Light review, pack your exam things, sleep early',30,'final')}
      for(let i=s;i<N;i++)if(days[i].f>=10)add(i,'Flash cards',Math.min(20,days[i].f),'cards',GO.cards(c));
    }
  }else if(ev.type==='due'){
    const st=[['Pin down the assignment and your question',.06],['Research and take notes',.3],['Outline the argument',.14],['Write the draft',.3],['Revise for structure and analysis',.12],['Cite-check and proofread',.08]];
    let x=0;st.forEach(([n,w],i)=>{const a=Math.min(N-1,Math.floor(x*N));x+=w;let b=Math.max(a,Math.ceil(x*N)-1);b=Math.min(b,N-1);let any=false;for(let j=a;j<=b;j++)if(days[j].f>=15){any=true;add(j,n,Math.min(days[j].f,o.min*(N<6?.4:1)),'paper')}if(!any)add(a,n,20,'paper');ph(n,a,b)});
  }else{const parts=Math.min(N,5);for(let i=0;i<parts;i++)add(Math.floor(i*N/parts),`${ev.title}: part ${i+1} of ${parts}`,o.min*.8,'read')}
  const ord=['read','learn','quiz','write','sim','fix','paper','outline','notes','final','recall','cards'];T.sort((p,q)=>p.d<q.d?-1:p.d>q.d?1:ord.indexOf(p.k)-ord.indexOf(q.k));
  return{T,phases,N};
}
function planForm(ev){
  const old=planOf(ev.id),p=prefs(),o=Object.assign({min:p.planMin,days:p.days.slice(),topics:[],start:today()},old&&old.o||{});o.ev=ev;if(!old&&o.start>=ev.date)o.start=today();if(old)o.start=today();
  const tp=(o.topics.length?o.topics:topicsFor(ev.cls)).join('\n');
  dialog(`<h3>Study plan: ${esc(ev.title)}</h3><p class="sub">${nice(ev.date,{weekday:'long',month:'long',day:'numeric'})}, ${pl(Math.max(0,gap(today(),ev.date)),'day')} away.${old?' This replaces the days still ahead in your current plan.':''}</p><div class="two"><div><label for="lS">Day one</label><input type="date" id="lS" value="${o.start}" max="${plus(ev.date,-1)}"></div><div><label for="lM">Minutes a day</label><select id="lM">${[30,45,60,90,120,150,180,240].map(m=>`<option value="${m}" ${m===o.min?'selected':''}>${dur(m)}</option>`).join('')}</select></div></div><span class="fl">Days you can study</span><div class="wdays" id="lD">${DOW.map((x,i)=>`<button type="button" data-w="${i}" aria-pressed="${o.days.includes(i)}">${x}</button>`).join('')}</div>${ev.type==='exam'?`<label for="lT">Topics on the exam, one per line</label><textarea id="lT" rows="5" placeholder="Leave empty if you don’t know them yet">${esc(tp)}</textarea>`:''}<div id="lP" style="margin-top:14px"></div><div class="row"><button type="button" class="pri" data-ok>Start this plan</button><button type="button" data-no>Not now</button></div>`,{k:'plan',a:[ev.id]});
  let r;const show=()=>{o.start=$('lS').value||today();if(o.start<today())o.start=today();o.min=+$('lM').value;o.days=[...$('lD').querySelectorAll('[aria-pressed=true]')].map(b=>+b.dataset.w);o.topics=$('lT')?$('lT').value.split('\n').map(s=>s.trim()).filter(Boolean):[];r=build(o);
    const tot=r.T.reduce((n,t)=>n+t.m,0);$('dlg').querySelector('[data-ok]').disabled=!r.T.length;
    $('lP').innerHTML=r.T.length?`<div class="panel"><b>${pl(r.N,'study day')}, about ${dur(Math.round(tot/30)*30)} in all</b><p class="sub" style="margin:4px 0 8px">Busy days get less, and days off stay empty.</p>${r.phases.map(([n,a,b])=>`<div class="li"><span class="when" style="width:118px">${nice(a,{month:'short',day:'numeric'})}${b!==a?' to '+nice(b,{month:'short',day:'numeric'}):''}</span><div class="tx">${esc(n)}</div></div>`).join('')}<b style="display:block;margin-top:12px">Your first days</b>${[...new Set(r.T.map(t=>t.d))].slice(0,3).map(d=>`<div class="li"><span class="when" style="width:118px">Day ${gap(o.start,d)+1}, ${nice(d,{month:'short',day:'numeric'})}</span><div class="tx">${r.T.filter(t=>t.d===d).map(t=>esc(t.t)+` <small style="display:inline">${t.m} min</small>`).join('<br>')}</div></div>`).join('')}</div>`:`<p class="err">There is no free study day between then and ${nice(ev.date)}. Add more days of the week or start sooner.</p>`};
  ['lS','lM'].forEach(i=>$(i).onchange=show);if($('lT'))$('lT').onchange=show;$('lD').onclick=e=>{const b=e.target.closest('button');if(b){b.setAttribute('aria-pressed',b.getAttribute('aria-pressed')!=='true');show()}};show();
  $('dlg').querySelector('[data-no]').onclick=()=>{shut();draw()};
  $('dlg').querySelector('[data-ok]').onclick=()=>{show();if(!r.T.length)return;const keep=old?old.tasks.filter(t=>t.done):[];const id=old?old.id:nid();put('pl',id,{ev:ev.id,cls:ev.cls,title:ev.title,date:ev.date,day1:old&&keep.length?old.day1:o.start,o:{min:o.min,days:o.days,topics:o.topics,start:o.start},phases:r.phases,tasks:keep.concat(r.T)});setPrefs({planMin:o.min,days:o.days});shut();cal.d=r.T[0].d;go('calendar');toast('Your plan is on the calendar. Day one is '+nice(r.T[0].d)+'.')};
}
function planView(id){
  const p=D.pl[id];if(!p)return;const t=today(),late=p.tasks.filter(x=>!x.done&&x.d<t),f=p.tasks.filter(x=>x.d>=t),old=p.tasks.filter(x=>x.done&&x.d<t);let h='',ld='';
  f.forEach(x=>{if(x.d!==ld){ld=x.d;h+=`<h4 style="margin:16px 0 0;font-size:16px">${nice(x.d)}</h4>`}h+=taskRow(p,x)});
  dialog(`<h3>${esc(p.title)}</h3><p class="sub">${p.tasks.filter(x=>x.done).length} of ${p.tasks.length} done. ${nice(p.date)}, ${pl(Math.max(0,gap(t,p.date)),'day')} to go.</p><div class="row"><button type="button" class="sm" id="pR">Rebuild</button><button type="button" class="sm" id="pD">Delete plan</button><button type="button" class="sm" data-ok>Close</button></div>${late.length?`<div class="panel" style="margin-top:14px"><b>${pl(late.length,'task')} behind</b><div class="row"><button type="button" class="pri" data-k="catch" data-id="${esc(id)}">Catch me up</button></div>${late.map(x=>taskRow(p,x,1)).join('')}</div>`:''}${h||'<div class="emp">Nothing left ahead.</div>'}${old.length?`<details style="margin-top:14px"><summary>${pl(old.length,'finished task')}</summary>${old.map(x=>taskRow(p,x,1)).join('')}</details>`:''}`);
  $('dlg').querySelector('[data-ok]').onclick=shut;$('pR').onclick=()=>{const e=D.ev[p.ev];if(e){shut();planForm(e)}};const b=$('pD');b.onclick=()=>{if(sure(b,'Tap again to delete')){drop('pl',id);shut();draw()}};
}
function catchUp(id){
  const p=D.pl[id],t=today(),o=Object.assign({},p.o,{ev:D.ev[p.ev]||{type:'exam'}}),late=p.tasks.filter(x=>!x.done&&x.d<t&&x.k!=='recall'&&x.k!=='cards');
  p.tasks=p.tasks.filter(x=>x.done||x.d>=t);const ds=[];for(let d=t;d<p.date;d=plus(d,1))if(o.days.includes(dt(d).getDay())&&roomOn(d,o,p.id)>0)ds.push(d);
  if(!ds.length)for(let d=t;d<p.date;d=plus(d,1))ds.push(d);
  if(!ds.length){toast('The date has passed, so there is nowhere to move them.');return}
  const load=d=>p.tasks.reduce((n,x)=>n+(x.d===d&&!x.done?x.m:0),0);let from=0;
  late.forEach(x=>{let i=ds.findIndex((d,j)=>j>=from&&load(d)+x.m<=o.min*1.35);if(i<0)i=ds.reduce((b,d,j)=>load(d)<load(ds[b])?j:b,0);else from=i;p.tasks.push(Object.assign(x,{d:ds[i]}))});
  p.tasks.sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:0);put('pl',id,p);shut();draw();toast(late.length?pl(late.length,'task')+' moved into the days ahead.':'Old reviews cleared. You are caught up.');
}

/* ====================================================================== TODAY */
DRAW.today=function(){
  const t=today(),h=NOW().getHours(),cs=classes(),act=cs.filter(c=>c.on),due=dueCount(),nl=newLeft(),ev=on(t),ts=tasksOn(t),late=[];
  Object.values(D.pl).forEach(p=>p.tasks.forEach(x=>{if(!x.done&&x.d<t)late.push([p,x])}));
  const lg=dayLog(t),done=Math.round(lg.min||0),goal=prefs().goal,left=ts.filter(x=>!x[1].done).length,run=LB.running(),up=upcoming(4);
  const line=run?'You have a quiz in progress.':late.length?pl(late.length,'task')+' slipped. One tap moves them forward.':left?pl(left,'study task')+' on your plan today.':due?pl(due,'card')+' ready for review.':up.length?'Next big date: '+up[0].title+', '+(gap(t,up[0].date)<=0?'today':'in '+pl(gap(t,up[0].date),'day'))+'.':'Add a date or start a few cards.';
  if(!cs.length)return firstRun();
  if(window.HOME&&LIBON())return HOME.today({head:`<h2>${h<12?'Good morning':h<18?'Good afternoon':'Good evening'}</h2><p>${esc(line)}</p>`,stats:`<div class="stats"><div><b>${streak()}</b><span>day streak</span></div><div><b>${done}</b><span>of ${goal} min</span></div><div><b>${lg.cards||0}</b><span>cards today</span></div></div>`,btns:`<div class="row"><button data-t="five" class="start">${lg.five?'Do 5 more minutes':'Start today’s 5 minutes'}</button>${run?'<button data-t="quiz">Finish your quiz</button>':''}<button data-t="cards">Study ${due+nl?'today’s cards':'cards'}</button><button data-t="timer">${TM.done?'Time is up':tmOn()?'Timer running':'Start a timer'}</button></div>`,books:`<p class="goldn">${freeNote()?freeNote()+'. ':''}Each book turns gold as you learn its cards.</p>${shelves()}`,notice:SDX()?SDX().notice():'',quote:()=>window.QT?QT.card():'',quick:()=>WEB.pages.quick(),day:()=>`<div class="panel"><div class="vh" style="margin-bottom:4px;align-items:center"><h3 style="margin:0">${nice(t,{weekday:'long',month:'long',day:'numeric'})}</h3><button class="sm" data-k="add" data-d="${t}">Add</button></div>${late.length?`<div class="row" style="margin:6px 0">${[...new Set(late.map(x=>x[0]))].map(p=>`<button class="sm pri" data-k="catch" data-id="${esc(p.id)}">Catch me up: ${esc(p.title)}</button>`).join('')}</div>`:''}${ev.map(e=>evRow(e,t)).join('')}${ts.map(([p,x])=>taskRow(p,x)).join('')}<div class="li"><span class="when">Cards</span><div class="tx"><b>${due?pl(due,'card')+' due':'No reviews due'}</b><small>${nl?'and up to '+nl+' new':'New cards are done for today'}</small></div>${due+nl?'<button class="sm" data-t="cards">Start</button>':''}</div></div>`,blocks:()=>TBX()?TBX().todayPanel():'',todo:todoPanel,weak:weakPanel,up:()=>`<div class="panel"><h3>Coming up</h3>${up.map(cdRow).join('')||'<div class="emp">Put in your exams and due dates, and each one gets a countdown and a study plan.<br><button class="pri" data-k="add">Add a date</button></div>'}</div>`,tom:tomorrow});
  return `<div class="shelf"><div class="top"><div><h2>${h<12?'Good morning':h<18?'Good afternoon':'Good evening'}</h2><p>${esc(line)}</p></div><div class="stats"><div><b>${streak()}</b><span>day streak</span></div><div><b>${done}</b><span>of ${goal} min</span></div><div><b>${lg.cards||0}</b><span>cards today</span></div></div></div><div class="row"><button data-t="five" class="start">${lg.five?'Do 5 more minutes':'Start today’s 5 minutes'}</button>${run?'<button data-t="quiz">Finish your quiz</button>':''}<button data-t="cards">Study ${due+nl?'today’s cards':'cards'}</button><button data-t="timer">${TM.done?'Time is up':tmOn()?'Timer running':'Start a timer'}</button></div><p class="goldn">${freeNote()?freeNote()+'. ':''}Each book turns gold as you learn its cards.</p>${shelves()}</div>${window.QT?QT.card():''}${SDX()?SDX().notice():''}${LIBON()?WEB.pages.quick():''}
  <div class="g2"><div><div class="panel"><div class="vh" style="margin-bottom:4px;align-items:center"><h3 style="margin:0">${nice(t,{weekday:'long',month:'long',day:'numeric'})}</h3><button class="sm" data-k="add" data-d="${t}">Add</button></div>${late.length?`<div class="row" style="margin:6px 0">${[...new Set(late.map(x=>x[0]))].map(p=>`<button class="sm pri" data-k="catch" data-id="${esc(p.id)}">Catch me up: ${esc(p.title)}</button>`).join('')}</div>`:''}${ev.map(e=>evRow(e,t)).join('')}${ts.map(([p,x])=>taskRow(p,x)).join('')}<div class="li"><span class="when">Cards</span><div class="tx"><b>${due?pl(due,'card')+' due':'No reviews due'}</b><small>${nl?'and up to '+nl+' new':'New cards are done for today'}</small></div>${due+nl?'<button class="sm" data-t="cards">Start</button>':''}</div></div>${TBX()?TBX().todayPanel():''}${todoPanel()}${weakPanel()}</div>
  <div><div class="panel"><h3>Coming up</h3>${up.map(cdRow).join('')||'<div class="emp">Put in your exams and due dates, and each one gets a countdown and a study plan.<br><button class="pri" data-k="add">Add a date</button></div>'}</div>${tomorrow()}</div></div>`;
};
/* emblems and cover styles for the books. A class gets one from its name until the student picks another */
const EMB={scales:'<path d="M12 4v16M8 20h8M5 7h14M5 7l-2.500 6h5zM19 7l-2.500 6h5z"/>',court:'<path d="M3 9.500 12 4l9 5.500zM5.500 10v7M10 10v7M14 10v7M18.500 10v7M3.500 20h17"/>',pen:'<path d="M4 20l1.500-5L16 4.500l3.500 3.500L9 18.500zM13 20h7"/>',house:'<path d="M4 11.500 12 4l8 7.500M6 10v10h12V10M10 20v-6h4v6"/>',bolt:'<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>',print:'<path d="M6 18c1.500-3 1-6 1.500-8a4.600 4.600 0 0 1 9 0c.4 3 0 6-1 9M9.500 20c1.500-3.500 1.500-6.500 2-10M13 20.500c1-3 1.300-5 1.200-8"/>',scroll:'<path d="M7 4h11v13a3 3 0 0 1-3 3H6a3 3 0 0 0 3-3V6a2 2 0 0 0-4 0v2h4M12 9h3.500M12 12.500h3.500"/>',glass:'<circle cx="10.500" cy="10.500" r="6"/><path d="m15 15 5.500 5.500"/>',shake:'<path d="M3 8l4-2 5 2 5-2 4 2v7l-3 1-5 4-6-4-4-1zM12 8l-3 4 2 1.500 3-2 4 4"/>',mic:'<path d="M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21M8.500 21h7"/>',globe:'<circle cx="12" cy="12" r="8.500"/><path d="M3.500 12h17M12 3.500c5 5 5 12 0 17M12 3.500c-5 5-5 12 0 17"/>',leaf:'<path d="M5 19C4 9 11 4 20 4c0 9-5 16-13 14M5 21c1-5 4-8 9-11"/>',coin:'<circle cx="12" cy="12" r="8.500"/><path d="M15 9c-1-1.500-5.500-1.800-5.500.8S15 12 15 14.500 10 17 9 15M12 6v12"/>',tower:'<path d="M5 21V5l8-2v18M13 9l6 2v10M3 21h18M8 8h2M8 12h2M8 16h2"/>',family:'<circle cx="8" cy="7" r="3"/><circle cx="16.500" cy="8.500" r="2.500"/><path d="M3 20c0-5 2-7.500 5-7.500s5 2.500 5 7.500M14 14c4-1 6.500 1.500 6.500 6"/>',brain:'<path d="M12 5a3 3 0 0 0-5.500 1.500A3.500 3.500 0 0 0 5 13a3.500 3.500 0 0 0 4 5 2.500 2.500 0 0 0 3 1zM12 5a3 3 0 0 1 5.500 1.500A3.500 3.500 0 0 1 19 13a3.500 3.500 0 0 1-4 5 2.500 2.500 0 0 1-3 1z"/>',cuffs:'<circle cx="7.500" cy="14.500" r="4.500"/><circle cx="16.500" cy="14.500" r="4.500"/><path d="M7.500 10V7h9v3"/>',star:'<path d="m12 3.500 2.600 5.500 6 .8-4.400 4.200 1.100 6L12 17l-5.300 3 1.100-6-4.400-4.200 6-.8z"/>'};
const EMN={scales:'Scales',court:'Courthouse',pen:'Pen',house:'House',bolt:'Lightning',print:'Fingerprint',scroll:'Scroll',glass:'Magnifier',shake:'Handshake',mic:'Microphone',globe:'Globe',leaf:'Leaf',coin:'Money',tower:'Buildings',family:'People',brain:'Brain',cuffs:'Handcuffs',star:'Star'};
const EMR=[[/criminal pro/i,'cuffs'],[/civil pro|federal court/i,'court'],[/constitution|history/i,'scroll'],[/contract|sales|writing|lawyering|drafting/i,'pen'],[/tort|injur/i,'bolt'],[/climate|environment|animal|natural/i,'leaf'],[/intellectual|patent|copyright/i,'star'],[/property|real estate|trust|estate|housing/i,'house'],[/criminal/i,'print'],[/evidence|research/i,'glass'],[/responsib|ethic|negotiat|mediat/i,'shake'],[/advocacy|trial|clinic/i,'mic'],[/comparative|international|immigration/i,'globe'],[/tax|econom|bank|securit/i,'coin'],[/business|corporat|admin|employ|labor/i,'tower'],[/family|child/i,'family'],[/reason|jurisprud|philosoph/i,'brain']];
const emb=c=>EMB[c.em]?c.em:(EMR.find(r=>r[0].test(ttl(c)))||[0,'scales'])[1];
const PATS=['bands','ribs','frame','diamond','plain'],PATN={bands:'Bands',ribs:'Ribs',frame:'Frame',diamond:'Diamonds',plain:'Plain'};
const patOf=c=>PATS.includes(c.pat)?c.pat:PATS[[...ttl(c)].reduce((n,x)=>n+x.charCodeAt(0),0)%4];
const emSvg=k=>`<svg viewBox="0 0 24 24" aria-hidden="true">${EMB[k]}</svg>`;
function bookHtml(c,i){const k=tally(c.n),p=gold(c.n),nl=newLeft(),t=ttl(c),due=k.due||(k.neu&&nl&&!past(c)?Math.min(k.neu,nl):0);
  return `<button class="book p-${patOf(c)}" style="--c:${c.color};--g:${p/100};--h:${[236,216,246,226,240,220,232,212][(i+t.length)%8]}px" data-b="${esc(c.n)}" aria-label="${esc(t)}: ${pl(k.n,'card')}, ${k.due} due, ${p}% gold"><span class="g"></span><span class="pt"></span><span class="em">${emSvg(emb(c))}</span><b class="${t.length>30?'xl':t.length>16?'lg':''}">${esc(t).replace(/ (I{1,3}|IV|V)$/,'\u00a0$1')}</b><u>${due?`${due}<small>${k.due?'due':'new'}</small>`:p?`${p}%<small>gold</small>`:k.n?`${k.n}<small>${k.n===1?'card':'cards'}</small>`:''}</u>${k.due?'<i class="rib"></i>':''}</button>`}
/* one shelf for each school year, semesters in order: fall, spring, summer */
function shelves(){
  const l=bySem(classes().filter(c=>c.on)),now=nowTerm(),ys=new Map();l.forEach(c=>{const x=term(c.sem),y=x?x.ay:9999,k=x?x.k:0;if(!ys.has(y))ys.set(y,new Map());const m=ys.get(y);if(!m.has(k))m.set(k,[]);m.get(k).push(c)});let i=0;
  return[...ys].map(([y,m])=>`<div class="books" role="group" aria-label="${y===9999?'Other classes':'Year '+(y-year1()+1)}">${[...m].map(([k,cs])=>`<div class="sem${k===now.k?' now':''}" style="--n:${cs.length}"><div class="bks">${cs.map(c=>bookHtml(c,i++)).join('')}</div><div class="plate"><b>${k?semL(cs[0]):'No semester yet'}</b>${k?`<span>${term(cs[0].sem).y}</span>`:''}${k===now.k?`<em>${sems().some(s=>s.start<=today()&&s.end>=today())?'Now':'Next'}</em>`:''}</div></div>`).join('')}</div>`).join('')+'<div class="row shelfend"><button data-t="fcls" class="sm">Add a class</button></div>'}
function firstRun(){return `<div class="shelf" style="padding-bottom:24px"><h2>Set up your desk</h2><p style="color:#c9d7f3">It starts empty. Everything you add is yours, and other students cannot see it.</p></div><div class="panel">${[['fcls','Add your classes','They go on your shelf, each with its own cards and color.'],['fhub','Add a professor','Exam format, writing style and rules. Rules turn into flash cards.'],['fdate','Add an exam or due date','You get a countdown and a study plan built around your life.']].map(([k,t,s])=>`<div class="li"><div class="tx"><b>${t}</b><small>${s}</small></div><button class="pri sm" data-t="${k}">Add</button></div>`).join('')}</div>`}
function tomorrow(){const d=plus(today(),1),ev=on(d),ts=tasksOn(d);if(!ev.length&&!ts.length)return'';return `<div class="panel"><h3>Tomorrow</h3>${ev.map(e=>evRow(e,d)).join('')}${ts.map(([p,x])=>`<div class="li"><span class="when">${x.m} min</span><div class="tx">${esc(x.t)}<small>${esc(p.title)}</small></div></div>`).join('')}</div>`}
$('v-today').addEventListener('click',e=>{const b=e.target.closest('[data-t],[data-b],[data-dr]');if(!b||b.dataset.k)return;
  if(b.dataset.b&&LIBON()){WEB.pages.book(b.dataset.b,b);return}
  if(b.dataset.b){const k=tally(b.dataset.b);if(!k.n){cardForm(null,b.dataset.b);return}lib={cls:b.dataset.b,sec:'',q:'',n:40};go('cards');return}
  if(b.dataset.dr){drill(b);return}
  const t=b.dataset.t;if(t==='five')five();else if(t==='cards')study({});else if(t==='quiz')go('practice');else if(t==='timer')timerForm();else if(t==='fcls')classForm();else if(t==='fhub'){openHub('');}else if(t==='fdate')evForm(null,today())});

/* ---------- timer. TM: min total minutes, base before extra time, x the multiplier, used seconds counted before the last pause, on when it last started (0 = paused), done once time is up, brk for a break ---------- */
let TM={};const tmLoad=()=>{try{TM=JSON.parse(localStorage.getItem('lb_timer')||'{}')||{}}catch(e){TM={}}};tmLoad();
const tmSave=()=>{try{localStorage.setItem('lb_timer',JSON.stringify(TM))}catch(e){}};
addEventListener('storage',e=>{if(e.key==='lb_timer'){tmLoad();tmTick()}});
const tmUsed=()=>(TM.used||0)+(TM.on?(Date.now()-TM.on)/1000:0),tmLeft=()=>TM.min*60-tmUsed(),tmOn=()=>!!TM.min&&!TM.done;
const xtra=()=>{const v=+(D.app.exam||{}).x;return v>=1&&v<=4?v:1};window.xtra=xtra;
const tmM=m=>{m=Math.round(m);const h=Math.floor(m/60);return (h?pl(h,'hour'):'')+(h&&m%60?' ':'')+(m%60||!h?pl(m%60,'minute'):'')};
const clk=s=>{s=Math.max(0,Math.ceil(s));const h=Math.floor(s/3600);return (h?h+':'+pad(Math.floor(s/60)%60):Math.floor(s/60))+':'+pad(s%60)};
const atT=ms=>new Date(ms).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
const XN={1:'Regular time',1.25:'Time and a quarter (25% more)',1.5:'Time and a half (50% more)',2:'Double time (100% more)'},xN=x=>x===1?'':(XN[x]||Math.round((x-1)*100)+'% extra time').replace(/ \(.*/,'').toLowerCase();
/* the extra time picker, shared with the Writing hub: xPick(id, value) draws it, xRead(id) reads it, xWire(id, changed) runs it */
const xPick=(id,x)=>`<label for="${id}">Extra time</label><select id="${id}">${Object.keys(XN).sort((a,b)=>a-b).map(k=>`<option value="${k}" ${+k===x?'selected':''}>${XN[k]}</option>`).join('')}<option value="own" ${XN[x]?'':'selected'}>My own amount</option></select><div id="${id}o" ${XN[x]?'hidden':''}><label for="${id}p">Percent more time</label><input id="${id}p" type="number" inputmode="numeric" min="0" max="300" value="${XN[x]?'':Math.round((x-1)*100)}" placeholder="Such as 75"></div>`;
const xRead=id=>{const v=$(id).value;return v==='own'?1+Math.max(0,Math.min(300,+$(id+'p').value||0))/100:+v};
const xWire=(id,f)=>{$(id).onchange=()=>{const o=$(id).value==='own';$(id+'o').hidden=!o;if(o)$(id+'p').focus();f()};$(id+'p').oninput=f};
const xKeep=x=>{if(x!==xtra())put('app','exam',Object.assign({},D.app.exam||{},{x}))};
/* one form for every timer. o: base, x, cls (undefined hides the class), title, go(base,x,cls,quiet), off() to take a timer away */
function timeForm(o){
  const L=[5,10,15,25,30,45,50,60,90,120,180,240],own=o.base&&!L.includes(o.base);
  dialog(`<h3>${o.title||'Start a timer'}</h3>${o.cls===undefined?'':`<label for="tC">Class</label><select id="tC">${clsOpts(o.cls,'Any class')}</select>`}<label for="tM">How long, before extra time</label><select id="tM">${L.map(m=>`<option value="${m}" ${m===(o.base||25)?'selected':''}>${tmM(m)}</option>`).join('')}<option value="own" ${own?'selected':''}>Set my own time</option></select><div id="tOw" class="two" ${own?'':'hidden'}><div><label for="tH">Hours</label><input id="tH" type="number" inputmode="numeric" min="0" max="12" value="${own&&o.base>=60?Math.floor(o.base/60):''}" placeholder="0"></div><div><label for="tO">Minutes</label><input id="tO" type="number" inputmode="numeric" min="0" max="720" value="${own?o.base%60:''}" placeholder="0"></div></div>${xPick('tX',o.x||xtra())}<p class="tsay" id="tSay" role="status"></p><label class="ck" id="tKw" hidden><input type="checkbox" id="tK" checked>Use this extra time everywhere from now on</label>${o.quiet===undefined?'':`<label class="ck"><input type="checkbox" id="tQ" ${o.quiet?'':'checked'}>Warn me with 10 and 5 minutes left, and play a sound at the end</label>`}<p class="err" id="tE" role="alert"></p><div class="row"><button type="button" class="pri" data-ok>${o.off?'Set':'Start'}</button><button type="button" data-no>Cancel</button>${o.off?'<button type="button" id="tOff">No timer</button>':''}</div>`);
  const base=()=>$('tM').value==='own'?Math.min(720,Math.max(0,Math.round((+$('tH').value||0)*60+(+$('tO').value||0)))):+$('tM').value;
  const say=()=>{const b=base(),x=xRead('tX'),m=Math.round(b*x);$('tE').textContent='';$('tSay').textContent=!b?'Put in how long you want.':(x>1?`${tmM(b)} becomes ${tmM(m)}.`:`${tmM(m)}.`)+(o.off?'':` Ends at ${atT(Date.now()+m*6e4)}.`);$('tKw').hidden=x===xtra()};
  $('tM').onchange=()=>{const w=$('tM').value==='own';$('tOw').hidden=!w;if(w)$('tH').focus();say()};$('tH').oninput=$('tO').oninput=say;xWire('tX',say);say();
  const q=s=>$('dlg').querySelector(s);q('[data-no]').onclick=shut;if(o.off)$('tOff').onclick=()=>{shut();o.off()};
  q('[data-ok]').onclick=()=>{const b=base(),x=xRead('tX');if(!b){$('tE').textContent='Put in at least 1 minute.';return}if(!$('tKw').hidden&&$('tK').checked)xKeep(x);const c=$('tC')?$('tC').value:'',qt=$('tQ')?!$('tQ').checked:false;shut();o.go(b,x,c,qt)};
}
const tmDraw=()=>{tmTick();if(view==='today')later()};
function tmStart(o){TM=Object.assign({on:Date.now(),used:0},o);tmSave();beep(0);tmDraw()}
function timerForm(){
  if(TM.done)return tmOver();
  if(tmOn()){
    const inf=()=>`${tmM(TM.min)}${TM.x>1?` (${tmM(TM.base)} with ${xN(TM.x)})`:''}. ${TM.on?'Ends at '+atT(Date.now()+tmLeft()*1000)+'.':'Paused.'}`;
    dialog(`<h3>${TM.brk?'Break':esc(TM.cls?nm(TM.cls):'Study')+' timer'}</h3><div class="timer" id="tmT" role="timer"></div><div class="tmbar"><i id="tmB"></i></div><p class="sub" id="tmI">${inf()}</p><div class="row"><button type="button" id="tmP">${TM.on?'Pause':'Resume'}</button><button type="button" id="tmA">Add 5 minutes</button></div><div class="row"><button type="button" class="pri" data-ok>Keep going</button><button type="button" id="tmS">${TM.brk?'End break':'Stop and save'}</button>${TM.brk?'':'<button type="button" id="tmX">Discard</button>'}</div><p class="sub">It keeps counting if you leave this screen.</p>`);tmTick();
    $('tmP').onclick=()=>{if(TM.on){TM.used=tmUsed();TM.on=0}else TM.on=Date.now();tmSave();$('tmP').textContent=TM.on?'Pause':'Resume';$('tmI').textContent=inf();tmTick()};
    $('tmA').onclick=()=>{TM.min+=5;tmSave();$('tmI').textContent=inf();tmTick()};
    $('tmS').onclick=()=>{const b=TM.brk,m=tmBank();TM={};tmSave();shut();tmDraw();toast(b?'Break over':m?pl(m,'minute')+' saved':'Under a minute, so nothing was saved')};
    if($('tmX'))$('tmX').onclick=()=>{const was=TM;TM={};tmSave();shut();tmDraw();toast('Timer discarded','Undo',()=>{TM=was;tmSave();tmDraw()})};
    $('dlg').querySelector('[data-ok]').onclick=shut;return}
  timeForm({cls:'',quiet:!!(D.app.exam||{}).quiet,go:(b,x,cls,quiet)=>{tmStart({base:b,x,min:Math.round(b*x),cls,quiet});toast('Timer started: '+tmM(b*x))}});
}
/* minutes studied go in the log once; a break never counts */
function tmBank(){if(TM.brk)return 0;const m=Math.min(TM.min,Math.round(tmUsed()/60));if(m>0)bump({min:m});return m}
let AC=null;function beep(n){try{AC=AC||new (window.AudioContext||window.webkitAudioContext)();if(AC.state==='suspended')AC.resume();for(let i=0;i<n;i++){const o=AC.createOscillator(),g=AC.createGain(),t=AC.currentTime+i*.45;o.frequency.value=i%2?660:880;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.22,t+.03);g.gain.exponentialRampToValueAtTime(.0001,t+.4);o.connect(g).connect(AC.destination);o.start(t);o.stop(t+.42)}}catch(e){}}
function tmOver(){const b=TM.brk,m=TM.min,rest=TM.base>=50?10:5,again=Object.assign({},TM);
  const end=f=>()=>{TM={};tmSave();shut();if(f)f();tmDraw()};
  dialog(`<h3>${b?'Break is over':'Time is up'}</h3><p class="sub">${b?'Ready for the next one?':tmM(TM.got||m)+' saved to today.'}</p><div class="row"><button type="button" class="pri" data-ok>Done</button>${b?'':`<button type="button" id="tmR">Take a ${rest} minute break</button><button type="button" id="tmG">Go again</button>`}</div>`);
  $('dlg').querySelector('[data-ok]').onclick=end();if(!b){$('tmR').onclick=end(()=>tmStart({brk:1,base:rest,x:1,min:rest,quiet:again.quiet}));$('tmG').onclick=end(()=>tmStart({base:again.base||m,x:again.x||1,min:Math.round((again.base||m)*(again.x||1)),cls:again.cls,quiet:again.quiet}))}}
function tmTick(){
  let c=$('tmC');if(!c){c=document.createElement('button');c.id='tmC';c.type='button';c.hidden=true;c.onclick=timerForm;document.body.append(c)}
  if(tmOn()&&tmLeft()<=0){tmLoad();if(tmOn()&&tmLeft()<=0){TM.got=tmBank();TM.done=1;TM.on=0;TM.used=TM.min*60;tmSave();if(!TM.quiet)beep(3);
    const a=document.activeElement,mine=$('dlg').open&&$('tmT');if(mine)shut();
    if($('dlg').open||document.querySelector('dialog[open],#over>*')||a&&(a.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)))toast(TM.brk?'Your break is over.':'Time is up. Your minutes are saved.');else tmOver();
    if(view==='today')later()}}
  const on=tmOn(),l=on?tmLeft():0;
  if(on&&TM.on&&!TM.brk&&!TM.quiet)for(const m of [10,5])if(l<=m*60&&l>m*60-30&&TM.min>m&&TM.w!==m){TM.w=m;tmSave();toast(m+' minutes left')}
  c.hidden=!on&&!TM.done;document.body.classList.toggle('tmon',!c.hidden);
  if(!c.hidden){const t=TM.done?(TM.brk?'Break is over':'Time is up'):(TM.brk?'Break ':'')+clk(l)+(TM.on?'':' paused');if(c.textContent!==t)c.textContent=t;c.setAttribute('aria-label',TM.done?t:'Timer, '+tmM(Math.ceil(l/60))+' left. Open it.');c.classList.toggle('over',!!TM.done||l<300&&TM.min>5)}
  const e=$('tmT');if(e&&on){e.textContent=clk(l);$('tmB').style.width=Math.max(0,Math.min(100,100-l/(TM.min*60)*100))+'%'}}
setInterval(tmTick,1000);setTimeout(tmTick,0);

/* ====================================================================== GAMES */
let gcls='All';
DRAW.games=()=>`<div class="vh"><div><h2>Games</h2><p>Same rules, different muscles. Every game counts toward your streak.</p></div><div><label class="fl" for="gameClsSel" style="margin-top:0">Class</label><select id="gameClsSel"><option value="All">All classes</option>${clsOpts(gcls==='All'?'':gcls)}</select></div></div><div class="games">
<button class="game" data-g="type" style="--c:#1b3a78"><div class="art"><i>§</i><i>A</i><i>S</i><i>D</i><i>F</i></div><div class="x"><b>Black Letter Typing</b><span>Type rules and legal terms. Speed, accuracy, weak keys, and four levels from full text to memory.</span></div></button>
<button class="game" data-g="match" style="--c:#0b7f78"><div class="art"><i>Duty</i><i class="o">?</i></div><div class="x"><b>Rule Match</b><span>Pair six rules with what they say, against the clock.</span></div></button>
<button class="game" data-g="fill" style="--c:#c4551d"><div class="art"><i>breach</i><i class="o">click</i></div><div class="x"><b>Fill the Rule</b><span>Key words are missing from a rule. Put them back from the word bank.</span></div></button>
<button class="game" data-g="speed" style="--c:#b3382c"><div class="art"><i>A</i><i>B</i><i>C</i><i>D</i></div><div class="x"><b>Beat the Clock</b><span>Ten multiple choice questions at exam pace, 1:48 each. Misses become flash cards.</span></div></button></div>`;
$('v-games').addEventListener('change',e=>{if(e.target.id==='gameClsSel')gcls=e.target.value});
$('v-games').addEventListener('click',e=>{const b=e.target.closest('[data-g]');if(!b)return;({type:typing,match,fill:()=>LB.fill(gcls),speed})[b.dataset.g]()});
const frame=(t,b,f)=>{$('over').innerHTML=`<div class="full"><div class="fh"><button class="ib" data-x aria-label="Close">×</button><b style="flex:1">${t}</b><span id="gS"></span></div>${b}${f||''}</div>`;$('over').querySelector('[data-x]').onclick=closeGame};
let gT=0;function closeGame(){clearInterval(gT);$('over').innerHTML='';draw()}
/* typing: the full Black Letter Typing page, in its own frame. Its history is saved with everything else. */
function typing(){frame('Black Letter Typing','<iframe id="tyf" src="typing.html?v=myc0yfkr" title="Black Letter Typing"></iframe>')}
function sendTyping(){const f=$('tyf');if(!f||!f.contentWindow)return;const names={};
  f.contentWindow.postMessage({blt:'load',state:(D.blt.state||{}).s||null,rules:allCards().filter(c=>(c.r||c.mine)&&c.b.length<900).map(c=>({id:'x-'+c.id,subj:names[c.cls]||c.cls,title:c.t.slice(0,90),text:c.b.replace(/\*\*/g,'')}))},'*')}
addEventListener('message',e=>{const f=$('tyf');if(!f||e.source!==f.contentWindow||!e.data)return;if(e.data.blt==='ready')sendTyping();else if(e.data.blt==='save'){const s=e.data.state,o=((D.blt.state||{}).s||{}).days||{},t=today();const add=((s.days||{})[t]||0)-(o[t]||0);if(add>0)bump({min:add/60,type:1});if(s.history&&s.history.length>600)s.history=s.history.slice(-600);put('blt','state',{s},true)}});
/* match */
function match(){
  const mk=c=>{let s=c.m||c.b;const k=c.t.replace(/\(part.*/,'').split(/[^A-Za-z]+/).filter(w=>w.length>4);if(!c.m)k.forEach(w=>s=s.replace(new RegExp(w,'gi'),'____'));s=s.replace(/\s+/g,' ');return s.length>130?s.slice(0,127)+'…':s};
  const pool=mixUp(allCards().filter(c=>!c.long&&(gcls==='All'||c.cls===gcls)));const seen=new Set(),set=[];for(const c of pool){const m=mk(c),t=c.t.replace(/ \(part.*/,'');if(m.length<15||seen.has(t)||seen.has(m))continue;seen.add(t);seen.add(m);set.push({c,t,m});if(set.length===6)break}
  if(set.length<4){toast('This class needs at least four cards first.');return}
  const L=mixUp(set),R=mixUp(set);frame('Rule Match',`<div class="stage"><div class="mt"><div>${L.map(x=>`<button class="t" data-i="${set.indexOf(x)}">${esc(x.t.slice(0,110))}</button>`).join('')}</div><div>${R.map(x=>`<button data-i="${set.indexOf(x)}">${esc(x.m)}</button>`).join('')}</div></div></div>`);
  const t0=Date.now();let sel=null,left=set.length,miss=0;gT=setInterval(()=>{const e=$('gS');if(e){const s=Math.floor((Date.now()-t0)/1000);e.textContent=Math.floor(s/60)+':'+pad(s%60)+(miss?' · '+pl(miss,'miss').replace('misss','misses'):'')}},500);
  $('over').querySelector('.mt').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(!sel||sel===b||sel.classList.contains('t')===b.classList.contains('t')){if(sel)sel.classList.remove('s');sel=sel===b?null:b;if(sel)b.classList.add('s');return}
    if(sel.dataset.i===b.dataset.i){[sel,b].forEach(x=>x.classList.add('k'));left--}else{miss++;const a=sel;[a,b].forEach(x=>x.classList.add('w'));setTimeout(()=>[a,b].forEach(x=>x.classList.remove('w')),450)}sel.classList.remove('s');sel=null;
    if(!left){const s=Math.round((Date.now()-t0)/1000);clearInterval(gT);bump({min:s/60,game:1});const k='match_'+slug(gcls),best=(D.app.best||{})[k];if(!best||s<best)put('app','best',Object.assign({},D.app.best||{},{[k]:s}));over('Rule Match',s+' seconds',(miss?pl(miss,'wrong pair')+'. ':'No misses. ')+(best?(s<best?'New best. The old one was '+best+'.':'Your best is '+best+'.'):'That is your time to beat.'),match)}};
}
function over(t,h,p,again){frame(t,`<div class="stage"><div class="fc" style="--c:var(--accent)"><h3>${esc(h)}</h3><p class="ask">${esc(p)}</p></div></div>`,'<div class="fb"><button class="pri" id="gA" style="width:100%;min-height:56px">Play again</button><div class="row"><button class="link" id="gB">Back to games</button></div></div>');$('gA').onclick=again;$('gB').onclick=closeGame}
/* beat the clock */
function speed(){
  const q=mixUp(LB.cards().filter(c=>LB.isMC(c)&&(gcls==='All'||c.cls===gcls))).slice(0,10);if(!q.length){toast('No multiple choice questions in this class yet.');return}
  let i=0,ok=0;const t0=Date.now();
  const show=()=>{clearInterval(gT);if(i>=q.length){const m=(Date.now()-t0)/6e4;bump({min:m,game:1});over('Beat the Clock',ok+' of '+q.length+' right','Finished in '+dur(Math.max(1,Math.round(m)))+'. '+(ok<q.length?'The ones you missed are in your flash cards now.':'Perfect round.'),speed);return}
    const c=q[i],p=c.q.split(/\n\n(?=[A-D]\. )/),cor=c.a.match(/^Correct answer: ([A-D])/)[1];let end=Date.now()+108e3,locked=false;
    frame('Question '+(i+1)+' of '+q.length,`<div class="stage" style="align-items:start"><div class="fc long" style="--c:${color(c.cls)}"><div style="white-space:pre-wrap">${esc(p[0])}</div><div id="gO">${p.slice(1).map(o=>`<button class="opt" data-l="${o[0]}"><b>${o[0]}.</b>${esc(o.slice(3))}</button>`).join('')}</div><div id="gW"></div></div></div>`);
    const fin=l=>{if(locked)return;locked=true;clearInterval(gT);const r=l===cor;if(r)ok++;LB.mark(c.id,r?'got':'missed');$('gO').querySelectorAll('button').forEach(b=>{b.disabled=true;if(b.dataset.l===cor)b.classList.add('right');else if(b.dataset.l===l)b.classList.add('wrong')});$('gW').innerHTML=`<p><b>${r?'Correct.':l?'Not quite. It is '+cor+'.':'Time. It is '+cor+'.'}</b></p><div class="a" style="font-size:16px">${esc(c.a.replace(/^Correct answer: [A-D]\s*/,'').slice(0,900))}</div><div class="row"><button class="pri" id="gN">Next</button></div>`;$('gN').onclick=()=>{i++;show()};$('gN').scrollIntoView({block:'nearest'})};
    $('gO').onclick=e=>{const b=e.target.closest('button');if(b)fin(b.dataset.l)};
    const tk=()=>{const s=Math.ceil((end-Date.now())/1000);if($('gS'))$('gS').textContent=Math.floor(Math.max(0,s)/60)+':'+pad(Math.max(0,s)%60);if(s<=0)fin('')};tk();gT=setInterval(tk,250)};
  show();
}

/* ====================================================================== PROGRESS */
function topicStats(){const m={};LB.cards().forEach(c=>{if(!c.status)return;const k=c.cls+'|'+(c.topic||'Other');m[k]=m[k]||{cls:c.cls,t:c.topic||'Other',g:0,n:0};m[k].n++;if(c.status==='got')m[k].g++});return Object.values(m).sort((a,b)=>a.g/a.n-b.g/b.n||b.n-a.n)}
function weakPanel(){const w=topicStats().filter(x=>x.n>=3&&x.g/x.n<.75).slice(0,3);if(!w.length)return'';return `<div class="panel"><h3>Weakest topics</h3>${w.map(bar).join('')}</div>`}
const bar=x=>`<div class="br"><span><b>${esc(x.t)}</b><br><small class="sub">${esc(nm(x.cls))}</small></span><span class="v">${Math.round(x.g/x.n*100)}% <small>${x.g}/${x.n}</small></span><div class="bar2" data-tip="${x.g} right of ${x.n} tried"><i style="width:${x.g/x.n*100}%"></i></div><button class="sm" data-dr="1" data-cl="${esc(x.cls)}" data-tp="${esc(x.t)}">Drill</button></div>`;
function drill(b){LB.setClass(b.dataset.cl,b.dataset.tp);go('practice')}
const GPA={'A':4,'A-':3.67,'B+':3.33,'B':3,'B-':2.67,'C+':2.33,'C':2,'C-':1.67,'D+':1.33,'D':1,'F':0};
const REC=()=>window.WEB&&WEB.pages&&WEB.pages.rec;
DRAW.progress=function(){
  const rec=REC();if(rec)rec.adopt();
  const t=today();let wk=0;for(let i=0;i<7;i++)wk+=dayLog(plus(t,-i)).min||0;let known=0,all=0;classes().forEach(c=>{if(CF.prog&&c.n!==CF.prog)return;const k=tally(c.n);known+=k.known;all+=k.n});
  const tp=topicStats().filter(x=>!CF.prog||x.cls===CF.prog),g=tp.reduce((n,x)=>n+x.g,0),n=tp.reduce((s,x)=>s+x.n,0);
  let heat='';const s=weekStart(plus(t,-77));for(let i=0;i<84;i++){const d=plus(s,i),a=active(d);heat+=`<i class="${d>t?'fu':a>=60?'l3':a>=25?'l2':a>0?'l1':''}" data-tip="${nice(d)}: ${Math.round(dayLog(d).min||0)} min, ${dayLog(d).cards||0} cards"></i>`}
  const gr=Object.values(D.gr).filter(x=>!CF.prog||x.cls===CF.prog).sort((a,b)=>a.date<b.date?1:-1),cg=gr.filter(x=>x.kind==='Course grade'&&GPA[x.letter]!=null&&x.cr>0),cr=cg.reduce((q,x)=>q+x.cr,0),gpa=cr?cg.reduce((q,x)=>q+x.cr*GPA[x.letter],0)/cr:null;
  const sc=scores();
  return `<div class="vh"><div><h2>Progress</h2><p>What is sticking, what is not, and every score in one place.</p></div><div class="row" style="margin:0"><button class="pri" data-p="add">Log a grade or score</button><button data-p="runs">Past quizzes</button></div></div>
  ${cfOpt('prog')}<div class="tiles"><div class="tile"><b>${streak()}</b><span>day streak${freeNote()?'. '+freeNote():''}</span></div><div class="tile"><b>${dur(Math.round(wk))}</b><span>studied in 7 days</span></div><div class="tile"><b>${known}</b><span>of ${all} cards locked in</span></div><div class="tile"><b>${n?Math.round(g/n*100)+'%':'–'}</b><span>${n?'right on '+pl(n,'question'):'no questions tried yet'}</span></div></div>
  <div class="g2"><div><div class="panel"><h3>By topic, weakest first</h3>${tp.slice(0,14).map(bar).join('')||'<div class="emp">Answer some practice questions and your weak spots show up here.<br><button data-p="prac">Go to Practice</button></div>'}</div><div class="panel"><h3>Tests and grades</h3>${rec?rec.line():gpa!=null?`<p><b style="font:600 30px var(--disp)">${gpa.toFixed(2)}</b> <span class="sub">GPA from ${pl(cg.length,'course grade')}, ${cr} credits, on a standard 4.0 scale. Check it against your transcript.</span></p>`:''}${gr.length?`<div class="scr"><table class="tb"><tr><th>What</th><th>Date</th><th>Result</th><th></th></tr>${gr.map(x=>`<tr><td><b>${esc(x.name||x.kind)}</b><br><span class="sub">${esc([nm(x.cls),x.name?x.kind:''].filter(Boolean).join(' · '))}${x.fix?'<br>Fix: '+esc(x.fix):''}${rec&&x.kind==='Course grade'&&x.letter?(g=>!classes().some(c=>c.n===x.cls)?'<br>Not in your GPA. Edit it and pick a class.':g===(x.letter==='CR'?'P':x.letter)?'':'<br>'+(g?'Now '+esc(g):'No grade')+' in Classes and GPA')(rec.gradeOf(x.cls)):''}</span></td><td>${nice(x.date,{month:'short',day:'numeric'})}</td><td><b>${esc(x.letter||'')}</b> ${x.got!=null&&x.max?x.got+'/'+x.max+' ('+Math.round(x.got/x.max*100)+'%)':''}</td><td><button class="sm" data-p="ed" data-id="${esc(x.id)}">Edit</button></td></tr>`).join('')}</table></div>`:'<div class="emp">Log midterms, finals and course grades, with one note on what to fix next time.</div>'}</div></div>
  <div><div class="panel"><h3>Last 12 weeks</h3><div class="heat">${heat}</div><p class="sub" id="tipline">Darker means more study that day.</p></div><div class="panel"><h3>Recent scores in the app</h3>${sc.map(x=>`<div class="li"><div class="tx"><b>${esc(x.n)}</b><small>${esc(nice(iso(new Date(x.t))))}</small></div><b>${x.p}%</b></div>`).join('')||'<div class="emp">Finished quizzes, games and graded essays land here.</div>'}</div></div></div>`;
};
function scores(){const o=[];LB.runs().filter(r=>r.endedAt).forEach(r=>{let p;if(r.type==='game')p=(r.summary||{}).pct;else{const s=LB.scoreOf(r),n=s.mcTotal+s.wTotal;if(n)p=Math.round((s.mcOk+s.wGot)/n*100)}if(p!=null)o.push({n:r.name,t:r.endedAt,p})});window.hubAttempts().forEach(a=>{if(a.grade)o.push({n:a.title,t:a.submittedAt,p:Math.round(a.grade.pct)})});if(window.EXAMS)o.push(...EXAMS.scores());return o.sort((a,b)=>b.t-a.t).slice(0,10)}
function tipBind(){const l=$('tipline');$('v-progress').onmouseover=$('v-progress').onfocusin=e=>{const x=e.target.closest('[data-tip]');if(x&&l&&x.parentNode.className==='heat')l.textContent=x.dataset.tip}}
$('v-progress').addEventListener('click',e=>{const x=e.target.closest('.heat [data-tip]');if(x){$('tipline').textContent=x.dataset.tip;return}const b=e.target.closest('[data-p],[data-dr]');if(!b)return;if(b.dataset.dr)return drill(b);const p=b.dataset.p;if(p==='add')gradeForm();else if(p==='ed')gradeForm(D.gr[b.dataset.id]);else if(p==='runs')$('history').click();else if(p==='rec')go('record');else if(p==='prac')go('practice')});
function gradeForm(x){
  const n=!x;x=x||{date:today(),kind:'Practice test'};
  dialog(`<h3>${n?'Log a grade or score':'Edit'}</h3><div class="two"><div><label for="rK">Kind</label><select id="rK">${['Practice test','Quiz','Midterm','Final','Paper','Course grade'].map(k=>`<option ${k===x.kind?'selected':''}>${k}</option>`).join('')}</select></div><div><label for="rC">Class</label><select id="rC">${clsOpts(x.cls)}</select></div></div><label for="rN">Name</label><input id="rN" value="${esc(x.name||'')}" placeholder="Midterm, set 2"><div class="two"><div><label for="rD">Date</label><input type="date" id="rD" value="${x.date}"></div><div><label for="rL">Letter grade</label><select id="rL"><option value="">None</option>${(REC()?REC().letters():Object.keys(GPA)).concat('CR').map(k=>`<option ${k===x.letter?'selected':''}>${k}</option>`).join('')}</select></div><div><label for="rG">Points earned</label><input type="number" step="any" inputmode="decimal" id="rG" value="${x.got??''}"></div><div><label for="rM">Points possible</label><input type="number" step="any" inputmode="decimal" id="rM" value="${x.max??''}"></div></div><div id="rCw"><label for="rR">Credits</label><input type="number" step="any" inputmode="decimal" id="rR" value="${x.cr??''}"></div><label for="rF">One thing to fix next time</label><input id="rF" value="${esc(x.fix||'')}"><p class="err" id="cE" hidden></p><div class="row"><button type="button" class="pri" data-ok>Save</button><button type="button" data-no>Cancel</button>${n?'':'<button type="button" id="rX">Delete</button>'}</div>`);
  const s=()=>$('rCw').hidden=$('rK').value!=='Course grade';$('rK').onchange=s;s();$('dlg').querySelector('[data-no]').onclick=shut;if(!n)$('rX').onclick=()=>{if(sure($('rX'),'Tap again to delete')){const k=REC()&&x.kind==='Course grade'&&REC().gradeOf(x.cls);drop('gr',x.id);shut();draw();if(k)toast('Deleted here. The grade is still in Classes and GPA.')}};
  const num=i=>$(i).value===''?null:+$(i).value;
  $('dlg').querySelector('[data-ok]').onclick=()=>{const g=num('rG'),m=num('rM'),l=$('rL').value;if(!l&&(g==null||!m)){$('cE').hidden=false;$('cE').textContent='Add a letter grade, or points earned and possible.';return}put('gr',x.id||nid(),Object.assign({},x,{kind:$('rK').value,cls:$('rC').value,name:val('rN'),date:$('rD').value||today(),letter:l,got:g,max:m,cr:num('rR'),fix:val('rF'),up:REC()?1:x.up}));const o={cls:$('rC').value,letter:l,cr:num('rR')},moved=REC()&&$('rK').value==='Course grade'&&(n||x.kind!=='Course grade'||x.letter!==l||x.cls!==o.cls||x.cr!==o.cr)&&REC().logGrade(o);shut();draw();toast(moved?'Saved here and in Classes and GPA':'Saved')};
}

/* ====================================================================== SETTINGS */
DRAW.settings=function(){
  const p=prefs(),num=(k,l,o)=>`<label class="fl" for="s_${k}">${l}</label><select id="s_${k}" data-pf="${k}">${o.map(([v,t])=>`<option value="${v}" ${v===p[k]?'selected':''}>${t}</option>`).join('')}</select>`,th=document.documentElement.dataset.theme0;
  return `<div class="vh"><div><h2>More</h2></div></div><div class="moregrid">${(LIBON()?[['find','Find anything']]:[]).concat(GROUPS.flatMap(g=>g[1]).map(k=>NAV.find(x=>x[0]===k)).filter(x=>x&&!['today','calendar','settings'].includes(x[0]))).map(([k,l])=>`<button data-m="${k}">${ic(k)}${l}</button>`).join('')}</div>
  <div class="g2"><div><div class="panel"><h3>Your classes</h3><p class="sub">Switched-on classes are on your shelf and in the daily cards.</p>${bySem(classes()).map(c=>`<div class="cl"><input type="color" value="${c.color}" data-co="${esc(c.n)}" aria-label="Color for ${esc(c.n)}"><div><b>${esc(nm(c.n))}</b><small>${esc([c.prof,semL(c)&&semL(c)+' ('+c.sem+')'].filter(Boolean).join(' · '))}</small></div><div class="row" style="margin:0;align-items:center"><button class="sm" data-ce="${esc(c.n)}">Edit</button><input type="checkbox" data-cn="${esc(c.n)}" ${c.on?'checked':''} aria-label="${esc(c.n)} on"></div></div>`).join('')}<div class="row"><button data-m="cls">Add a class</button></div></div></div>
  <div>${window.HOME&&LIBON()?HOME.settings():''}<div class="panel"><h3>Colors</h3><p class="sub">Pick your reading room. You can change it any time.</p><div class="looks">${ROOMS.map(([k,l,sw])=>`<button data-room="${k}" aria-pressed="${(p.room||'claret')===k}"><i style="background:linear-gradient(150deg,${sw},color-mix(in srgb,${sw} 60%,#000))"></i>${l}</button>`).join('')}</div></div><div class="panel"><h3>Study habits</h3>${num('y1','Started law school in fall',['',...Array.from({length:7},(_,i)=>NOW().getFullYear()-6+i)].map(y=>[y||0,y||'Work it out from my classes']))}${num('newDay','New flash cards a day',[5,10,15,20,30,40].map(n=>[n,n]))}${num('goal','Daily study goal',[15,30,45,60,90,120,180].map(n=>[n,dur(n)]))}${num('swipe','Swiping',[[1,'On'],[0,'Off, buttons only']])}${num('maxDay','Most study to plan in one day',[120,180,240,300,360,480].map(n=>[n,dur(n)]))}</div>
  <div class="panel"><h3>Saving, history and downloads</h3><p class="syncstat">${esc(Sync.text())}</p><p class="sub">Go back to an earlier day, bring back something you deleted, or download by day, month or class.</p><div class="row">${window.HIST&&LIBON()?'<button class="pri" data-m="history">Saves and history</button><button data-m="files">Download my work</button>':''}<button data-m="bk">Save a backup file</button><button data-m="rs">Restore a backup</button></div><input type="file" id="bkf" accept=".json,application/json" hidden></div>${window.legalPanel?legalPanel():''}</div></div>`;
};
$('v-settings').addEventListener('change',e=>{const d=e.target.dataset;if(d.pf){setPrefs({[d.pf]:+e.target.value});toast('Saved')}else if(d.co){saveClass(d.co,{color:e.target.value})}else if(d.cn){saveClass(d.cn,{on:e.target.checked});nav()}else if(e.target.id==='bkf'&&e.target.files[0])restore(e.target.files[0])});
$('v-settings').addEventListener('click',e=>{const mb=e.target.closest('[data-plp],[data-pld],[data-act]');if(mb&&window.MENU&&MENU.settingsClick(mb))return;const b=e.target.closest('[data-m],[data-ce],button[data-look],button[data-room]');if(!b)return;if(b.dataset.room){setPrefs({room:b.dataset.room});look();draw();return}if(b.dataset.look){setPrefs({look:b.dataset.look});look();draw();return}if(b.dataset.ce){classForm(classes().find(c=>c.n===b.dataset.ce));return}const m=b.dataset.m;if(m==='cls')classForm();else if(m==='bk')backupFile();else if(m==='rs')$('bkf').click();else if(m==='find')WEB.pages.find();else go(m)});
function classForm(c){
  const x=term(c&&c.sem)||(c?null:nowTerm()),y0=NOW().getFullYear();let em=c&&c.em||'',pat=c&&c.pat||'',co=c&&c.color||'';
  dialog(`<h3>${c?'Edit class':'Add a class'}</h3><label for="kN">Name</label><input id="kN" list="kL" autocomplete="off" value="${esc(ttl(c))}" placeholder="Civil Procedure I"><datalist id="kL">${FULL.map(n=>`<option value="${n}">`).join('')}</datalist><label for="kP">Professor</label><input id="kP" value="${esc(c&&c.prof||'')}"><div class="two"><div><label for="kS">Semester</label><select id="kS"><option value="">Not sure yet</option>${[3,0,1,2].map(t=>`<option ${x&&x.t===t?'selected':''}>${TERMS[t]}</option>`).join('')}</select></div><div><label for="kY">Year</label><select id="kY">${Array.from({length:10},(_,i)=>y0-5+i).map(y=>`<option ${y===(x?x.y:y0)?'selected':''}>${y}</option>`).join('')}</select></div></div>
  <label>Cover color</label><div class="pick" id="kC">${PAL.map(p=>`<button type="button" data-x="${p}" style="background:${p}" aria-label="${p}" aria-pressed="${p===co}"></button>`).join('')}<input type="color" id="kO" value="${co||PAL[0]}" aria-label="Any color"></div>
  <label>Cover style</label><div class="pick w" id="kT">${PATS.map(p=>`<button type="button" data-x="${p}" aria-pressed="${p===(c?patOf(c):'')}">${PATN[p]}</button>`).join('')}</div>
  <label>Picture on the spine</label><div class="pick e" id="kE">${Object.keys(EMB).map(p=>`<button type="button" data-x="${p}" aria-label="${EMN[p]}" title="${EMN[p]}" aria-pressed="${p===(c?emb(c):'')}">${emSvg(p)}</button>`).join('')}</div>
  <p class="err" id="cE" hidden></p><div class="row"><button type="button" class="pri" data-ok>Save</button><button type="button" data-no>Cancel</button>${c?'<button type="button" class="danger" data-rm>Take off my shelf</button>':''}</div>`);
  const q=k=>$('dlg').querySelector(k),pk=(id,f)=>$(id).onclick=e=>{const b=e.target.closest('[data-x]');if(!b)return;$(id).querySelectorAll('[data-x]').forEach(o=>o.setAttribute('aria-pressed',o===b));f(b.dataset.x)};
  pk('kC',v=>{co=v;$('kO').value=v});pk('kT',v=>pat=v);pk('kE',v=>em=v);$('kO').oninput=()=>{co=$('kO').value;$('kC').querySelectorAll('[data-x]').forEach(o=>o.setAttribute('aria-pressed',o.dataset.x===co))};
  q('[data-no]').onclick=shut;if(c)q('[data-rm]').onclick=e=>{if(!sure(e.target,'Tap again. Its notes and cards are kept.'))return;saveClass(c.n,{gone:true,on:false});shut();if(view==='book')go('today');else draw();LB.render()};
  q('[data-ok]').onclick=()=>{const t=spell(val('kN')),sem=$('kS').value?$('kS').value+' '+$('kY').value:'';if(!t){$('cE').hidden=false;$('cE').textContent='Give the class a name.';return}
    let n=c?c.n:t;const same=!c&&classes().find(o=>o.n===n||ttl(o)===t);if(same){if((same.sem||'')===sem){$('cE').hidden=false;$('cE').textContent='That class is already on your shelf for that semester.';return}if(classes().some(o=>o.n===n)||prefs().classes.some(o=>o.n===n))n=t+' ('+(sem||nid())+')'}
    const o={t,prof:val('kP'),sem,gone:false};if(!c)o.on=true;if(co)o.color=co;if(em)o.em=em;if(pat)o.pat=pat;saveClass(n,o);shut();draw();LB.render()};
}
/* color looks: each sets the main color, its band and the action color. Navy and gold is the default */
const LOOKS=[['navy','Navy and gold','#12296b','#2f62d9','#f7a52b'],['royal','Royal purple','#3a1a7a','#7a45e6','#ffb02e'],['emerald','Emerald','#0b4a3c','#0f8a68','#ffb52e'],['berry','Berry','#6b1240','#c42a72','#ffb347'],['ocean','Ocean','#074a63','#0a82a8','#ff9d3c'],['ink','Black and gold','#17171c','#4a4a57','#f0b93a']];
function look(){const p=prefs(),r=p.room||'claret',k=p.look||'navy',D=document.documentElement;if(D.dataset.look!==k)D.dataset.look=k;if(D.dataset.room!==r)D.dataset.room=r;try{localStorage.setItem('desk_room',r)}catch(e){}}
const ROOMS=[['claret','Claret','#5a0f20'],['navy','Navy','#142a5c'],['green','Forest green','#0f4636'],['black','Black','#2b2726']];
const backupFile=()=>saveFile('study-backup-'+today()+'.json',JSON.stringify({app:'2L_Fall26',at:Date.now(),D,LB:LB.dump(),WS:window.hubDump()}),'application/json').then(x=>x&&toast('Backup saved'));
async function restore(f){try{const o=JSON.parse(await f.text());if(o.pack&&window.WEB){await WEB.savePack(o.pack);return}if(o.app!=='2L_Fall26'||!o.D)throw 0;for(const k in D)for(const id in o.D[k]||{}){const l=D[k][id],r=o.D[k][id];const m=l?mergeIn(k,l,r):r;put(k,id,m)}LB.load(o.LB);window.hubLoad(o.WS);toast('Backup restored. Newer work was kept.');draw()}catch(e){toast('That file is not a backup from this app.')}}

/* ====================================================================== SWIPES
   Finger, mouse drag and trackpad share one path: find what is under the finger, follow it, then act past a set distance.
   Buttons still do everything a swipe does. */
const calm=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
const TABS0=LIBON()?['today','calendar','notes','cards','settings']:['today','calendar','cards','practice','settings'];
const sideways=(t,stop)=>{for(let e=t;e&&e!==stop;e=e.parentElement)if(e.scrollWidth>e.clientWidth+4&&/auto|scroll/.test(getComputedStyle(e).overflowX))return true;return false};
const slideIn=(el,dir)=>{if(!el||calm())return;el.classList.remove('inL','inR');void el.offsetWidth;el.classList.add(dir==='left'?'inR':'inL');setTimeout(()=>el.classList.remove('inL','inR'),320)};
const OUT={right:[2,'Got it','ok'],left:[0,'Missed it','bad'],up:[3,'Easy','ok'],down:[1,'Hard','hot']};
function cardGo(dir){
  if(!ST||!ST.cur||ST.fly)return;if(!ST.back){flip();return}
  const el=$('over').querySelector('.fc'),s=ST,c=ST.cur,g=OUT[dir][0];if(calm()||!el){grade(g);return}
  ST.fly=1;stamp(el,dir,1);el.style.transition='transform .2s ease-in,opacity .2s';el.style.transform={right:'translateX(110vw) rotate(14deg)',left:'translateX(-110vw) rotate(-14deg)',up:'translateY(-90vh)',down:'translateY(90vh)'}[dir];el.style.opacity=.3;
  setTimeout(()=>{s.fly=0;if(ST===s&&ST.cur===c&&ST.back)grade(g)},190);
}
function stamp(el,dir,n){let s=el.querySelector('.stamp');if(!s){s=document.createElement('div');s.className='stamp';el.append(s)}s.textContent=OUT[dir][1];s.dataset.t=OUT[dir][2];s.style.opacity=n}
const stageFits=()=>{const s=$('over').querySelector('.stage');return!s||s.scrollHeight<=s.clientHeight+2};
function calGo(dir){const b=$('v-calendar').querySelector(`[data-k=mv][data-n="${dir==='left'?1:-1}"]`);if(!b)return;b.click();slideIn($('v-calendar').querySelector('.calswipe'),dir)}
function pageGo(dir){
  if(view==='cards'&&lib.cls){if(dir==='right'){lib.cls='';draw();scrollTo(0,0);slideIn($('v-cards'),dir)}return}
  const TABS=window.MENU&&LIBON()?MENU.order():TABS0,i=TABS.indexOf(view),v=i<0?(dir==='right'?'settings':''):TABS[i+(dir==='left'?1:-1)];if(v){go(v);slideIn($('v-'+v),dir)}
}
/* what a drag starting at t would do. ax: directions it follows. mouse drags work on cards and to-do rows only */
function under(t,touch,x){
  if(prefs().swipe===0||!t.closest||t.closest('input:not([type=checkbox]),textarea,select,iframe,[contenteditable=true],[data-grip]'))return null;
  const edge=touch&&(x<22||x>innerWidth-22),sel=String(getSelection()||'');if(sel&&touch)return null;
  if($('dlg').open){const d=$('dlg');return touch&&d.contains(t)&&d.scrollTop<=0&&!sideways(t,d)?{el:d,ax:['down'],far:110,go(){if(d.dataset.dirty)return;const n=d.querySelector('[data-no]');n?n.click():shut()}}:null}
  if(ST){const el=$('over').querySelector('.stage .fc');if(!el||!ST.cur||ST.fly||!el.contains(t))return null;const b=ST.back;
    return{el,ax:stageFits()?['left','right','up','down']:['left','right'],far:b?90:50,move(dx,dy,dir){const k=b?1:.35;el.style.transform=`translate(${dx*k}px,${dy*k}px) rotate(${b?dx/24:0}deg)`;if(b)stamp(el,dir,Math.min(1,Math.max(Math.abs(dx),Math.abs(dy))/90))},off(){const s=el.querySelector('.stamp');if(s)s.remove()},go:cardGo}}
  if(window.EXAMS&&$('xroom')&&$('xroom').contains(t)){const m=t.closest('main'),b=d=>m&&m.querySelector(`[data-r=${d==='left'?'next':'prev'}]:not([disabled])`);return m&&touch&&!edge?{el:m,ax:['left','right'],far:90,soft:.3,go(d){const n=b(d);if(n){n.click();const e=$('xroom');slideIn(e&&e.querySelector('main'),d)}}}:null}
  const v=$('v-'+view);if(!v.contains(t))return null;
  const r=t.closest('.swr');if(r&&(touch||t.closest('.li'))){const k=r.dataset.sw,el=r.firstElementChild,cb=el.querySelector('input[type=checkbox]');return{el,ax:k==='td'?['left','right']:['right'],far:85,move(dx){el.style.transform=`translateX(${dx}px)`;r.dataset.dir=dx>0?(cb.checked?'undo':'done'):'del'},off(){delete r.dataset.dir},go(d){d==='right'?cb.click():tdKill(cb.dataset.id)}}}
  if(!touch||edge)return null;
  const c=t.closest('.calswipe');if(c)return{el:c,ax:['left','right'],far:60,go:calGo};
  return sideways(t,v)?null:{el:v,ax:['left','right'],far:80,soft:.35,go:pageGo};
}
let G=null,ate=0;
function gStart(t,x,y,touch){const u=under(t,touch,x);G=u?{u,x,y,t0:Date.now(),on:false}:null}
function gMove(x,y,e){
  if(!G)return;const dx=x-G.x,dy=y-G.y,ax=Math.abs(dx),ay=Math.abs(dy),u=G.u;
  if(!G.on){if(Math.max(ax,ay)<7)return;const dir=ax>ay?(dx>0?'right':'left'):(dy>0?'down':'up');
    if(!u.ax.includes(dir)||(e.cancelable===false)){G=null;return}G.on=true;G.h=ax>ay;u.el.style.transition='none';document.documentElement.classList.add('dragging');const s=getSelection();if(s&&s.removeAllRanges)s.removeAllRanges()}
  if(e.cancelable)e.preventDefault();
  let mx=G.h||u.ax.length>2?dx:0,my=!G.h||u.ax.length>2?dy:0;if(mx<0&&!u.ax.includes('left'))mx=0;if(mx>0&&!u.ax.includes('right'))mx=0;if(my<0&&!u.ax.includes('up'))my=0;
  G.dir=Math.abs(mx)>=Math.abs(my)?(mx>0?'right':'left'):(my>0?'down':'up');G.far=Math.max(Math.abs(mx),Math.abs(my));
  if(u.move)u.move(mx,my,G.dir);else u.el.style.transform=G.h?`translateX(${mx*(u.soft||1)}px)`:`translateY(${my}px)`;
}
function gEnd(cancel){
  const g=G;G=null;document.documentElement.classList.remove('dragging');if(!g||!g.on)return;ate=Date.now();const el=g.u.el,ms=Date.now()-g.t0;
  const yes=!cancel&&g.far>0&&(g.far>=g.u.far||(g.far>32&&g.far/ms>.55));
  const home=()=>{el.style.transition=calm()?'none':'transform .22s ease-out';el.style.transform='';setTimeout(()=>{el.style.transition=''},240);if(g.u.off)g.u.off()};
  if(!yes){home();return}
  if(ST&&ST.back&&g.u.go===cardGo){cardGo(g.dir);return}
  home();g.u.go(g.dir);
}
addEventListener('touchstart',e=>{if(e.touches.length>1){gEnd(true);return}const p=e.touches[0];gStart(e.target,p.clientX,p.clientY,true)},{passive:true});
addEventListener('touchmove',e=>{if(!G)return;if(e.touches.length>1){gEnd(true);return}const p=e.touches[0];gMove(p.clientX,p.clientY,e)},{passive:false});
addEventListener('touchend',()=>gEnd());addEventListener('touchcancel',()=>gEnd(true));
addEventListener('mousedown',e=>{if(e.button===0)gStart(e.target,e.clientX,e.clientY,false)});
addEventListener('mousemove',e=>{if(!G)return;if(!(e.buttons&1)){gEnd(true);return}gMove(e.clientX,e.clientY,e)});
addEventListener('mouseup',()=>gEnd());
addEventListener('click',e=>{if(e.isTrusted&&Date.now()-ate<60){ate=0;e.preventDefault();e.stopPropagation()}},true);
/* two fingers sideways on a trackpad: cards and the calendar */
let whX=0,whT=0,whLock=false;
addEventListener('wheel',e=>{
  if(Math.abs(e.deltaX)<=Math.abs(e.deltaY)*1.5||prefs().swipe===0||$('dlg').open)return;
  const card=ST&&ST.cur&&$('over').contains(e.target),c=!ST&&view==='calendar'&&e.target.closest&&e.target.closest('.calswipe');if(!card&&!c)return;
  e.preventDefault();clearTimeout(whT);whT=setTimeout(()=>{whX=0;whLock=false},180);if(whLock)return;whX+=e.deltaX;
  if(Math.abs(whX)>110){whLock=true;const d=whX>0?'left':'right';card?cardGo(d):calGo(d)}
},{passive:false});
$('dlg').addEventListener('input',()=>{$('dlg').dataset.dirty=1});

/* ---------- start ---------- */
window.TOAST=toast;window.APP={readTodo,cfOpt,CF,byName,clsPick,semTag,rooms:ROOMS,look,redraw:()=>{if($('dlg').open||$('msh')&&$('msh').open)nav();else draw()},now:NOW,taskRow,tdAdd,calClick,timer:timerForm,todoPanel,weakPanel,tomorrow,upcoming,dueCount,evColor,xtra,timeForm,xKeep,xPick,xRead,xWire,mins:tmM,setSb,sb:SB,get D(){return D},loaded:()=>!!SY.app,tasksOn,tdOn,tdTick,bump,calTo:d=>{cal.d=d},ics,calView:(v,d)=>{cal.v=v;cal.d=d||cal.d;cal.sem=null;go('calendar')},saveClass,sems,spell,put,drop,view:()=>view,draw,today,plus,clock,allCards,classes,saveFile,backupFile,addClass:n=>{saveClass(n,{on:true,gone:false,sem:nowTerm().name});draw()},nm,ttl,color,past,semL,bySem,term,nowTerm,clsOpts,tally,gold,emb,emSvg,patOf,tdRow,openTd,evRow,cdRow,nice,nid,go,study,dialog,shut,sure,classForm,evForm,on,prefs,setPrefs,openLib:n=>{lib={cls:n,sec:'',q:'',n:40};go('cards')},newCard:(cls,t,b,sec)=>{cardForm(null,cls);$('cT').value=t||'';$('cB').value=b||'';$('cS').value=sec||''}};if(window.WEB)WEB.pages.watch();
window.addClassFor=(n,p,d)=>{saveClass(n,{prof:p.replace(/^Prof(s|essor)?\.?\s+/i,'')});if(d&&!Object.values(D.ev).some(e=>e.type==='exam'&&e.cls===n&&e.date===d))put('ev',nid(),{type:'exam',title:n+' final',cls:n,date:d,days:[]})};
window.LBextra=()=>prefs().classes.filter(c=>!c.gone&&!past(c)).map(c=>c.n);window.clsName=nm;
const hot=typeof claude!=='undefined'&&claude.hot;
if(hot&&hot.snapshot)hot.snapshot(()=>{const v={};if(dlgInfo)$('dlg').querySelectorAll('input[id],textarea[id],select[id]').forEach(e=>v[e.id]=e.type==='checkbox'?e.checked:e.value);return{view,cal,dlg:dlgInfo,v}});
function boot(d){
  d=d||{};if(d.cal)cal=d.cal;const h=location.hash.slice(1);go(d.view||(h==='more'?'settings':h&&$('v-'+h)?h:'today'));
  if(d.dlg){const a=d.dlg.a||[];({card:()=>cardForm(null,a[0]),paste:()=>pasteForm(a[0]),ai:()=>aiForm(a[0]),ev:()=>evForm(D.ev[a[0]]||null,a[1]),plan:()=>D.ev[a[0]]&&planForm(D.ev[a[0]])}[d.dlg.k]||(()=>{}))();for(const k in d.v||{}){const e=$(k);if(e){if(e.type==='checkbox')e.checked=d.v[k];else e.value=d.v[k];e.dispatchEvent(new Event('change'))}}}
}
$('skip').onclick=()=>{const h=$('v-'+view).querySelector('h2');if(h){h.tabIndex=-1;h.focus()}};
let shown=today();document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){if(shown!==today()){shown=today();cal.d=shown}later()}else lsNow()});
Sync.start();
if(hot&&hot.ready)hot.ready(boot);else boot();
if(location.hostname==='localhost')window.__t={streakInfo,gold,five,bump,readTodo,guess,todos,ring,get ST(){return ST},get cal(){return cal},D,next,build,queue,on,classes,rec,setRec,tally,catchUp,put,plus,today,allCards};
})();
;
