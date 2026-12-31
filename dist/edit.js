// A scale of 1 fits the entire page. Keep the point under the fingers stationary.
function zoomButtons(){
 return '<div class="pageZoom">'+ib('zMinus','Minus','Zoom out')+btn('zFit','','100%','plain','title="Fit page" aria-label="Fit page"')+ib('zPlus','Plus','Zoom in')+ib('zWidth','Expand','Fit width')+'</div>'
}
function mountZoom(view,controls,options={}){
 const button=id=>controls.querySelector('[data-act="'+id+'"]')
 const stops=[.5,.75,1,1.25,1.5,2,2.5,3,4,5,6]
 let paper,width,height,scale=1,fitWidth=false,pan=null,gesture=null
 const fingers=new Map()
 const mid=()=>{
  const [a,b]=fingers.values()
  return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))}
 }
 const center=()=>{const r=view.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}}
 function anchor(p){
  const r=paper.getBoundingClientRect()
  return {x:clamp((p.x-r.left)/r.width),y:clamp((p.y-r.top)/r.height)}
 }
 function layout(z=scale,p=center(),a=null,wide=false){
  if(!paper||!view.clientWidth||!width)return
  const w=view.clientWidth-28,h=view.clientHeight-28
  const base=Math.min(w/width,h/height)
  if(base<=0)return
  fitWidth=wide;scale=clamp(wide?w/(base*width):z,.5,6)
  paper.style.width=width*base*scale+'px'
  paper.style.height=height*base*scale+'px'
  const r=paper.getBoundingClientRect()
  if(a){
   view.scrollLeft+=r.left+r.width*a.x-p.x
   view.scrollTop+=r.top+r.height*a.y-p.y
  }else{view.scrollLeft=0;view.scrollTop=0}
  button('zFit').textContent=Math.round(100*scale)+'%'
  button('zMinus').disabled=scale<=.5
  button('zPlus').disabled=scale>=6
  button('zWidth').setAttribute('aria-pressed',String(wide))
  view.classList.toggle('magnified',scale>1.001)
  options.scaled?.(scale)
 }
 function change(z,p=center(),wide=false){if(paper)layout(z,p,anchor(p),wide)}
 function step(dir){
  if(dir>0)change(stops.find(n=>n>scale+.001)||6)
  else change(stops.findLast(n=>n<scale-.001)||.5)
 }
 button('zPlus').onclick=()=>step(1)
 button('zMinus').onclick=()=>step(-1)
 button('zFit').onclick=()=>layout(1)
 button('zWidth').onclick=()=>change(1,center(),true)
 view.onwheel=e=>{
  if(!paper||!(e.ctrlKey||e.metaKey))return
  e.preventDefault();change(scale*Math.exp(-e.deltaY*.004),{x:e.clientX,y:e.clientY})
 }
 function down(e){
  if(!paper||e.button!==0||e.target.closest('input')&&e.pointerType!=='touch')return
  if(e.pointerType==='mouse'&&e.buttons===1)fingers.delete(e.pointerId)
  fingers.set(e.pointerId,{x:e.clientX,y:e.clientY})
  if(fingers.size>1){
   options.interrupt?.();pan=null
   if(fingers.size===2){
    const p=mid();gesture={d:p.d,z:scale,a:anchor(p)}
   }
   for(const id of fingers.keys())if(view.hasPointerCapture(id)===false)try{view.setPointerCapture(id)}catch{}
   e.stopPropagation();e.preventDefault()
  }else if(!options.custom&&scale>1&&!e.target.closest('input')){
   view.setPointerCapture(e.pointerId)
   pan={x:e.clientX+view.scrollLeft,y:e.clientY+view.scrollTop}
  }
 }
 function move(e){
  if(!fingers.has(e.pointerId))return
  fingers.set(e.pointerId,{x:e.clientX,y:e.clientY})
  if(gesture){
   if(fingers.size>=2){const p=mid();layout(gesture.z*p.d/gesture.d,p,gesture.a)}
   e.stopPropagation()
  }else if(pan){view.scrollLeft=pan.x-e.clientX;view.scrollTop=pan.y-e.clientY}
 }
 function up(e){
  fingers.delete(e.pointerId)
  if(gesture)e.stopPropagation()
  if(!fingers.size){pan=null;gesture=null}
 }
 view.addEventListener('pointerdown',down,true)
 view.addEventListener('pointermove',move,true)
 view.addEventListener('pointerup',up,true)
 view.addEventListener('pointercancel',up,true)
 view.addEventListener('pointerleave',e=>{if(!view.hasPointerCapture(e.pointerId))up(e)})
 view.ondblclick=e=>{
  if(!paper||e.target.closest('input,button')||options.custom)return
  if(scale>1)layout(1)
  else change(2,{x:e.clientX,y:e.clientY})
 }
 const resize=new ResizeObserver(()=>{if(paper)change(scale,center(),fitWidth)})
 resize.observe(view)
 return {
  set(el,w,h,reset=false){
   const keep=!reset&&paper&&width===w&&height===h
   const x=view.scrollLeft,y=view.scrollTop
   paper=el;width=w;height=h
   layout(reset?1:scale,center(),null,!reset&&fitWidth)
   if(keep){view.scrollLeft=x;view.scrollTop=y}
  },
  key(e){
   if(e.altKey||e.ctrlKey||e.metaKey||!['+','=','-','0'].includes(e.key))return
   e.preventDefault()
   if(e.key==='0')layout(1);else step(e.key==='-'?-1:1)
  },
  disconnect:()=>resize.disconnect()
 }
}
let mainZoom=null
document.addEventListener('keydown',e=>{
 if(!mainZoom||dialog.open||busy.open||document.querySelector('dialog[open]')||e.target.matches('input,select,textarea'))return
 mainZoom.key(e)
 if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'){
  e.preventDefault();document.querySelector(e.shiftKey?'[data-act=redo]':'[data-act=undo]')?.click()
 }
})

