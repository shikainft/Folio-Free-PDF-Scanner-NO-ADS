const formFonts=['Inter','Lora','DM Mono','Nunito','Oswald','Caveat']
const textFace=(font,px)=>(font==='Inter'?'500 ':'400 ')+px+'px "'+font+'", sans-serif'
// Page marks are transient. Only rasterized page images are used in a new copy.
function drawMark(g,m){
 const {x,y,w,h,kind}=m
 g.save()
 g.lineCap='round';g.lineJoin='round'
 g.strokeStyle=g.fillStyle=m.color||'#153683'
 if(kind==='cover'){
  g.fillStyle='#000'
  g.fillRect(Math.floor(x)-1,Math.floor(y)-1,Math.ceil(w)+3,Math.ceil(h)+3)
 }else if(kind==='highlight'){
  g.globalCompositeOperation='multiply';g.fillStyle='rgba(255,219,34,.59)';g.fillRect(x,y,w,h)
 }else if(kind==='sign'&&m.typed){
  g.font='400 '+h+'px Caveat, cursive';g.textBaseline='middle'
  g.fillText(m.typed,x,y+h*.5,w)
 }else if(kind==='sign'){
  g.lineWidth=Math.max(.6,w*(m.penSize||.012))
  for(const path of m.paths){
   g.beginPath()
   for(const [u,v] of path)g.lineTo(x+u*w,y+v*h)
   g.stroke()
  }
 }else if(kind==='pen'){
  g.lineWidth=m.lineWidth
  g.beginPath()
  for(const [u,v] of m.points)g.lineTo(x+u*w,y+v*h)
  g.stroke()
 }else if(kind==='tick'){
  g.lineWidth=w*.125;g.beginPath();g.moveTo(x+w*.08,y+h*.54);g.lineTo(x+w*.38,y+h*.9);g.lineTo(x+w*.92,y+h*.08);g.stroke()
 }else{
  const lines=m.text.split('\n'),lh=h/lines.length
  g.font=textFace(m.font||'Inter',lh*.8);g.textBaseline='middle'
  lines.forEach((line,i)=>g.fillText(line,x,y+lh*(i+.5),w))
 }
 g.restore()
}
function flattenMarks(c,marks){
 const g=c.getContext('2d')
 for(const m of marks)if(m.patch){
  const r=m.patch
  g.save();g.fillStyle=r.bg;g.fillRect(r.x,r.y,r.w,r.h);g.restore()
 }
 for(const m of marks)if(m.kind!=='cover')drawMark(g,m)
 for(const m of marks)if(m.kind==='cover')drawMark(g,m)
 return c
}
function pageToolbar(){
 const entries=[
  ['move','Hand','Move'],['replace','TextCursorInput','Edit'],['text','Type','Text'],['pen','PenTool','Draw'],['sign','Signature','Sign'],['tick','Check','Check'],
  ['date','CalendarDays','Date'],['highlight','Highlighter','Highlight'],['cover','EyeOff','Redact']
 ]
 return entries.map(([key,i,name])=>btn('mark-'+key,i,name,'','data-kind="'+key+'"')).join('')
}
function inkPad(container,done,cancel,existing){
 const previous=existing
 let mode=previous?.typed?'typed':'draw',color=previous?.color||'#163a9b'
 let paths=previous?.strokes?.slice()||[],userInput=previous?.typed||''
 container.innerHTML=`<div class="between"><strong>${previous?'Replace signature':'Add signature'}</strong>${ib('dismiss','X','Cancel signature')}</div>
 <div class="signTabs">${btn('drawTab','Pencil','Draw')}${btn('typeTab','Type','Type')}</div>
 <label id="signName" hidden>Name<input id="typeName" type="text" maxlength="60" placeholder="Type your name" autocomplete="off"></label>
 <canvas id="ink" width="1000" height="340" aria-label="Signature preview and drawing pad"></canvas>
 <div class="between inkChoices"><div class="row"><button id="inkBlue" aria-label="Blue ink"></button><button id="inkBlack" aria-label="Black ink"></button></div><div id="penHistory">${ib('inkUndo','Undo2','Undo stroke')}${ib('inkRedo','Redo2','Redo stroke')}</div>${btn('erase','RefreshCw','Clear','plain link')}</div>
 <p class="meta">This is a visual signature. You can reuse it while editing this document.</p>
 ${btn('useInk','Check',previous?'Replace signature':'Place signature','primary full','disabled')}`
 const pad=$('#ink'),g=pad.getContext('2d'),use=container.querySelector('[data-act=useInk]'),input=$('#typeName')
 pad.tabIndex=0
 pad.focus({preventScroll:true})
 const point=e=>{const r=pad.getBoundingClientRect();return [clamp((e.clientX-r.left)/r.width)*1000,clamp((e.clientY-r.top)/r.height)*340]}
 const back=container.querySelector('[data-act=inkUndo]'),forward=container.querySelector('[data-act=inkRedo]')
 const undoInk=paths.map(path=>({path})),redoInk=[]
 let pen=null
 function history(reverse){
  if(mode==='typed'||pen!==null)return
  const from=reverse?undoInk:redoInk,to=reverse?redoInk:undoInk
  if(!from.length)return
  const op=from.pop()
  if(op.path){if(reverse)paths.pop();else paths.push(op.path)}
  else paths=reverse?op.before.slice():[]
  to.push(op);redraw()
 }
 back.onclick=()=>history(true)
 forward.onclick=()=>history(false)
 container.onkeydown=e=>{
  if(mode==='typed'||!(e.ctrlKey||e.metaKey))return
  const key=e.key.toLowerCase()
  if(key!=='z'&&key!=='y')return
  e.preventDefault();history(key==='z'&&!e.shiftKey)
 }
 function redraw(){
  const typed=mode==='typed'
  container.querySelector('[data-act=drawTab]').setAttribute('aria-pressed',String(!typed))
  container.querySelector('[data-act=typeTab]').setAttribute('aria-pressed',String(typed))
  $('#signName').hidden=!typed
  $('#penHistory').hidden=typed
  back.disabled=pen!==null||!undoInk.length;forward.disabled=pen!==null||!redoInk.length
  for(const key of ['drawTab','typeTab','erase'])container.querySelector('[data-act='+key+']').disabled=pen!==null
  $('#inkBlue').setAttribute('aria-pressed',String(color==='#163a9b'));$('#inkBlack').setAttribute('aria-pressed',String(color==='#10131a'))
  pad.style.cursor=typed?'default':'crosshair'
  g.clearRect(0,0,pad.width,pad.height)
  g.fillStyle=g.strokeStyle=color
  if(typed){
   g.font='400 185px Caveat, cursive';g.textBaseline='middle'
   const text=userInput.trim()
   g.fillText(text,33,178,930)
   use.disabled=!text
  }else{
   g.lineWidth=7;g.lineCap='round';g.lineJoin='round'
   for(const l of paths){g.beginPath();for(const p of l)g.lineTo(...p);g.stroke()}
   use.disabled=pen!==null||!paths.length
  }
 }
 pad.onpointerdown=e=>{
  if(pen!==null||mode==='typed'||e.button!==0)return
  pad.focus({preventScroll:true});pen=e.pointerId;pad.setPointerCapture(pen);paths.push([point(e)]);redraw()
 }
 pad.onpointermove=e=>{if(pen===e.pointerId){paths.at(-1).push(point(e));redraw()}}
 pad.onpointerup=e=>{
  if(e.pointerId!==pen)return
  const path=paths.at(-1)
  path.push(point(e))
  undoInk.push({path});redoInk.length=0;pen=null;redraw()
 }
 pad.onpointercancel=pad.onlostpointercapture=e=>{
  if(e.pointerId===pen){pen=null;paths.pop();redraw()}
 }
 input.value=userInput;input.oninput=()=>{userInput=input.value;redraw()}
 container.querySelector('[data-act=typeTab]').onclick=()=>{mode='typed';redraw();input.focus()}
 container.querySelector('[data-act=drawTab]').onclick=()=>{mode='draw';redraw()}
 container.querySelector('[data-act=dismiss]').onclick=cancel
 container.querySelector('[data-act=erase]').onclick=()=>{if(mode==='typed')userInput=input.value='';else if(paths.length){undoInk.push({before:paths});paths=[];redoInk.length=0}redraw()}
 $('#inkBlue').onclick=()=>{color='#163a9b';redraw()}
 $('#inkBlack').onclick=()=>{color='#10131a';redraw()}
 use.onclick=()=>{
  if(mode==='typed'){
   const typed=userInput.trim(),width=Math.min(g.measureText(typed).width,930)
   return done({typed,color,aspect:185/Math.max(1,width)})
  }
  let a=1000,b=340,maxX=0,maxY=0
  for(const [x,y] of paths.flat()){a=Math.min(a,x);b=Math.min(b,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y)}
  const w=Math.max(15,maxX-a),h=Math.max(15,maxY-b)
  done({strokes:paths.slice(),penSize:7/Math.max(120,w),paths:paths.filter(l=>l.length>1).map(l=>l.map(([x,y])=>[(x-a)/w,(y-b)/h])),aspect:h/w,color})
 }
 redraw()
}
function markup(first='text',startSmart=false){
 if(!src)return
 const origin=doc,marks=origin.pages.map(()=>[]),undo=[],redo=[]
 let page=index,baseImage,cursor=-1,tool=first,drag=null,working=false,color='#123690',signature=null
 let currentFont='Inter'
 let context,canvasEl,layer,viewport,zoom,scanVersion=0
 const hints={pen:'Draw on the page. Select Move to adjust a stroke.',replace:'Tap an outlined line to replace its text.',move:'Drag a mark to move it. Use its corner to resize.',text:'Tap a blank space to add text.',sign:'Tap the page where your signature should go.',date:'Tap the page to place today’s date.',tick:'Tap the page to add a check mark.',highlight:'Drag across the text to highlight it.',cover:'Drag a black box over everything you want to hide.'}
 modal(first==='cover'?'Redact document':first==='replace'?'Edit page':'Fill & sign',`
 <div id="markTools">${pageToolbar()}</div>
 <div id="markArea"><div id="paper"><canvas aria-label="Document page"></canvas><div id="lineTargets" hidden></div><div id="selection" hidden><span></span></div></div></div>
 <div id="markBar" class="between">
  <div class="row">${ib('stepBack','Undo2','Undo mark')}${ib('stepNext','Redo2','Redo mark')}${ib('cloneMark','CopyPlus','Duplicate mark')}${ib('deleteMark','Trash2','Delete mark')}${ib('editText','Pencil','Edit text')}</div>
  <div class="row">${ib('pageBefore','ChevronLeft','Previous form page')}<span id="position"></span>${ib('pageAfter','ChevronRight','Next form page')}</div>
  ${zoomButtons()}
 </div>
 <div class="between markBottom"><div class="grow"><p id="markHint"></p><p id="copyNote" class="meta"></p></div>${btn('finishCopy','FileCheck2','Save copy','primary','disabled')}</div>
 <div id="markPrompt" hidden><div id="promptCard"></div></div>`,true)
 dialog.classList.add('markDialog')
 const choose=a=>dialog.querySelector('[data-act='+a+']')
 $('#modalTitle').insertAdjacentHTML('afterend',ib('findInside','TextSearch','Find and replace in PDF')+btn('suggestMarks','Sparkles','Smart review','smartMini'))
 choose('findInside').classList.add('findInside')
 choose('findInside').onclick=()=>{if(!working&&!drag)pdfFind(origin,page,marks)}
 choose('suggestMarks').onclick=review
 function review(){
  if(working||drag||!baseImage||!layer.isConnected)return
  smartReview(canvasEl,page,items=>{
   if(!items.length||!layer.isConnected)return
   record()
   for(const m of items)list().push(bound(m))
   selectTool('move');cursor=list().length-1;repaint()
   toast('Check the new marks. Drag to move or use Undo to remove the set.')
  })
 }
 const prompt=$('#markPrompt'),card=$('#promptCard')
 layer=$('#paper');canvasEl=layer.querySelector('canvas');viewport=$('#markArea')
 const selector=$('#selection'),targets=$('#lineTargets')
 zoom=mountZoom(viewport,dialog,{custom:true,interrupt:()=>{if(drag)finishDrag({type:'pointercancel',pointerId:drag.id})}})
 async function detectText(){
  const job=++scanVersion
  const valid=()=>job===scanVersion&&layer.isConnected&&tool==='replace'
  targets.hidden=true;targets.replaceChildren()
  $('#markHint').textContent='Finding '+ocrLanguage()+' text on this page…'
  try{
   const lines=await editableLines(canvasEl)
   if(!valid())return
   for(const row of lines){
    const button=document.createElement('button')
    button.type='button';button.setAttribute('aria-label','Edit '+row.text)
    Object.assign(button.style,{left:row.x/canvasEl.width*100+'%',top:row.y/canvasEl.height*100+'%',width:row.w/canvasEl.width*100+'%',height:row.h/canvasEl.height*100+'%'})
    button.onclick=()=>{
     if(!valid()||!prompt.hidden)return
     addText(row.x,row.y,null,{...row,bg:backgroundAt(canvasEl,row)})
    }
    targets.append(button)
   }
   targets.hidden=false
   $('#markHint').textContent=lines.length?hints.replace:'No text found. Use Text to add your own.'
  }catch{if(valid())$('#markHint').textContent='Unable to read this page. Try Text to add a note.'}
 }

 const list=()=>marks[page],selected=()=>list()[cursor]
 function showPrompt(){prompt.hidden=false;dialog.querySelectorAll(':scope > :not(#markPrompt)').forEach(e=>e.inert=true)}
 function hidePrompt(){card.onkeydown=null;prompt.hidden=true;card.innerHTML='';dialog.querySelectorAll(':scope > :not(#markPrompt)').forEach(e=>e.inert=false)}
 function snapshot(){return {page,values:structuredClone(list())}}
 function record(entry=snapshot()){
  undo.push(entry);if(undo.length>60)undo.shift()
  redo.length=0
 }
 function repaint(){
  if(!baseImage)return
  context.drawImage(baseImage,0,0)
  flattenMarks(canvasEl,list())
  const m=selected()
  selector.hidden=!m
  if(m)Object.assign(selector.style,{left:m.x/canvasEl.width*100+'%',top:m.y/canvasEl.height*100+'%',width:m.w/canvasEl.width*100+'%',height:m.h/canvasEl.height*100+'%'})
  choose('deleteMark').disabled=!m;choose('cloneMark').disabled=!m
  const editable=!!m?.text||m?.kind==='sign'
  choose('editText').hidden=!editable
  const editLabel=m?.kind==='sign'?'Replace signature':'Edit text'
  choose('editText').title=editLabel;choose('editText').setAttribute('aria-label',editLabel)
  choose('stepBack').disabled=!undo.length;choose('stepNext').disabled=!redo.length
  choose('finishCopy').disabled=!marks.some(a=>a.length)||working||!!drag
  choose('pageBefore').disabled=page===0||working
  choose('pageAfter').disabled=page===marks.length-1||working
  $('#position').textContent=(page+1)+' / '+marks.length
  if(tool!=='replace')$('#markHint').textContent=m?.kind==='sign'?'Drag to move. Tap the pencil to replace.':hints[tool]
  const hasRedactions=marks.some(a=>a.some(m=>m.kind==='cover'))
  $('#copyNote').textContent=hasRedactions?'Redactions are permanent in the copy. Check every page.':'Marks become part of the image in a new copy.'
 }
 function selectTool(k){
  cursor=-1;tool=k;scanVersion++;targets.hidden=true;targets.replaceChildren()
  for(const b of dialog.querySelectorAll('[data-kind]'))b.setAttribute('aria-pressed',String(b.dataset.kind===tool))
  layer.style.touchAction='none'
  layer.style.cursor=k==='move'?'grab':k==='text'?'text':'crosshair'
  repaint()
  if(k==='replace'&&baseImage&&!working)detectText()
 }
 async function loadPage(i){
  if(working)return
  working=true;scanVersion++;targets.hidden=true;dialog.classList.add('loadingPage');drag=null
  try{
   const p=origin.pages[i],raw=i===index?src:await fromBlob(p.blob,3200)
   if(!layer.isConnected)return
   if(baseImage)baseImage.width=1
   baseImage=render(raw,p,3200)
   if(raw!==src)raw.width=1
   canvasEl.width=baseImage.width;canvasEl.height=baseImage.height;context=canvasEl.getContext('2d')
   page=i;cursor=-1;zoom.set(layer,canvasEl.width,canvasEl.height,true)
  }finally{if(layer.isConnected){working=false;dialog.classList.remove('loadingPage');repaint();if(tool==='replace')detectText()}}
 }
 async function step(from,to){
  if(!from.length||working)return
  selectTool('move')
  const previous=from.pop()
  to.push({page:previous.page,values:structuredClone(marks[previous.page])})
  marks[previous.page]=previous.values
  if(page!==previous.page)await loadPage(previous.page)
  cursor=-1;repaint()
 }
 function removeMark(){
  if(!selected())return
  record();list().splice(cursor,1);cursor=-1;repaint()
 }
 function bound(m){
  const s=Math.min(1,canvasEl.width/m.w,canvasEl.height/m.h)
  m.w*=s;m.h*=s
  m.x=clamp(m.x,0,canvasEl.width-m.w);m.y=clamp(m.y,0,canvasEl.height-m.h)
  return m
 }
 function add(m,replace=false){
  record()
  if(replace)list()[cursor]=bound(m)
  else list().push(bound(m))
  const pos=replace?cursor:list().length-1
  selectTool('move');cursor=pos;repaint()
 }
 function addText(x,y,previous,region=null){
  showPrompt()
  card.innerHTML=`<div class="between"><strong>${region?'Replace printed text':previous?'Edit text':'Add text'}</strong>${ib('dismiss','X','Close text field')}</div>
  ${region?'<p class="meta">Check the recognized text. Folio will cover the original line in the copy and fit your text in its place.</p>':''}
  <label>Text<textarea id="typed" maxlength="1200" rows="2" placeholder="Type here">${esc(previous?.text||region?.text||'')}</textarea></label>
  <div class="typeSize"><label>Size <input id="typeScale" type="range" min="50" max="250" step="5" value="100"></label><output>100%</output></div>
  <div class="fontLabel">Font</div><div id="fontPicker" role="group" aria-label="Font"></div>
  <div id="quickFields"></div>
  <div class="between"><div id="shade"></div>${btn('place','Check','Apply','primary')}</div>`
  const field=$('#typed')
  const sizeSlider=$('#typeScale')
  sizeSlider.oninput=()=>{card.querySelector('output').textContent=sizeSlider.value+'%';field.style.fontSize=clamp(20*sizeSlider.value/100,16,36)+'px'}
  let font=previous?.font||currentFont
  function selectFace(name){
   font=name
   field.style.fontFamily='"'+name+'", sans-serif'
   field.style.fontWeight=name==='Inter'?500:400
   for(const b of $('#fontPicker').children)b.setAttribute('aria-pressed',String(b.dataset.font===name))
  }
  for(const face of formFonts){
   const b=document.createElement('button')
   b.dataset.font=face;b.textContent=face;b.style.fontFamily='"'+face+'", sans-serif';b.style.fontWeight=face==='Inter'?500:400
   b.onclick=()=>selectFace(face);$('#fontPicker').append(b)
  }
  selectFace(font)
  quickFields($('#quickFields'),field)
  let ink=previous?.color||(region?'#10131a':color)
  for(const [name,value] of [['Blue','#123690'],['Black','#10131a'],['Red','#ba253a']]){
   const b=document.createElement('button')
   b.setAttribute('aria-label',name);b.style.background=value;b.setAttribute('aria-pressed',String(ink===value))
   b.onclick=()=>{ink=value;for(const opt of $('#shade').children)opt.setAttribute('aria-pressed',String(opt===b))}
   $('#shade').append(b)
  }
  choose('dismiss').onclick=hidePrompt
  choose('place').onclick=async()=>{
   const text=field.value.trim()
   if(!text)return field.focus()
   const lines=text.split('\n'),ratio=+sizeSlider.value/100
   const lh=(previous?previous.h/previous.text.split('\n').length:region?region.h*1.12:canvasEl.width*.029)*ratio
   const h=lh*lines.length
   const chosen=font
   try{await document.fonts.load(textFace(chosen,20))}catch{return toast('Could not load the font. Choose another font.')}
   if(!field.isConnected||font!==chosen)return
   currentFont=chosen
   context.font=textFace(chosen,lh*.8)
   let w=Math.max(lh*.4,...lines.map(s=>context.measureText(s).width+2))
   const patch=previous?.patch||(region?{x,y,w:region.w,h:region.h,bg:region.bg}:null)
   if(patch)w=Math.min(patch.w*ratio,w)
   color=ink;hidePrompt();add({kind:'text',x,y:previous?y:region?y+(region.h-lh)/2:y-lh/2,w,h,text,color,font:chosen,patch},!!previous)
  }
  field.onkeydown=e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&!e.isComposing)choose('place').click()}
  field.focus();if(region)field.select()
 }
 function placeSignature(x,y,previous){
  function place(){
   let w=previous?.w||canvasEl.width*.23,h=w*signature.aspect
   const limit=canvasEl.height*.095
   if(h>limit){w*=limit/h;h=limit}
   hidePrompt();add({...signature,x:x-w*.5,y:y-h*.5,w,h,kind:'sign'},!!previous)
  }
  if(signature&&!previous)return place()
  showPrompt()
  inkPad(card,s=>{signature=s;place()},hidePrompt,previous)
 }
 const point=e=>{
  const r=layer.getBoundingClientRect()
  return [clamp((e.clientX-r.left)/r.width)*canvasEl.width,clamp((e.clientY-r.top)/r.height)*canvasEl.height]
 }
 layer.onpointerdown=e=>{
  if(working||drag||e.button!==0||!prompt.hidden)return
  const [x,y]=point(e)
  const sizing=e.target===selector.firstElementChild
  let hit=list().findLastIndex(m=>x>=m.x&&x<=m.x+m.w&&y>=m.y&&y<=m.y+m.h)
  if(sizing||e.target===selector)hit=cursor
  if((tool==='move'&&hit>=0)||sizing){
   cursor=hit
   drag={kind:sizing?'resize':'move',start:{...selected()},prior:snapshot(),x,y}
  }else if(tool==='highlight'||tool==='cover'){
   drag={kind:'box',prior:snapshot(),x,y}
   cursor=list().length;list().push({kind:tool,x,y,w:1,h:1})
  }else if(tool==='pen'){
   drag={kind:'pen',prior:snapshot(),x,y,points:[[x,y]]}
   cursor=list().length;list().push({kind:'pen',x,y,w:1,h:1,lineWidth:canvasEl.width*.003,color,points:[[0,0]]})
  }else{

   if(tool==='move')cursor=-1
   drag={kind:'pan',button:e.target.closest('#lineTargets button'),left:viewport.scrollLeft,top:viewport.scrollTop,x:e.clientX,y:e.clientY,at:[x,y],moved:false}
  }
  if(drag){e.preventDefault();drag.id=e.pointerId;layer.setPointerCapture(e.pointerId);repaint()}
 }
 function insertAt(x,y){
  const w=canvasEl.width
  if(tool==='text')return addText(x,y)
  else if(tool==='sign')return placeSignature(x,y)
  else if(tool==='date'){
   const now=new Date(),date=[now.getDate(),now.getMonth()+1,now.getFullYear()].map(n=>String(n).padStart(2,'0')).join('/')
   return add({kind:'date',text:date,x,y:y-w*.015,w:w*.146,h:w*.029,color})
  }else if(tool==='tick')return add({kind:tool,x:x-w*.015,y:y-w*.015,w:w*.03,h:w*.03,color})
 }
 layer.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return
  if(drag.kind==='pan'){
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y
   if(Math.hypot(dx,dy)>5)drag.moved=true
   if(drag.moved){viewport.scrollLeft=drag.left-dx;viewport.scrollTop=drag.top-dy}
   return
  }
  const [x,y]=point(e),m=selected(),{kind,start,x:x0,y:y0}=drag,dx=x-x0,dy=y-y0
  if(kind==='pen'){
   const a=drag.points.at(-1),g=context
   g.save();g.lineWidth=m.lineWidth;g.lineCap='round';g.strokeStyle=m.color
   g.beginPath();g.moveTo(...a);g.lineTo(x,y);g.stroke();g.restore()
   drag.points.push([x,y]);return
  }
  if(kind==='box'){
   Object.assign(m,{x:Math.min(x,x0),y:Math.min(y,y0),w:Math.abs(dx),h:Math.abs(dy)})
  }else if(kind==='move'){m.x=start.x+dx;m.y=start.y+dy}
  else{
   const min=canvasEl.width*.006
   m.w=clamp(start.w+dx,min,canvasEl.width-m.x)
   m.h=['cover','highlight'].includes(m.kind)?clamp(start.h+dy,min,canvasEl.height-m.y):m.w*start.h/start.w
  }
  bound(m);repaint()
 }
 function finishDrag(e){
  if(!drag||e.pointerId!==drag.id)return
  const m=selected()
  if(drag.kind==='pan'){
   const tap=drag;drag=null;repaint()
   if(!tap.moved&&e.type==='pointerup'){if(tap.button)tap.button.click();else insertAt(...tap.at)}
   return
  }
  if(drag.kind==='pen'){
   const pts=drag.points
   let x1=drag.x,y1=drag.y,x2=x1,y2=y1
   for(const [x,y] of pts){x1=Math.min(x,x1);y1=Math.min(y,y1);x2=Math.max(x,x2);y2=Math.max(y,y2)}
   m.x=x1;m.y=y1;m.w=Math.max(1,x2-x1);m.h=Math.max(1,y2-y1)
   m.points=pts.map(([x,y])=>[(x-x1)/m.w,(y-y1)/m.h])
  }
  if(e.type==='pointercancel'||(drag.kind==='pen'&&drag.points.length<2)||(drag.kind==='box'&&(m.w<3||m.h<3))){
   marks[page]=drag.prior.values;cursor=-1
  }else if(drag.kind==='pen'||drag.kind==='box'||['x','y','w','h'].some(key=>drag.start[key]!==m[key]))record(drag.prior)
  if(drag.kind==='pen')cursor=-1
  if(drag.kind==='box'&&cursor>=0){const active=cursor;selectTool('move');cursor=active}
  drag=null;repaint()
 }
 layer.onpointercancel=layer.onpointerup=finishDrag
 for(const b of dialog.querySelectorAll('[data-kind]'))b.onclick=()=>selectTool(b.dataset.kind)
 choose('pageBefore').onclick=()=>loadPage(page-1)
 choose('pageAfter').onclick=()=>loadPage(page+1)
 choose('cloneMark').onclick=()=>{
  if(!selected())return
  const m=structuredClone(selected()),d=canvasEl.width*.025
  delete m.patch
  m.x+=d;m.y+=m.y+m.h+d<=canvasEl.height?d:-d
  add(m)
 }
 layer.ondblclick=()=>{if(tool==='move'&&selected()&&prompt.hidden)choose('editText').click()}
 choose('stepBack').onclick=()=>step(undo,redo);choose('stepNext').onclick=()=>step(redo,undo)
 choose('deleteMark').onclick=removeMark
 choose('editText').onclick=()=>{const m=selected();if(m?.text)addText(m.x,m.y,m);else if(m?.kind==='sign')placeSignature(m.x+m.w/2,m.y+m.h/2,m)}
 choose('finishCopy').onclick=()=>saveMarkedCopy(origin,marks,page)
 const oldCancel=dialog.oncancel,oldClick=dialog.onclick
 function cancel(){
  if(!prompt.hidden)return hidePrompt()
  if(!marks.some(a=>a.length))return close()
  showPrompt();card.innerHTML='<strong>Discard unsaved marks?</strong><div class="actions">'+btn('stay','','Keep editing')+btn('discard','','Discard','danger')+'</div>'
  choose('stay').onclick=hidePrompt;choose('discard').onclick=close
 }
 const closeButton=choose('close');closeButton.removeAttribute('data-act');closeButton.onclick=cancel
 dialog.oncancel=e=>{e.preventDefault();cancel()};dialog.onclick=null
 dialog.onkeydown=e=>{
  if(!prompt.hidden){if(!card.contains(e.target))card.onkeydown?.(e);return}
  if(working||drag)return
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='f'){e.preventDefault();choose('findInside').click();return}
  zoom.key(e)
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='d'&&selected()){e.preventDefault();choose('cloneMark').click()}
  if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();removeMark()}
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?step(redo,undo):step(undo,redo)}
  const m=selected(),axis={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
  if(m&&axis){e.preventDefault();record();m.x+=axis[0]*(e.shiftKey?10:1);m.y+=axis[1]*(e.shiftKey?10:1);bound(m);repaint()}
 }

 cleanup=()=>{
  zoom.disconnect();dialog.oncancel=oldCancel;dialog.onclick=oldClick;dialog.onkeydown=null
  if(baseImage)baseImage.width=1
  canvasEl.width=1;signature=null
 }
 selectTool(first);loadPage(index).then(()=>{if(startSmart)review()})
}
async function saveMarkedCopy(origin,marks,pos){
 const redacted=marks.some(a=>a.some(m=>m.kind==='cover'))
 const result=[]
 await task('Creating a copy',async()=>{
  for(const [i,p] of origin.pages.entries()){
   if(!marks[i].length){result.push({...p,id:uid()});continue}
   progress('Creating a copy','Page '+(i+1)+' of '+marks.length)
   const raw=i===index?src:await fromBlob(p.blob,3200)
   const image=flattenMarks(render(raw,p,3200),marks[i])
   if(raw!==src)raw.width=1
   result.push(await makePage(image))
   image.width=1
  }
  close()
  doc=newDoc(redacted?'Redacted document':editedName(origin.title),result)
  doc.paper=origin.paper;doc.sessionOnly=origin.sessionOnly
  await persist();await editor(pos)
  toast('Copy ready. Review it before exporting.')
 })
}

