// Recognition always uses a rendering of the current page, including any covers.
function smartSample(){
 const c=practiceForm(),g=c.getContext('2d')
 g.fillStyle='#eff4ff';g.fillRect(100,1630,1200,137)
 g.fillStyle='#203968';g.font='600 35px Inter';g.fillText('Workshop contact',135,1685)
 g.font='400 35px Inter';g.fillText('hello@example.com',135,1740);g.fillText('+1 202 555 0146',775,1740)
 return c
}
function smartLines(result){
 const lines=[]
 for(const block of result.blocks||[])for(const para of block.paragraphs||[])for(const line of para.lines||[]){
  let text='',words=[]
  for(const word of line.words||[]){
   const value=word.text.trim()
   if(!value)continue
   if(text)text+=' '
   words.push({...word.bbox,value,start:text.length,end:text.length+value.length})
   text+=value
  }
  if(words.length)lines.push({text,words,...line.bbox})
 }
 return lines.sort((a,b)=>a.y0-b.y0||a.x0-b.x0)
}
const smartPatterns=[
 ['Email',/[\w.%+\-]+\s*@\s*[\w.\-]+\s*\.\s*[a-z]{2,20}\b/gi],
 // OCR sometimes reads an at-sign as Q or a copyright symbol.
 ['Possible email',/\b[\w.%+\-]+(?:Q|©)[\w.\-]+\.[a-zA-Z]{2,20}\b/g],
 ['IBAN',/\b[A-Z]{2}\s?\d{2}(?:\s?[A-Z0-9]){11,30}\b/gi],
 ['Possible card number',/\b(?:\d[ -]?){12,18}\d\b/g],
 ['Tax ID',/\b(?:NIF|NIPC|contribuinte|tax id|VAT)\s*[:.#-]?\s*(?:PT\s*)?((?:\d[ .-]?){8}\d)\b/gi],
 ['ID number',/\b\d{3}-\d{2}-\d{4}\b/g],
 ['Phone',/(?:\+\d{1,3}[ .-]?)?(?:\(\d{2,4}\)|\b\d{2,4})[ .-]?\d{3}[ .-]?\d{3,4}\b/g],
 ['Postal code',/\b\d{4}-\d{3}\b/g]
]
function privateSpots(lines,width,height){
 const items=[]
 for(const line of lines){
  for(const [label,re] of smartPatterns)for(const m of line.text.matchAll(re)){
   const value=m[1]||m[0],digits=value.replace(/\D/g,'')
   if(label==='Phone'&&(digits.length<9||digits.length>15))continue
   if(label==='Possible card number'&&value.includes(' ')&&/^\d{1,3} /.test(value))continue
   if(label==='IBAN'&&digits.length<8)continue
   const start=m.index+m[0].length-value.length
   const words=line.words.filter(w=>w.start<start+value.length&&w.end>start)
   if(!words.length)continue
   const left=Math.min(...words.map(w=>w.x0)),right=Math.max(...words.map(w=>w.x1))
   const top=Math.min(...words.map(w=>w.y0)),bottom=Math.max(...words.map(w=>w.y1))
   const pad=Math.max(4,(bottom-top)*.27)
   const x=Math.max(0,left-pad),y=Math.max(0,top-pad)
   const box={kind:'cover',x,y,w:Math.min(width,right+pad)-x,h:Math.min(height,bottom+pad)-y}
   if(items.some(({box:b})=>b.x<=left&&b.x+b.w>=right&&b.y<=top&&b.y+b.h>=bottom))continue
   items.push({label,value,box})
  }
 }
 return items
}
const smartAliases=[
 ['Full name',/^(full name|name|your name|nome completo|nome|nome do titular)$/],
 ['First name',/^(first name|given name|primeiro nome)$/],
 ['Last name',/^(surname|last name|family name|apelido|sobrenome)$/],
 ['Email',/^(e ?mail( address)?|work email|correio eletronico|endereco de email)$/],
 ['Phone',/^(phone( number)?|mobile( number)?|tel|telephone|contact number|telemovel|telefone|contacto)$/],
 ['Address',/^(street address|mailing address|address|morada|endereco)$/],
 ['City',/^(town|city|cidade|localidade)$/],
 ['Postal code',/^(zip( code)?|postal code|codigo postal)$/],
 ['Company',/^(company( name)?|business name|organization|empresa|organizacao)$/],
 ['Tax ID',/^(nif|tax id|contribuinte|vat number|nipc)$/],
 ['Date',/^(date|data|today)$/]
]
const fieldType=text=>smartAliases.find(([,re])=>re.test(norm(text).replace(/[^a-z ]/g,'').trim()))?.[0]
// Find a blank horizontal rule near a label. Reject occupied lines and filled boxes.
function smartFields(lines,c){
 const w=c.width,h=c.height,items=[]
 const data=c.getContext('2d').getImageData(0,0,w,h).data
 const gray=(x,y)=>{const i=(y*w+x)*4;return (data[i]+2*data[i+1]+data[i+2])/4}
 function rule(ax,ay,bx,by){
  for(let y=Math.max(4,Math.round(ay));y<Math.min(h-4,by);y++){
   let start=-1,gap=0
   for(let x=Math.max(0,Math.round(ax));x<Math.min(w,bx);x+=2){
    const dark=gray(x,y)+20<Math.max(gray(x,y-4),gray(x,y+4))
    if(dark){if(start<0)start=x;gap=0}
    else if(++gap>2){
     if(start>=0&&x-start>w*.105)return {x:start,y,right:x-5}
     start=-1
    }
   }
   if(start>=0&&bx-start>w*.105)return {x:start,y,right:Math.min(bx,w-1)}
  }
 }
 const details=entries()
 for(const line of lines){
  const words=line.words
  for(let i=0;i<words.length;i++){
   let end=i,label
   for(let k=Math.min(words.length,i+4);k>i;k--){
    const value=words.slice(i,k).map(t=>t.value).join(' ')
    if(/[@\d]/.test(value))continue
    label=fieldType(value)
    if(label){end=k-1;break}
   }
   if(!label)continue
   const a=words[i],b=words[end],lh=Math.max(12,a.y1-a.y0)
   if(i&&words[i-1].x1>a.x0-lh*2&&!/^[|*]+$/.test(words[i-1].value))continue
   i=end
   const next=words[end+1]
   if(next&&next.x0<b.x1+lh*1.6&&!/^[:*_–—.-]+$/.test(next.value))continue
   const maxRight=next&&/\w/.test(next.value)?next.x0-6:w-1
   const below=rule(a.x0-lh*.45,a.y1+lh*1.3,maxRight,a.y1+lh*5.2)
   let found=below&&below.x<a.x0+lh*1.5?below:rule(b.x1+2,a.y1-lh*.2,maxRight,a.y1+lh*.95)
   if(!found||found.x>b.x1+lh*3||found.right-found.x<20)continue
   const height=Math.min(lh*1.52,w*.04),y=found.y-height*1.08,x=found.x+4
   if(y<0||items.some(m=>Math.abs(m.y-y)<height&&Math.abs(m.x-x)<w*.1))continue
   if(lines.some(l=>l.words.some(t=>t.x0<found.right&&t.x1>x+3&&t.y1>y+3&&t.y0<found.y-4&&/[\p{L}\p{N}]/u.test(t.value))))continue
   const saved=details.find(d=>fieldType(d.name)===label)
   const day=new Date()
   const value=saved?.value||(label==='Date'?[day.getDate(),day.getMonth()+1,day.getFullYear()].map(v=>String(v).padStart(2,'0')).join('/'):'')
   items.push({label,x,y,h:height,maxW:found.right-x-4,value})
  }
 }
 return items
}
function smartSummary(lines){
 const text=lines.map(l=>l.text).join('\n')
 const clean=norm(text)
 const types=[['Invoice',/\b(invoice|fatura|factura)\b/],['Receipt',/\b(receipt|recibo|tal[aã]o)\b/],['Registration',/\b(registration|inscricao)\b/],['Agreement',/\b(contract|agreement|contrato)\b/],['Statement',/\b(statement|extrato)\b/],['Form',/\b(form|formulario)\b/]]
 const type=types.find(([,regex])=>regex.test(clean))?.[0]
 const date=text.match(/\b(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}|\d{1,2}\s+(?:de\s+)?(?:jan|feb|fev|mar|apr|abr|may|mai|jun|jul|aug|ago|sep|set|oct|out|nov|dec|dez)[a-zç]*\s+(?:de\s+)?\d{4})\b/i)?.[0]
 const ref=text.match(/(?:\b(?:no\.|number|ref\.?|n[º°])\s*[:#]?|#)[ \t]*([a-z0-9-]*\d[a-z0-9-]*)\b/i)?.[1]
 let amount
 for(const l of [...lines].reverse()){
  if(!/\b(total|amount due|balance due|a pagar)\b/i.test(l.text))continue
  const hits=[...l.text.matchAll(/(?:(?:EUR|USD|GBP|[€$£])\s*)?\d[\d.,]*(?:\s?(?:EUR|USD|GBP|[€$£]))?/gi)]
  if(hits.length){amount=hits.at(-1)[0].trim();break}
 }
 const first=lines.slice(0,4).find(l=>/^[\p{L}][\p{L} &-]{4,48}$/u.test(l.text))?.text
 const name=[type||first,ref,date].filter(Boolean).join(' – ').replace(/[\/]/g,'-')
 return {name,facts:[['Document',type],['Reference',ref],['Date',date],['Total',amount]].filter(([,v])=>v),text}
}
async function smartReview(source,page,onApply){
 const sheet=document.createElement('dialog')
 sheet.className='reviewSheet';sheet.setAttribute('aria-label','Smart review')
 document.body.append(sheet)
 const el=q=>sheet.querySelector(q)
 let working=false,worker,small,language=ocrLanguage(),cancelled=false
 function closeSheet(){
  cancelled=true;sheet.close();sheet.remove()
  if(small)small.width=1
 }
 sheet.oncancel=e=>{e.preventDefault();closeSheet()}
 sheet.showModal()
 async function run(){
  if(working)return
  working=true
  sheet.innerHTML=`<div class="reviewBusy"><div class="spinner"></div><h2>Reading page ${page+1}</h2><p>${language} · On this device</p><button>Cancel</button></div>`
  el('button').onclick=closeSheet
  try{
   const factor=Math.min(1.8,2100/Math.max(source.width,source.height))
   small=canvas(source.width*factor,source.height*factor)
   small.getContext('2d',{willReadFrequently:true}).drawImage(source,0,0,small.width,small.height)
   worker=await recognizer(language)
   if(cancelled)return
   const result=await worker.recognize(small,{},{blocks:true,text:true})
   if(cancelled)return
   const lines=smartLines(result.data),spots=privateSpots(lines,small.width,small.height)
   const fields=smartFields(lines,small)
   display(lines,spots,fields,smartSummary(lines))
  }catch(e){
   if(cancelled)return
   sheet.innerHTML='<div class="reviewBusy"><h2>Could not read this page</h2><p>Try a clearer scan or add marks manually.</p><button>Back to editor</button></div>'
   el('button').onclick=closeSheet
  }finally{const finished=worker;worker=null;working=false;await finished?.terminate()}
 }
 function display(lines,spots,fields,summary){
  const saved=entries(),n=page+1
  const sourceNotice=doc.temporary||doc.sample?'Renames this open document only.':'Renames the current saved document.'
  sheet.innerHTML=`<div class="between reviewHeading"><h2>${icon('Sparkles')} Smart review</h2>${ib('endReview','X','Close review')}</div>
  <div class="reviewGrid">
   <div class="reviewProof"><canvas aria-label="Review page preview"></canvas><button id="reviewZoom" aria-label="Enlarge preview">${icon('ZoomIn')}</button><div class="proofCaption">Page ${n} of ${doc.pages.length}</div></div>
   <div class="reviewList">
    <div class="between reviewLang"><label for="reviewLang">Text recognition</label>${select('reviewLang',['English','Portuguese'],language)}</div>
    ${!lines.length?'<p class="reviewWarn">No text detected. Try rotating the page, improving contrast or changing the language.</p>':''}
    ${summary.name?`<div class="reviewName"><label for="suggestedName">Suggested file name</label><div class="row"><input class="grow" id="suggestedName" maxlength="160" value="${esc(summary.name)}"><button id="reviewRename">Rename</button></div><small id="renameInfo">${sourceNotice}</small></div>`:''}
    ${summary.facts.length?`<div class="facts">${summary.facts.map(([k,v])=>`<div><small>${k}</small><strong>${esc(v)}</strong></div>`).join('')}</div>${summary.facts.length>1?'<button id="copyFacts" class="plain link">'+icon('Copy')+'Copy details</button>':''}`:''}
    <div class="reviewGroup">
     <div class="between"><h3>Private details <span>${spots.length}</span></h3>${spots.length?'<button class="plain link" id="allCovers">Select all</button>':''}</div>
     <p>${spots.length?'Choose what to black out. Check all edges before saving.':'No likely matches. Check the page manually.'} Detection can miss private information.</p>
     ${spots.map((s,i)=>`<label class="spot"><input type="checkbox" data-spot="${i}"><span class="grow"><strong>${s.label}</strong><small>${esc(s.value)}</small></span>${icon('EyeOff')}</label>`).join('')}
    </div>
    <div class="reviewGroup"><h3>Form fields <span>${fields.length}</span></h3>
    <p>${fields.length?'Check each value and select the fields to place.':'No blank lines matched. Use Text in the editor to fill other fields.'}</p>
    ${fields.map((f,i)=>`<div class="reviewField"><label class="check"><input type="checkbox" data-field="${i}">${esc(f.label)}</label>
     <div class="row"><input type="text" class="grow" data-value="${i}" value="${esc(f.value)}" maxlength="160" aria-label="${esc(f.label)} value" placeholder="Enter text" autocomplete="off">
     ${saved.length?`<select aria-label="Saved detail for ${esc(f.label)}" data-saved="${i}"><option value="">Saved</option>${saved.map((d,k)=>`<option value="${k}">${esc(d.name)}</option>`).join('')}</select>`:''}</div></div>`).join('')}
    </div>
    ${summary.text?`<details class="reviewText"><summary>Recognized text</summary><textarea readonly aria-label="Recognized text">${esc(summary.text)}</textarea><button id="copyRead" class="full">Copy text</button></details>`:''}
   </div>
  </div>
  <div class="between reviewBottom"><span role="status" id="selectedCount"></span><button id="reviewApply" class="primary">Add marks</button></div>`
  const proof=el('canvas'),g=proof.getContext('2d'),apply=el('#reviewApply')
  proof.width=small.width;proof.height=small.height
  const by=(a,i)=>el('[data-'+a+'="'+i+'"]')
  const fieldInputs=fields.map((f,i)=>by('value',i))
  let marks=[]
  function refresh(){
   marks=[]
   g.drawImage(small,0,0)
   const width=Math.max(2,proof.width*.0023)
   const guide=(x,y,w,h,color)=>{
    g.strokeStyle=color;g.lineWidth=width;g.strokeRect(x-width,y-width,w+2*width,h+2*width)
    g.fillStyle=color+'16';g.fillRect(x,y,w,h)
   }
   for(const [i,{box}] of spots.entries()){
    if(by('spot',i).checked)marks.push(box)
    else guide(box.x,box.y,box.w,box.h,'#dc435d')
   }
   if(spots.length)el('#allCovers').textContent=marks.length===spots.length?'Clear selection':'Select all'
   for(const [i,f] of fields.entries()){
    const text=fieldInputs[i].value.trim()
    if(!by('field',i).checked||!text){guide(f.x,f.y,f.maxW,f.h,'#245cf3');continue}
    g.font=textFace('Inter',f.h*.8)
    const w=g.measureText(text).width+2,scale=Math.min(1,f.maxW/w)
    marks.push({kind:'text',x:f.x,y:f.y+f.h*(1-scale),h:f.h*scale,w:w*scale,text,color:'#123690',font:'Inter'})
   }
   for(const item of marks)if(item.kind==='text')drawMark(g,item)
   for(const item of marks)if(item.kind==='cover')drawMark(g,item)
   apply.disabled=marks.length===0
   el('#selectedCount').textContent=marks.length?marks.length+' selected · Editable before saving':'Select details to add marks'
  }
  const zoom=el('#reviewZoom')
  function enlarge(){
   const on=el('.reviewGrid').classList.toggle('expanded')
   zoom.innerHTML=icon(on?'ZoomOut':'ZoomIn')
   zoom.setAttribute('aria-label',on?'Show suggestions':'Enlarge preview')
  }
  zoom.onclick=proof.onclick=enlarge
  el('[data-act=endReview]').onclick=closeSheet
  el('#reviewLang').onchange=async e=>{
   if(working)return
   if(marks.length&&!confirm('Changing languages clears the current selection. Read this page again?')){e.target.value=language;return}
   language=e.target.value;small.width=1;await run()
  }
  if(summary.name)el('#reviewRename').onclick=()=>{
   const value=el('#suggestedName').value.trim()
   if(!value)return el('#suggestedName').focus()
   doc.title=fileName(value);$('.title span').textContent=doc.title;if(!doc.sample&&!doc.temporary)changed()
   el('#renameInfo').textContent='Renamed to '+doc.title
  }
  if(el('#copyFacts'))el('#copyFacts').onclick=async()=>{
   const value=summary.facts.map(([key,v])=>key+' — '+v).join('\n')
   const b=el('#copyFacts')
   try{await navigator.clipboard.writeText(value);b.textContent='Copied details'}
   catch{
    const area=document.createElement('textarea')
    area.readOnly=true;area.value=value;b.replaceWith(area);area.select()
   }
  }
  if(summary.text)el('#copyRead').onclick=async e=>{
   const field=el('textarea')
   try{await navigator.clipboard.writeText(field.value);e.target.textContent='Copied'}
   catch{field.select();e.target.textContent=document.execCommand('copy')?'Copied':'Select and copy the text'}
  }
  if(spots.length)el('#allCovers').onclick=()=>{
   const select=spots.some((_,i)=>!by('spot',i).checked)
   spots.forEach((_,i)=>by('spot',i).checked=select);refresh()
  }
  spots.forEach((_,i)=>by('spot',i).onchange=refresh)
  fields.forEach((f,i)=>{
   const check=by('field',i),input=fieldInputs[i]
   check.onchange=()=>{if(check.checked&&!input.value.trim())input.focus();refresh()}
   input.oninput=()=>{check.checked=!!input.value.trim();refresh()}
   const pick=by('saved',i)
   if(pick)pick.onchange=()=>{if(pick.value==='')return;input.value=saved[+pick.value].value;pick.value='';input.oninput()}
  })
  apply.onclick=()=>{
   const sx=source.width/small.width,sy=source.height/small.height
   const items=marks.map(m=>({...m,x:m.x*sx,y:m.y*sy,w:m.w*sx,h:m.h*sy}))
   closeSheet();onApply(items)
  }
  refresh()
 }
 await run()
}