// Separate adjacent fields, such as a product and the price in the next column.
async function editableLines(source){
 const scale=Math.min(1.7,2100/Math.max(source.width,source.height))
 const small=canvas(source.width*scale,source.height*scale)
 small.getContext('2d').drawImage(source,0,0,small.width,small.height)
 let worker
 try{
  worker=await recognizer()
  const data=(await worker.recognize(small,{},{blocks:true,text:true})).data
  const lines=[]
  for(const line of smartLines(data)){
   let row
   for(const word of line.words){
    if(!row||word.x0-row.x1>1.5*(line.y1-line.y0)){
     row={...word,text:word.value};lines.push(row)
    }else{
     row.text+=' '+word.value;row.x1=Math.max(word.x1,row.x1)
     row.y0=Math.min(word.y0,row.y0);row.y1=Math.max(word.y1,row.y1)
    }
   }
  }
  return lines.map(r=>{
   const dx=source.width/small.width,dy=source.height/small.height
   const pad=Math.max(2,Math.round((r.y1-r.y0)*dy*.11))
   const x=Math.max(0,Math.floor(r.x0*dx)-pad),y=Math.max(0,Math.floor(r.y0*dy)-pad)
   const w=Math.min(source.width-x,Math.ceil(r.x1*dx)-x+pad),h=Math.min(source.height-y,Math.ceil(r.y1*dy)-y+pad)
   return {x,y,w,h,text:r.text}
  }).filter(r=>r.w>3&&r.h>4)
 }finally{small.width=1;await worker?.terminate()}
}
function backgroundAt(source,r){
 const g=source.getContext('2d')
 const {data}=g.getImageData(r.x,r.y,r.w,r.h)
 const colors=[[],[],[]]
 for(const y of [0,r.h-1])for(let x=0;x<r.w;x+=Math.max(1,Math.floor(r.w/45))){
  colors.forEach((v,i)=>v.push(data[(y*r.w+x)*4+i]))
 }
 return 'rgb('+colors.map(v=>v.sort((a,b)=>a-b)[Math.floor(v.length/2)]).join(',')+')'
}