const deskTools=[
 ['fill','Signature','Fill & sign','purple'],['redact','EyeOff','Redact','coral'],
 ['card','IdCard','ID card','green'],['arrange','LayoutGrid','Organize pages','amber']
]
function deskTool(key){
 if(key==='card')return idCard()
 if(key==='fields')return manageFields()
 if(key==='find'){shelfState.query='';shelfState.tag='';shelfState.stars=false;shelfState.picking=false;shelfState.chosen=[];library();$('.search input')?.focus();return}
 const [,ic,title]=[...deskTools,...extraTools,['findPdf','TextSearch','Find &amp; replace'],['revise','FilePenLine','Edit PDF'],['smart','Sparkles','Smart review']].find(t=>t[0]===key)
 const descriptions={findPdf:'Find a word or phrase across pages. Replace, highlight or redact matches in a new PDF. Scanned pages use on-device text recognition.',revise:'Open a PDF or photo and tap an outlined line to replace it. Draw, sign or add text and save an image-based copy. For private information, use Redact.',smart:'Review one page at a time. Find possible private details and fill blank fields. Folio reads the page on this device. Check each suggestion before saving a copy.',watermark:'Add custom text across your PDF. Adjust the placement, color and opacity in the export preview.',numbering:'Add a page count or a simple number in a separate footer. Select the pages to include in the export preview.',fill:'Add text, dates, check marks or a handwritten signature. Save a flattened copy to keep your source separate.',redact:'Permanently cover sensitive parts of a copy. Existing source documents remain unchanged.',arrange:'Reorder, rotate, duplicate or remove pages in a new copy.'}
 modal(title,`<p>${descriptions[key]}</p>
 ${btn('formFile','Upload','Choose a PDF or image','full primary')}
 ${key==='revise'?btn('openOffice','FilePenLine','Edit a document or table','full editCopy')+'<p class="acceptLabel">DOCX, TXT, Markdown, XLSX, CSV or TSV</p>':''}
 <div class="fromLibrary">${docs.length?'<h3>My documents</h3>':''}
 ${docs.map((d,i)=>btn('pickDoc'+i,'','<img alt="" src="'+d.pages[0].thumb+'"><span class="grow ellipsis">'+esc(d.title)+'</span><span class="meta">'+pages(d.pages.length)+'</span>'+icon('ChevronRight'),'pickDoc')).join('')}</div>
 ${btn('practice','FileText','Try a sample','full')}`)
 if(key==='revise')$('[data-act=openOffice]').onclick=()=>pick(([file])=>{
  const kind=officeInput(file),title=file.name.replace(/\.[^.]+$/,'')
  close()
  task('Opening file',()=>{
   if(['word','text','markdown'].includes(kind))return openWritingFile(file,kind,title)
   if(['sheet','data'].includes(kind))return importTable(file,kind,title)
   throw Error('Choose a DOCX, TXT, Markdown, XLSX, CSV or TSV file.')
  })
 },'.docx,.txt,.md,.markdown,.xlsx,.csv,.tsv',false)
 const toolAction=()=>key==='findPdf'?pdfFind():key==='revise'?markup('replace'):key==='smart'?markup('text',true):['watermark','numbering'].includes(key)?exportPDF(key):key==='arrange'?organizePages():markup(key==='redact'?'cover':'text')
 function openInput(d){
  close();doc=d
  task('Opening document',async()=>{await editor(0);toolAction()})
 }
 dialog.querySelectorAll('.pickDoc').forEach((b,i)=>b.onclick=()=>openInput(docs[i]))
 $('[data-act=formFile]').onclick=()=>pick(async files=>{close();await loadFiles(files,toolAction)})
 $('[data-act=practice]').onclick=async()=>{
  close()
  await task('Opening example',async()=>{
   await sampleReady
   const items=[]
   if(key==='findPdf')items.push(await makePage(sample(0)),await makePage(sample(2)))
   else if(key==='smart')items.push(await makePage(smartSample()),await makePage(sample(0)))
   else if(key==='fill')items.push(await makePage(practiceForm()))
   else for(const i of ['arrange','watermark','numbering'].includes(key)?[0,1,2]:[0])items.push(await makePage(sample(i)))
   doc=newDoc(items.length>1?'Sample documents':key==='fill'?'Practice form':examples[0],items,true)
   await editor(0);toolAction()
  })
 }
}
function organizePages(){
 let draft=doc.pages.map(p=>({...p})),active=index,dirty=false
 modal('Organize pages','<p>Choose a page, then use the controls to edit its position or orientation.</p><div class="pageGrid"></div><div class="between organizeBar"></div><div class="between orgFooter"><span class="meta"></span>'+btn('orgSave','Check','Save copy','primary')+'</div>',true)
 const grid=$('.pageGrid'),bar=$('.organizeBar')
 const rootThumb=new Map(draft.map(p=>[p.blob,p.thumb]))
 function paint(){
  grid.innerHTML=draft.map((p,j)=>btn('selectItem'+j,'','<span><img src="'+rootThumb.get(p.blob)+'" alt="" style="transform:rotate('+90*(p.turn||0)+'deg)"></span>'+(j+1),'','aria-pressed="'+(j===active)+'" aria-label="Select page '+(j+1)+'"')).join('')
  grid.querySelectorAll('button').forEach((b,j)=>b.onclick=()=>{active=j;paint()})
  bar.innerHTML='<span class="meta">Page '+(active+1)+' of '+draft.length+'</span><div class="row">'+ib('orgLeft','ChevronLeft','Move earlier',active?'':'disabled')+ib('orgRight','ChevronRight','Move later',active+1<draft.length?'':'disabled')+ib('orgRotate','RotateCw','Rotate page')+ib('orgDuplicate','CopyPlus','Duplicate page')+ib('orgRemove','Trash2','Remove page',draft.length>1?'':'disabled')+'</div>'
  $('.orgFooter .meta').textContent=dirty?'Original stays unchanged':'Select a page to edit'
  $('[data-act=orgSave]').disabled=!dirty
  const p=draft[active]
  function update(){dirty=true;paint();grid.querySelector('[aria-pressed=true]').scrollIntoView({block:'nearest'})}
  function move(delta){draft.splice(active,1);active+=delta;draft.splice(active,0,p);update()}
  $('[data-act=orgLeft]').onclick=()=>move(-1)
  $('[data-act=orgRight]').onclick=()=>move(1)
  $('[data-act=orgRotate]').onclick=()=>{p.turn=((p.turn||0)+1)%4;update()}
  $('[data-act=orgDuplicate]').onclick=()=>{draft.splice(++active,0,{...p,id:uid()});update()}
  $('[data-act=orgRemove]').onclick=()=>{draft.splice(active,1);active=Math.min(active,draft.length-1);update()}
 }
 $('[data-act=orgSave]').onclick=()=>task('Organizing pages',async()=>{
  for(const p of draft){
   if(p.turn){
    const c=await fromBlob(p.blob,800)
    p.rot=(p.rot+p.turn)%4;p.thumb=thumb(render(c,p,510));c.width=1
   }
   delete p.turn
  }
  const original=doc;close();doc=newDoc(original.title+' – organized',draft);doc.paper=original.paper;doc.sessionOnly=original.sessionOnly;await persist();await editor(active)
 })
 paint()
}
// Render two independently corrected photos onto one page, without adding the originals to the library.
function cardPage(sides,large){
 const page=canvas(2100,2970),ctx=page.getContext('2d')
 ctx.fillStyle='white';ctx.fillRect(0,0,page.width,page.height)
 ctx.imageSmoothingQuality='high'
 for(let i=0;i<2;i++){
  const c=render(sides[i].raw,sides[i],2100)
  const scale=Math.min((large?1650:856)/c.width,(large?1190:810)/c.height)
  let w=c.width*scale,h=c.height*scale
  const cy=1485+(i?1:-1)*(large?671:460)
  ctx.drawImage(c,(2100-w)/2,cy-h/2,w,h);c.width=1
 }
 return page
}
function idCard(){
 const sides=[null,null]
 let large=false,keep=false
 function setup(){
  modal('ID card scan','<p>Photograph both sides on a plain background. Check the corners before combining them on one A4 page.</p><div class="cardSides"></div><label>Layout'+select('cardLayout',['Card size · 85.6 mm wide','Enlarged · easier to read'],large?'Enlarged · easier to read':'Card size · 85.6 mm wide')+'</label>'+(settings.save?check('keepID','Save combined page to My documents',keep):'')+'<p class="meta">The individual photos stay out of My documents. Export a copy to keep your work.</p>'+btn('sampleCard','','Try a sample card','plain link')+btn('combineCards','Layers','Create page','primary full','disabled'),true)
  const content=$('.cardSides')
  if($('#keepID'))$('#keepID').onchange=e=>keep=e.target.checked
  $('[data-act=sampleCard]').onclick=()=>{sides[0]=practiceCard(false);sides[1]=practiceCard(true);redraw()}
  $('#cardLayout').onchange=e=>large=e.target.selectedIndex===1
  function redraw(){
   content.innerHTML=''
   for(let i=0;i<2;i++){
    const side=sides[i],name=i?'Back':'Front'
    const el=document.createElement('div')
    el.className='side'
    el.innerHTML='<strong>'+name+'</strong><div class="cardArea">'+(side?'':icon('IdCard'))+'</div><div class="sideBtns">'+(side?ib('recrop','Crop','Crop '+name)+ib('turn','RotateCw','Rotate '+name)+ib('replace','RefreshCw','Replace '+name):btn('cardCamera','Camera','Camera')+btn('cardImage','Image','Choose photo'))+'</div>'
    content.append(el)
    function chooseImage(snap){
     pick(async files=>{
      await task('Preparing '+name.toLowerCase(),async()=>{
       const raw=await fromBlob(files[0],2400)
       if(!content.isConnected){raw.width=1;return}
       if(sides[i])sides[i].raw.width=1
       sides[i]={raw,q:detect(raw)||rect(),rot:0,tilt:0,...recipe('Photo')}
       redraw()
      })
     },'image/*',false,snap)
    }
    if(!side){
     el.querySelector('[data-act=cardCamera]').onclick=()=>chooseImage(true)
     el.querySelector('[data-act=cardImage]').onclick=()=>chooseImage(false)
    }else{
     el.querySelector('.cardArea').append(render(side.raw,side,640))
     el.querySelector('[data-act=turn]').onclick=()=>{side.rot=(side.rot+1)%4;redraw()}
     el.querySelector('[data-act=replace]').onclick=()=>{side.raw.width=1;sides[i]=null;redraw()}
     el.querySelector('[data-act=recrop]').onclick=()=>{
      cleanup=null
      cropSource(side.raw,side,q=>{if(q)side.q=q;setup()})
     }
    }
   }
   $('[data-act=combineCards]').disabled=!sides.every(Boolean)
   $('[data-act=sampleCard]').hidden=sides.some(Boolean)
  }
  $('[data-act=combineCards]').onclick=()=>task('Creating page',async()=>{
   const page=cardPage(sides,large)
   const result=await makePage(page)
   page.width=1;close();doc=newDoc('ID card',[result]);doc.paper='A4'
   if(keep)await persist();else {doc.temporary=true;doc.sessionOnly=true}
   await editor()
  })
  cleanup=()=>{for(const side of sides)if(side)side.raw.width=1}
  redraw()
 }
 setup()
}
