module.exports=async({group})=>{
await group('scans',async({measure,p})=>{
await p.evaluate(async()=>{
 const c=canvas(4032,3024),g=c.getContext('2d')
 g.fillStyle='#484848';g.fillRect(0,0,4032,3024);g.fillStyle='white';g.fillRect(330,260,3372,2504)
 g.fillStyle='black';g.font='600 74px Inter'
 for(let i=0;i<18;i++)g.fillText('Folio studio    Item '+i+'     EUR 12.35',620,540+112*i)
 window.photo=new File([await jpeg(c,.93)],'Photo.jpg',{type:'image/jpeg'})
})
await measure('6 photos at 4032 x 3024',async()=>{
 await loadFiles(Array(6).fill(photo))
 return {ok:doc.pages.length===6&&!!src,count:doc.pages.length,detected:doc.pages.filter(p=>p.detected).length,width:src.width,height:src.height}
})
await measure('High quality photo PDF',async()=>{
 await buildPDF({title:'Copy',paper:'A4',quality:'High',ids:[0,1,2,3,4,5]})
 const pdf=await readPDF(output),count=pdf.numPages,bytes=output.size;await pdf.destroy();close()
 return {ok:count===6,count,bytes}
})
})
await group('ocr',async({measure})=>{
for(const [lang,line] of [['English','Invoice total number'],['Portuguese','Fatura número total']]){
 await measure(lang+' 10 lines',async([lang,line])=>{
 const w=await recognizer(lang),c=canvas(1050,150),g=c.getContext('2d'),errors=[]
 try{for(let i=0;i<10;i++){
 const str=line+' '+(12340+i)
 g.fillStyle='white';g.fillRect(0,0,1050,150);g.fillStyle='black';g.font='600 54px Inter';g.fillText(str,30,100)
 const actual=(await w.recognize(c)).data.text.trim()
 if(actual!==str)errors.push([str,actual])
 }}finally{await w.terminate()}
 return {ok:!errors.length,correct:10-errors.length,errors}
 },[lang,line])
}
await measure('Searchable redacted PDF',async()=>{
 const c=canvas(900,1000),g=c.getContext('2d')
 g.fillStyle='white';g.fillRect(0,0,900,1000);g.fillStyle='black';g.font='600 60px Inter'
 g.fillText('VISIBLE',60,120);g.fillText('PRIVATE',60,300)
 doc=newDoc('Synthetic',[await makePage(c)]);await persist();await editor()
 const original=doc.id
 await saveMarkedCopy(doc,[[{kind:'cover',x:45,y:220,w:410,h:115}]],0)
 await buildPDF({title:'Copy',paper:'Fit image',quality:'High',ocr:true,ids:[0]})
 const pdf=await readPDF(output),page=await pdf.getPage(1),{items}=await page.getTextContent(),r=await pdfPage(pdf,1,1000)
 const text=items.map(x=>x.str).join(' '),black=r.c.getContext('2d').getImageData(65,235,370,75).data.every((v,i)=>i%4===3||v<=10)
 const originalInStorage=(await transaction('getAll')).some(x=>x.id===original)
 await pdf.destroy();close()
 return {ok:black&&/visible/i.test(text)&&!/private/i.test(text)&&original!==doc.id,text,black,originalInStorage}
})
})
await group('formats',async({measure})=>{
await measure('50 pages to Word and reparse',async()=>{
 const lib=await pdfLib(),pdf=await lib.PDFDocument.create()
 for(let i=0;i<50;i++)pdf.addPage().drawText('Folio record '+(1000+i),{x:60,y:650,size:22})
 await convertPages(new Blob([await pdf.save()]),'docx','test',false,false)
 const d=await readWord(output),text=d.blocks.flatMap(b=>b.runs||[]).map(r=>r.text).join(' ')
 let correct=0;for(let i=0;i<50;i++)if(text.includes('Folio record '+(1000+i)))correct++
 close();return {ok:correct===50,correct}
})
await measure('XLSX 20000 cells',async()=>{
 await loadScript('exceljs.js');await loadScript('fflate.js')
 const b=new ExcelJS.Workbook(),s=b.addWorksheet('Folio')
 for(let i=0;i<2000;i++)s.addRow(Array.from({length:10},(_,j)=>i*10+j))
 const f=new Blob([await b.xlsx.writeBuffer()]),data=await readWorkbookParts(f)
 const out=new ExcelJS.Workbook();await out.xlsx.load(data)
 let correct=0;out.worksheets[0].eachRow((r,i)=>r.eachCell((c,j)=>{if(c.value===(i-1)*10+j-1)correct++}))
 return {ok:correct===20000,correct}
})
await measure('CSV 200000 cells and limit',async()=>{
 const rows=parseDelimited(Array.from({length:20000},(_,i)=>[i,1,2,3,4,5,6,7,8,9].join(',')).join('\n'))
 const width=tableSize(rows)
 let over=false;try{tableSize(rows.concat([rows[0]]))}catch(e){over=e.message.includes('200,000')}
 return {ok:rows.length===20000&&width===10&&over,width,rows:rows.length,over}
})
await measure('10 slides to PDF',async()=>{
 await loadScript('pptxgen.js');const deck=new PptxGenJS()
 for(let i=1;i<=10;i++)deck.addSlide().addText('Folio sample '+i,{x:1,y:1,w:3,h:1})
 const f=new Blob([await deck.write({outputType:'arraybuffer'})]);await slidesToPDF(f,'Test','')
 const pdf=await readPDF(output),count=pdf.numPages;await pdf.destroy();close()
 return {ok:count===10,count}
})
await measure('10000 replacements',async()=>{
 const data=Array.from({length:100},()=>({rows:Array.from({length:100},(_,j)=>[{value:'Folio',x0:10,x1:75,y0:j*20,y1:j*20+15}]),actions:[]}))
 const hits=findMatches(data,'folio',false,true,data.map((_,i)=>i)),edits=findEdits(data,hits,'replace','Studio')
 const correct=Array.from(edits.values()).flatMap(e=>e.after.rows).filter(r=>r[0].value==='Studio').length
 return {ok:correct===10000&&hits.length===10000&&data.every(p=>p.rows.every(r=>r[0].value==='Folio')),correct}
})
})
}