async function openWritingFile(file,kind,title){
 const paragraph=p=>p.runs.map(r=>r.break?'\n':r.text||'').join('')
 let text
 if(kind==='word'){
  const {blocks}=await readWord(file)
  text=blocks.map(b=>b.cells?b.cells.map(c=>c.paras.map(paragraph).join(' ')).join('\t'):paragraph(b)).join('\n')
 }else{
  if(file.size>5*1024*1024)throw Error('Choose a text file up to 5 MB.')
  text=await file.text()
  if(text.includes('\0'))throw Error('Choose a UTF-8 text file.')
 }
 writingEditor(text,title)
}
function editedName(title){
 return fileName(title).replace(/( – edited)+$/i,'')+' – edited'
}
function writingEditor(text,title='Document'){
 modal('Text editor',`
 <p class="meta">Edit a plain-text copy. Review scanned words before export. Pictures and page layout are omitted.</p>
 <div class="writingBar">${ib('undoWriting','Undo2','Undo text edit')}${ib('redoWriting','Redo2','Redo text edit')}${ib('findWriting','TextSearch','Find and replace')}${ib('shrinkType','ZoomOut','Zoom out')}${ib('growType','ZoomIn','Zoom in')}<span class="meta" id="wordCount"></span></div>
 <div class="findEdit" hidden><input aria-label="Find text" id="findWhat" placeholder="Find"><input aria-label="Replace with" id="swapWith" placeholder="Replace with"><span class="meta" id="foundCount"></span>${btn('nextWord','','Next')}${btn('replaceWords','','Replace all')}</div>
 <textarea id="result" spellcheck="true" aria-label="Document text"></textarea>
 <div class="textSave">${ib('copy','Copy','Copy text')}<select id="writingType" aria-label="Export as"><option value="docx">Word (.docx)</option><option value="pdf">PDF (.pdf)</option><option value="txt">Text (.txt)</option></select>${btn('writeOut','FileDown','Create file','primary')}</div>
 <p role="status" id="writingError" class="fieldError"></p><div hidden id="discardEdits"><p>Discard your text changes?</p><div class="actions">${btn('stayWriting','','Keep editing')}${btn('close','','Discard','danger')}</div></div>`,true)
 const field=$('#result'),bar=$('.findEdit'),query=$('#findWhat'),replace=$('#swapWith')
 const button=k=>dialog.querySelector('[data-act="'+k+'"]')
 const prev=[],next=[]
 field.value=text
 let value=field.value,initial=value,px=17,last=0,from=0
 const hits=()=>query.value?value.split(query.value).length-1:0
 function update(){
  button('undoWriting').disabled=!prev.length
  button('redoWriting').disabled=!next.length
  button('writeOut').disabled=!value.trim()
  button('growType').disabled=px>=35
  button('shrinkType').disabled=px<=13
  field.style.fontSize=px+'px'
  const n=(value.match(/\S+/gu)||[]).length
  $('#wordCount').textContent=n.toLocaleString()+(n===1?' word':' words')
  if(!bar.hidden){
   const count=hits()
   $('#foundCount').textContent=count+(count===1?' match':' matches')
   button('nextWord').disabled=button('replaceWords').disabled=!count
  }
 }
 function change(s,group=false){
  if(s===value)return
  $('#writingError').textContent=''
  if(!group||!last||Date.now()-last>700)prev.push(value)
  while(prev.length>60||prev.length>1&&prev.reduce((n,x)=>n+x.length,0)>8000000)prev.shift()
  last=group?Date.now():0;next.length=0;from=0
  value=s;if(field.value!==s)field.value=s;update()
 }
 function history(a,b){
  if(!a.length)return
  b.push(value);value=a.pop();field.value=value;last=0;from=0;update()
 }
 field.oninput=e=>change(field.value,e.inputType==='insertText'||e.inputType==='deleteContentBackward')
 button('undoWriting').onclick=()=>history(prev,next)
 button('redoWriting').onclick=()=>history(next,prev)
 button('shrinkType').onclick=()=>{px-=2;update()}
 button('growType').onclick=()=>{px+=2;update()}
 button('findWriting').onclick=()=>{
  bar.hidden=!bar.hidden;button('findWriting').setAttribute('aria-pressed',String(!bar.hidden))
  if(!bar.hidden){query.focus();query.select()}
  update()
 }
 query.oninput=()=>{from=0;update()}
 button('nextWord').onclick=()=>{
  let i=value.indexOf(query.value,from)
  if(i<0)i=value.indexOf(query.value)
  if(i<0)return
  from=i+query.value.length
  field.setSelectionRange(i,from);field.focus()
 }
 button('replaceWords').onclick=()=>{
  if(!query.value)return
  if(value.length+hits()*(replace.value.length-query.value.length)>Math.max(value.length,6e6))return $('#writingError').textContent='Try a shorter replacement.'
  change(value.replaceAll(query.value,()=>replace.value))
 }
 query.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();button('nextWord').click()}}
 const savedClick=dialog.onclick,savedCancel=dialog.oncancel
 function leave(){
  if(initial===value)return close()
  $('#discardEdits').hidden=false;button('stayWriting').focus()
 }
 const x=button('close')
 x.removeAttribute('data-act');x.onclick=leave
 button('stayWriting').onclick=()=>{$('#discardEdits').hidden=true;field.focus()}
 dialog.onclick=null;dialog.oncancel=e=>{e.preventDefault();leave()}
 dialog.onkeydown=e=>{
  if(!(e.ctrlKey||e.metaKey))return
  const k=e.key.toLowerCase()
  if(k==='f'){e.preventDefault();bar.hidden=true;button('findWriting').click()}
  if(e.target===field&&(k==='z'||k==='y')){
   e.preventDefault();button(k==='y'||e.shiftKey?'redoWriting':'undoWriting').click()
  }
 }
 cleanup=()=>{dialog.onclick=savedClick;dialog.oncancel=savedCancel;dialog.onkeydown=null}
 button('writeOut').onclick=async()=>{
  const type=$('#writingType').value,name=editedName(title)
  const blob=new Blob([value],{type:'text/plain;charset=utf-8'})
  busy.showModal();progress('Creating file')
  try{
   if(type==='pdf')await officeToPdf(blob,'text',name,'A4')
   else{
    const out=type==='txt'?blob:await makeWord([{lines:value.split('\n').map(text=>({text}))}],false)
    ready(out,name+'.'+type,1,'',type==='txt'?'Text file':'Word document')
   }
   const back=document.createElement('button')
   back.className='full editCopy';back.textContent='Continue editing'
   back.onclick=()=>writingEditor(value,title)
   dialog.append(back)
  }catch(error){$('#writingError').textContent=error.message||'Try another format.'}
  finally{busy.close()}
 }
 update()
}
