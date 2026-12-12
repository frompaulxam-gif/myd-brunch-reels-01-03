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
async function openReview(){
 if(!token)throw Error('Link missing')
 key=await crypto.subtle.importKey('raw',from64(token),'AES-GCM',false,['encrypt','decrypt'])
 const info=JSON.parse(decoder.decode(await loadBytes('review.bin')))
 document.title='Merchants Yard · Gemini vs Astra'
 document.body.innerHTML=info.markup
 const historyMode=location.pathname.endsWith('results.html')
 const link=$('#results')
 link.href=(historyMode?'./':'results.html')+location.hash
 if(historyMode){
   link.textContent='Back to review'
   $('nav').replaceChildren(link)
   $('main').replaceChildren(Object.assign(document.createElement('h1'),{textContent:'Saved answers'}),$('#history'))
 }else{
   setupMedia(info.media)
   setupForm(info.store)
 }
 await showSaved(info.store,historyMode)
}
function setupMedia(media){
 const videos=all('video')
 const pending=new Set()
 async function load(v){
  if(v.src||pending.has(v))return
  pending.add(v)
  const item=media[Number(v.dataset.clip)]
  const label=v.nextElementSibling
  label.textContent='Loading video…'
  try{
    const bytes=await loadBytes(item.file)
    if(bytes.byteLength!==item.size)throw Error('Incomplete video')
    v.src=URL.createObjectURL(new Blob([bytes],{type:'video/mp4'}))
    v.preload='metadata'
    const open=document.createElement('a')
    open.href=v.src;open.download=item.name;open.textContent='Download MP4'
    label.replaceChildren(open)
  }catch{
    const retry=document.createElement('button')
    retry.textContent='Retry video';retry.onclick=()=>load(v)
    label.replaceChildren(retry)
  }finally{pending.delete(v)}
 }
 const observer=new IntersectionObserver(entries=>{
   for(const entry of entries)if(entry.isIntersecting){observer.unobserve(entry.target);load(entry.target)}
 },{rootMargin:'280px'})
 videos.forEach((v,i)=>{
   v.id='clip'+i
   v.after(Object.assign(document.createElement('div'),{className:'loader'}))
   observer.observe(v)
   v.onplay=()=>videos.forEach(other=>{if(other!==v)other.pause()})
 })
 all('nav a').forEach(a=>a.onclick=e=>{
   e.preventDefault()
   const target=document.querySelector(a.getAttribute('href'))
   target.scrollIntoView({block:'start'})
   if(target.tagName==='VIDEO')load(target)
 })
}
const titles=['01 First Round','02 Group Cheers','03 Food to Party'];
const storageKey='myd-brunch-pairs-20261212-v1';
const sections=()=>all('section')
function snapshot(){
 return {name:$('#name').value.trim()||'Anonymous',overall:$('#overall').value,
   pairs:sections().map(s=>({pick:s.querySelector('[aria-pressed=true]')?.textContent||'',note:s.querySelector('textarea').value}))}
}
function describe(data){
 return [data.name,...data.pairs.map((p,i)=>[titles[i]+' · '+(p.pick||'Open'),p.note].filter(Boolean).join('\n')),data.overall].filter(Boolean).join('\n\n')
}
function restore(data){
 $('#name').value=data.name==='Anonymous'?'':data.name
 $('#overall').value=data.overall
 sections().forEach((s,i)=>{
   s.querySelector('textarea').value=data.pairs[i].note
   s.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.textContent===data.pairs[i].pick)))
 })
}
async function readRows(url){
 const response=await fetch(url+'?t='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(15000)})
 if(!response.ok)throw Error('Read failed')
 const obj=await response.json()
 if(!Array.isArray(obj.submissions))throw Error('Invalid response')
 return Promise.all(obj.submissions.map(async sealed=>({sealed,data:JSON.parse(decoder.decode(await decrypt(from64(sealed))))})))
}
async function showSaved(url,historyMode){
 const area=$('#history')
 try{
   const rows=await readRows(url)
   area.replaceChildren()
   if(!rows.length&&historyMode)area.textContent='No answers sent yet.'
   for(const {data} of rows.reverse()){
     const card=document.createElement('article')
     card.textContent=new Date(data.ts).toLocaleString()+'\n'+describe(data)
     if(!historyMode){
       const load=document.createElement('button')
       load.textContent='Use these answers'
       load.onclick=()=>{
         const before=snapshot()
         if((before.overall||before.pairs.some(p=>p.pick||p.note))&&!confirm('Replace your current draft with these answers?'))return
         restore(data);$('#overall').dispatchEvent(new Event('input',{bubbles:true}))
         $('#pair1').scrollIntoView()
       }
       card.append(document.createElement('br'),load)
     }
     area.append(card)
   }
 }catch{area.textContent='Saved answers are unavailable. Reload to retry.'}
}
function setupForm(url){
 const status=$('#status')
 try{
   const saved=localStorage.getItem(storageKey)
   if(saved)restore(JSON.parse(saved))
 }catch{status.textContent='Browser storage unavailable. Copy your answers before closing.'}
 function save(){
   $('#fallback').hidden=true
   let message='Draft saved in this browser'
   try{localStorage.setItem(storageKey,JSON.stringify(snapshot()))}
   catch{message='Draft could not save. Copy your answers before closing.'}
   for(const small of all('aside small'))small.textContent=message
   status.textContent=message
 }
 $('main').oninput=save
 sections().forEach(section=>{
   const options=section.querySelectorAll('button')
   options.forEach(b=>b.onclick=()=>{
     const pressed=b.getAttribute('aria-pressed')==='true'
     options.forEach(other=>other.setAttribute('aria-pressed',String(other===b&&!pressed)))
     save()
   })
 })
 $('#copy').onclick=async()=>{
   const text=describe(snapshot())
   try{await navigator.clipboard.writeText(text);status.textContent='Answers copied.'}
   catch{const field=$('#fallback');field.hidden=false;field.value=text;field.select();status.textContent='Select and copy the text below.'}
 }
 $('#send').onclick=async()=>{
   const button=$('#send')
   button.disabled=true
   const draft=snapshot()
   status.textContent='Sending…'
   try{
     const rows=await readRows(url)
     const sealed=await seal({...draft,ts:new Date().toISOString()})
     const submissions=rows.filter(r=>r.data.name.toLowerCase()!==draft.name.toLowerCase()).map(r=>r.sealed)
     submissions.push(sealed)
     const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({submissions}),signal:AbortSignal.timeout(15000)})
     if(!response.ok||!(await readRows(url)).some(r=>r.sealed===sealed))throw Error('Write failed')
     status.textContent=JSON.stringify(draft)===JSON.stringify(snapshot())?'Answers sent and verified.':'Answers sent. Send again to include your latest edits.'
     await showSaved(url,false)
   }catch{status.textContent='Couldn’t verify the save. Retry or copy your answers.'}
   finally{button.disabled=false}
 }
}
openReview().catch(()=>{document.body.textContent='Open the full Merchants Yard review link from Apple Notes. If you already did, reload to retry.'})
