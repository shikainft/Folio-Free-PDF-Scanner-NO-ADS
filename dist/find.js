// Retain coordinates in memory for newly imported PDFs. Geometry changes
// or marks invalidate the source text and require a fresh read of visible pixels.
const pdfTextMap=new WeakMap()
async function rememberPDFText(pdf,number,p,c,format){
 const info={format}
 pdfTextMap.set(p.blob,info)
 try{
  const sheet=await pdf.getPage(number),view=sheet.getViewport({scale:c.width/format[0]})
  const {items,styles}=await sheet.getTextContent(),ctx=canvas(1,1).getContext('2d')
  const rows=[]
  let last
  for(const item of items){
   if(!item.str?.trim()||!item.width)continue
   const [a,b,,d,x,baseline]=pdfjs.Util.transform(view.transform,item.transform)
   if(Math.abs(b)>.03*Math.abs(a)||a<=0||item.dir==='rtl')return
   const em=Math.abs(d)||Math.abs(a),width=item.width*view.scale*(view.userUnit||1)
   if(!Number.isFinite(width)||!em)return
   if(baseline<0||baseline-em>c.height||x+width<=0||x>=c.width)continue
   ctx.font='100px '+(styles[item.fontName]?.fontFamily||'sans-serif')
   const parts=item.str.match(/\s+|\S+/gu)||[],sizes=parts.map(s=>ctx.measureText(s).width)
   const total=sizes.reduce((a,b)=>a+b,0)
   if(!total)continue
   let offset=0
   for(const [k,part] of parts.entries()){
    const len=sizes[k]*width/total,x0=x+offset,x1=x0+len
    offset+=len
    if(!part.trim()||x0<0||x1>c.width+1||len<1)continue
    const y0=baseline-em*.82,y1=baseline+em*.22,gap=last?x0-last.x1:Infinity
    if(!last||Math.abs(last.base-baseline)>.35*em||gap>em*3||gap<-.2*em)rows.push([])
    const line=rows.at(-1)
    if(line.length&&gap<em*.09){
     last.x1=x1;last.value+=part;last.y0=Math.min(y0,last.y0);last.y1=Math.max(y1,last.y1)
    }else{
     last={value:part.normalize('NFC'),x0,x1,y0,y1,base:baseline}
     line.push(last)
    }
   }
   if(item.hasEOL)last=null
  }
  if(rows.length&&!(rows.length===1&&/^\d+$/.test(rows[0].map(t=>t.value).join(''))))info.rows=rows
 }catch{/* Use OCR if glyph positions are unavailable. */}
}
function findWordRows(lines,rx,ry){
 const result=[]
 for(const l of lines){
  let group,prev
  for(const w of l.words){
   if(!group||w.x0-prev.x1>3*(l.y1-l.y0)){
    group=[];result.push(group)
   }
   group.push({value:w.value.normalize('NFC'),x0:w.x0*rx,x1:w.x1*rx,y0:w.y0*ry,y1:w.y1*ry})
   prev=w
  }
 }
 return result
}
function findMatches(data,query,exact,whole,scope){
 const list=[]
 const term=query.normalize('NFC').trim().replace(/\s+/gu,' ')
 if(!term)return list
 const quoted=term.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
 const pattern=new RegExp(whole?'(?<![\\p{L}\\p{N}\\p{M}_])'+quoted+'(?![\\p{L}\\p{N}\\p{M}_])':quoted,exact?'gu':'giu')
 for(const i of scope){
  if(!data[i])continue
  for(const [j,row] of data[i].rows.entries()){
   const text=row.map(t=>t.value).join(' ')
   let a=0,offset=0
   for(const match of text.matchAll(pattern)){
    const start=match.index,end=start+match[0].length
    while(a<row.length-1&&start>=offset+row[a].value.length){
     offset+=row[a].value.length+1;a++
    }
    let b=a,edge=offset+row[a].value.length
    while(b<row.length-1&&end>edge){b++;edge+=row[b].value.length+1}
    const left=row[a],right=row[b]
    if(!left.value||!right.value)continue
    const x0=left.x0+(left.x1-left.x0)*(start-offset)/left.value.length
    const x1=right.x1-(right.x1-right.x0)*(edge-end)/right.value.length
    let y0=left.y0,y1=left.y1
    for(let k=a+1;k<=b;k++){y0=Math.min(y0,row[k].y0);y1=Math.max(y1,row[k].y1)}
    list.push({i,j,a,b,start,end,offset,edge,text,x0,x1,y0,y1})
   }
  }
 }
 return list
}
// Group repeated matches within a word and edit right to left to preserve offsets.
function findEdits(data,hits,kind,replacement){
 const grouped=new Map()
 for(const hit of hits){
  if(!grouped.has(hit.i))grouped.set(hit.i,new Map())
  const rows=grouped.get(hit.i)
  if(!rows.has(hit.j))rows.set(hit.j,[])
  rows.get(hit.j).push(hit)
 }
 const replacements=new Map()
 for(const [i,columns] of grouped){
  const before=data[i],rows=before.rows.slice(),actions=before.actions.slice()
  for(const [j,matches] of columns){
   const line=rows[j]=rows[j].slice()
   if(kind==='highlight'){
    for(const {x0,y0,x1,y1} of matches)actions.push({kind,x0,y0,x1,y1})
    continue
   }
   for(let n=matches.length-1;n>=0;){
    const last=matches[n],end=n
    while(n>0&&matches[n-1].b>=matches[n].a)n--
    const first=matches[n],left=line[first.a],right=line[last.b]
    let value='',from=first.offset,y0=first.y0,y1=first.y1
    for(let m=n;m<=end;m++){
     const hit=matches[m]
     value+=hit.text.slice(from,hit.start)+replacement
     from=hit.end;y0=Math.min(y0,hit.y0);y1=Math.max(y1,hit.y1)
    }
    value+=first.text.slice(from,last.edge)
    const word={value:kind==='cover'?'':value,x0:left.x0,x1:right.x1,y0,y1}
    line.splice(first.a,last.b-first.a+1,word)
    actions.push({...word,kind})
    n--
   }
  }
  replacements.set(i,{before,after:{...before,rows,actions}})
 }
 return replacements
}
function paintFindPage(source,state){
 const out=scaled(source,3200),g=out.getContext('2d')
 if(!state)return out
 const w=out.width,h=out.height
 for(const op of state.actions){
  const height=op.y1-op.y0,width=op.x1-op.x0
  if(op.kind==='highlight'){
   drawMark(g,{kind:'highlight',x:op.x0,y:op.y0,w:width,h:height})
   continue
  }
  if(op.kind==='cover')continue
  const pad=state.native?Math.max(1,height*.035):Math.max(1,height*.1)
  const x=clamp(Math.floor(op.x0-pad),0,w-1),y=clamp(Math.floor(op.y0-pad),0,h-1)
  const r={x,y,w:clamp(Math.ceil(op.x1+pad)-x,1,w-x),h:clamp(Math.ceil(op.y1+pad)-y,1,h-y)}
  const bg=backgroundAt(source,r)
  g.fillStyle=bg;g.fillRect(r.x,r.y,r.w,r.h)
  if(!op.value)continue
  const [red,green,blue]=bg.match(/\d+/g).map(Number)
  g.fillStyle=red*.299+green*.587+blue*.114<130?'#fff':'#151d2b'
  g.font=textFace('Inter',height*(state.native ? .94 : 1.16))
  g.textBaseline='middle'
  g.fillText(op.value,op.x0,op.y0+height*.51,width)
 }
 for(const op of state.actions)if(op.kind==='cover'){
  const pad=Math.max(2,(op.y1-op.y0)*.15)
  drawMark(g,{kind:'cover',x:op.x0-pad,y:op.y0-pad,w:op.x1-op.x0+pad*2,h:op.y1-op.y0+pad*2})
 }
 return out
}
function pdfFind(origin=doc,start=index,marks=[]){
 if(!origin)return
 const panel=document.createElement('dialog'),count=origin.pages.length,all=origin.pages.map((_,i)=>i)
 panel.className='findPanel';panel.setAttribute('aria-label','Find and replace')
 panel.innerHTML=`
 <div class="between findTitle"><h2>${icon('TextSearch')}Find &amp; replace</h2><span class="ellipsis">${esc(origin.title)}</span>${ib('leaveFind','X','Close search')}</div>
 <div class="findBody">
 <div class="findPreview">
  <div class="findView"><div class="findPaper"><canvas aria-label="PDF preview"></canvas><div class="findMarks"></div></div></div>
  <div class="between findNav"><div class="row">${ib('priorPage','ChevronLeft','Previous preview page')}<span id="findPage"></span>${ib('laterPage','ChevronRight','Next preview page')}</div>${zoomButtons()}</div>
 </div>
 <div class="findSide">
  <div class="findControls">
   <div class="row findQuery">${icon('Search')}<input id="findQuery" aria-label="Find in PDF" type="search" placeholder="Find a word or phrase" maxlength="160" autocomplete="off" autocapitalize="off" spellcheck="false">${ib('priorHit','ChevronUp','Previous match')}${ib('laterHit','ChevronDown','Next match')}</div>
   <div class="between findFeedback"><span id="found" role="status"></span>${btn('filters','SlidersHorizontal','Options','plain link','aria-expanded="false"')}</div>
   <div class="findFilters" hidden>
    <div class="row">${check('caseWord','Match case')}${check('onlyWord','Whole words')}</div>
    <div class="row"><label>Search pages<input id="whichPages" placeholder="All pages" maxlength="120"></label>${btn('justHere','','This page')}${btn('everywhere','','All')}</div>
    <small>Enter pages such as 1, 3-5.</small>
    <div class="findRead" hidden>${btn('readPixels','ScanText','Read visible text with OCR','plain link')}<small>Try this if the text or positions look wrong.</small></div>
   </div>
   <div class="row replaceLine"><input id="newWord" aria-label="Replace with" placeholder="Replace with" maxlength="200" autocomplete="off" autocapitalize="off">${ib('switchFind','ArrowLeftRight','Swap search and replacement')}</div>
   <div class="findActs">${btn('swapOne','','Replace')}${btn('swapAll','ArrowLeftRight','Replace all','primary')}${btn('lightAll','Highlighter','Highlight all')}${btn('blackAll','EyeOff','Redact all')}</div>
   <div class="findStatus" role="status"></div>
  </div>
  <div class="findResults" aria-label="Matches"></div>
  <div class="findInfo"></div>
 </div>
 </div>
 <div class="between findFoot"><div class="row">${ib('undoFind','Undo2','Undo change')}${ib('redoFind','Redo2','Redo change')}<span class="findCount"></span></div>${btn('saveFind','FileDown','Save PDF','primary')}</div>
 <div class="findMask" hidden><div class="findCard"></div></div>`
 document.body.append(panel);panel.showModal()
 const el=s=>panel.querySelector(s),b=key=>el('[data-act="'+key+'"]')
 const view=el('.findView'),paper=el('.findPaper'),preview=el('canvas'),layer=el('.findMarks'),zoom=mountZoom(view,panel)
 const list=el('.findResults'),status=el('.findStatus'),query=el('#findQuery'),replace=el('#newWord'),range=el('#whichPages')
 const mask=el('.findMask'),card=el('.findCard')
 const data=Array(count),undo=[],redo=[]
 let page=start,current=-1,hits=[],scope=all,reading=true,failure='',active=true,saving=false,worker,usesOCR=0,read=0
 let loaded=-1,original,latest=0,painted=null,finished=false
 async function pageImage(i){
  const p=origin.pages[i],raw=await fromBlob(p.blob,3200)
  const c=render(raw,p,3200);raw.width=1
  if(marks[i]?.length)flattenMarks(c,marks[i])
  return c
 }
 function popup(html){
  mask.hidden=false;card.innerHTML=html
  for(const child of panel.children)if(child!==mask)child.inert=true
  card.querySelector('button')?.focus()
 }
 function dismiss(){
  mask.hidden=true;card.replaceChildren()
  for(const child of panel.children)child.inert=false
 }
 function exit(){
  active=false;zoom.disconnect();panel.close();panel.remove()
  if(original)original.width=1
  preview.width=1;worker?.terminate();worker=null
 }
 function leave(){
  if(saving)return
  if(!mask.hidden)return dismiss()
  if(!undo.length||finished)return exit()
  popup('<h3>Close without saving?</h3><p>Your search edits will be discarded. The source stays unchanged.</p><div class="actions">'+btn('stayFind','','Keep editing')+btn('loseFind','','Discard','danger')+'</div>')
  b('stayFind').onclick=dismiss;b('loseFind').onclick=exit
 }
 b('leaveFind').onclick=leave;panel.oncancel=e=>{e.preventDefault();leave()}
 function showMarks(focus){
  layer.replaceChildren()
  for(let n=0;n<hits.length;n++){
   const h=hits[n]
   if(h.i!==page)continue
   const target=document.createElement('span')
   target.dataset.hit=n;target.className=n===current?'selectedHit':''
   Object.assign(target.style,{left:100*h.x0/preview.width+'%',top:100*h.y0/preview.height+'%',width:100*(h.x1-h.x0)/preview.width+'%',height:100*(h.y1-h.y0)/preview.height+'%'})
   layer.append(target)
  }
  const selected=layer.querySelector('.selectedHit')
  if(focus&&selected){
   const r=selected.getBoundingClientRect(),v=view.getBoundingClientRect()
   view.scrollBy(r.left+r.width/2-v.left-v.width/2,r.top+r.height/2-v.top-v.height/2)
  }
 }
 let tapped
 view.addEventListener('pointerdown',e=>{tapped=e.isPrimary&&e.target.dataset.hit!==undefined?{id:e.target.dataset.hit,x:e.clientX,y:e.clientY}:null})
 view.addEventListener('pointerup',e=>{
  if(tapped&&Math.hypot(e.clientX-tapped.x,e.clientY-tapped.y)<5)jump(+tapped.id)
  tapped=null
 })
 async function display(focus=true){
  const ticket=++latest,i=page
  b('priorPage').disabled=!page;b('laterPage').disabled=page===count-1
  el('#findPage').textContent=(page+1)+' / '+count
  try{
   if(loaded!==i){
    paper.style.visibility='hidden'
    const c=await pageImage(i)
    if(!active||ticket!==latest){c.width=1;return}
    if(original)original.width=1
    original=c;loaded=i;painted=null
    preview.width=c.width;preview.height=c.height
    zoom.set(paper,c.width,c.height,true)
   }
   paper.style.visibility=''
   if(painted!==data[i]||painted===null){
    const proof=paintFindPage(original,data[i])
    preview.getContext('2d').drawImage(proof,0,0);proof.width=1
    painted=data[i]
   }
   showMarks(focus)
  }catch{if(active)status.textContent='Could not display this page.'}
 }
 function choosePage(i){page=i;current=hits.findIndex(h=>h.i===page);refresh(false)}
 b('priorPage').onclick=()=>choosePage(page-1)
 b('laterPage').onclick=()=>choosePage(page+1)
 function jump(n){
  if(!hits.length)return
  current=(n+hits.length)%hits.length;page=hits[current].i;refresh()
 }
 b('priorHit').onclick=()=>jump(current<0?hits.length-1:current-1)
 b('laterHit').onclick=()=>jump(current+1)
 function showResults(){
  const initial=Math.max(0,Math.floor(current/60)*60)
  list.replaceChildren()
  if(!hits.length){
   const hint=document.createElement('div')
   hint.className='findEmpty'
   hint.textContent=query.value.trim()?reading?'Searching the remaining pages…':'Try another word or change the search options.':'Search by name, date or phrase. Press Enter to jump to the next match.'
   list.append(hint);return
  }
  function more(label,n){
   const link=document.createElement('button')
   link.className='plain link';link.textContent=label;link.onclick=()=>jump(n);list.append(link)
  }
  if(initial)more('Earlier matches',initial-1)
  for(const [k,h] of hits.slice(initial,initial+60).entries()){
   const n=k+initial,button=document.createElement('button')
   button.className='findResult'
   button.setAttribute('aria-current',String(n===current))
   const prefix=(h.start>26?'…':'')+h.text.slice(Math.max(0,h.start-26),h.start)
   const suffix=h.text.slice(h.end,h.end+35)+(h.text.length>h.end+35?'…':'')
   button.innerHTML='<span>'+(h.i+1)+'</span><span>'+esc(prefix)+'<mark>'+esc(h.text.slice(h.start,h.end))+'</mark>'+esc(suffix)+'</span>'
   button.setAttribute('aria-label','Page '+(h.i+1)+', match '+(n+1)+'. '+button.textContent.slice(String(h.i+1).length))
   button.onclick=()=>jump(n);list.append(button)
  }
  if(initial+60<hits.length)more('More matches',initial+60)
  const picked=list.querySelector('[aria-current=true]')
  if(picked&&list.scrollHeight>list.clientHeight){
   const r=picked.getBoundingClientRect(),v=list.getBoundingClientRect()
   if(r.top<v.top||r.bottom>v.bottom)list.scrollTop+=r.top-v.top-(v.height-r.height)/2
  }
 }
 function refresh(focus=true){
  const n=hits.length,valid=!!n&&!failure&&!reading
  b('priorHit').disabled=b('laterHit').disabled=!n
  b('swapOne').disabled=!valid||current<0
  b('swapAll').disabled=b('lightAll').disabled=b('blackAll').disabled=!valid
  b('saveFind').disabled=reading||(!undo.length&&!n)
  b('undoFind').disabled=!undo.length;b('redoFind').disabled=!redo.length
  const total=undo.reduce((s,x)=>s+x.n,0)
  el('.findCount').textContent=total?total+(total===1?' change':' changes'):'Original'
  el('#found').textContent=failure||(reading?'Reading page '+Math.min(read+1,count)+' of '+count:!query.value.trim()?pages(scope.length):!n?'No matches':(current>=0?(current+1)+' of ':'')+n+(n===1?' match':' matches'))
  const filters=Number(!!range.value.trim())+Number(el('#caseWord').checked)+Number(el('#onlyWord').checked)
  b('filters').innerHTML=icon('SlidersHorizontal')+'Options'+(filters?' ('+filters+')':'')
  el('.findRead').hidden=reading||!data.some(item=>item?.native)||!!undo.length||!!redo.length
  el('.findInfo').textContent=reading?'Searching on this device. You can close to cancel.':usesOCR?ocrLanguage()+' OCR on '+pages(usesOCR)+'. Check for misread or missing words.':'Using embedded PDF text. Check the highlighted positions.'
  showResults();display(focus)
 }
 function search(keeping=false){
  failure=''
  try{scope=range.value.trim()?[...new Set(parseRange(range.value,count))].sort((a,b)=>a-b):all}
  catch{scope=[];failure='Use page numbers from 1 to '+count+'.'}
  hits=findMatches(data,query.value,el('#caseWord').checked,el('#onlyWord').checked,scope)
  current=hits.length?keeping?clamp(current,0,hits.length-1):0:-1
  if(current>=0)page=hits[current].i
  refresh()
 }
 function reset(){status.textContent='';search()}
 for(const input of [query,range,el('#caseWord'),el('#onlyWord')])input.oninput=reset
 replace.oninput=()=>{status.textContent=''}
 b('filters').onclick=()=>{
  const filters=el('.findFilters')
  filters.hidden=!filters.hidden
  b('filters').setAttribute('aria-expanded',String(!filters.hidden))
 }
 b('justHere').onclick=()=>{range.value=page+1;reset()}
 b('everywhere').onclick=()=>{range.value='';reset()}
 b('switchFind').onclick=()=>{const prior=query.value;query.value=replace.value;replace.value=prior;reset()}
 function apply(kind,one=false){
  const edits=one?[hits[current]]:hits.slice()
  if(!edits[0]||reading)return
  const value=replace.value.normalize('NFC')
  if(kind==='replace'&&edits.every(h=>h.text.slice(h.start,h.end)===value)){
   status.textContent='The replacement is identical to the matched text.';return
  }
  const commit=()=>{
   if(!mask.hidden)dismiss()
   const changes=findEdits(data,edits,kind,value),n=edits.length
   for(const [i,pair] of changes)data[i]=pair.after
   undo.push({changes,n,page:edits[0].i});redo.length=0;finished=false
   const verb=kind==='cover'?'Redacted':kind==='highlight'?'Highlighted':value?'Replaced':'Cleared'
   status.textContent=verb+' '+n+(n===1?' match':' matches')+' on '+pages(changes.size)+'.'
   if(!one)current=0
   page=edits[0].i;search(true)
   if(kind==='replace'&&value.trim()){
    const old=edits[0]
    if(one&&hits[current]?.i===old.i&&hits[current].j===old.j&&hits[current].start<old.start+value.length){
     const later=hits.findIndex(h=>h.i>old.i||h.i===old.i&&(h.j>old.j||h.j===old.j&&h.start>=old.start+value.length))
     jump(later<0?0:later)
    }
    const review=document.createElement('button')
    review.className='plain link';review.textContent='Find new text'
    review.onclick=()=>{query.value=value;replace.value='';el('#onlyWord').checked=false;reset()}
    status.append(' ',review)
   }
  }
  if(kind==='cover'||kind==='replace'&&!value.trim()){
   const cover=kind==='cover'
   popup('<h3>'+(cover?'Redact':'Clear')+' '+edits.length+(edits.length===1?' match?':' matches?')+'</h3><p>'+(cover?'Black boxes will cover entire matched words in the exported PDF. Review every page for missed text.':'The replacement field is empty. The matched text will be removed visually. Use Redact for private information.')+'</p><div class="actions">'+btn('cancelFind','','Cancel')+btn('confirmFind','',cover?'Apply redactions':'Clear text',cover?'danger':'primary')+'</div>')
   b('cancelFind').onclick=dismiss;b('confirmFind').onclick=commit
  }else commit()
 }
 b('swapOne').onclick=()=>apply('replace',true);b('swapAll').onclick=()=>apply('replace')
 b('lightAll').onclick=()=>apply('highlight');b('blackAll').onclick=()=>apply('cover')
 function history(from,to,key){
  if(!from.length)return
  const item=from.pop();to.push(item)
  for(const [i,pair] of item.changes)data[i]=pair[key]
  finished=false;page=item.page;status.textContent=key==='before'?'Change undone.':'Change restored.'
  search(true)
 }
 b('undoFind').onclick=()=>history(undo,redo,'before')
 b('redoFind').onclick=()=>history(redo,undo,'after')
 panel.onkeydown=e=>{
  if(!mask.hidden)return
  if(e.key==='Enter'&&(e.target===query||e.target===replace)){
   e.preventDefault();b(e.target===replace?'swapOne':e.shiftKey?'priorHit':'laterHit').click()
  }
  if(!e.target.matches('input,textarea,select'))zoom.key(e)
  if(e.ctrlKey||e.metaKey){
   if(e.key.toLowerCase()==='f'){e.preventDefault();query.focus();query.select()}
   if(e.key.toLowerCase()==='z'&&!e.target.matches('input')){e.preventDefault();b(e.shiftKey?'redoFind':'undoFind').click()}
  }
 }
 b('saveFind').onclick=()=>{
  const edited=all.filter(i=>data[i]?.actions.length),found=[...new Set(hits.map(h=>h.i))]
  const hidden=marks.some(a=>a.some(m=>m.kind==='cover'))||data.some(p=>p?.actions.some(a=>a.kind==='cover'))
  popup(`<h3>Save a PDF copy</h3>
   <label>File name<input id="findTitle" maxlength="160" value="${esc(hidden?'Redacted document':edited.length?editedName(origin.title):fileName(origin.title)+' – matches')}"></label>
   <label>Include<select aria-label="Include" id="findExport"><option value="all">All pages (${count})</option>${found.length&&found.length<count?'<option value="matched">Matching pages ('+found.length+')</option>':''}${edited.length&&edited.length<count?'<option value="edited">Edited pages ('+edited.length+')</option>':''}</select></label>
   ${hidden?'':check('findTextLayer','Include searchable text',false)}
   <p>${hidden?'Redactions are permanent in the new image-based PDF. Check every page for missed text.':'Page images preserve the layout. Optional searchable text uses the edited words and may contain recognition errors or hidden PDF text.'} Search outlines stay out of the copy.</p>
   <div class="actions">${btn('backProof','','Back')}${btn('buildFind','FileCheck2','Create PDF','primary')}</div>`)
  b('backProof').onclick=dismiss
  b('buildFind').onclick=async()=>{
   const ids={all,matched:found,edited}[el('#findExport').value]
   const title=fileName(el('#findTitle').value),withText=!hidden&&el('#findTextLayer').checked
   saving=true
   popup('<div class="reviewBusy"><div class="spinner"></div><strong>Preparing PDF</strong></div>')
   try{
    const lib=await pdfLib(),pdf=await lib.PDFDocument.create()
    const font=withText?await pdf.embedFont(lib.StandardFonts.Helvetica):null
    const supported=new Set(font?.getCharacterSet()||[])
    pdf.setTitle(title);pdf.setCreator('Folio')
    for(const [k,i] of ids.entries()){
     el('.reviewBusy strong').textContent='Creating page '+(k+1)+' of '+ids.length
     await pause()
     const source=await pageImage(i),image=paintFindPage(source,data[i]);source.width=1
     const format=pdfTextMap.get(origin.pages[i].blob)?.format
     let [w,h]=format||[image.width,image.height].map(n=>n*841.89/Math.max(image.width,image.height))
     if((w>h)!==(image.width>image.height))[w,h]=[h,w]
     const page=pdf.addPage([w,h]),jpg=await pdf.embedJpg(await (await jpeg(image,.97)).arrayBuffer())
     page.drawImage(jpg,{x:0,y:0,width:w,height:h})
     if(font){
      for(const row of data[i].rows)for(const token of row){
       const word=Array.from(token.value).filter(c=>supported.has(c.codePointAt(0))).join('').trim()
       if(!word)continue
       const sx=w/image.width,sy=h/image.height
       const size=Math.min((token.y1-token.y0)*sy,(token.x1-token.x0)*sx/font.widthOfTextAtSize(word,1))
       if(size>0)page.drawText(word,{font,size,x:token.x0*sx,y:h-token.y1*sy,opacity:0})
      }
     }
     image.width=1
    }
    const file=new File([await pdf.save()],title+'.pdf',{type:'application/pdf'})
    popup('<h3>Your PDF is ready</h3><p class="findFile">'+esc(file.name)+' · '+pages(ids.length)+' · '+size(file.size)+'</p>'+btn('getCopy','Download',window.FolioDevice?'Save or share PDF':'Download PDF','primary full')+(!window.FolioDevice&&navigator.canShare?.({files:[file]})?btn('sendCopy','Share2','Share','full editCopy'):'')+'<div class="actions">'+btn('returnProof','','Continue editing')+btn('endFind','','Close')+'</div>')
    if(!marks.length){
     b('getCopy').insertAdjacentHTML('afterend',btn('openFound','FilePenLine','Open copy in editor','full editCopy'))
     b('openFound').onclick=()=>{
      exit()
      task('Opening edited PDF',async()=>{
       const pdf=await readPDF(file),result=[]
       try{
        for(let i=1;i<=pdf.numPages;i++){
         progress('Opening edited PDF','Page '+i+' of '+pdf.numPages)
         const {c,format}=await pdfPage(pdf,i,2300),p=await makePage(c)
         await rememberPDFText(pdf,i,p,c,format)
         result.push(p);c.width=1
        }
       }finally{await pdf.destroy()}
       doc=newDoc(title,result);doc.sessionOnly=origin.sessionOnly;doc.paper=origin.paper
       await persist();await editor(Math.max(0,ids.indexOf(page)))
      })
     }
    }
    b('getCopy').onclick=async()=>{if(await download(file,file.name))finished=true}
    if(b('sendCopy'))b('sendCopy').onclick=async()=>{try{await navigator.share({files:[file]});finished=true}catch{}}
    b('returnProof').onclick=dismiss;b('endFind').onclick=()=>{dismiss();leave()}
   }catch{
    popup('<h3>Could not create this PDF</h3><p>Your edits are still here. Try a smaller set of pages.</p>'+btn('retryPreview','','Back to preview','full'))
    b('retryPreview').onclick=dismiss
   }finally{saving=false}
  }
 }
 async function collect(visibleOnly=false){
  read=0;usesOCR=0;reading=true;status.textContent='';data.fill(undefined);reset()
  try{
   for(const i of all){
    if(!active)return
    const p=origin.pages[i]
    const embedded=!visibleOnly&&!marks[i]?.length&&!p.rot&&!p.tilt&&JSON.stringify(p.q)===JSON.stringify(rect())&&pdfTextMap.get(p.blob)?.rows
    if(embedded)data[i]={rows:embedded,actions:[],native:true}
    else{
     const c=await pageImage(i)
     try{
      if(!active)return
      if(!worker){
       const newWorker=await recognizer()
       if(!active){newWorker.terminate();return}
       worker=newWorker
      }
      const small=scaled(c,2200)
      try{
       const result=await worker.recognize(small,{},{blocks:true,text:true})
       if(!active)return
       data[i]={rows:findWordRows(smartLines(result.data),c.width/small.width,c.height/small.height),native:false,actions:[]}
       usesOCR++
      }finally{small.width=1}
     }finally{c.width=1}
    }
    read++
    if(!embedded||read%15===0){search(true);await pause()}
   }
   if(!active)return
   reading=false;search(true)
  }catch{
   if(active){
    status.textContent='Could not finish reading the PDF. '
    const retry=document.createElement('button')
    retry.className='plain link';retry.textContent='Try again';retry.onclick=()=>collect(visibleOnly);status.append(retry)
    el('#found').textContent='Search incomplete';el('.findInfo').textContent=''
   }
  }finally{if(worker){const old=worker;worker=null;await old.terminate()}}
 }
 b('readPixels').onclick=()=>{
  if(reading||undo.length||redo.length)return
  b('filters').click();collect(true)
 }
 query.focus();collect()
}
document.addEventListener('keydown',e=>{
 if(!(e.ctrlKey||e.metaKey)||e.key.toLowerCase()!=='f'||mode!=='editor'||!doc||!src||document.querySelector('dialog[open]'))return
 e.preventDefault();pdfFind()
})
