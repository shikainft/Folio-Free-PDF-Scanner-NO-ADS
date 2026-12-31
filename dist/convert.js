const wordType='application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const outputTypes={
 docx:['Word','Word document (.docx)','BookText',''],
 xlsx:['Excel','Excel workbook (.xlsx)','LayoutGrid','green'],
 csv:['CSV','Comma-separated values (.csv)','List','green'],
 pptx:['PowerPoint','PowerPoint slides (.pptx)','Presentation','orange'],
 jpg:['JPG','JPEG images (.jpg)','Images','purple'],
 png:['PNG','PNG images (.png)','FileImage','purple'],
 webp:['WebP','WebP images (.webp)','Image','purple'],
 txt:['TXT','Plain text (.txt)','FileText',''],
 html:['HTML','Web page (.html)','PanelsTopLeft','orange'],
 md:['Markdown','Markdown (.md)','TextSelect',''],
 tsv:['TSV','Tab-separated values (.tsv)','List','green']
}
const inputTypes={
 word:['Word','.docx,'+wordType,'Basic styles, tables and inline images are supported. Complex layouts, headers, footers and floating elements may change or be omitted.','FileOutput','purple'],
 sheet:['Excel','.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Review visible sheets and choose what to print. Uses saved cell values. Charts and formatting may change.','LayoutGrid','green'],
 data:['CSV / TSV','.csv,.tsv,text/csv,text/tab-separated-values','Preview and edit delimited text before creating a PDF or Excel file.','List','green'],
 slides:['PowerPoint','.pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation','Creates one page per slide from text, shapes, tables and embedded pictures. Charts, animations, themes and complex layouts may change or be omitted.','Presentation','orange'],
 web:['HTML','.html,.htm,text/html','Print text, headings, lists and simple tables. Scripts, styles and external resources are ignored.','PanelsTopLeft','orange'],
 markdown:['Markdown','.md,.markdown,text/markdown','Convert headings, lists, paragraphs and code to PDF. External images are omitted.','TextSelect',''],
 text:['Text','.txt,text/plain','Turn a UTF-8 text file into a paginated PDF.','FileText',''],
 photos:['Images','image/*','Choose one or more images to organize and export as a PDF.','Images','purple']
}
const officeAccept='.docx,.xlsx,.csv,.tsv,.pptx,.md,.markdown,.txt,.htm,.html'
const imageOutputs=['jpg','png','webp']
function convertSection(){
 const tools=[['docx','BookText','PDF to Word',''],['word','FileOutput','Word to PDF','purple'],['xlsx','LayoutGrid','PDF to Excel','green'],['sheet','FileInput','Excel to PDF','green'],['pptx','Presentation','PDF to slides','orange'],['slides','GalleryHorizontalEnd','Slides to PDF','orange'],['jpg','Images','PDF to images','purple'],['text','FileText','Text to PDF','']]
 return '<section><div class="between sectionHead"><h2>Convert files</h2>'+btn('formats','ArrowRightLeft','All formats','plain link')+'</div><div class="tools">'+tools.map(([key,...args])=>quickButton('convert:'+key,...args)).join('')+'</div></section>'
}
function formatHub(){
 modal('All formats','<div class="formatTabs"><button aria-pressed="true">From PDF</button><button aria-pressed="false">To PDF</button></div><div class="formatGrid"></div><div class="localConvert">'+icon('ShieldCheck')+'Processed on this device</div>')
 const tabs=[...dialog.querySelectorAll('.formatTabs button')]
 const paint=i=>{
  tabs.forEach((b,k)=>b.setAttribute('aria-pressed',String(i===k)))
  $('.formatGrid').innerHTML=Object.entries(i?inputTypes:outputTypes).map(([key,v])=>btn('convert:'+key,'','<span class="tile '+v.at(-1)+'">'+icon(v.at(-2))+'</span>'+v[0])).join('')
 }
 tabs.forEach((b,i)=>b.onclick=()=>paint(i));paint(0)
}
function officeInput(file){
 const ext=file.name?.toLowerCase().split('.').pop()
 if(['doc','xls','ppt'].includes(ext))return 'legacy'
 const keys=Object.keys(inputTypes).filter(k=>k!=='photos')
 return keys.find(k=>inputTypes[k][1].split(',').includes('.'+ext))||keys.find(k=>file.type&&inputTypes[k][1].split(',').includes(file.type))
}
function rangePicker(count,unit='page'){
 if(count===1)return ''
 return `<label class="convertRange">${unit==='page'?'Pages':'Slides'}${count?' · '+count:''}<input id="convertRange" placeholder="All ${unit}s" maxlength="180" inputmode="text"><small>For example, 3, 1-2. Leave blank for all ${unit}s.</small></label>`
}
function selectedPages(range,count){
 if(!range?.trim())return Array.from({length:count},(_,i)=>i)
 const ids=parseRange(range,count)
 if(new Set(ids).size!==ids.length)throw Error('Include each page only once.')
 return ids
}
function convertDialog(kind='docx',source=null,imageMode=false,ocr=false){
 if(kind==='photos'){close();pick(loadFiles,'image/*');return}
 const input=inputTypes[kind],word=kind==='word',toPDF=!!input,tables=['sheet','data'].includes(kind),slides=kind==='slides'
 const name=source?.title||source?.name?.replace(/\.[^.]*$/,'')||'Document'
 const title=toPDF?input[0]+' to PDF':'Convert document'
 const desc=toPDF?input[2]:'Use a PDF from your device or a document saved in Folio.'
 modal(title,`<div id="convertBody">
 ${!source?'<p>'+desc+'</p>':''}
 ${!source?btn('pickSource','Upload',toPDF?'Choose '+input[0]+' file':'Choose PDF','primary full'):`<div class="row fileRow">${icon(source.pages?'Files':'FileText')}<span class="grow ellipsis">${esc(source.title||source.name)}</span><span class="meta">${source.pages?pages(source.pages.length):size(source.size)}</span>${ib('newSource','X','Change file')}</div>`}
 ${!toPDF?`<label>Convert to<select id="targetFormat">${Object.entries(outputTypes).map(([v,row])=>'<option value="'+v+'" '+(kind===v?'selected':'')+'>'+row[1]+'</option>').join('')}</select></label>
 ${source?rangePicker(source.pages?.length):''}
 <div id="wordOptions"><label>Word layout${select('wordMode',['Editable text','Page images'],imageMode?'Page images':'Editable text')}</label></div>
 <div id="recognition">${check('forceRecognition','Read visible pages only ('+ocrLanguage()+' OCR)',ocr)}</div>
 <p class="meta" id="formatHint"></p>`:
 source?`${tables?'':slides?rangePicker(null,'slide'):'<label>Page size'+select('convertSize',word?['From document','A4','Letter']:['A4','Letter'],word?'From document':'A4')+'</label>'}<p class="meta">${desc}</p>`:''}
 ${source?`<label>File name<input id="convertedName" maxlength="160" value="${esc(name)}"></label><p class="fieldError" role="status" id="rangeIssue"></p>${btn('doConvert','ArrowRightLeft',tables?'Review table':'Convert to PDF','primary full')}`:
 !toPDF?`<div class="fromLibrary">${docs.length?'<h3>My documents</h3>':''}${docs.map((d,i)=>btn('useSource'+i,'','<img alt="" src="'+d.pages[0].thumb+'"><span class="grow ellipsis">'+esc(d.title)+'</span><span class="meta">'+pages(d.pages.length)+'</span>','pickDoc')).join('')}</div>${btn('tryConverter','WandSparkles','Try a sample invoice','full')}`:''}
 ${toPDF&&!source?'<p class="acceptLabel">'+input[1].split(',').filter(t=>t.startsWith('.')).join(' · ')+'</p>':''}
 <div class="localConvert">${icon('ShieldCheck',16)}Processed on this device</div></div>`)
 const by=a=>dialog.querySelector('[data-act="'+a+'"]')
 const selectKind=()=>toPDF?kind:$('#targetFormat').value
 const mode=()=>$('#wordMode')?.selectedIndex===1
 const force=()=>$('#forceRecognition')?.checked
 let count=source?.pages?.length
 function update(){
  const target=selectKind(),asImage=imageOutputs.includes(target),docx=target==='docx',table=['xlsx','csv','tsv'].includes(target)
  if(!source?.pages)$('#modalTitle').textContent='PDF to '+(asImage?'images':outputTypes[target][0])
  $('#wordOptions').hidden=!docx
  $('#recognition').hidden=asImage||target==='pptx'||docx&&mode()||!!source?.pages
  $('#formatHint').textContent=asImage?'One image per page. Multiple pages download together in a ZIP file.':target==='pptx'?'One full-page picture per slide. Text and graphics stay together.':docx&&mode()?'Preserve each page as an image in Word. Text will not be editable.':
  (source?.pages||force()?'Folio reads '+ocrLanguage()+' text from the visible pages.':'Uses embedded PDF text when available, including hidden text. Scanned pages use '+ocrLanguage()+' OCR.')+(table?' Review and correct detected rows and columns before downloading.':' Review the text for errors. Pictures and complex layouts are omitted.')
  if(by('doConvert'))by('doConvert').innerHTML=icon(table?'LayoutGrid':'ArrowRightLeft')+(table?'Review table':'Convert to '+outputTypes[target][0])
 }
 if(!toPDF){$('#targetFormat').onchange=$('#wordMode').onchange=$('#forceRecognition').onchange=update;update()}
 if(!source){
  by('pickSource').onclick=()=>pick(async ([file])=>{
   if(toPDF?officeInput(file)!==kind:!await isPdf(file))return toast('Choose a '+(toPDF?input[1].split(',')[0]:'PDF')+' file.')
   if(dialog.open&&$('#convertBody'))convertDialog(selectKind(),file,mode(),force())
  },toPDF?input[1]:'.pdf,application/pdf',false)
  dialog.querySelectorAll('.pickDoc').forEach((b,i)=>b.onclick=()=>convertDialog(selectKind(),docs[i],mode(),true))
  if(!toPDF)by('tryConverter').onclick=async()=>{
   const button=by('tryConverter');button.disabled=true
   await sampleReady
   const p=await makePage(sample(0))
   if(button.isConnected)convertDialog(selectKind(),newDoc('Studio invoice',[p],true),mode(),true)
  }
 }else{
  by('newSource').onclick=()=>convertDialog(selectKind(),null,mode(),force())
  if(['word','text','markdown'].includes(kind)){
   by('doConvert').insertAdjacentHTML('afterend',btn('writingFile','FilePenLine','Edit a text copy','full editCopy'))
   by('writingFile').onclick=()=>{
    const title=$('#convertedName').value||name
    close();task('Opening text',()=>openWritingFile(source,kind,title))
   }
  }
  const range=$('#convertRange'),run=by('doConvert'),issue=$('#rangeIssue')
  if(range&&!toPDF&&!source.pages){
   run.disabled=true
   readPDF(source).then(pdf=>{count=pdf.numPages;range.placeholder='All '+count+' pages';run.disabled=false;return pdf.destroy()}).catch(()=>{issue.textContent='Choose an unlocked, readable PDF.'})
  }
  by('doConvert').onclick=()=>{
   const target=selectKind(),base=fileName($('#convertedName').value||name).replace(/\.(docx|png|jpe?g|txt|zip|webp|pptx|xlsx|csv|tsv|html?|md)$/i,'')||'Document'
   const layout=mode(),read=force(),paper=$('#convertSize')?.value,spec=range?.value||''
   if(count)try{selectedPages(spec,count)}catch(err){issue.textContent=err.message;range?.focus();return}
   close()
   task('Converting file',()=>{
    if(!toPDF)return convertPages(source,target,base,layout,read,spec)
    if(tables)return importTable(source,target,base)
    if(slides)return slidesToPDF(source,base,spec)
    if(['web','markdown'].includes(kind))return webToPDF(source,kind,base,paper)
    return officeToPdf(source,target,base,paper)
   })
  }
 }
}
async function convertPages(source,target,base,layout,force,spec=''){
 let pdf,worker
 const docx=target==='docx',pictures=imageOutputs.includes(target)||target==='pptx'||docx&&layout
 const table=['xlsx','csv','tsv'].includes(target),parts=[]
 try{
  if(!source.pages)pdf=await readPDF(source)
  const ids=selectedPages(spec,pdf?pdf.numPages:source.pages.length),count=ids.length
  if(!count)throw Error('This document has no pages.')
  let readCount=0,empty=0
  for(const [k,i] of ids.entries()){
   progress('Converting page '+(k+1)+' of '+count)
   await pause()
   if(!pictures&&pdf&&!force){
    const page=await pdf.getPage(i+1)
    const {items}=await page.getTextContent(),lines=linesFromPDF(items)
    page.cleanup()
    const onlyFooter=lines.length===1&&lines[0].y<40&&/^(?:Page )?\d+(?:\s*(?:of|\/)\s*\d+)?$/i.test(lines[0].text)
    if(lines.length&&!onlyFooter){
     if(table){
      const boxes=items.filter(t=>t.str?.trim()).map(t=>({text:t.str,x:t.transform[4],y:-t.transform[5],h:Math.abs(t.height)||11,w:t.width}))
      parts.push({name:'Page '+(i+1),rows:guessTable(boxes)})
     }else parts.push({lines})
     continue
    }
   }
   const limit=pictures?2600:2100
   let c
   if(pdf)c=(await pdfPage(pdf,i+1,limit)).c
   else{
    const p=source.pages[i],raw=await fromBlob(p.blob,3200)
    c=render(raw,p,limit);raw.width=1
   }
   try{
    if(pictures){
     const mime=target==='png'?'image/png':target==='webp'?'image/webp':'image/jpeg'
     const blob=await new Promise((ok,no)=>c.toBlob(b=>b&&b.type===mime?ok(b):no(Error('This image format is unavailable here. Try JPG or PNG.')),mime,.95))
     parts.push({bytes:new Uint8Array(await blob.arrayBuffer()),mime,w:c.width,h:c.height})
    }else{
     worker??=await recognizer()
     const result=await worker.recognize(c,{},table?{blocks:true,text:true}:{text:true})
     const lines=result.data.text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean).map(text=>({text}))
     if(!lines.length)empty++
     readCount++
     if(table){
      const boxes=smartLines(result.data).flatMap(l=>l.words.map(t=>({text:t.value,x:t.x0,y:t.y1,h:t.y1-t.y0,w:t.x1-t.x0})))
      parts.push({name:'Page '+(i+1),rows:boxes.length?guessTable(boxes):lines.map(l=>[l.text])})
     }else parts.push({lines})
    }
   }finally{c.width=1}
  }
  if(empty===count)throw Error('No text was found. Try the Page images layout in PDF to Word, or a clearer scan.')
  const note=pictures?'':(readCount?ocrLanguage()+' OCR was used on '+pages(readCount)+'. ':'')+(empty?pages(empty)+' had no readable text. ':'')+'Review the text and page breaks before sharing.'
  if(table)return tableEditor(parts,target,base,readCount?ocrLanguage()+' OCR · Check numbers and column placement.':'Check the detected rows and columns.',true)
  if(target==='pptx')return await pagesToSlides(parts,base)
  if(docx)ready(await makeWord(parts,layout),base+'.docx',count,layout?'Pages are embedded as pictures to preserve their appearance.':note)
  else if(['html','md'].includes(target))webExport(parts,target,base,note)
  else if(target==='txt')ready(new Blob([parts.map(p=>p.lines.map(l=>l.text).join('\n')).join('\n\n\f\n\n')],{type:'text/plain;charset=utf-8'}),base+'.txt',count,note)
  else if(count===1)ready(new Blob([parts[0].bytes],{type:parts[0].mime}),base+'.'+target,1)
  else ready(packZip(parts.map((p,i)=>['page-'+String(i+1).padStart(3,'0')+'.'+target,p.bytes])),base+'.zip',count,'One '+target.toUpperCase()+' file per page.')
 }finally{await pdf?.destroy();await worker?.terminate()}
}
function linesFromPDF(items){
 const lines=[]
 let current=null,lastX=0
 for(const item of items){
  if(typeof item.str!=='string')continue
  const [a,b,c,d,x,y]=item.transform,h=Math.max(1,Math.hypot(c,d)||item.height||11)
  if(current&&Math.abs(current.y-y)>h*.4)current=null
  if(!current){current={text:'',y,h};lines.push(current)}
  if(current.text&&x-lastX>h*.16&&!/\s$/.test(current.text))current.text+=' '
  current.text+=item.str;lastX=x+item.width
  if(item.hasEOL)current=null
 }
 const result=lines.filter(l=>l.text.trim())
 const median=result.map(x=>x.h).sort((a,b)=>a-b)[Math.floor(result.length/2)]||11
 for(const l of result){l.text=l.text.trim();l.heading=l.h>median*1.25}
 return result
}
