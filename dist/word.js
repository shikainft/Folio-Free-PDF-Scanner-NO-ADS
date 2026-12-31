// Open XML document with either text paragraphs or a page picture per sheet.
async function makeWord(parts,images){
 await loadScript('fflate.js')
 const ns='http://schemas.openxmlformats.org/',rel=ns+'officeDocument/2006/relationships',word=ns+'wordprocessingml/2006/main',drawing=ns+'drawingml/2006/'
 const xml=s=>fflate.strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+s)
 const relations=body=>xml('<Relationships xmlns="'+ns+'package/2006/relationships">'+body+'</Relationships>')
 const files={
  '[Content_Types].xml':xml(`<Types xmlns="${ns}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`),
  '_rels/.rels':relations(`<Relationship Id="rId1" Type="${rel}/officeDocument" Target="word/document.xml"/>`)
 }
 let body='',links=''
 for(const [i,p] of parts.entries()){
  const pageBreak=i?'<w:pageBreakBefore/>':''
  if(!images){
   const lines=p.lines.length?p.lines:[{text:''}]
   for(const [k,l] of lines.entries()){
    const text=esc(l.text.replace(/[\u0000-\u0008\u000b-\u001f\ufffe\uffff]/g,''))
    body+=`<w:p><w:pPr>${k?'':pageBreak}<w:spacing w:after="20" w:line="240" w:lineRule="auto"/></w:pPr><w:r><w:rPr>${l.heading?'<w:b/><w:sz w:val="28"/>':'<w:sz w:val="21"/>'}</w:rPr><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`
   }
  }else{
   const id=i+1,name='page'+id+'.jpg',s=Math.min(552/p.w,790/p.h)
   const ext='cx="'+Math.round(p.w*s*12700)+'" cy="'+Math.round(p.h*s*12700)+'"'
   files['word/media/'+name]=[p.bytes,{level:0}]
   links+=`<Relationship Id="pic${id}" Type="${rel}/image" Target="media/${name}"/>`
   body+=`<w:p><w:pPr>${pageBreak}<w:spacing w:before="0" w:after="0"/><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:sz w:val="4"/></w:rPr><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent ${ext}/><wp:docPr id="${id}" name="Page ${id}"/><a:graphic><a:graphicData uri="${drawing}picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${id}" name="${name}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="pic${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${ext}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`
  }
 }
 if(links)files['word/_rels/document.xml.rels']=relations(links)
 const m=images?360:900
 files['word/document.xml']=xml(`<w:document xmlns:w="${word}" xmlns:r="${rel}" xmlns:a="${drawing}main" xmlns:wp="${drawing}wordprocessingDrawing" xmlns:pic="${drawing}picture"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="${m}" w:right="${m}" w:bottom="${m}" w:left="${m}" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr></w:body></w:document>`)
 return new Blob([fflate.zipSync(files,{level:5})],{type:wordType})
}

