// Users choose individual values to save, independently of scanned documents.
function entries(){
 try{
  const a=JSON.parse(localStorage.getItem('folio.fields')||'[]')
  return Array.isArray(a)?a.filter(e=>typeof e?.name==='string'&&typeof e?.value==='string'):[]
 }catch{return []}
}
function saveEntries(data,el){
 try{
  if(data.length)localStorage.setItem('folio.fields',JSON.stringify(data))
  else localStorage.removeItem('folio.fields')
  return true
 }catch{el.textContent='Browser storage is unavailable. These details were not saved.';return false}
}
function fieldEditor(root,onExit){
 let draft=entries(),active=-1
 root.innerHTML=`
 <p class="meta">Save text you use often, such as a name, email or company. Anyone using this browser profile can see these details.</p>
 <div class="detailList"></div>
 <form id="fieldCreate" autocomplete="off">
 <label>Label<input name="key" required maxlength="45" placeholder="Work email"></label>
 <label>Value<input name="content" required maxlength="160" placeholder="Text to insert"></label>
 <span class="fieldError" role="status"></span>
 <div class="between">${btn('exitFields','','Done','', 'type="button"')}<button class="primary" type="submit">${icon('Plus')}Save detail</button></div>
 </form>`
 const list=root.querySelector('.detailList'),form=root.querySelector('form'),key=form.elements.key,content=form.elements.content,msg=root.querySelector('.fieldError'),submit=form.querySelector('button[type=submit]')
 function clear(){key.value='';content.value='';active=-1;submit.innerHTML=icon('Plus')+'Save detail'}
 function paint(){
  list.innerHTML=draft.map((d,i)=>`<div class="detailRow row">
   <button class="plain grow" aria-label="Edit ${esc(d.name)}"><strong class="ellipsis">${esc(d.name)}</strong><span class="meta ellipsis">${esc(d.value)}</span></button>
   ${ib('fieldEdit'+i,'Pencil','Edit detail')}${ib('fieldRemove'+i,'Trash2','Remove '+esc(d.name))}
  </div>`).join('')
  list.querySelectorAll('.detailRow').forEach((row,i)=>{
   const [label,edit,remove]=row.querySelectorAll('button')
   edit.onclick=label.onclick=()=>{active=i;key.value=draft[i].name;content.value=draft[i].value;msg.textContent='';submit.innerHTML=icon('Check')+'Update detail';content.focus()}
   remove.onclick=()=>{
    const next=draft.filter((_,k)=>k!==i)
    if(saveEntries(next,msg)){draft=next;msg.textContent='Detail removed.';clear();paint()}
   }
  })
 }
 form.onsubmit=e=>{
  e.preventDefault()
  const name=key.value.trim(),value=content.value.trim()
  if(!name||!value){msg.textContent='Enter both a label and a value.';return}
  if(draft.some((d,i)=>d.name.toLowerCase()===name.toLowerCase()&&i!==active)){msg.textContent='That label already exists. Edit it or use a different label.';return}
  const next=draft.slice();next[active<0?draft.length:active]={name,value}
  if(saveEntries(next,msg)){draft=next;clear();paint();msg.textContent='Saved in this browser.';list.scrollTop=list.scrollHeight}
 }
 root.querySelector('[data-act=exitFields]').onclick=onExit
 paint()
}
function manageFields(){
 modal('Form details','<div id="fieldEditor"></div>')
 fieldEditor($('#fieldEditor'),close)
}
function quickFields(host,field){
 function refresh(){
  const data=entries()
  host.innerHTML='<div class="between"><strong>Saved details</strong>'+btn('editDetails','Pencil',data.length?'Manage':'Add details','plain link')+'</div><div class="fieldChips"></div>'
  for(const entry of data){
   const b=document.createElement('button')
   b.textContent=entry.name;b.title=entry.value
   b.onclick=()=>{field.value=entry.value;field.focus();field.select()}
   host.querySelector('.fieldChips').append(b)
  }
  host.querySelector('[data-act=editDetails]').onclick=()=>{
   const parent=host.parentElement
   for(const node of parent.children)node.hidden=true
   const wrapper=document.createElement('div')
   wrapper.innerHTML='<strong>Form details</strong><div></div>';parent.append(wrapper)
   fieldEditor(wrapper.querySelector('div'),()=>{wrapper.remove();for(const node of parent.children)node.hidden=false;refresh()})
  }
 }
 refresh()
}
const extraTools=[['watermark','Stamp','Watermark','purple'],['numbering','Hash','Page numbers',''],['fields','ContactRound','Form details','green'],['find','FileSearch','Search scans','orange']]
let expandedTools=false
function toggleMoreTools(){
 expandedTools=!expandedTools
 const b=$('[data-act=showTools]')
 b.innerHTML=(expandedTools?'Show less':'More tools')+icon(expandedTools?'ChevronUp':'ChevronDown')
 b.setAttribute('aria-expanded',String(expandedTools))
 $('#extraTools').hidden=!expandedTools
}
function moreTools(){
 return `<div class="tools" id="extraTools" ${expandedTools?'':'hidden'}>${extraTools.map(([key,...args])=>quickButton('desk:'+key,...args)).join('')}</div>`
}
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim()
const shapeKey=p=>JSON.stringify([p.q,p.rot,p.tilt||0,p.filter,p.light,p.contrast,p.shadow||0,p.sharp||0])
const indexed=p=>p.readKey===shapeKey(p)&&typeof p.scanText==='string'
function invalidateIndex(d){
 for(const p of d.pages)if(!indexed(p)){delete p.readKey;delete p.scanText}
}
async function updateStored(d){
 if(!db||d.temporary||d.sessionOnly||d.sample||!settings.save)return false
 try{await transaction('put',d);return true}
 catch{toast('Could not update storage. Changes only apply to this tab.');return false}
}
const shelfState={query:'',sort:0,tag:'',stars:false,chosen:[],picking:false}
function labelsOf(d){return d.labels||[]}
function allLabels(){return [...new Set(docs.flatMap(labelsOf))].sort((a,b)=>a.localeCompare(b))}
function classify(d){
 const old=labelsOf(d)
 modal('Organize document',`<label>Name<input id="shelfName" maxlength="160" value="${esc(d.title)}"></label>
 <label>Tags<input id="shelfTags" maxlength="220" placeholder="Receipts, Work, 2026" value="${esc(old.join(', '))}"></label>
 <div class="fieldChips" id="tagChoices"></div>
 ${check('shelfStar','Add to favorites',d.favorite)}
 <div class="actions">${btn('close','','Cancel')}${btn('storeInfo','Check','Save','primary')}</div>`)
 for(const item of allLabels()){
  const b=document.createElement('button')
  b.textContent=item;b.onclick=()=>{
   const list=$('#shelfTags').value.split(',').map(s=>s.trim()).filter(Boolean)
   $('#shelfTags').value=(list.includes(item)?list.filter(s=>s!==item):[...list,item]).join(', ')
  }
  $('#tagChoices').append(b)
 }
 $('[data-act=storeInfo]').onclick=async()=>{
  const title=$('#shelfName').value.trim()
  if(!title)return $('#shelfName').focus()
  d.title=title;d.labels=[...new Set($('#shelfTags').value.split(',').map(s=>s.trim()).filter(Boolean))]
  d.favorite=$('#shelfStar').checked;close()
  if(mode==='editor'){changed();$('.title span').textContent=title}
  else {if(!await updateStored(d))toast('Updated in this tab only.');library()}
 }
}
function findInDoc(d,term){
 if(!term)return {pos:0}
 if(norm([d.title,...labelsOf(d)].join(' ')).includes(term))return {pos:0}
 for(let i=0;i<d.pages.length;i++){
  const p=d.pages[i]
  if(!indexed(p))continue
  const txt=p.scanText.replace(/\s+/g,' ').trim()
  const at=norm(txt).indexOf(term)
  if(at!==-1){
   const left=Math.max(0,at-26),right=Math.min(txt.length,at+term.length+50)
   return {pos:i,snippet:(left?'…':'')+txt.slice(left,right)+(right<txt.length?'…':'')}
  }
 }
 return null
}
function library(){
 clearBase();doc=null;src=null
 const state=shelfState,tags=allLabels()
 if(!tags.includes(state.tag))state.tag=''
 state.chosen=state.chosen.filter(id=>docs.some(d=>d.id===id))
 const total=docs.reduce((s,d)=>s+d.pages.length,0),count=docs.reduce((s,d)=>s+d.pages.filter(indexed).length,0)
 show('library',`<div class="between"><h1>My documents</h1>${btn('home','Plus','New scan','primary')}</div>
 ${docs.length?`<div class="shelfTop">
 <div class="search">${icon('Search')}<input type="search" aria-label="Search documents" value="${esc(state.query)}" placeholder="Search names, tags and scanned text"></div>
 <select aria-label="Sort documents" id="shelfSort"><option>Newest first</option><option>Oldest first</option><option>Name A–Z</option></select>
 ${btn('pickMany',state.picking?'X':'FileStack',state.picking?'Cancel':'Combine scans')}
 </div>
 <div class="between shelfFilters">
 <div id="tagList">${btn('everything','','All scans','','aria-pressed="'+(!state.stars&&!state.tag)+'"')}${btn('favorites','Star','Favorites','','aria-pressed="'+state.stars+'"')}
 ${tags.map((s,i)=>btn('tag'+i,'',esc(s),'','aria-pressed="'+(s===state.tag)+'"')).join('')}</div>
 ${btn('indexText','ScanText','Text search · '+count+'/'+total,'plain link')}
 </div>
 <div id="chosen" ${state.picking?'':'hidden'}></div>`:''}
 <div id="results"></div>`)
 const byId=id=>docs.find(d=>d.id===id)
 function refresh(){
  const term=norm(state.query)
  const list=docs.filter(d=>(!state.stars||d.favorite)&&(!state.tag||labelsOf(d).includes(state.tag))).map(d=>[d,findInDoc(d,term)]).filter(a=>a[1])
  if(state.sort===1)list.reverse();if(state.sort===2)list.sort((a,b)=>a[0].title.localeCompare(b[0].title))
  if(state.picking&&$('#chosen')){
   $('#chosen').innerHTML='<span>'+state.chosen.length+' selected · Choose in page order</span>'+btn('combineNow','Files','Combine','primary',state.chosen.length<2?'disabled':'')
   $('[data-act=combineNow]').onclick=()=>combineDocuments(state.chosen.map(byId))
  }
  $('#results').innerHTML=list.length?'<div class="docs">'+list.map(([d,hit],j)=>{
   const order=state.chosen.indexOf(d.id),selected=order!==-1
   const tile=card(d,j,hit)
   return `<article class="shelfDoc ${state.picking&&selected?'selectedDoc':''}">
    ${tile}
    ${state.picking?'<span class="sequence">'+(selected?order+1:'+')+'</span>':`<div class="docButtons">
    ${ib('star'+j,'Star',d.favorite?'Remove favorite':'Add favorite','aria-pressed="'+!!d.favorite+'"')}${ib('labels'+j,'Tags','Rename or tag document')}</div>`}
    ${hit.snippet?'<p class="searchMatch">Page '+(hit.pos+1)+' · '+esc(hit.snippet)+'</p>':''}
    ${labelsOf(d).length?'<div class="docTags">'+labelsOf(d).map(t=>'<span>'+esc(t)+'</span>').join('')+'</div>':''}
   </article>`
  }).join('')+'</div>':'<div class="panel blank"><div class="tile">'+icon('FolderOpen')+'</div><h2>'+(docs.length?'No matching documents':'No documents yet')+'</h2><p>'+(docs.length?(count<total?'Some pages are not yet searchable. Use Text search to read them.':'Try another search or clear your filters.'):'Scans you save in this browser will appear here.')+'</p>'+(docs.length?btn('clearFilters','RefreshCw','Clear filters'):btn('home','ScanLine','Start scanning','primary'))+'</div>'
  if($('[data-act=clearFilters]'))$('[data-act=clearFilters]').onclick=()=>{state.query='';state.stars=false;state.tag='';library()}
  list.forEach(([d,hit],j)=>{
   const b=$('[data-doc="'+j+'"]')
   b.onclick=()=>{
    if(state.picking){
     const idx=state.chosen.indexOf(d.id)
     if(idx===-1)state.chosen.push(d.id);else state.chosen.splice(idx,1)
     refresh();return
    }
    doc=d;editor(hit.pos)
   }
   if(state.picking)return
   $('[data-act=star'+j+']').onclick=async()=>{d.favorite=!d.favorite;refresh();if(!await updateStored(d))toast('Updated in this tab only.')}
   $('[data-act=labels'+j+']').onclick=()=>classify(d)
  })
 }
 if(docs.length){
  $('#shelfSort').selectedIndex=state.sort
  $('.search input').oninput=e=>{state.query=e.target.value;refresh()}
  $('#shelfSort').onchange=e=>{state.sort=e.target.selectedIndex;refresh()}
  $('[data-act=everything]').onclick=()=>{state.stars=false;state.tag='';library()}
  $('[data-act=favorites]').onclick=()=>{state.stars=!state.stars;state.tag='';library()}
  tags.forEach((s,i)=>$('[data-act=tag'+i+']').onclick=()=>{state.stars=false;state.tag=state.tag===s?'':s;library()})
  $('[data-act=pickMany]').onclick=()=>{state.picking=!state.picking;state.chosen=[];library()}
  $('[data-act=indexText]').onclick=()=>indexDialog(total,count)
 }
 refresh()
}
function combineDocuments(list){
 const merge=()=>list.flatMap(d=>d.pages.map(p=>({...p,q:p.q.map(point=>point.slice()),id:uid()})))
 const count=list.reduce((s,d)=>s+d.pages.length,0)
 modal('Combine scans','<p>Build a new document in this order. The originals will stay in My documents.</p><div id="mergeOrder"></div><label>Name<input maxlength="160" id="mergedTitle" value="Combined scans"></label>'+btn('doMerge','Files','Combine '+pages(count),'primary full'))
 function paint(){
  $('#mergeOrder').innerHTML=list.map((d,j)=>'<div class="fileRow row"><span class="grow ellipsis">'+(j+1)+'. '+esc(d.title)+'</span>'+ib('earlierDoc'+j,'ArrowUp','Move up',j===0?'disabled':'')+ib('laterDoc'+j,'ArrowDown','Move down',j===list.length-1?'disabled':'')+'</div>').join('')
  list.forEach((d,j)=>{
   function move(delta){list.splice(j,1);list.splice(j+delta,0,d);paint()}
   $('[data-act=earlierDoc'+j+']').onclick=()=>move(-1)
   $('[data-act=laterDoc'+j+']').onclick=()=>move(1)
  })
 }
 $('[data-act=doMerge]').onclick=async()=>{
  const title=$('#mergedTitle').value.trim()||'Combined scans'
  close();shelfState.chosen=[];shelfState.picking=false;shelfState.query='';shelfState.stars=false;shelfState.tag=''
  doc=newDoc(title,merge());await persist();await editor()
 }
 paint()
}
function indexDialog(total,count){
 const remaining=total-count
 modal('Search inside scans',`<p>Folio can read ${ocrLanguage()} text on the visible pages of your saved scans. Search results may contain recognition errors.</p>
 <div class="info"><strong>${count} of ${total} pages ready</strong><br>Recognized text stays in this browser alongside the scan. Editing a page can make it necessary to read it again.</div>
 <div class="stack" style="margin-top:18px">${remaining?btn('readAll','ScanText','Read '+pages(remaining),'primary'):btn('focusSearch','Search','Search documents','primary')}
 ${count||db?btn('removeText','Trash2','Clear recognized text','danger'):''}</div>`)
 if(remaining)$('[data-act=readAll]').onclick=readScans
 else $('[data-act=focusSearch]').onclick=()=>{close();$('.search input').focus()}
 if(count||db)$('[data-act=removeText]').onclick=()=>{
  modal('Clear recognized text?','<p>Remove search text from every saved scan in this browser. The scans stay in My documents. You can run text recognition again later.</p><div class="actions">'+btn('close','','Cancel')+btn('eraseIndex','Trash2','Clear text','danger')+'</div>')
  $('[data-act=eraseIndex]').onclick=()=>{
   close()
   task('Clearing text',async()=>{
    const clean=d=>{for(const p of d.pages){delete p.scanText;delete p.readKey}}
    if(db)await new Promise((resolve,reject)=>{
     const tx=db.transaction(storeName,'readwrite')
     const req=tx.objectStore(storeName).openCursor()
     tx.oncomplete=resolve
     tx.onabort=()=>reject(tx.error)
     req.onsuccess=()=>{
      const cursor=req.result
      if(!cursor)return
      const d=cursor.value
      if(d.pages.some(p=>p.scanText!==undefined)){clean(d);cursor.update(d)}
      cursor.continue()
     }
    })
    for(const d of docs)clean(d)
    shelfState.query='';library();toast('Recognized text cleared')
   })
  }
 }
}
async function readScans(){
 close()
 await task('Reading saved scans',async()=>{
  let worker,stopping=false,temporary=false,read=0
  const stop=document.createElement('button')
  stop.textContent='Stop after this page';stop.onclick=()=>{stopping=true;stop.disabled=true;stop.textContent='Stopping…'}
  stop.style.marginTop='18px';busy.append(stop)
  const n=docs.reduce((v,d)=>v+d.pages.filter(p=>!indexed(p)).length,0)
  try{
   worker=await recognizer()
   for(const d of docs){
    if(stopping)break
    let modified=false
    try{
     for(const p of d.pages){
      if(stopping)break
      if(indexed(p))continue
      progress('Reading page '+(read+1)+' of '+n,d.title)
      const key=shapeKey(p),raw=await fromBlob(p.blob,2500),image=render(raw,p,2000)
      raw.width=1
      try{
       const result=await worker.recognize(image)
       p.scanText=result.data.text.trim();p.readKey=key;read++;modified=true
      }finally{image.width=1}
      await pause()
     }
    }finally{if(modified&&!await updateStored(d))temporary=true}
   }
   toast((stopping?'Stopped. ':'')+pages(read)+' processed.'+(temporary?' Some results are available only in this tab.':''))
  }finally{
   stop.remove();await worker?.terminate();library();$('.search input')?.focus()
  }
 })
}
