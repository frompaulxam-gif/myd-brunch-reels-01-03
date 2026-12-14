const $=s=>document.querySelector(s);
const all=s=>Array.from(document.querySelectorAll(s));
const token=new URLSearchParams(location.hash.slice(1)).get('k');
const from64=value=>Uint8Array.from(atob(value.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
const to64=bytes=>btoa(Array.from(bytes,b=>String.fromCharCode(b)).join(''));
const decoder=new TextDecoder();
let key;
async function decrypt(bytes){
 return crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12)},key,bytes.slice(12))
}
async function seal(record){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const bytes=new TextEncoder().encode(JSON.stringify(record));
 const sealed=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,bytes)
 return to64(new Uint8Array([...iv,...new Uint8Array(sealed)]))
}
async function loadBytes(file){
 const res=await fetch(file)
 if(!res.ok)throw Error('Download failed')
 return decrypt(new Uint8Array(await res.arrayBuffer()))
}
async function readRows(url){
 const response=await fetch(url+'?t='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(15000)})
 if(!response.ok)throw Error('Read failed')
 const obj=await response.json()
 if(!Array.isArray(obj.submissions))throw Error('Invalid response')
 return Promise.all(obj.submissions.map(async sealed=>({sealed,data:JSON.parse(decoder.decode(await decrypt(from64(sealed))))})))
}
const titles=['First Round','Group Cheers','Food to Party'],numbers=['01','02','03']
const storageKey='myd-brunch-pairs-20261212-v1',historyMode=location.pathname.endsWith('results.html')
const empty=()=>({name:'Anonymous',overall:'',pairs:titles.map(()=>({pick:'',note:''}))})
let data=empty(),config,active=0,versions=[0,0,0],sound=false,paused=false,players=[],posters=[]
const statuses=['A','B','Both','Neither']
const nav=()=>numbers.map((n,i)=>'<button aria-label="'+titles[i]+'">'+n+'</button>').join('')
const icon=path=>'<svg width="21" height="21" aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="'+path+'"/></svg>'
const html=`<main id="stage">
<div id="feed">${titles.map(t=>'<section><video muted playsinline loop preload="auto" aria-label="'+t+'"></video><div class="center">Loading…</div></section>').join('')}</div>
<header><div class="brand">Merchants Yard</div><nav>${nav()}</nav><button id="sound"></button></header>
<footer>
<div class="row"><h1 id="heading"></h1><div id="versions" role="group" aria-label="Watch version"><button>A · Gemini</button><button>B · Astra</button></div></div>
<div id="progress"><i></i></div>
<div id="picks" role="group" aria-label="Your pick"><span>My pick</span>${statuses.map(p=>'<button>'+p+'</button>').join('')}</div>
<div class="actions"><button id="notes">${icon('M4 4h16v13H9l-5 4zM8 9h8M8 13h5')}<span id="snippet">Add note</span></button><button class="primary" id="review">Review &amp; send</button></div>
</footer></main>
<dialog aria-labelledby="which">
<div class="row sheetHead"><div><h2 id="which"></h2><small id="watching"></small></div><button id="close">Done</button></div>
<div class="pad">
<label>Notes for this pair<textarea id="note" rows="3" placeholder="What worked or needs a change?"></textarea></label>
<label>Your name (optional)<input id="name" maxlength="80" autocomplete="off" placeholder="Anonymous"></label>
<p class="hint">You can send just a comment. Use the same name to update your answers. Anyone with the full link can read them.</p>
<details id="summary"><summary>All picks &amp; overall notes</summary>
<div id="recap"></div>
<label>Overall notes<textarea id="overall" rows="2"></textarea></label>
<div class="actions"><button id="copy">Copy answers</button><a id="results">Saved answers</a></div>
<textarea id="fallback" hidden readonly aria-label="Copy answers"></textarea>
</details>
<details id="previous"><summary>Reopen saved answers</summary><div id="history"></div></details>
<details><summary>About this pair &amp; downloads</summary>
<p class="hint">28 November · Winter Tipi. A is Gemini 4 Neon High. Codex directed revisions to 01 and 03. B is GPT-6.3 Astra.</p>
<small id="ready"></small><div class="actions"><button id="download">Download original</button></div>
</details>
</div>
<div class="sheetFoot"><p id="status" role="status">Drafts save in this browser.</p><button id="send" class="primary">Send answers</button></div>
</dialog>`
const format=(d,i)=>numbers[i]+' '+titles[i]+' · '+(d.pairs[i].pick||'No pick')+(d.pairs[i].note?'\n'+d.pairs[i].note:'')
const describe=d=>[d.name,...titles.map((_,i)=>format(d,i)),d.overall].filter(Boolean).join('\n\n')
const selected=()=>active*2+versions[active]
const soundIcon=()=>{
 $('#sound').innerHTML=icon('M11 4L5 9H2v6h3l6 5z '+(sound?'M15 8q4 4 0 8M18 5q7 7 0 14':'M16 9l6 6M16 15l6-6'))
 $('#sound').setAttribute('aria-label',sound?'Mute':'Turn sound on')
}
const blobs=[],inFlight=new Set(),failed=new Set()
let queue=[0,1,2,3,4,5]
async function preview(i){
 const file='p'+(i+1)+'.bin?v=14a'
 let cache
 try{cache=await caches.open('myd-0103-720-v1');const result=await cache.match(file)
  if(result)return await decrypt(new Uint8Array(await result.arrayBuffer()))
 }catch{}
 const result=await fetch(file,{priority:selected()===i?'high':'low',signal:AbortSignal.timeout(45000)})
 if(!result.ok)throw Error()
 const bytes=new Uint8Array(await result.arrayBuffer()),clear=await decrypt(bytes)
 if(cache)cache.put(file,new Response(bytes)).catch(()=>{})
 return clear
}
function pump(){
 while(queue.length&&inFlight.size<3){
  const i=queue.shift()
  if(blobs[i]||inFlight.has(i))continue
  inFlight.add(i)
  preview(i).then(bytes=>{
   blobs[i]=URL.createObjectURL(new Blob([bytes],{type:'video/mp4'}))
   $('#ready').textContent=blobs.filter(Boolean).length+' of 6 previews loaded'
  }).catch(()=>failed.add(i)).finally(()=>{
   inFlight.delete(i)
   if(selected()===i)play()
   pump()
  })
 }
}
function prioritize(){
 const id=selected()
 queue=[...new Set([id,id^1,...queue])].filter(i=>!failed.has(i))
 pump()
}
function badge(v,label,action){
 const el=v.nextElementSibling
 el.hidden=!label
 el.replaceChildren()
 if(!label)return
 if(!action){el.textContent=label;return}
 const b=document.createElement('button');b.textContent=label;b.onclick=action;el.append(b)
}
let request=0
function play(){
 const v=players[active],id=selected(),seq=++request
 players.forEach(other=>{if(other!==v){other.pause();other.muted=true}})
 if(document.hidden||$('dialog').open){v.pause();return}
 if(v.dataset.id!==String(id)){
  v.pause();v.removeAttribute('src');v.poster=posters[id];v.load()
  v.dataset.id=String(id)
 }
 if(failed.has(id))return badge(v,'Retry video',()=>{failed.delete(id);prioritize();play()})
 if(!blobs[id])return badge(v,'Loading…')
 if(v.src!==blobs[id]){v.src=blobs[id];v.load()}
 if(paused){v.pause();return badge(v,'Play',()=>{paused=false;play()})}
 v.muted=!sound
 const fallback=()=>{if(seq===request&&v.paused)badge(v,'Tap to play',()=>{paused=false;play()})}
 v.play().then(()=>{if(seq===request)badge(v,'')}).catch(()=>{
  if(seq!==request)return
  if(sound){sound=false;soundIcon();v.muted=true;v.play().then(()=>{if(seq===request)badge(v,'')}).catch(fallback)}
  else fallback()
 })
}
function refresh(){
 $('#heading').textContent=numbers[active]+'  '+titles[active]
 all('nav button').forEach((b,i)=>b.setAttribute('aria-current',String(i===active)))
 all('#versions button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===versions[active])))
 all('#picks button').forEach(b=>b.setAttribute('aria-pressed',String(data.pairs[active].pick===b.textContent)))
 $('#snippet').textContent=data.pairs[active].note.trim()||'Add note'
 $('#notes').setAttribute('aria-label','Notes for '+titles[active])
 $('#review').textContent='Review & send'
 $('#which').textContent=numbers[active]+'  '+titles[active]
 $('#watching').textContent=(versions[active]?'B · Astra':'A · Gemini')+'   /   '+(data.pairs[active].pick?'Pick · '+data.pairs[active].pick:'No pick yet')
 $('#recap').replaceChildren(...titles.map((_,i)=>{const p=document.createElement('article');p.textContent=format(data,i);return p}))
}
function focusReel(i){
 if(i<0||i>2||active===i)return
 active=i;paused=false;refresh();prioritize();play()
}
function jump(i){
 if(i<0||i>2)return
 $('#feed').scrollTop=i*$('#feed').clientHeight;focusReel(i)
}
function setup(){
 document.body.innerHTML=html
 players=all('video')
 players.forEach((v,i)=>{
  v.poster=posters[i*2]
  v.onclick=()=>{if(i===active){paused=!paused;play()}}
  v.onplaying=()=>{if(i!==active||$('dialog').open||paused||document.hidden)v.pause();else badge(v,'')}
  v.ontimeupdate=()=>{if(i===active)$('#progress i').style.transform='scaleX('+(v.currentTime/v.duration||0)+')'}
 })
 const feed=$('#feed')
 feed.onscroll=()=>focusReel(Math.round(feed.scrollTop/feed.clientHeight))
 window.onresize=()=>jump(active)
 document.onvisibilitychange=()=>{paused=false;play()}
 window.onpageshow=()=>{paused=false;play()}
 document.onkeydown=e=>{if(!$('dialog').open&&['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();jump(active+(e.key==='ArrowDown'?1:-1))}}
 all('nav button').forEach((b,i)=>b.onclick=()=>jump(i))
 all('#versions button').forEach((b,i)=>b.onclick=()=>{
  versions[active]=i;paused=false;refresh();prioritize();play()
 })
 $('#sound').onclick=()=>{sound=!sound;soundIcon();paused=false;play()}
 soundIcon()
 feedback()
 refresh();prioritize();play()
}
const same=(a,b)=>a.trim().toLowerCase()===b.trim().toLowerCase()
let baseline=null
function save(){
 $('#fallback').hidden=true
 try{
  localStorage.setItem(storageKey,JSON.stringify(data))
  $('#status').textContent='Draft saved in this browser.'
 }catch{$('#status').textContent='Draft storage unavailable. Send or copy before closing.'}
 refresh()
}
function setBaseline(row){
 baseline=row
 try{localStorage.setItem(storageKey+'-saved',JSON.stringify(row))}catch{}
}
function fill(){
 $('#name').value=data.name==='Anonymous'?'':data.name
 $('#overall').value=data.overall
 $('#note').value=data.pairs[active].note
 refresh()
}
async function historyList(){
 const h=$('#history')
 try{
  const rows=await readRows(config.store)
  h.replaceChildren()
  if(!rows.length)h.textContent='No answers sent yet.'
  for(const {data:row} of rows.reverse()){
   const card=document.createElement('article')
   card.textContent=new Date(row.ts).toLocaleString()+'\n'+describe(row)
   if(!historyMode){
    const button=document.createElement('button')
    button.textContent='Use these answers'
    button.onclick=()=>{
     if((data.overall||data.pairs.some(p=>p.pick||p.note))&&!confirm('Replace the draft on this device with these answers?'))return
     data=structuredClone(row);setBaseline(row);fill();save()
     $('#previous').open=false;$('dialog').scrollTop=0
    }
    card.append(document.createElement('br'),button)
   }
   h.append(card)
  }
 }catch{h.textContent='Could not load answers. Reopen to retry.'}
}
function merge(local,remote){
 if(!remote)return structuredClone(local)
 const base=baseline&&same(baseline.name,local.name)?baseline:empty()
 let conflict=false
 function field(l,r,b){
  if(l===b)return r
  if(r!==b&&r!==l)conflict=true
  return l
 }
 const next={...remote,...local,overall:field(local.overall,remote.overall,base.overall),
  pairs:local.pairs.map((p,i)=>({...remote.pairs[i],...p,
    pick:field(p.pick,remote.pairs[i].pick,base.pairs[i].pick),
    note:field(p.note,remote.pairs[i].note,base.pairs[i].note)}))}
 if(conflict&&!confirm('This name has different answers online. Replace conflicting answers with your edits? Cancel to reopen saved answers first.'))return null
 return next
}
async function send(){
 const status=$('#status'),button=$('#send')
 const draft=structuredClone(data)
 if(!draft.overall.trim()&&!draft.pairs.some(p=>p.note.trim()||p.pick)&&!baseline){status.textContent='Choose a pick or add a note first.';return}
 button.disabled=true;status.textContent='Sending…'
 try{
  const rows=await readRows(config.store)
  const remote=rows.find(r=>same(r.data.name,draft.name))?.data
  const next=merge(draft,remote)
  if(!next){status.textContent='Draft kept on this device.';return}
  next.ts=new Date().toISOString()
  const sealed=await seal(next)
  const submissions=rows.filter(r=>!same(r.data.name,draft.name)).map(r=>r.sealed)
  submissions.push(sealed)
  const r=await fetch(config.store,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({submissions}),signal:AbortSignal.timeout(15000)})
  if(!r.ok||!(await readRows(config.store)).some(row=>row.sealed===sealed))throw Error()
  setBaseline(next)
  if(JSON.stringify(data)===JSON.stringify(draft)){
   data=structuredClone(next);fill();save();status.textContent='Answers sent and verified.'
  }else status.textContent='Sent. Send again to include your latest edits.'
  if($('#previous').open)historyList()
 }catch{status.textContent='Save unverified. Retry or copy your answers.'}
 finally{button.disabled=false}
}
function feedback(){
 const sheet=$('dialog')
 try{
  const draft=JSON.parse(localStorage.getItem(storageKey))
  if(draft?.pairs?.length===3)data=draft
  baseline=JSON.parse(localStorage.getItem(storageKey+'-saved'))
 }catch{}
 fill()
 all('#picks button').forEach(b=>b.onclick=()=>{
  const p=data.pairs[active]
  p.pick=p.pick===b.textContent?'':b.textContent
  save()
 })
 function open(notes){
  fill();$('#summary').open=!notes;$('#previous').open=false
  sheet.showModal();sheet.scrollTop=0;play()
  if(notes)$('#note').focus()
 }
 $('#review').onclick=()=>open(false)
 $('#notes').onclick=()=>open(true)
 $('#close').onclick=()=>sheet.close()
 sheet.onclose=()=>{paused=false;play()}
 $('#note').oninput=e=>{data.pairs[active].note=e.target.value;save()}
 $('#overall').oninput=e=>{data.overall=e.target.value;save()}
 $('#name').oninput=e=>{data.name=e.target.value.trim()||'Anonymous';save()}
 $('#results').href='results.html'+location.hash
 $('#previous').ontoggle=e=>{if(e.target.open)historyList()}
 $('#send').onclick=send
 $('#copy').onclick=async()=>{
  const txt=describe(data)
  try{await navigator.clipboard.writeText(txt);$('#status').textContent='Answers copied.'}
  catch{const field=$('#fallback');field.hidden=false;field.value=txt;field.select();$('#status').textContent='Select and copy the text.'}
 }
 $('#download').onclick=async e=>{
  const b=e.currentTarget,item=config.media[selected()]
  b.disabled=true;b.textContent='Preparing original…'
  try{
   const bytes=await loadBytes(item.file)
   const a=document.createElement('a')
   a.download=item.name;a.href=URL.createObjectURL(new Blob([bytes],{type:'video/mp4'}))
   document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
   b.textContent='Download original'
  }catch{b.textContent='Retry original'}
  finally{b.disabled=false}
 }
}
async function start(){
 if(!token)throw Error()
 key=await crypto.subtle.importKey('raw',from64(token),'AES-GCM',false,['encrypt','decrypt'])
 config=JSON.parse(decoder.decode(await loadBytes('review.bin')))
 document.title='Merchants Yard · Brunch 01–03'
 if(historyMode){
  document.body.innerHTML='<main class="results"><div class="row"><h1>Saved answers</h1><a id="back">Back to review</a></div><div id="history">Loading…</div></main>'
  $('#back').href='./'+location.hash
  await historyList()
 }else{
  posters=Array.from(config.markup.matchAll(/poster="([^"]+)"/g),m=>m[1])
  setup()
 }
}
start().catch(()=>{document.body.textContent='Open the full review link from Apple Notes or reload to retry.'})