// Parse only document content, styles and embedded pictures. Never fetch linked resources.
async function readWord(file){
 await loadScript('fflate.js')
 const unit=1024*1024
 if(file.size>64*unit)throw Error('Choose a Word file under 64 MB.')
 const files=await readOfficeParts(file,/^word\/(document\.xml|styles\.xml|numbering\.xml|_rels\/document\.xml\.rels|media\/[^/]+\.(?:png|jpe?g|gif|webp))$/i,32*unit,90*unit)
 function xml(name){
  if(!files[name])return null
  const data=fflate.strFromU8(files[name])
  if(/<!DOCTYPE|<!ENTITY/i.test(data))throw Error('Unsupported Word XML.')
  const dom=new DOMParser().parseFromString(data,'application/xml')
  if(dom.querySelector('parsererror'))throw Error('Could not read the Word document.')
  return dom.documentElement
 }
 const kids=(p,n)=>Array.from(p?.children||[]).filter(el=>el.localName===n)
 const child=(p,n)=>kids(p,n)[0]
 const all=(p,n)=>Array.from(p?.getElementsByTagNameNS('*',n)||[])
 const attr=(p,n='val')=>Array.from(p?.attributes||[]).find(a=>a.localName===n)?.value
 const val=(p,n)=>attr(child(p,n))
 const num=(v,d=0)=>v!=null&&isFinite(+v)?+v:d
 const flag=p=>!!p&&!['false','0','off'].includes(attr(p))
 const body=child(xml('word/document.xml'),'body')
 if(!body)throw Error('This file has no readable Word document. Choose a .docx file.')
 const section=child(body,'sectPr'),paper=child(section,'pgSz'),m=child(section,'pgMar')
 const size=[num(attr(paper,'w'),11906)/20,num(attr(paper,'h'),16838)/20]
 const margins=['left','top','right','bottom'].map(key=>clamp(num(attr(m,key),1200)/20,0,180))
 const rels=new Map()
 for(const r of kids(xml('word/_rels/document.xml.rels'),'Relationship')){
  if(attr(r,'TargetMode')==='External')continue
  const file=attr(r,'Target')||''
  const path=file.startsWith('/')?file.slice(1):'word/'+file
  if(path.startsWith('word/media/')&&Object.hasOwn(files,path))rels.set(attr(r,'Id'),files[path])
 }
 const styles=xml('word/styles.xml')
 const byStyle=new Map(kids(styles,'style').map(s=>[attr(s,'styleId'),s]))
 const defaultRun=all(child(styles,'docDefaults'),'rPr')[0]
 const nums=xml('word/numbering.xml'),counters=new Map()
 function listPrefix(node){
  const id=val(node,'numId'),level=val(node,'ilvl')||'0'
  if(!id||id==='0')return ''
  const abs=val(kids(nums,'num').find(n=>attr(n,'numId')===id),'abstractNumId')
  const lvl=kids(kids(nums,'abstractNum').find(n=>attr(n,'abstractNumId')===abs),'lvl').find(n=>attr(n,'ilvl')===level)
  if(val(lvl,'numFmt')==='bullet'||!lvl)return '• '
  const key=id+':'+level,next=(counters.get(key)??(num(val(lvl,'start'),1)-1))+1
  counters.set(key,next);return next+'. '
 }
 function style(old,r){
  const out={...old}
  if(!r)return out
  for(const [name,key] of [['b','bold'],['i','italic'],['u','underline']]){
   const tag=child(r,name)
   if(tag)out[key]=flag(tag)&&attr(tag)!=='none'
  }
  if(val(r,'sz'))out.size=clamp(num(val(r,'sz'),22)/2,4,110)
  const hex=val(r,'color')
  if(/^[a-f0-9]{6}$/i.test(hex))out.color=hex
  const face=attr(child(r,'rFonts'),'ascii')
  if(face)out.family=/consolas|courier|mono/i.test(face)?'mono':/times|georgia|cambria|garamond|serif/i.test(face)?'serif':'sans'
  return out
 }
 let skipped=0
 function paragraph(p){
  const prop=child(p,'pPr'),key=val(prop,'pStyle')||'Normal'
  const chain=[]
  let st=byStyle.get(key)
  while(st&&!chain.includes(st)){chain.unshift(st);st=byStyle.get(val(st,'basedOn'))}
  const defaultProp=(n)=>child(prop,n)||chain.map(s=>child(child(s,'pPr'),n)).filter(Boolean).pop()
  let fmt=style({size:11},defaultRun)
  if(/heading|title/i.test(key))fmt={...fmt,bold:true,size:/2|3/.test(key)?15:20}
  for(const s of chain)fmt=style(fmt,child(s,'rPr'))
  const spacing=defaultProp('spacing'),runs=[],prefix=listPrefix(defaultProp('numPr'))
  if(prefix)runs.push({...fmt,text:prefix})
  for(const r of all(p,'r')){
   if(r.closest('del')||all(r,'t').some(el=>el.parentElement!==r))continue
   const rp=child(r,'rPr')
   if(flag(child(rp,'vanish')))continue
   const font=style(fmt,rp)
   for(const node of r.children){
    const type=node.localName
    if(type==='t')runs.push({...font,text:node.textContent})
    if(type==='tab')runs.push({...font,text:'    '})
    if(type==='br'||type==='cr')runs.push({break:attr(node,'type')==='page'?'page':'line'})
    if(type==='drawing'||type==='pict'){
     const img=all(node,'blip')[0]||all(node,'imagedata')[0],extent=all(node,'extent')[0]
     const bytes=rels.get(attr(img,'embed')||attr(img,'id'))
     if(bytes)runs.push({bytes,w:num(attr(extent,'cx'))/12700,h:num(attr(extent,'cy'))/12700})
     else skipped++
    }
   }
  }
  return {runs,size:fmt.size,align:attr(defaultProp('jc')),page:flag(defaultProp('pageBreakBefore')),
   left:clamp(num(attr(defaultProp('ind'),'left'))/20,0,180),before:clamp(num(attr(spacing,'before'))/20,0,120),after:clamp(num(attr(spacing,'after'),80)/20,0,120)}
 }
 const blocks=[]
 for(const node of body.children){
  if(node.localName==='p')blocks.push(paragraph(node))
  else if(node.localName==='tbl'){
   const grid=kids(child(node,'tblGrid'),'gridCol').map(n=>num(attr(n,'w'),1))
   for(const row of kids(node,'tr')){
    let column=0
    const cells=kids(row,'tc').map(tc=>{
     const span=clamp(num(val(child(tc,'tcPr'),'gridSpan'),1),1,100),w=grid.slice(column,column+span).reduce((a,b)=>a+b,0)||span
     column+=span
     return {w,paras:kids(tc,'p').map(paragraph)}
    })
    if(cells.length)blocks.push({cells})
   }
  }else if(node.localName==='sdt')for(const p of all(node,'p'))blocks.push(paragraph(p))
 }
 return {blocks,size,margins,skipped}
}

