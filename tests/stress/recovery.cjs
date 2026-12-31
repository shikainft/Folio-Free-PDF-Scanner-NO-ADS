module.exports=async({group})=>{
await group('recovery',async({measure})=>{
 await measure('Camera blocked',async()=>{
  navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('Denied','NotAllowedError')}
  camera();await pause()
  const fallback=!!$('#dialog [data-act=import]')&&!!$('#dialog [data-act=native]')
  close();return {ok:fallback,fallback}
 })
 await measure('Camera closed before late permission',async()=>{
  let stops=0,resolve
  navigator.mediaDevices.getUserMedia=()=>new Promise(r=>resolve=r)
  for(let i=0;i<30;i++){
   camera();close();resolve({getTracks:()=>[{stop:()=>stops++}]});await Promise.resolve()
  }
  return {ok:stops===30,stops}
 })
 await measure('Interrupted photo import',async()=>{
  await loadFiles([canvas(400,500)])
  const id=doc.id
  await loadFiles([canvas(620,520),new File([],'empty.jpg',{type:'image/jpeg'})])
  const alert=dialog.textContent.includes('Unable to finish'),previous=doc.id===id&&doc.pages.length===1
  close();await loadFiles([canvas(440,500)])
  const retry=doc.id===id&&doc.pages.length===2
  return {ok:alert&&previous&&retry,alert,previous,retry}
 })
 await measure('Pending save status',async()=>{
  await persist()
  const original=transaction
  let release
  transaction=(method,arg)=>new Promise(resolve=>release=()=>resolve(original(method,arg)))
  const before=$('#savelabel').textContent
  actions.rotate()
  const during=$('#savelabel').textContent,stored=(await original('getAll'))[0].pages[index].rot,actual=current().rot
  transaction=original;release()
  const final=(await original('getAll'))[0].pages[index].rot
  return {ok:during!=='Saved on this device'&&stored!==actual&&final===actual,before,during,stored,actual,final}
 })
})
await group('roundtrip',async({measure})=>{
 await measure('DOCX to PDF to text',async()=>{
  const texts=Array.from({length:25},(_,i)=>'Folio order '+(1000+i))
  const f=await makeWord(texts.map(text=>({lines:[{text}]})),false)
  await officeToPdf(f,'word','Orders','A4')
  const pdf=await readPDF(output),count=pdf.numPages
  let checked=0
  for(let i=1;i<=count;i++){
   const page=await pdf.getPage(i),{items}=await page.getTextContent()
   if(items.map(t=>t.str).join('').includes(texts[i-1]))checked++
  }
  await pdf.destroy();close()
  return {ok:count===25&&checked===25,count,checked}
 })
 await measure('ZIP of PNG pages',async()=>{
  const lib=await pdfLib(),pdf=await lib.PDFDocument.create()
  for(let i=0;i<5;i++)pdf.addPage().drawText('Page '+i)
  await convertPages(new Blob([await pdf.save()]),'png','pages',false,false)
  await loadScript('fflate.js')
  const files=fflate.unzipSync(new Uint8Array(await output.arrayBuffer()))
  let count=0
  for(let f of Object.values(files)){
   const img=await createImageBitmap(new Blob([f],{type:'image/png'}))
   if(Math.max(img.width,img.height)===2600)count++
   img.close()
  }
  close();return {ok:count===5,count}
 })
})
await group('repeat',async({measure,p,delay,log})=>{
 await p.evaluate(async()=>{
  const lib=await pdfLib(),pdf=await lib.PDFDocument.create()
  for(let i=0;i<6;i++)pdf.addPage().drawText('Folio repeat '+i,{x:40,y:640})
  await loadFiles([new File([await pdf.save()],'Repeat.pdf',{type:'application/pdf'})])
 })
 for(let i=1;i<=10;i++){
  await measure('Export '+i,async()=>{
   await buildPDF({title:'Copy',paper:'A4',quality:'Balanced',ids:[0,1,2,3,4,5]})
   const pdf=await readPDF(output),count=pdf.numPages;await pdf.destroy();close()
   return {ok:count===6,count}
  })
 }
 await delay(3500);await measure('Idle after 3.5 s',async()=>({ok:!busy.open&&!dialog.open}))
})
}
