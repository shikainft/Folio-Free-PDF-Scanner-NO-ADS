const $=s=>document.querySelector(s)
const icon=(name,size=20)=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" style="--size:'+size+'">'+paths[name]+'</svg>'
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const btn=(a,i,label,cls='',extra='')=>`<button data-act="${a}" class="${cls}" ${extra}>${i?icon(i):''}${label}</button>`
const ib=(a,i,label,extra='')=>btn(a,i,'','icon',`title="${label}" aria-label="${label}" ${extra}`)
const pages=n=>n+' page'+(n===1?'':'s')
const size=n=>n>1e6?(n/1e6).toFixed(1)+' MB':Math.max(1,Math.round(n/1000))+' KB'
const fileName=s=>s.trim().replace(/[\\/:*?"<>|\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,'-').replace(/\.pdf$/i,'')||'Scan'
const uid=()=>crypto.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2)
const main=$('#main'),dialog=$('#dialog'),busy=$('#busy')
const pause=()=>new Promise(r=>setTimeout(r,15))
const tools=[['Files','Merge PDFs',''],['Scissors','Split PDF','purple'],['Minimize2','Compress PDF','orange'],['ScanText','Extract text','green']]
const instructions=['Combine two or more PDF files in the order you choose.','Save selected pages as a new PDF or download each page separately.','Create a smaller, image-based PDF. Selectable text, links and forms will be flattened.','Read text from photos or scanned PDFs on this device. Review the result for errors.']
const settings={language:'English',save:true,auto:true,paper:'A4',quality:'High'}
try{Object.assign(settings,JSON.parse(localStorage.folioSettings||'{}'))}catch{}
let docs=[],doc=null,index=0,mode='home',db,toastTimer,cleanup=null,toolFiles=[],toolIndex=0,output=null
let sampleThumbs=[],scanMode='Document'
function setMode(type){
 scanMode=type
 document.querySelectorAll('.modes button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.act==='mode:'+type)))
 const hint=$('#modeHint')
 if(hint)hint.textContent=scanTypes.find(([name])=>name===type)[2]
}
function modePicker(){
 return '<div class="modes" role="group" aria-label="Scan mode">'+scanTypes.map(([name,ic])=>btn('mode:'+name,ic,name,'','aria-pressed="'+(scanMode===name)+'"')).join('')+'</div>'
}
document.querySelectorAll('[data-i]').forEach(i=>i.outerHTML=icon(i.dataset.i))
function toast(s){clearTimeout(toastTimer);$('#toast').textContent=s;toastTimer=setTimeout(()=>$('#toast').textContent='',3700)}
function close(){
 if(dialog.open&&dialog.dataset.temp){toolFiles=[];delete dialog.dataset.temp}
 if(cleanup){cleanup();cleanup=null}
 dialog.close();dialog.innerHTML=''
}
function modal(title,body,wide=false){
 close();dialog.className=wide?'wide':''
 dialog.innerHTML='<div class="between"><h2 id="modalTitle">'+title+'</h2>'+ib('close','X','Close')+'</div>'+body
 dialog.setAttribute('aria-labelledby','modalTitle');dialog.showModal()
}
dialog.oncancel=e=>{e.preventDefault();close()}
dialog.onclick=e=>{if(e.target===dialog){let r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()}}
busy.oncancel=e=>e.preventDefault()
function progress(title,detail=''){ $('#status').textContent=title;$('#detail').textContent=detail }
async function task(title,fn){
 progress(title);busy.showModal()
 try{await pause();await fn()}
 catch(e){console.error(e);let msg=e.name==='PasswordException'||/encrypted|password/i.test(e.message)?'This PDF is locked. Choose an unlocked copy.':e.message||'Try another file.'
 modal('Unable to finish','<p>'+esc(msg)+'</p>'+btn('close','','Close','full'))}
 finally{busy.close()}
}
const storeName='documents'
async function init(){
 try{
  db=await new Promise((ok,no)=>{
   const q=indexedDB.open('folio-scans',1)
   q.onupgradeneeded=()=>q.result.createObjectStore(storeName,{keyPath:'id'})
   q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)
  })
  docs=await transaction('getAll');docs.sort((a,b)=>b.updated-a.updated)
 }catch{db=null;toast('Storage unavailable. Download your work before leaving.')}
 if(mode==='home')home()
 if(mode==='library')library()
}
function transaction(method,arg){
 return new Promise((ok,no)=>{
  const tx=db.transaction(storeName,method==='getAll'?'readonly':'readwrite'),store=tx.objectStore(storeName)
  const q=arg===undefined?store[method]():store[method](arg)
  tx.oncomplete=()=>ok(q.result);tx.onabort=()=>no(tx.error)
 })
}
function sortDocs(){docs.sort((a,b)=>b.updated-a.updated)}
// Keep pending writes out of the stored document. Only the newest write owns the label.
const pendingWrites=new WeakMap()
async function persist(){
 if(!doc||doc.sample)return
 invalidateIndex(doc)
 pendingWrites.delete(doc)
 if(doc.sessionOnly){doc.temporary=true;saveLabel();return}
 doc.updated=Date.now()
 if(!docs.includes(doc))docs.unshift(doc)
 sortDocs()
 if(!db||!settings.save){doc.temporary=true;saveLabel();return}
 const current=doc,write=Symbol()
 current.temporary=false
 pendingWrites.set(current,write)
 saveLabel()
 try{await transaction('put',current)}
 catch{
  if(pendingWrites.get(current)===write){
   current.temporary=true
   if(doc===current)toast('Could not save locally. Download a PDF before leaving.')
  }
 }finally{
  if(pendingWrites.get(current)===write){
   pendingWrites.delete(current)
   if(doc===current)saveLabel()
  }
 }
}
function saveLabel(){
 const label=$('#savelabel')
 if(!label||!doc)return
 label.textContent=doc.sample?'Sample document':doc.sessionOnly?'Export before leaving':doc.temporary?'In this tab only':pendingWrites.has(doc)?'Saving…':'Saved on this device'
}
function changed(){if(doc.sample){doc.sample=false;doc.id=uid()}persist()}
function show(where,html){
 mainZoom?.disconnect();mainZoom=null
 document.body.dataset.screen=where
 mode=where;main.className=where;main.innerHTML=html
 document.querySelectorAll('nav button').forEach(b=>b.dataset.act===(mode==='editor'?'home':mode)?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'))
 window.scrollTo(0,0)
}
function card(d,i,hit=null){
 const isExample=typeof d==='string'
 const title=isExample?d:d.title,sub=isExample?'1 page':pages(d.pages.length)+' · '+(d.temporary?'This tab':new Date(d.updated).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}))
 const inShelf=Number.isInteger(hit?.pos)
 return btn(inShelf?'shelfItem':isExample?'example:'+i:'open:'+d.id,'',`<span class="cover ${isExample?'sample'+i:''}"><img alt="" src="${isExample?sampleThumbs[i]||'':d.pages[inShelf?hit.pos:0].thumb}"></span><span class="docText"><span><strong class="ellipsis">${esc(title)}</strong><small>${sub}</small></span>${icon('ChevronRight')}</span>`,'doc',inShelf?'data-doc="'+i+'"':'')
}
function quickButton(action,ic,name,cls){
 return btn(action,'','<span class="tile '+cls+'">'+icon(ic)+'</span>'+name+icon('ChevronRight'),'tool')
}
function quickTools(){return `<section><div class="between sectionHead"><h2>Quick tools</h2>${btn('showTools','',(expandedTools?'Show less':'More tools')+icon(expandedTools?'ChevronUp':'ChevronDown'),'plain link','aria-expanded="'+expandedTools+'"')}</div><div class="tools">${deskTools.map(([key,...args])=>quickButton('desk:'+key,...args)).join('')}${tools.map((args,i)=>quickButton('tool:'+i,...args)).join('')}</div>${moreTools()}</section>`}
function home(){
 clearBase();doc=null;src=null;output=null;toolFiles=[]
 show('home',`<div class="hero">
 <img src="scan.svg" alt="" draggable="false">
 <h1>Scan to PDF</h1><p id="modeHint" aria-live="polite">${scanTypes.find(([name])=>name===scanMode)[2]}</p>
 ${modePicker()}
 <div class="row">${btn('camera','Camera','Use camera','primary')}${btn('import','Upload','Import files')}</div>
 <small>or drop images, PDFs or office files here</small></div>
 <div class="editorEntries"><button class="smartEntry" data-act="desk:revise"><span class="tile">${icon('FilePenLine')}</span><span class="grow"><strong>Edit PDF</strong><small>Edit scans, documents and tables</small></span>${icon('ChevronRight')}</button>
 <button class="smartEntry" data-act="desk:smart"><span class="tile">${icon('Sparkles')}</span><span class="grow"><strong>Smart review</strong><small>Find private details, fill forms and suggest a file name</small></span>${icon('ChevronRight')}</button>
 <button class="smartEntry findEntry" data-act="desk:findPdf"><span class="tile">${icon('TextSearch')}</span><span class="grow"><strong>Find &amp; replace</strong><small>Search for words across PDF pages</small></span>${icon('ChevronRight')}</button></div>
 <div class="desktopTools">${quickTools()}
 ${convertSection()}</div>
 <section><div class="between sectionHead"><h2>${docs.length?'Recent documents':'Try a sample'}</h2>${docs.length?btn('library','','View all'+icon('ChevronRight'),'plain link'):''}</div><div class="docs">${(docs.length?docs.slice(0,3):examples).map(card).join('')}</div></section>
 ${docs.length?'<div class="sampleLink">'+btn('example:0','WandSparkles','Try a sample scan','plain link')+'</div>':''}`)
}
const select=(id,list,val)=>'<select id="'+id+'">'+list.map(x=>'<option '+(x===val?'selected':'')+'>'+x+'</option>').join('')+'</select>'
const check=(id,label,state=false)=>'<label class="check"><input type="checkbox" id="'+id+'" '+(state?'checked':'')+'>'+label+'</label>'
const paperFields=()=>'<div class="row"><label class="grow">Page size'+select('paper',['A4','Letter','Fit image'],settings.paper)+'</label><label class="grow">Quality'+select('quality',['High','Balanced','Small'],settings.quality)+'</label></div>'
function preferences(){
 modal('Settings',btn('fieldSettings','ContactRound','Manage form details','full')+check('save','Save scans on this device',settings.save)+'<p>When off, new scans and changes stay in this tab until you leave. Earlier saved copies remain.</p>'+check('auto','Detect page edges in photos',settings.auto)+'<label>Text recognition'+select('recognitionLanguage',['English','Portuguese'],ocrLanguage())+'</label><p>Used for scans, document search, Smart review and file conversion. Clear recognized text and read saved scans again to change their search language.</p><h3>PDF defaults</h3>'+paperFields()+btn('prefs','','Save settings','primary full'))
}
function help(){
 modal('Using Folio','<h3>Capture or import</h3><p>Place a flat sheet on a dark surface in even light. Use the camera, drop files, paste an image or import several files at once.</p><h3>Adjust the scan</h3><p>Document, Receipt and Whiteboard clean up new photos. Photo keeps the full frame. Imported PDFs keep their colors until you choose a filter. In the editor, drag the Compare divider to check the result, use Crop to fix perspective and select Straighten for tilted text. Original restores the page colors.</p><h3>Find and replace</h3><p>Choose Find &amp; replace or press Ctrl or Command + F in the page editor. Enter a word or a phrase on one line. Options lets you match case, look for whole words and choose pages. Tap a result to inspect it. Replace one or all, highlight matches, or redact whole matched words. Undo reverses an entire batch. Save PDF makes a separate file. Review OCR and check the fit of longer replacements before sharing.</p><h3>Zoom and edit</h3><p>Use minus and plus or pinch on a page. Tap the percentage to fit the page, or the arrows to fit its width. On a keyboard use −, + and 0. Choose Edit text to replace a recognized line visually. Move or resize new text with the corner handle. Use Redact for private information. For longer changes, use Extract text, then Find and replace and export a new file.</p><h3>Smart review</h3><p>Choose Smart review on any page. Check detected fields, amounts, dates and potential private details. Select the marks you want, then move or resize them in the editor. Look for missed details before saving a copy. You can set the recognition language in Settings.</p><h3>Fill or redact</h3><p>Choose Fill &amp; sign to place marks. Drag a selected mark or resize it by the corner. Use Redact to cover sensitive details, then save a copy. Review all pages before sharing. A drawn or typed signature is a visual mark. Undo or redo individual strokes while drawing. Under Text, choose a font or use Add details to save entries for other forms.</p><h3>Convert files</h3><p>Choose All formats for Office files, images, HTML, Markdown and text. Select pages in any order. Review extracted tables before saving an Excel workbook or CSV file. PDF to slides creates one image per slide. For an editable Word document, select PDF to Word. Choose Page images to preserve the appearance of a form. For a saved scan, open Document options and choose Convert.</p><h3>Save a PDF</h3><p>Select pages, add a watermark or number the pages. Preview the changes before creating a PDF. Scans are image-based unless you enable text recognition. Use Merge or Split to keep original PDF text.</p>'+btn('privacy','ShieldCheck','How storage works','full'))
}
function privacy(){
 modal('On-device only','<p>Your images, PDFs and recognized text are processed on this device. Folio does not send documents to a server.</p><p>Anyone with access to this profile on your device may see saved scans, recognized text and any form details you choose to save. Clearing app or site data removes them. Download important files to keep a separate copy.</p><p>PDF utilities process files temporarily. Fill &amp; sign, Redact and Organize pages save your copy according to your storage settings. ID cards are temporary unless you choose to save them. Your unedited sources remain wherever you opened them.</p>'+btn('settings','Settings','Storage settings','full'))
}
let picker
function pick(handler,accept='image/*,application/pdf,.pdf',multiple=true,snap=false){
 picker=handler;const input=snap?$('#snap'):$('#pick');input.oncancel=()=>{picker=null};input.value='';input.accept=accept;input.multiple=multiple;input.click()
}
for(const input of [$('#snap'),$('#pick')])input.onchange=()=>{if(input.files.length){const files=[...input.files],handle=picker;input.value='';picker=null;handle?.(files)}}
const isPdf=async f=>f.type==='application/pdf'||/\.pdf$/i.test(f.name||'')||(await f.slice(0,1024).text()).includes('%PDF-')
async function makePage(c,auto=false,filter=auto?scanMode:'Original'){
 const q=auto&&settings.auto&&filter!=='Photo'?detect(c):null
 const p={id:uid(),blob:await jpeg(c,.97),q:q||rect(),rot:0,tilt:0,...recipe(filter),detected:!!q}
 const preview=render(c,p,510)
 p.thumb=thumb(preview);preview.width=1
 return p
}
function newDoc(title,p,sample=false){return {id:uid(),title,pages:p,sample,updated:Date.now()}}
function loadFiles(files,afterOpen=null){
 if(files.some(officeInput)){
  if(files.length!==1||afterOpen||doc)return toast('Use Convert files from the scanner for one office or text file at a time.')
  const type=officeInput(files[0])
  if(type==='legacy')return toast('Save the file as .docx, .xlsx or .pptx first.')
  return convertDialog(type,files[0])
 }
 return task('Preparing pages',async()=>{
  let result=[]
  for(let f of files){
   if(!(f instanceof HTMLCanvasElement)&&await isPdf(f)){
    const pdf=await readPDF(f)
    try{for(let i=1;i<=pdf.numPages;i++){
     progress('Importing PDF','Page '+i+' of '+pdf.numPages)
     const {c,format}=await pdfPage(pdf,i,2300),p=await makePage(c)
     await rememberPDFText(pdf,i,p,c,format)
     result.push(p);c.width=1
    }}finally{await pdf.destroy()}
   }else{
    progress('Processing photos',f.name||'Camera capture')
    const c=f instanceof HTMLCanvasElement?f:await fromBlob(f,3200)
    result.push(await makePage(c,!afterOpen));c.width=1
   }
  }
  if(!result.length)throw Error('Choose a photo or PDF first.')
  let pos=0
  if(doc){pos=doc.pages.length;doc.pages.push(...result)}
  else doc=newDoc(files.length===1&&files[0].name&&!/^image\.|^IMG_/i.test(files[0].name)?files[0].name.replace(/\.[^.]+$/,''):'Scan '+new Date().toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}),result)
  if(afterOpen){doc.temporary=true;await editor(pos);afterOpen();return}
  changed();await editor(pos)
  if(result.some(p=>p.detected))toast('Edges detected. Check the corners in Crop.')
 })
}
function openSample(i){
 return task('Opening sample',async()=>{await sampleReady;doc=newDoc(examples[i],[await makePage(sampleScan(i),false,i===2?'Receipt':'Document')],true);await editor(0,true)})
}
let src=null,rev=0,historyStack=[],redoStack=[],returnTo='home',drawTimer
const current=()=>doc.pages[index]
function pageStrip(){
 $('#strip').innerHTML=doc.pages.map((v,i)=>btn('page:'+i,'','<img alt="" src="'+v.thumb+'"><span>'+(i+1)+'</span>',index===i?'selected':'','aria-label="Page '+(i+1)+'"')).join('')+btn('add','Plus','','addPage','aria-label="Add page"')
 const picked=$('#strip .selected'),strip=$('#strip')
 strip.scrollLeft=picked.getBoundingClientRect().left-strip.getBoundingClientRect().left+strip.scrollLeft-(strip.clientWidth-picked.offsetWidth)/2
 $('#counter').textContent='Page '+(index+1)+' of '+doc.pages.length
 $('[data-act=prev]').disabled=!index;$('[data-act=next]').disabled=index===doc.pages.length-1
}
let compare=false,divider=48,base=null,baseKey='',fineTimer,previewPixels=1350,detailTimer
function clearBase(){
 if(base)base.width=1
 base=null;baseKey=''
}
function showFrame(host,before,after,split){
 const sheet=document.createElement('div')
 sheet.className='sheet'
 sheet.style.aspectRatio=after.width+'/'+after.height
 sheet.style.setProperty('--ratio',after.width/after.height)
 after.className='after'
 sheet.append(after)
 if(split){
  before.className='before';sheet.append(before)
  sheet.insertAdjacentHTML('beforeend','<div class="guide"><span>'+icon('ArrowLeftRight')+'</span></div><input type="range" min="0" max="100" aria-label="Show more of the original scan" class="reveal">')
  const range=sheet.querySelector('.reveal')
  function slide(value){divider=value;range.value=value;sheet.style.setProperty('--split',value+'%')}
  range.oninput=()=>slide(+range.value)
  slide(divider)
 }
 for(let c of host.querySelectorAll('canvas'))if(c!==base)c.width=1
 host.classList.toggle('split',split)
 host.replaceChildren(sheet)
}
function draw(){
 if(!src||!doc||!$('#preview'))return
 const p=current(),key=JSON.stringify([p.id,p.rot,p.q,p.tilt,previewPixels])
 if(key!==baseKey){
  clearBase();base=geometry(src,p,previewPixels);baseKey=key
 }
 const after=colorPage(scaled(base,previewPixels),p)
 const x=$('#preview').scrollLeft,y=$('#preview').scrollTop
 showFrame($('#preview'),base,after,compare)
 mainZoom.set($('#preview .sheet'),after.width,after.height)
 $('#preview').scrollLeft=x;$('#preview').scrollTop=y
 $('[data-act=compare]').setAttribute('aria-pressed',String(compare))
 $('#caption').textContent=compare?'Before / After':p.filter==='Enhance'?'Vivid':p.filter
}
function fullPreview(){
 const p=current(),startDivider=divider
 modal('Inspect scan','<div id="inspect"><div id="zoomBox"></div></div><div class="between zoomControls">'+btn('flipView','Columns2','Compare')+zoomButtons()+'</div>',true)
 dialog.classList.add('viewer')
 let split=compare
 const box=$('#zoomBox'),view=$('#inspect'),zoom=mountZoom(view,dialog)
 const original=geometry(src,p,3200),enhanced=colorPage(scaled(original,3200),p)
 function display(){
  box.replaceChildren()
  showFrame(box,original,enhanced,split)
  $('[data-act=flipView]').setAttribute('aria-pressed',String(split))
 }
 $('[data-act=flipView]').onclick=()=>{split=!split;display()}
 display();zoom.set(box,original.width,original.height)
 dialog.onkeydown=zoom.key
 cleanup=()=>{divider=startDivider;dialog.onkeydown=null;zoom.disconnect();original.width=1;enhanced.width=1}
}
function updateThumb(){
 if(!doc||!src||!$('#preview canvas.after'))return
 current().thumb=thumb($('#preview canvas.after'));$('#strip .selected img').src=current().thumb
}
function colors(p){
 const {filter,light,contrast,shadow=0,sharp=0}=p
 return {filter,light,contrast,shadow,sharp}
}
function state(){const {q,rot,tilt=0}=current();return {...colors(current()),q,rot,tilt}}
function record(){redoStack=[];historyStack.push(state());if(historyStack.length>40)historyStack.shift()}
function edit(obj,undo=false){
 if(!undo)record()
 Object.assign(current(),obj);draw();updateThumb();editorControls();changed()
}
function adjust(name,input){
 let started=false
 input.oninput=()=>{
  if(!started){record();started=true}
  current()[name]=+input.value
  input.previousElementSibling.querySelector('span').textContent=input.value
  cancelAnimationFrame(drawTimer);drawTimer=requestAnimationFrame(draw)
 }
 input.onchange=()=>{
  started=false;cancelAnimationFrame(drawTimer)
  draw();updateThumb();changed();$('[data-act=undo]').disabled=!historyStack.length;$('[data-act=redo]').disabled=true
 }
}
function straighten(){
 const p=current()
 let value=p.tilt||0
 modal('Straighten page','<div id="levelView"></div><label class="tiltLabel"><span class="between">Angle<span id="degrees"></span></span><input id="tilt" type="range" min="-10" max="10" step=".1"></label><p class="meta" id="angleNote">Use the grid to align the text or detect the angle automatically.</p><div class="between cropActions">'+btn('level','WandSparkles','Auto')+btn('flat','RefreshCw','Reset')+btn('applyAngle','Check','Apply','primary')+'</div>',true)
 function paint(){
  $('#degrees').textContent=value.toFixed(1)+'°';$('#tilt').value=value
  const prev=$('#levelView canvas');if(prev)prev.width=1
  $('#levelView').replaceChildren(geometry(src,{...p,tilt:value},960))
 }
 $('#tilt').oninput=e=>{value=+e.target.value;$('#angleNote').textContent='Align the text with the grid.';cancelAnimationFrame(fineTimer);fineTimer=requestAnimationFrame(paint)}
 $('[data-act=level]').onclick=()=>{
  const angle=textAngle(src,p)
  if(angle!==null)value=angle
  $('#angleNote').textContent=angle===null?'No clear text lines found. Set the angle manually.':angle===0?'The text looks level.':'Check the alignment before applying.'
  paint()
 }
 $('[data-act=flat]').onclick=()=>{value=0;$('#angleNote').textContent='Angle reset.';paint()}
 $('[data-act=applyAngle]').onclick=()=>{close();edit({tilt:value})}
 cleanup=()=>cancelAnimationFrame(fineTimer)
 paint()
}
function applyAll(){
 const style=colors(current())
 modal('Apply to all pages?','<p>Copy this filter, shadow removal, sharpness, brightness and contrast to all '+doc.pages.length+' pages. Each page keeps its own crop and rotation.</p><div class="actions">'+btn('close','','Cancel')+btn('allOk','Check','Apply to all','primary')+'</div>')
 $('[data-act=allOk]').onclick=()=>{
  close()
  task('Enhancing pages',async()=>{
   const edits=[]
   for(const [i,p] of doc.pages.entries()){
    if(i===index)continue
    progress('Enhancing pages','Page '+(i+1)+' of '+doc.pages.length)
    const photo=await fromBlob(p.blob,1100),result=render(photo,{...p,...style},660)
    edits.push({p,thumb:thumb(result)});photo.width=1;result.width=1;await pause()
   }
   for(const entry of edits)Object.assign(entry.p,style,{thumb:entry.thumb})
   changed();pageStrip();toast('Applied to '+doc.pages.length+' pages')
  })
 }
}
function editorControls(){
 const p=current()
 const slider=(key,name,min=-60,max=60)=>`<label><span class="between">${name}<span>${p[key]||0}</span></span><input type="range" min="${min}" max="${max}" value="${p[key]||0}" id="${key}"></label>`
 const filters=[['Document','FileText'],['Receipt','Receipt'],['Whiteboard','Presentation'],['Photo','Image'],['Original','Scan'],['Enhance','WandSparkles'],['Gray','Blend'],['B&W','Contrast']]
 $('#controls').innerHTML=`<div class="between"><h2>Edit page</h2><div class="row">${ib('undo','Undo2','Undo edit',historyStack.length?'':'disabled')}${ib('redo','Redo2','Redo edit',redoStack.length?'':'disabled')}</div></div>
 <div class="editMain">${btn('rewrite','TextCursorInput','Edit text','primary')}${btn('smartPage','Sparkles','Smart review','smartPage')}</div>
 ${btn('searchPDF','TextSearch','Find &amp; replace <kbd>'+(navigator.platform.includes('Mac')?'⌘ F':'Ctrl F')+'</kbd>','full findOpen')}
 <div class="row docActions">${btn('fill','Signature','Fill & sign','grow')}${btn('blackout','EyeOff','Redact','grow')}${ib('organize','LayoutGrid','Organize pages')}</div>
 <div class="row editBtns">${btn('crop','Crop','Crop','grow')}${btn('rotate','RotateCw','Rotate','grow')}${btn('straight','RotateCcwSquare','Straighten','grow')}</div>
 <div class="between"><h3>Enhance</h3>${btn('reset','RefreshCw','Reset page','plain link')}</div>
 <div class="effects">${filters.map(([f,ic])=>btn('filter:'+f,ic,f==='Enhance'?'Vivid':esc(f),p.filter===f?'on':'','aria-pressed="'+(p.filter===f)+'"')).join('')}</div>

 <div class="tuning">${slider('shadow','Shadow removal',0,100)}${slider('sharp','Sharpness',0,100)}${slider('light','Brightness')}${slider('contrast','Contrast')}</div>
 <div class="between">${btn('ocr','ScanText','Extract text','plain link')}${doc.pages.length>1?btn('all','Layers','Apply to all','plain link'):''}</div>
 <div class="pageActions between"><span>Page order</span><div class="row">${ib('earlier','ChevronLeft','Move earlier',index?'':'disabled')}${ib('later','ChevronRight','Move later',index<doc.pages.length-1?'':'disabled')}${ib('duplicate','CopyPlus','Duplicate page')}${ib('remove','Trash2','Delete page')}</div></div>
 ${btn('add','Plus','Add pages','full')}`
 for(const key of ['shadow','sharp','light','contrast'])adjust(key,$('#'+key))
}
async function editor(pos=0,startCompare=false){
 clearBase();compare=startCompare;divider=48;cancelAnimationFrame(drawTimer)
 if(mode!=='editor')returnTo=mode==='library'?'library':'home'
 const ticket=++rev
 index=pos;src=null;historyStack=[];redoStack=[]
 show('editor',`<div class="between editTop"><div class="row grow">${ib('back','ArrowLeft','Back')}<div class="grow">${btn('rename','', '<span class="ellipsis">'+esc(doc.title)+'</span>'+icon('Pencil'),'plain title')}<div id="savelabel" role="status" class="meta"></div></div></div>
 ${ib('more','Ellipsis','Document options')}${btn('export','Download','Export PDF','primary')}</div>
 <div class="editLayout"><div class="panel stage"><div class="previewDock"><div class="between previewTools">${btn('compare','Columns2','Compare','','disabled aria-pressed="false"')}<span id="caption" class="meta"></span>${zoomButtons()}${ib('inspect','Maximize2','Inspect scan','disabled')}</div><div id="preview"><div class="spinner"></div></div></div><div class="pageRack"><div class="between pageNav">${ib('prev','ChevronLeft','Previous page')}<span id="counter"></span>${ib('next','ChevronRight','Next page')}</div><div id="strip"></div></div></div>
 <div class="panel" id="controls"></div></div>`)
 saveLabel();pageStrip()
 const loaded=await fromBlob(current().blob,3200)
 if(ticket!==rev||!doc||mode!=='editor')return
 previewPixels=1350
 const dock=$('#preview')
 mainZoom=mountZoom(dock,$('.previewTools'),{scaled:level=>{
  clearTimeout(detailTimer)
  if(level>1.5&&previewPixels===1350)detailTimer=setTimeout(()=>{
   if(!dock.isConnected||ticket!==rev||!src)return
   previewPixels=2600;draw()
  },180)
 }})
 src=loaded;draw();editorControls();$('[data-act=compare]').disabled=false;$('[data-act=inspect]').disabled=false
}
function rename(){
 modal('Rename document','<label>Document name<input id="name" maxlength="160" value="'+esc(doc.title)+'"></label>'+btn('renameOk','Check','Save name','primary full'))
 $('#name').select();$('#name').onkeydown=e=>{if(e.key==='Enter')actions.renameOk()}
}
function crop(){cropSource(src,current(),q=>{if(q)edit({q})})}
function cropSource(source,p,done){
 let q=p.q.map(v=>v.slice())
 modal('Adjust corners','<p>Move each corner to the edge of the original page.</p><div id="cropBox"><svg id="cropView" viewBox="0 0 100 100" preserveAspectRatio="none"><path fill="#09163280" fill-rule="evenodd"/><polygon stroke="#386eff" stroke-width="2.5" vector-effect="non-scaling-stroke" fill="#4981ff12"/></svg>'+q.map((_,i)=>'<button aria-label="Corner '+(i+1)+'" class="handle"></button>').join('')+'</div><p id="cropNote" class="meta"></p><div class="between cropActions">'+btn('auto','WandSparkles','Auto')+btn('full','Expand','Full page')+btn('apply','Check','Apply','primary')+'</div>',true)
 const box=$('#cropBox'),c=scaled(source,1200)
 box.style.width=Math.min(dialog.clientWidth-109,(innerHeight*.5)*c.width/c.height)+'px'
 box.prepend(c)
 function paint(){
  const coords=q.map(([x,y])=>x*100+','+y*100).join(' ')
  $('#cropView polygon').setAttribute('points',coords);$('#cropView path').setAttribute('d','M0 0 H100 V100 H0 Z M'+coords+'Z')
  box.querySelectorAll('button').forEach((el,i)=>{el.style.left=q[i][0]*100+'%';el.style.top=q[i][1]*100+'%'})
 }
 function move(i,x,y){
  let test=q.slice();test[i]=[clamp(x),clamp(y)];if(validQuad(test)){q=test;paint()}
 }
 box.querySelectorAll('button').forEach((el,i)=>{
  el.onpointerdown=e=>{e.preventDefault();el.setPointerCapture(e.pointerId)}
  el.onpointermove=e=>{if(!el.hasPointerCapture(e.pointerId))return
   let r=c.getBoundingClientRect();move(i,(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height)}
  el.onkeydown=e=>{
   let dir={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key]
   if(dir){e.preventDefault();move(i,q[i][0]+dir[0]*.005,q[i][1]+dir[1]*.005)}
  }
 })
 $('[data-act=auto]').onclick=()=>{const found=detect(source);$('#cropNote').textContent=found?'Check the detected corners.':'No clear edges found. Move the corners manually.';if(found){q=found;paint()}}
 $('[data-act=full]').onclick=()=>{q=rect();$('#cropNote').textContent='';paint()}
 const restoreCancel=dialog.oncancel,restoreClick=dialog.onclick
 function finish(value){close();done(value)}
 const x=dialog.querySelector('[data-act=close]');x.removeAttribute('data-act');x.onclick=()=>finish(null)
 dialog.oncancel=e=>{e.preventDefault();finish(null)}
 dialog.onclick=null
 cleanup=()=>{dialog.onclick=restoreClick;dialog.oncancel=restoreCancel;c.width=1}
 $('[data-act=apply]').onclick=()=>finish(q)
 paint()
}
function more(){
 modal('Document options','<div class="stack">'+btn('classify','Tags','Name, tags & favorites')+btn('addWater','Stamp','Watermark')+btn('addNumbers','Hash','Page numbers')+btn('convertDoc','ArrowRightLeft','Convert to another format')+btn('asjpg','FileImage','Download current page as JPG')+btn('export','FileDown','Export PDF')+btn('delete','Trash2','Delete document','danger')+'</div>')
}
function remove(whole){
 const all=whole||doc.pages.length===1
 modal(all?'Delete document?':'Remove page '+(index+1)+'?','<p>'+(all?'This removes all pages of “'+esc(doc.title)+'” from Folio on this device.':'The remaining pages will stay in this document.')+'</p><div class="actions">'+btn('close','','Cancel')+btn('confirm','Trash2',all?'Delete document':'Remove page','danger')+'</div>')
 $('[data-act=confirm]').onclick=async()=>{
  close()
  if(all){
   if(db&&!doc.sample)try{await transaction('delete',doc.id)}catch{return toast('Could not delete the saved scan.')}
   docs=docs.filter(d=>d!==doc);actions.back()
  }else{doc.pages.splice(index,1);changed();editor(Math.min(index,doc.pages.length-1))}
 }
}
function movePage(delta){
 let next=index+delta
 if(next<0||next>=doc.pages.length)return
 doc.pages.splice(next,0,doc.pages.splice(index,1)[0]);changed();editor(next)
}
const loaded=new Map()
function loadScript(filename){
 if(!loaded.has(filename))loaded.set(filename,new Promise((ok,no)=>{
  const s=document.createElement('script')
  s.src='lib/'+filename;s.onload=ok;s.onerror=()=>{loaded.delete(filename);no(Error('A local component could not load. Reconnect and try again.'))};document.head.append(s)
 }))
 return loaded.get(filename)
}
async function pdfLib(){await loadScript('pdf-lib.js');return window.PDFLib}
function ocrLanguage(){return settings.language==='Portuguese'?'Portuguese':'English'}
async function recognizer(language=ocrLanguage()){
 await loadScript('tesseract.min.js')
 const base=new URL('lib/',location.href).href
 const worker=await Tesseract.createWorker(language==='Portuguese'?'por':'eng',1,{workerPath:base+'worker.min.js',corePath:base+'tesseract-core-lstm.js',langPath:base,workerBlobURL:location.protocol==='capacitor:',logger:x=>{if(x.status==='recognizing text')$('#detail').textContent='Reading text · '+Math.round(x.progress*100)+'%'}})
 return worker
}
function download(blob,name){
 if(window.FolioDevice)return window.FolioDevice.save(blob,name)
 const link=document.createElement('a'),url=URL.createObjectURL(blob)
 link.href=url;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),90000)
 return true
}
function ready(blob,name,n,summary='',units=''){
 const file=new File([blob],name,{type:blob.type})
 output=file
 modal('Your file is ready','<div class="row"><div class="tile">'+icon('FileText')+'</div><div class="grow"><h3 class="ellipsis" style="margin:0">'+esc(name)+'</h3><span class="meta">'+(units||pages(n))+' · '+size(file.size)+'</span></div></div>'+(summary?'<p>'+esc(summary)+'</p>':'')+'<div class="actions">'+(!window.FolioDevice&&navigator.canShare?.({files:[file]})?btn('share','Share2','Share'):'')+btn('download','Download',(window.FolioDevice?'Save or share ':'Download ')+(name.split('.').pop().toUpperCase()),'primary grow')+'</div>')
 if(file.type==='application/pdf'&&mode!=='editor'){
  const open=document.createElement('button')
  open.className='full';open.innerHTML=icon('FilePenLine')+'Open in scanner';open.style.marginTop='12px'
  open.onclick=()=>{close();loadFiles([file])}
  dialog.append(open)
 }
 cleanup=()=>{output=null}
}
async function buildPDF(options){
 const {title,paper,quality,ocr,ids,numbered}=options
 await task('Creating PDF',async()=>{
  const lib=await pdfLib(),pdf=await lib.PDFDocument.create()
  pdf.setTitle(title);pdf.setCreator('Folio')
  const [limit,ratio]={High:[3200,.96],Balanced:[1850,.83],Small:[1250,.66]}[quality]
  const font=ocr||numbered?await pdf.embedFont(lib.StandardFonts.Helvetica):null
  const worker=ocr?await recognizer():null
  try{
   for(let i=0;i<ids.length;i++){
    progress('Creating PDF','Page '+(i+1)+' of '+ids.length)
    const p=doc.pages[ids[i]],original=await fromBlob(p.blob,3200),c=render(original,p,limit)
    original.width=1
    const box=pageLayout(c,paper,numbered),{w,h,x,y,top,s,footer}=box
    const result=ocr?await worker.recognize(c,{}, {blocks:true,text:true}):null
    stamp(c,options)
    const page=pdf.addPage([w,h]),jpg=await pdf.embedJpg(await (await jpeg(c,ratio)).arrayBuffer())
    page.drawImage(jpg,{x,y,width:c.width*s,height:c.height*s})
    if(numbered){
     const str=numberLabel(options,i,ids.length)
     const fs=Math.min(10,footer*.4,w*.1),labelWidth=font.widthOfTextAtSize(str,fs)
     page.drawText(str,{font,size:fs,x:footerPlacement(box,options,labelWidth),y:footer*.45-fs*.32,color:lib.rgb(.267,.314,.412)})
    }
    if(ocr){
     const supported=new Set(font.getCharacterSet())
     for(let block of result.data.blocks||[])for(let para of block.paragraphs)for(let line of para.lines)for(let word of line.words){
      const str=Array.from(word.text).filter(ch=>supported.has(ch.codePointAt(0))).join('').trim()
      if(!str)continue
      const {x0,y0,x1,y1}=word.bbox,fs=Math.min((y1-y0)*1.13,(x1-x0)/font.widthOfTextAtSize(str,1))*s
      if(fs>0)page.drawText(str,{x:x+x0*s,y:h-top-y1*s,size:fs,font,opacity:0})
     }
    }
    c.width=1
   }
   const bytes=await pdf.save()
   ready(new Blob([bytes],{type:'application/pdf'}),title+'.pdf',pdf.getPageCount(),ocr?'Text recognition can misread numbers. Check the searchable text against the page before sharing.':'')
  }finally{await worker?.terminate()}
 })
}
function tool(i,reset=true){
 if(reset)toolFiles=[]
 toolIndex=i
 const multi=i===0||i===3
 let body='<p>'+instructions[i]+'</p>'
 if(toolFiles.length){
  body+=toolFiles.map((f,j)=>'<div class="row fileRow">'+icon('FileText')+'<div class="grow"><div class="ellipsis">'+esc(f.name)+'</div><div class="meta">'+size(f.size)+'</div></div>'+(multi?ib('up:'+j,'ArrowUp','Move up',j===0?'disabled':'')+ib('down:'+j,'ArrowDown','Move down',j===toolFiles.length-1?'disabled':''):'')+ib('exclude:'+j,'X','Remove file')+'</div>').join('')
 }
 if(multi||!toolFiles.length)body+=btn('pickTool','Upload',toolFiles.length?'Add files':i===3?'Choose images or PDFs':multi?'Choose PDFs':'Choose PDF',toolFiles.length?'full':'primary full')
 if(toolFiles.length){
  if(i===1)body+='<label>Pages to extract<input id="range" placeholder="e.g. 1, 3-5, 8"></label>'+check('separate','Save every page separately in a ZIP')
  if(i===2)body+='<label>Compression'+select('level',['Light','Balanced','Strong'],'Balanced')+'</label>'
  if(i!==3)body+='<label>Output name<input id="name" maxlength="160" value="'+(i===0?'Merged document':esc(fileName(toolFiles[0].name))+(i===1?' - split':' - compressed'))+'"></label>'
  body+='<div class="actions">'+btn('runTool',tools[i][0],tools[i][1],'primary full',i===0&&toolFiles.length<2?'disabled':'')+'</div>'
 }
 const keep=toolFiles;modal(tools[i][1],body);toolFiles=keep;dialog.dataset.temp='yes'
 if($('#separate'))$('#separate').onchange=()=>$('#range').disabled=$('#separate').checked
 cleanup=()=>{$('#pick').value=''}
}
function pickTool(){
 const multi=toolIndex===0||toolIndex===3
 pick(async files=>{
  if(toolIndex!==3&&!(await Promise.all(files.map(isPdf))).every(Boolean))return modal('Choose PDF files','<p>This tool works with PDF files.</p>'+btn('pickTool','Upload','Choose again','full'))
  toolFiles.push(...files);tool(toolIndex,false)
 },toolIndex===3?'image/*,application/pdf,.pdf':'.pdf,application/pdf',multi)
}
function parseRange(str,n){
 let arr=[]
 for(const part of str.split(',')){
  const match=part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/)
  if(!match)throw Error('Use numbers and ranges such as 1, 3-5. This PDF has '+pages(n)+'.')
  const start=+match[1],end=+(match[2]||match[1])
  if(start<1||start>end||end>n)throw Error('Choose a range between 1 and '+n+'.')
  for(let i=start;i<=end;i++)arr.push(i-1)
 }
 return arr
}
// Store already-compressed PDF streams in a standard ZIP container.
function packZip(entries){
 const encoder=new TextEncoder(),locals=[],dir=[]
 let offset=0,len=0
 function header(n,fields){const a=new Uint8Array(n),v=new DataView(a.buffer);for(let [pos,x,bits] of fields)v[bits===16?'setUint16':'setUint32'](pos,x,true);return a}
 for(const [name,bytes] of entries){
  let crc=-1
  for(const a of bytes){crc^=a;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}
  const fn=encoder.encode(name),f=[[0,20,16],[8,33,16],[10,~crc],[14,bytes.length],[18,bytes.length],[22,fn.length,16]]
  locals.push(header(30,[[0,0x04034b50],...f.map(([p,...a])=>[p+4,...a])]),fn,bytes)
  dir.push(header(46,[[0,0x02014b50],[4,20,16],[42,offset],...f.map(([p,...a])=>[p+6,...a])]),fn)
  offset+=30+fn.length+bytes.length;len+=46+fn.length
 }
 return new Blob([...locals,...dir,header(22,[[0,0x06054b50],[8,entries.length,16],[10,entries.length,16],[12,len],[16,offset]])],{type:'application/zip'})
}
async function runTool(){
 const i=toolIndex,files=toolFiles.slice(),title=fileName($('#name')?.value||'Document'),range=$('#range')?.value||'',separate=$('#separate')?.checked,level=$('#level')?.selectedIndex
 if(i===1&&!separate&&!range.trim()){const r=$('#range');r.setCustomValidity('Enter page numbers or select the ZIP option.');r.reportValidity();r.oninput=()=>r.setCustomValidity('');return}
 close();toolFiles=[]
 if(i===3)return extract(files)
 await task(tools[i][1],async()=>{
  const {PDFDocument}=await pdfLib(),pdf=await PDFDocument.create()
  if(i===2){
   const source=await readPDF(files[0])
   try{for(let j=1;j<=source.numPages;j++){
    progress('Compressing PDF','Page '+j+' of '+source.numPages)
    const {c,format}=await pdfPage(source,j,[2100,1500,1050][level])
    const image=await pdf.embedJpg(await (await jpeg(c,[.84,.68,.5][level])).arrayBuffer())
    pdf.addPage(format).drawImage(image,{x:0,y:0,width:format[0],height:format[1]});c.width=1
   }}finally{await source.destroy()}
  }else{
   for(let file of files){
    const source=await PDFDocument.load(await file.arrayBuffer()),n=source.getPageCount()
    if(i===1&&separate){
     let entries=[]
     for(let j=0;j<n;j++){
      progress('Splitting PDF',pages(j+1)+' of '+n)
      const part=await PDFDocument.create()
      part.addPage((await part.copyPages(source,[j]))[0])
      entries.push(['page-'+String(j+1).padStart(3,'0')+'.pdf',await part.save()])
     }
     return ready(packZip(entries),title+'.zip',n)
    }
    const indices=i===1?parseRange(range,n):source.getPageIndices()
    for(let page of await pdf.copyPages(source,indices))pdf.addPage(page)
   }
  }
  let blob=new Blob([await pdf.save()],{type:'application/pdf'}),summary=''
  if(i===2){
   if(blob.size>=files[0].size){blob=files[0];summary='The original is already smaller at this setting. Downloading keeps the original file.'}
   else summary=size(files[0].size)+' → '+size(blob.size)+' ('+Math.round(100*(1-blob.size/files[0].size))+'% smaller)'
  }
  ready(blob,title+'.pdf',pdf.getPageCount(),summary)
 })
}
function extract(files){
 return task('Preparing text recognition',async()=>{
  let results=[],worker
  async function read(c){
   worker??=await recognizer()
   results.push((await worker.recognize(c)).data.text.trim())
   c.width=1
  }
  try{
   if(!files){
    for(let [i,p] of doc.pages.entries()){
     progress('Reading page '+(i+1)+' of '+doc.pages.length)
     await read(render(await fromBlob(p.blob),p,2100))
    }
   }else for(let f of files){
    if(await isPdf(f)){
     const pdf=await readPDF(f)
     try{for(let i=1;i<=pdf.numPages;i++){
      progress('Reading page '+i+' of '+pdf.numPages)
      let page=await pdf.getPage(i),text=(await page.getTextContent()).items.map(v=>v.str+(v.hasEOL?'\n':' ')).join('').trim()
      if(text)results.push(text);else await read((await pdfPage(pdf,i,2100)).c)
     }}finally{await pdf.destroy()}
    }else await read(await fromBlob(f,2100))
   }
  }finally{await worker?.terminate()}
  const text=results.join('\n\n').trim()
  if(text)return writingEditor(text,files?.[0]?.name?.replace(/\.[^.]*$/,'')||doc?.title||'Extracted text')
  modal('Extracted text','<p>No text detected. Try a brighter, sharper photo with upright text or change the language in Settings.</p>'+btn('close','','Close','full'),true)
 })
}
const actions={
 searchPDF:()=>pdfFind(),rewrite:()=>markup('replace'),smartPage:()=>markup('text',true),formats:formatHub,convert:key=>convertDialog(key),convertDoc:()=>convertDialog('docx',doc),home,library,help,privacy,settings:preferences,close,mode:setMode,desk:deskTool,showTools:toggleMoreTools,
 fieldSettings:manageFields,classify:()=>classify(doc),addWater:()=>exportPDF('watermark'),addNumbers:()=>exportPDF('numbering'),fill:()=>markup('text'),blackout:()=>markup('cover'),organize:organizePages,
 prefs:()=>{
  Object.assign(settings,{language:$('#recognitionLanguage').value,auto:$('#auto').checked,save:$('#save').checked,paper:$('#paper').value,quality:$('#quality').value})
  close();try{localStorage.folioSettings=JSON.stringify(settings);toast('Settings saved')}catch{toast('Settings apply to this tab only')}
 },
 import:()=>{close();pick(loadFiles,doc?'image/*,application/pdf,.pdf':'image/*,application/pdf,.pdf,'+officeAccept)},native:()=>{close();pick(loadFiles,'image/*',false,true)},camera,
 add:()=>modal('Add pages',modePicker()+'<div class="stack">'+btn('camera','Camera','Use camera','primary')+btn('import','Upload','Import files')+'</div>'),
 example:i=>openSample(+i),open:id=>{doc=docs.find(d=>d.id===id);editor()},
 back:()=>returnTo==='library'?library():home(),page:i=>editor(+i),prev:()=>editor(index-1),next:()=>editor(index+1),
 earlier:()=>movePage(-1),later:()=>movePage(1),duplicate:()=>{doc.pages.splice(index+1,0,{...current(),id:uid()});changed();editor(index+1)},
 remove:()=>remove(false),delete:()=>remove(true),rename,more,
 renameOk:()=>{let title=$('#name').value.trim();if(!title)return $('#name').focus();doc.title=title;$('.title span').textContent=title;changed();close()},
 rotate:()=>edit({rot:(current().rot+1)%4}),filter:f=>edit(recipe(f)),crop,straight:straighten,all:applyAll,inspect:fullPreview,compare:()=>{compare=!compare;draw()},undo:()=>{if(historyStack.length){redoStack.push(state());edit(historyStack.pop(),true)}},redo:()=>{if(redoStack.length){historyStack.push(state());edit(redoStack.pop(),true)}},
 reset:()=>edit({q:rect(),rot:0,tilt:0,...recipe('Original')}),
 export:()=>exportPDF(),download:()=>download(output,output.name),
 share:async()=>{try{await navigator.share({files:[output]})}catch(e){if(e.name!=='AbortError')$('[data-act=share]').textContent='Use download'}},
 asjpg:async()=>{close();const p=current(),name=fileName(doc.title)+'-'+(index+1)+'.jpg';download(await jpeg(render(await fromBlob(p.blob,3200),p,3200)),name)},
 ocr:()=>extract(),copy:async()=>{const el=$('#result');try{await navigator.clipboard.writeText(el.value);$('[data-act=copy]').textContent='Copied'}catch{el.select();document.execCommand('copy')}},
 txt:()=>download(new Blob([$('#result').value],{type:'text/plain;charset=utf-8'}),'Extracted text.txt'),
 tool:i=>tool(+i),pickTool,runTool,
 exclude:j=>{toolFiles.splice(+j,1);tool(toolIndex,false)},up:j=>{toolFiles.splice(+j-1,0,toolFiles.splice(+j,1)[0]);tool(toolIndex,false)},down:j=>{toolFiles.splice(+j+1,0,toolFiles.splice(+j,1)[0]);tool(toolIndex,false)}
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button[data-act]')
 if(!b||b.disabled)return
 const [a,arg]=b.dataset.act.split(':')
 if(dialog.open&&['home','library','camera'].includes(a))close()
 if(Object.hasOwn(actions,a))actions[a](arg)
})
let dragDepth=0
window.addEventListener('dragover',e=>e.preventDefault())
window.addEventListener('dragenter',e=>{
 if(dialog.open||busy.open||!e.dataTransfer.types.includes('Files'))return
 dragDepth++;$('#drop').hidden=false
})
window.addEventListener('dragleave',()=>{if(--dragDepth<=0){dragDepth=0;$('#drop').hidden=true}})
window.addEventListener('drop',e=>{
 e.preventDefault();dragDepth=0;$('#drop').hidden=true
 if(dialog.open||busy.open)return
 const files=[...e.dataTransfer.files]
 if(files.length)loadFiles(files)
})
window.addEventListener('paste',e=>{
 if(dialog.open||busy.open||e.target.matches('input,textarea'))return
 const files=[...e.clipboardData.files]
 if(files.length)loadFiles(files)
})
const sampleReady=(async()=>{
 try{const font=new FontFace('Caveat','url(lib/note.ttf)');document.fonts.add(font);await Promise.all([font.load(),document.fonts.load('600 16px Inter')])}catch{}
 for(let i=0;i<3;i++){
  const c=sample(i);sampleThumbs[i]=scaled(c,760).toDataURL('image/jpeg',.91)
  const el=$('.sample'+i+' img');if(el)el.src=sampleThumbs[i]
 }
})()
home();init()