// Flow paragraphs and table rows into PDF pages. Use selectable text for standard
// Latin glyphs and draw other scripts with the browser's own font fallback.
async function officeToPdf(file,kind,title,paper,prepared=null){
 const lib=await pdfLib(),pdf=await lib.PDFDocument.create()
 pdf.setTitle(title);pdf.setCreator('Folio')
 let data
 if(prepared)data=prepared
 else if(kind==='word')data=await readWord(file)
 else{
  if(file.size>5*1024*1024)throw Error('Choose a smaller text file (up to 5 MB).')
  const text=await file.text()
  if(text.includes('\0'))throw Error('Save the text as UTF-8 before converting.')
  data={blocks:text.replace(/\r\n?/g,'\n').split('\f').flatMap((chunk,k)=>chunk.split('\n').map((line,i)=>({runs:[{text:line.replace(/\t/g,'    '),size:11}],page:k>0&&i===0,after:1}))),margins:[48,48,48,48],skipped:0}
 }
 if(!data.blocks.length)throw Error('No supported text or images were found.')
 const [width,height]=(paper==='From document'?data.size:paper==='Letter'?[612,792]:[595.28,841.89]).map(x=>clamp(x,120,4000))
 const [left,top,right,bottom]=data.margins.map((x,i)=>Math.min(x,(i%2?height:width)*.3))
 const lineWidth=width-left-right,space=height-top-bottom
 const fonts=new Map(),measure=canvas(1,1).getContext('2d')
 const advance=()=>{page=pdf.addPage([width,height]);y=top}
 let y,page,drawn=false
 advance()
 const rgb=hex=>lib.rgb(...[0,2,4].map(i=>parseInt((hex||'16181c').slice(i,i+2),16)/255))
 async function face(run){
  const serif=run.family==='serif'
  const family=serif?'TimesRoman':run.family==='mono'?'Courier':'Helvetica'
  const key=family+(run.bold?'Bold':'')+(run.italic?(serif?'Italic':'Oblique'):'')
  if(!fonts.has(key)){
   const font=await pdf.embedFont(lib.StandardFonts[key])
   fonts.set(key,{font,chars:new Set(font.getCharacterSet())})
  }
  return fonts.get(key)
 }
 async function wrap(block,avail){
  const lines=[]
  let tokens=[],used=0,lineHeight=0
  function flush(blank=false){
   if(tokens.length||blank){
    lines.push({tokens,used,h:lineHeight||Math.min(space-10,(block.size||11)*1.22),align:block.align})
    tokens=[];used=0;lineHeight=0
   }
  }
  for(const run of block.runs){
   if(run.break){flush(run.break==='line');if(run.break==='page')lines.push({newPage:true});continue}
   if(run.bytes){
    flush()
    let img
    try{
     if(run.bytes[0]===255&&run.bytes[1]===216)img=await pdf.embedJpg(run.bytes.slice())
     else if(run.bytes[0]===137)img=await pdf.embedPng(run.bytes.slice())
     else{
      const c=await fromBlob(new Blob([run.bytes]),2400)
      img=await pdf.embedJpg(await (await jpeg(c)).arrayBuffer());c.width=1
     }
    }catch{data.skipped++;continue}
    const w=run.w>0?run.w:img.width*.75,h=run.h>0?run.h:img.height*.75,scale=Math.min(1,avail/w,(space-12)/h)
    lines.push({image:img,used:w*scale,h:h*scale,align:block.align})
    continue
   }
   const {font,chars}=await face(run)
   const size=Math.min(run.size||11,avail*.8,space*.6)
   const family=(run.italic?'italic ':'')+(run.bold?'bold ':'')+(size*3)+'px sans-serif'
   const value=run.text.replace(/[\x00-\x1f]/g,' ')
   function push(text){
    if(!text)return
    const raster=Array.from(text).some(ch=>!chars.has(ch.codePointAt(0)))
    if(raster)measure.font=family
    const w=raster?measure.measureText(text).width/3:font.widthOfTextAtSize(text,size)
    if(w>avail&&Array.from(text).length>1){
     let chunk='',width=0
     for(const ch of text){
      const cw=raster?measure.measureText(ch).width/3:font.widthOfTextAtSize(ch,size)
      if(chunk&&width+cw>avail*.97){push(chunk);flush();chunk='';width=0}
      chunk+=ch;width+=cw
     }
     if(chunk===text){const seq=Array.from(text),cut=Math.floor(seq.length/2);push(seq.slice(0,cut).join(''));flush();push(seq.slice(cut).join(''))}
     else push(chunk)
     return
    }
    if(used+w>avail&&tokens.length){flush();if(!text.trim())return}
    const last=tokens.at(-1)
    if(last&&last.run===run&&last.raster===raster&&!raster){last.text+=text;last.w+=w}
    else tokens.push({text,run,font,w,size,raster,family})
    used+=w;lineHeight=Math.max(lineHeight,size*1.22)
   }
   for(const token of value.match(/\s+|\S+/gu)||[])push(token)
  }
  flush(!lines.length)
  return lines
 }
 async function draw(line,x,start,avail){
  let dx=x+(line.align==='center'?(avail-line.used)/2:['right','end'].includes(line.align)?avail-line.used:0)
  const base=height-start-line.h*.79
  if(line.image){
   page.drawImage(line.image,{x:dx,y:height-start-line.h,width:line.used,height:line.h})
   drawn=true;return
  }
  for(const t of line.tokens){
   const {text,run,font,w,size,raster,family}=t,color=rgb(run.color)
   if(text.trim()){
    if(raster){
     const c=canvas(Math.ceil(w*3)+8,Math.ceil(size*4.5)),g=c.getContext('2d')
     g.font=family;g.fillStyle='#'+(run.color||'16181c');g.fillText(text,3,size*3.25)
     const png=await pdf.embedPng(await (await new Promise(ok=>c.toBlob(ok))).arrayBuffer())
     page.drawImage(png,{x:dx-1,y:base-size*.42,width:c.width/3,height:c.height/3})
     c.width=1
    }else page.drawText(text,{x:dx,y:base,font,size,color})
    if(run.underline)page.drawLine({start:{x:dx,y:base-1.6},end:{x:dx+w,y:base-1.6},thickness:.6,color})
    drawn=true
   }
   dx+=w
  }
 }
 for(const [i,block] of data.blocks.entries()){
  if(i%30===0){progress('Creating PDF','Formatting document · '+Math.round(100*i/data.blocks.length)+'%');await pause()}
  if(block.page&&y>top)advance()
  if(!block.cells){
   const indent=Math.min(block.left||0,lineWidth*.5),avail=lineWidth-indent
   const lines=await wrap(block,avail)
   if(y>top)y+=block.before||0
   for(const line of lines){
    if(line.newPage){advance();continue}
    if(y+line.h>height-bottom&&y>top)advance()
    await draw(line,left+indent,y,avail)
    y+=line.h
   }
   y+=block.after||0
  }else{
   const total=block.cells.reduce((s,c)=>s+Math.max(1,c.w),0)
   for(const cell of block.cells){
    cell.width=lineWidth*Math.max(1,cell.w)/total
    cell.pad=Math.min(4,cell.width*.1)
    cell.lines=[]
    for(const p of cell.paras)cell.lines.push(...(await wrap(p,cell.width-2*cell.pad)).filter(l=>!l.newPage))
   }
   const cells=block.cells
   const fullHeight=Math.max(...cells.map(c=>c.lines.reduce((h,l)=>h+l.h,8)))
   if(y>top&&y+Math.min(space,fullHeight)>height-bottom)advance()
   do{
    let x=left,rowHeight=8
    for(const cell of cells){
     cell.batch=[];let h=8
     while(cell.lines.length&&y+h+cell.lines[0].h<=height-bottom+.01){
      const next=cell.lines.shift();cell.batch.push(next);h+=next.h
     }
     rowHeight=Math.max(rowHeight,h)
    }
    if(rowHeight===8&&cells.some(c=>c.lines.length))throw Error('A table row is too large for this page.')
    for(const cell of cells){
     page.drawRectangle({x,y:height-y-rowHeight,width:cell.width,height:rowHeight,...(block.header?{color:rgb('e8eefc')}:{}),borderWidth:.55,borderColor:rgb('b5bbc9')})
     let cursor=y+4
     for(const line of cell.batch){await draw(line,x+cell.pad,cursor,cell.width-2*cell.pad);cursor+=line.h}
     x+=cell.width
    }
    y+=rowHeight
    if(cells.some(c=>c.lines.length))advance()
   }while(cells.some(c=>c.lines.length))
  }
 }
 if(!drawn)throw Error('No supported text or images were found in this file.')
 const result=new Blob([await pdf.save()],{type:'application/pdf'})
 ready(result,title+'.pdf',pdf.getPageCount(),prepared?data.note||'':kind==='word'?(data.skipped?data.skipped+' unsupported image(s) were omitted. ':'')+'Check formatting and page breaks before sharing.':'')
}
