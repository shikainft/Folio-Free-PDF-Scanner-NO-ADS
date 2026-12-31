module.exports=async({group})=>{
 for(const count of [1,10,30,60]){
 await group('import-'+count,async({p,measure,reset})=>{
 await p.evaluate(async n=>{
   const lib=await pdfLib(),pdf=await lib.PDFDocument.create()
   for(let i=1;i<=n;i++){
    const page=pdf.addPage([612,792])
    page.drawText('STUDIO '+i,{x:40,y:715,size:28})
    for(let j=0;j<20;j++)page.drawText('Table row '+j+'  Folio sample invoice  Item '+i+'  EUR 123.00',{x:40,y:660-j*27,size:14})
   }
   window.reportFile=new File([await pdf.save()],'Studio.pdf',{type:'application/pdf'})
 },count)
 await measure('PDF import',async n=>{
  await loadFiles([window.reportFile])
  return {ok:doc?.pages.length===n&&!!src&&doc.pages.every(p=>p.thumb&&p.blob.size)&&!doc.temporary,count:doc?.pages.length,inputBytes:reportFile.size,storedImageBytes:doc?.pages.reduce((s,p)=>s+p.blob.size,0)}},count)
 await measure('Export and reopen',async n=>{
  await buildPDF({title:'Copy',paper:'A4',quality:'Balanced',ids:doc.pages.map((_,i)=>i),numbered:true,format:'Page 1 of 5',align:'Center'})
  if(!output)return {ok:false,reason:dialog.textContent.slice(0,130)}
  const out=await readPDF(output),check=[]
  for(const i of new Set([1,n])){const page=await out.getPage(i);check.push((await page.getTextContent()).items.some(t=>t.str==='Page '+i+' of '+n))}
  const total=out.numPages,bytes=output.size;await out.destroy();close()
  return {ok:total===n&&check.every(Boolean),count:total,bytes}
 },count)
 await measure('Persisted pages',async n=>{let list=await transaction('getAll');return {ok:list.length===1&&list[0].pages.length===n,count:list[0]?.pages.length}},count)
 })
 }
 await group('utilities',async({measure,p})=>{
 await p.evaluate(async()=>{
  const lib=await pdfLib()
  window.samples=[]
  for(let k=0;k<8;k++){const pdf=await lib.PDFDocument.create()
   for(let i=1;i<=25;i++)pdf.addPage([595,842]).drawText('Page '+(25*k+i),{x:50,y:730,size:18})
   samples.push(new File([await pdf.save()],'Part '+k+'.pdf',{type:'application/pdf'}))
  }
 })
 await measure('Merge 8 x 25',async()=>{
   toolFiles=samples;tool(0,false);await runTool();window.merged=output;const pdf=await readPDF(output);let checked=0
   for(let i=1;i<=pdf.numPages;i++){const page=await pdf.getPage(i);if((await page.getTextContent()).items[0]?.str==='Page '+i)checked++;page.cleanup()}
   await pdf.destroy();close();return {ok:checked===200,checked}
 })
 await measure('Split 200 to ZIP',async()=>{
   toolFiles=[merged];tool(1,false);$('#separate').checked=true;await runTool()
   await loadScript('fflate.js');const files=fflate.unzipSync(new Uint8Array(await output.arrayBuffer()))
   let checked=0
   for(let [i,f] of Object.values(files).entries()){
    const pdf=await PDFLib.PDFDocument.load(f)
    if(pdf.getPageCount()===1)checked++
   }
   close();return {ok:checked===200,checked}
 })
 await measure('Split selected range',async()=>{
   toolFiles=[merged];tool(1,false);$('#range').value='200, 1, 21-40';await runTool();let pdf=await readPDF(output)
   let labels=[]
   for(let i=1;i<=pdf.numPages;i++)labels.push((await (await pdf.getPage(i)).getTextContent()).items[0]?.str)
   await pdf.destroy();close()
   return {ok:labels.length===22&&labels[0]==='Page 200'&&labels[1]==='Page 1'&&labels.at(-1)==='Page 40',count:labels.length}
 })
 await measure('Compress 25',async()=>{
  toolFiles=[samples[0]];tool(2,false);await runTool()
  const pdf=await readPDF(output),count=pdf.numPages;await pdf.destroy()
  const bytes=output.size;close();return {ok:count===25&&bytes<=samples[0].size,bytes,originalSize:samples[0].size}
 })
 })
}
