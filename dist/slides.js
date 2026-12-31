async function pagesToSlides(parts,title){
 await loadScript('pptxgen.js')
 const deck=new PptxGenJS()
 const first=parts[0],ratio=clamp(first.w/first.h,.22,4),w=ratio>1?12:12*ratio,h=w/ratio
 deck.defineLayout({name:'FOLIO',width:w,height:h});deck.layout='FOLIO'
 deck.author='Folio';deck.title=title
 for(const [i,p] of parts.entries()){
  progress('Building slides',pages(i+1)+' of '+parts.length)
  const data=await new Promise((ok,no)=>{
   const r=new FileReader()
   r.onload=()=>ok(r.result);r.onerror=()=>no(r.error)
   r.readAsDataURL(new Blob([p.bytes],{type:p.mime}))
  })
  const scale=Math.min(w/p.w,h/p.h),pw=p.w*scale,ph=p.h*scale
  deck.addSlide().addImage({data,x:(w-pw)/2,y:(h-ph)/2,w:pw,h:ph,altText:'Page '+(i+1)})
 }
 const bytes=await deck.write({outputType:'arraybuffer'})
 ready(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'}),title+'.pptx',parts.length,'Each slide contains one page image.')
}
// Draw static slide content without executing active content or fetching linked assets.
async function slidesToPDF(file,title,spec){
 if(file.size>64*1024*1024)throw Error('Choose a presentation under 64 MB.')
 await loadScript('fflate.js')
 const lib=await pdfLib(),pdf=await lib.PDFDocument.create()
 pdf.setTitle(title);pdf.setCreator('Folio')
 const files=await readOfficeParts(file,/^ppt\/(?:presentation\.xml|_rels\/presentation\.xml\.rels|(?:slideLayouts|slides|theme)\/(?:_rels\/)?[^/]+\.xml(?:\.rels)?|media\/[^/]+\.(?:png|jpe?g|gif|webp))$/i,36e6,140e6)
 const xml=path=>{
  if(!Object.hasOwn(files,path))return null
  const value=fflate.strFromU8(files[path])
  if(/<!DOCTYPE|<!ENTITY/i.test(value))throw Error('Unsupported slide content.')
  const d=new DOMParser().parseFromString(value,'application/xml')
  if(d.querySelector('parsererror'))throw Error('Could not read the slide XML.')
  return d.documentElement
 }
 const kids=(p,n)=>Array.from(p?.children||[]).filter(c=>!n||c.localName===n)
 const child=(p,n)=>kids(p,n)[0]
 const all=(p,n)=>Array.from(p?.getElementsByTagNameNS('*',n)||[])
 const first=(p,n)=>all(p,n)[0]
 const attr=(p,n,d)=>p?.getAttribute(n)??d
 const rid=(p,n)=>Array.from(p?.attributes||[]).find(a=>a.localName===n&&a.prefix)?.value
 const num=(p,n,d=0)=>Number(attr(p,n,d))||0
 function relationships(path){
  const at=path.lastIndexOf('/')+1,base=path.slice(0,at),r=xml(base+'_rels/'+path.slice(at)+'.rels'),map=new Map()
  for(const entry of kids(r,'Relationship')){
   const raw=attr(entry,'Target','')
   if(attr(entry,'TargetMode')==='External'||raw.includes(':'))continue
   const target=new URL(raw,'https://folio.invalid/'+base).pathname.slice(1)
   if(Object.hasOwn(files,target))map.set(attr(entry,'Id'),target)
  }
  return map
 }
 const pres=xml('ppt/presentation.xml'),refs=relationships('ppt/presentation.xml')
 const paths=kids(child(pres,'sldIdLst'),'sldId').map(e=>refs.get(rid(e,'id')))
 if(!paths.length)throw Error('No readable slides in this presentation.')
 const ids=selectedPages(spec,paths.length)
 const size=child(pres,'sldSz'),width=clamp(num(size,'cx',12192000)/12700,72,4000),height=clamp(num(size,'cy',6858000)/12700,72,4000)
 const theme=first(xml('ppt/theme/theme1.xml'),'clrScheme'),palette={dk1:'#111111',lt1:'#ffffff',dk2:'#22304a',lt2:'#f1f3f5',accent1:'#3664b7'}
 for(const e of kids(theme)){
  const tone=e.firstElementChild,value=attr(tone,'lastClr')||attr(tone,'val')
  if(/^[a-f\d]{6}$/i.test(value))palette[e.localName]='#'+value
 }
 Object.assign(palette,{tx1:palette.dk1,tx2:palette.dk2,bg1:palette.lt1,bg2:palette.lt2})
 function tone(p,fallback){
  const solid=child(p,'solidFill')||p,hex=attr(child(solid,'srgbClr'),'val')
  if(/^[a-f0-9]{6}$/i.test(hex))return '#'+hex
  const key=attr(child(solid,'schemeClr'),'val')
  return Object.hasOwn(palette,key)?palette[key]:fallback
 }
 let missing=0
 for(const [j,i] of ids.entries()){
  progress('Rendering slide '+(j+1)+' of '+ids.length);await pause()
  const path=paths[i],root=xml(path)
  if(!root)throw Error('A slide could not be read.')
  const links=relationships(path),layout=xml([...links.values()].find(x=>x.startsWith('ppt/slideLayouts/')))
  const factor=2200/Math.max(width,height),c=canvas(width*factor,height*factor),g=c.getContext('2d')
  g.scale(factor,factor)
  const bg=first(root,'bg')||first(layout,'bg')
  g.fillStyle=tone(first(bg,'bgPr')||first(bg,'bgRef'),'#ffffff');g.fillRect(0,0,width,height)
  const pts=(node,key,def=0)=>num(node,key,def*12700)/12700
  function drawText(body,x,y,w,h,role=''){
   if(!body||w<=0||h<=0)return
   const b=child(body,'bodyPr'),l=pts(b,'lIns',6),r=pts(b,'rIns',6),top=pts(b,'tIns',3)
   const lines=[],limit=Math.max(2,w-l-r),isTitle=/title/i.test(role)
   for(const p of kids(body,'p')){
    const pp=child(p,'pPr'),paraStyle=child(pp,'defRPr'),align=attr(pp,'algn',role==='ctrTitle'?'ctr':'l')
    let runs=[],used=0,lineHeight=0
    function line(){lines.push({runs,used,h:lineHeight||15,align});runs=[];used=0;lineHeight=0}
    for(const run of kids(p)){
     if(run.localName==='br'){line();continue}
     const text=child(run,'t')?.textContent
     if(!text)continue
     const style=child(run,'rPr'),sz=clamp(num(style,'sz')/100||num(paraStyle,'sz')/100||(isTitle?32:role==='cell'?13:18),4,150)
     const font=(num(style,'i')?'italic ':'')+(num(style,'b')?'bold ':'')+sz+'px Arial, sans-serif'
     const color=tone(style,tone(paraStyle,palette.tx1))
     g.font=font
     for(const token of text.match(/\s+|\S+/gu)||[]){
      const len=g.measureText(token).width
      if(used+len>limit&&runs.length){line();if(!token.trim())continue}
      runs.push({text:token,font,len:Math.min(limit,len),color,sz});used+=Math.min(limit,len);lineHeight=Math.max(lineHeight,sz*1.22)
     }
    }
    line()
   }
   const total=lines.reduce((s,v)=>s+v.h,0),scale=Math.min(1,Math.max(1,h-top-pts(b,'bIns',3))/total)
   const anchor=attr(b,'anchor',isTitle?'ctr':'t')
   let pos=anchor==='ctr'?(h-total*scale)/2:anchor==='b'?h-total*scale-3:top
   g.save();g.beginPath();g.rect(x,y,w,h);g.clip()
   for(const line of lines){
    const len=line.used*scale
    let dx=line.align==='ctr'?(w-len)/2:line.align==='r'?w-r-len:l
    g.save();g.translate(x+dx,y+pos);g.scale(scale,scale)
    for(const run of line.runs){
     g.font=run.font;g.fillStyle=run.color;g.fillText(run.text,0,line.h*.8,run.len);g.translate(run.len,0)
    }
    g.restore();pos+=line.h*scale
   }
   g.restore()
  }
  async function drawTree(tree){
   for(const shape of kids(tree)){
    const kind=shape.localName
    if(!['pic','sp','cxnSp','graphicFrame','grpSp'].includes(kind))continue
    const ph=first(shape,'ph'),role=attr(ph,'type',''),index=attr(ph,'idx','0')
    const ref=ph&&all(layout,'sp').find(v=>first(v,'ph')&&attr(first(v,'ph'),'idx','0')===index)
    const xf=first(shape,'xfrm')||first(ref,'xfrm'),off=child(xf,'off'),ext=child(xf,'ext')
    let x=pts(off,'x',30),y=pts(off,'y',/title/i.test(role)?24:115),w=pts(ext,'cx',width-60),h=pts(ext,'cy',/title/i.test(role)?75:height-145)
    g.save()
    if(num(xf,'rot')){g.translate(x+w/2,y+h/2);g.rotate(num(xf,'rot')/60000*Math.PI/180);g.translate(-x-w/2,-y-h/2)}
    if(kind==='grpSp'){
     const origin=child(xf,'chOff'),dim=child(xf,'chExt')
     g.translate(x,y);g.scale(w/(pts(dim,'cx')||w||1),h/(pts(dim,'cy')||h||1));g.translate(-pts(origin,'x'),-pts(origin,'y'))
     await drawTree(shape)
    }else if(kind==='pic'){
     const img=files[links.get(rid(first(shape,'blip'),'embed'))]
     if(img)try{
      const data=await fromBlob(new Blob([img]),2600),crop=first(shape,'srcRect')
      const a=num(crop,'l')/1e5,b=num(crop,'t')/1e5
      g.drawImage(data,a*data.width,b*data.height,(1-a-num(crop,'r')/1e5)*data.width,(1-b-num(crop,'b')/1e5)*data.height,x,y,w,h);data.width=1
     }catch{missing++}
     else missing++
    }else if(kind==='graphicFrame'){
     const table=first(shape,'tbl'),rows=kids(table,'tr'),cols=all(table,'gridCol'),tw=cols.reduce((s,col)=>s+num(col,'w'),0),th=rows.reduce((s,row)=>s+num(row,'h'),0)
     if(!table||!tw||!th)missing++
     else for(const row of rows){
      const rh=num(row,'h')*h/th;let dx=x
      for(const [k,cell] of kids(row,'tc').entries()){
       const cw=num(cols[k],'w')*w/tw
       g.fillStyle=tone(child(cell,'tcPr'),'#ffffff');g.fillRect(dx,y,cw,rh)
       g.strokeStyle='#c2cbdb';g.strokeRect(dx,y,cw,rh);drawText(child(cell,'txBody'),dx,y,cw,rh,'cell');dx+=cw
      }
      y+=rh
     }
    }else{
     const props=child(shape,'spPr'),preset=attr(child(props,'prstGeom'),'prst')
     const fill=tone(props,null),stroke=tone(child(props,'ln'),null)
     g.beginPath()
     if(kind==='cxnSp'){g.moveTo(x,y);g.lineTo(x+w,y+h)}
     else if(preset==='ellipse')g.ellipse(x+w/2,y+h/2,Math.abs(w/2),Math.abs(h/2),0,0,Math.PI*2)
     else g.rect(x,y,w,h)
     if(fill){g.fillStyle=fill;g.fill()}
     if(stroke){g.strokeStyle=stroke;g.lineWidth=pts(child(props,'ln'),'w',1);g.stroke()}
     drawText(child(shape,'txBody'),x,y,w,h,role)
    }
    g.restore()
   }
  }
  await drawTree(first(root,'spTree'))
  const image=await pdf.embedJpg(await (await jpeg(c,.95)).arrayBuffer())
  pdf.addPage([width,height]).drawImage(image,{x:0,y:0,width,height});c.width=1
 }
 ready(new Blob([await pdf.save()],{type:'application/pdf'}),title+'.pdf',ids.length,(missing?missing+' unsupported object(s) omitted. ':'')+'Image-based pages. Review layout and graphics before sharing.')
}
