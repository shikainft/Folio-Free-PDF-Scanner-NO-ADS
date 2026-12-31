// Merge words into cells using baseline proximity and recurring column edges.
function guessTable(boxes){
 const rows=[]
 for(const b of boxes.sort((a,b)=>a.y-b.y)){
  if(!b.text.trim())continue
  let row=rows.at(-1)
  if(!row||Math.abs(row.y-b.y)>.62*Math.max(b.h,row.h)){
   row={y:b.y,h:b.h,words:[]};rows.push(row)
  }
  row.words.push(b)
 }
 const cells=rows.map(row=>{
  const groups=[]
  for(const b of row.words.sort((a,b)=>a.x-b.x)){
   const last=groups.at(-1),gap=b.x-(last?.end||0)
   if(last&&gap<Math.max(3,Math.max(row.h,b.h)*1.02)){
    last.text+=(gap>b.h*.14?' ':'')+b.text.trim()
    last.end=b.x+b.w
   }else groups.push({text:b.text.trim(),x:b.x,end:b.x+b.w})
  }
  return groups
 })
 const ref=cells.filter(r=>r.length>1).sort((a,b)=>b.length-a.length)[0]
 if(!ref)return cells.map(row=>[row[0].text])
 return cells.map(row=>{
  if(row.length===1||row.length===ref.length)return row.map(c=>c.text)
  const out=[]
  for(const [j,c] of row.entries()){
   let best=Infinity,col=out.length
   for(let i=out.length;i<=ref.length-row.length+j;i++){
    const score=Math.min(Math.abs(ref[i].x-c.x),Math.abs(ref[i].end-c.end))
    if(score<best){col=i;best=score}
   }
   while(out.length<col)out.push('')
   out.push(c.text)
  }
  return out
 })
}
function parseDelimited(text,tsv=false){
 const sample=text.replace(/^\uFEFF/,'').split(/\r?\n/).slice(0,12)
 const candidates=[',',';','\t']
 const scores=candidates.map(d=>sample.reduce((n,row)=>n+row.replace(/"(?:[^"]|"")*"/g,'').split(d).length-1,0))
 const delimiter=tsv?'\t':candidates[scores.indexOf(Math.max(...scores))]
 const rows=[]
 let row=[],s='',inside=false
 for(let i=0;i<text.length;i++){
  const ch=text[i]
  if(ch==='"'&&(inside||!s)){
   if(inside&&text[i+1]==='"'){s+='"';i++}else inside=!inside
  }else if(!inside&&ch===delimiter){row.push(s);s=''}
  else if(!inside&&(ch==='\n'||ch==='\r')){
   if(ch==='\r'&&text[i+1]==='\n')i++
   row.push(s);rows.push(row);row=[];s=''
  }else s+=ch
 }
 if(inside)throw Error('An unclosed quote was found in the delimited file.')
 if(s||row.length)rows.push([...row,s])
 return rows
}
function delimitedBlob(rows,type){
 const tsv=type==='tsv'
 const quote=v=>{
  let value=String(v??'')
  if(/^[\s\uFEFF]*[=+@-]/.test(value)&&!/^[-+]?\d+(?:[.,]\d+)?$/.test(value))value="'"+value
  if(tsv&&!/[\t\r\n"]/.test(value))return value
  return '"'+value.replaceAll('"','""')+'"'
 }
 return new Blob(['\uFEFF',rows.map(row=>row.map(quote).join(tsv?'\t':',')).join('\r\n')],{type:tsv?'text/tab-separated-values;charset=utf-8':'text/csv;charset=utf-8'})
}
function tableSize(rows){
 const width=rows.reduce((m,r)=>Math.max(m,r.length),1)
 if(width>256||width*rows.length>200000)throw Error('Choose a smaller table with up to 256 columns and 200,000 cells per sheet.')
 return width
}
async function importTable(file,kind,title){
 const sheets=[]
 let formulas=0
 if(kind==='data'){
  if(file.size>8e6)throw Error('Choose a CSV or TSV under 8 MB.')
  const rows=parseDelimited(await file.text(),/\.tsv$/i.test(file.name))
  if(rows.length)sheets.push({rows,name:'Table'})
 }else{
  if(file.size>32e6)throw Error('Choose a workbook under 32 MB.')
  await loadScript('exceljs.js')
  const book=new ExcelJS.Workbook()
  await loadScript('fflate.js')
  const workbook=await readWorkbookParts(file)
  try{await book.xlsx.load(workbook)}catch{throw Error('Choose an unlocked Excel workbook saved as .xlsx.')}
  for(const sheet of book.worksheets){
   if(sheet.state&&sheet.state!=='visible')continue
   const rows=[]
   sheet.eachRow(row=>{
    if(row.hidden)return
    const values=[]
    row.eachCell(cell=>{
     if(cell.col>256)throw Error('This workbook is too wide. Choose a table with up to 256 columns.')
     if(sheet.getColumn(cell.col).hidden||cell.isMerged&&cell.master.address!==cell.address)return
     let v=cell.value
     if(v&&typeof v==='object'&&('formula' in v||'sharedFormula' in v)){
      formulas++;v=v.result??'[No saved result]'
     }
     if(v instanceof Date)v=v.toISOString().replace('T00:00:00.000Z','').replace('T',' ').replace('.000Z','')
     else if(v&&typeof v==='object')v=v.richText?.map(x=>x.text).join('')??v.text??v.error??''
     if(typeof v==='number'&&cell.numFmt?.includes('%'))v=Number((v*100).toFixed(6))+'%'
     values[cell.col-1]=String(v??'')
    })
    if(values.length)rows.push(Array.from(values,v=>v??''))
   })
   if(rows.length){
    const w=tableSize(rows)
    const cols=Array.from({length:w},(_,i)=>i).filter(i=>!sheet.getColumn(i+1).hidden)
    sheets.push({rows:rows.map(r=>cols.map(i=>r[i]??'')),name:sheet.name})
   }
  }
 }
 if(!sheets.length)throw Error('No visible cells were found in this file.')
 tableEditor(sheets,'pdf',title,formulas?'Using saved formula results. Check any missing values.':'Check your table before exporting.')
}
function colName(n){
 let text=''
 for(n++;n;n=Math.floor((n-1)/26))text=String.fromCharCode(65+(n-1)%26)+text
 return text
}
// Suggest the largest continuous block of similarly populated rows.
// Leave every row in the export unless the user chooses the suggestion.
function suggestRows(rows){
 const counts=rows.map(row=>row.reduce((n,v)=>n+Number(!!String(v).trim()),0))
 let first=0,best=0,match
 while(first<rows.length){
  const width=counts[first]
  let end=first+1
  while(end<rows.length&&counts[end]===width)end++
  const score=(end-first)*width*width
  if(width>1&&end-first>=2&&score>best){best=score;match={first,end}}
  first=end
 }
 return match&&match.end-match.first<rows.length?match:null
}
function tableEditor(sheets,target,title,message,extracted=false){
 for(const s of sheets){
  const n=tableSize(s.rows)
  if(!s.rows.length)s.rows=[['']]
  s.rows=s.rows.map(r=>Array.from({length:n},(_,i)=>r[i]??''))
  s.include=true;s.header=true
 }
 modal('Review table',`<p class="meta">${esc(message)}</p>
 <div class="tableTop"><label>Sheet<select id="tableSheet">${sheets.map((s,i)=>'<option value="'+i+'">'+esc(s.name)+'</option>').join('')}</select></label>
 <label>Save as<select id="tableType"><option value="xlsx">Excel (.xlsx)</option><option value="csv">CSV (.csv)</option><option value="tsv">TSV (.tsv)</option><option value="pdf">PDF (.pdf)</option></select></label>
 <label id="tableOrientation">Layout${select('layoutTable',['Automatic','Portrait','Landscape'],'Automatic')}</label></div>
 <div class="tableTools">${check('tableHeader','First row is a header')}${sheets.length>1?check('tableInclude','Include sheet',true):''}<div class="row">${btn('addRow','Plus','Row')}${btn('addCol','Plus','Column')}${ib('undoTable','Undo2','Undo table edit')}</div></div>
 <div id="tableSuggest" hidden><span>Possible table</span>${btn('keepTable','','Keep rows','plain link')}</div>
 <div id="cells"></div>
 <div class="between tableNav">${ib('prevRows','ChevronLeft','Previous rows')}<small id="rowStatus"></small>${ib('nextRows','ChevronRight','Next rows')}</div>
 <div class="between tableSave"><span class="meta" id="tableNote"></span>${btn('exportTable','FileDown','Create file','primary')}</div>`,true)
 dialog.classList.add('tableDialog')
 const $b=key=>dialog.querySelector('[data-act="'+key+'"]'),grid=$('#cells'),pageSize=35,history=[]
 let idx=0,start=0
 const sheet=()=>sheets[idx]
 $('#tableType').value=target
 function remember(undo){
  history.push({idx,start,undo});if(history.length>50)history.shift()
  $b('undoTable').disabled=false
 }
 function totals(){
  const type=$('#tableType').value,n=sheets.filter(s=>s.include).length
  $('#tableOrientation').hidden=type!=='pdf'
  $('#tableNote').textContent=!n?'Include a sheet to continue.':['csv','tsv'].includes(type)&&n>1?'One '+type.toUpperCase()+' per sheet in a ZIP.':type==='pdf'?'Wide tables split across pages.':n+' sheet'+(n===1?'':'s')+' selected'
  $b('exportTable').disabled=!n
  $b('exportTable').textContent='Create '+(type==='xlsx'?'Excel':type.toUpperCase())
 }
 function paint(){
  const s=sheet(),rows=s.rows,w=rows[0].length
  start=Math.min(start,Math.floor((rows.length-1)/pageSize)*pageSize)
  $('#tableSheet').value=idx;$('#tableHeader').checked=s.header
  if($('#tableInclude'))$('#tableInclude').checked=s.include
  const found=extracted&&suggestRows(rows)
  $('#tableSuggest').hidden=!found
  if(found){
   const {first,end}=found
   $b('keepTable').textContent='Keep only rows '+(first+1)+'–'+end
   $b('keepTable').onclick=()=>{
    remember(()=>s.rows=rows)
    s.rows=rows.slice(first,end);start=0;paint();grid.scrollTo(0,0)
   }
  }
  grid.innerHTML='<table><thead><tr><th></th>'+rows[0].map((_,c)=>'<th>'+colName(c)+ib('dropCol'+c,'X','Delete column '+colName(c),w===1?'disabled':'')+'</th>').join('')+'</tr></thead><tbody>'+rows.slice(start,start+pageSize).map((r,j)=>{
   const i=start+j
   return '<tr class="'+(s.header&&i===0?'head':'')+'"><th>'+(i+1)+ib('dropRow'+i,'X','Delete row '+(i+1),rows.length===1?'disabled':'')+'</th>'+r.map((v,c)=>'<td><textarea rows="1" spellcheck="false" aria-label="'+colName(c)+(i+1)+'">'+esc(v)+'</textarea></td>').join('')+'</tr>'
  }).join('')+'</tbody></table>'
  grid.querySelectorAll('textarea').forEach((field,k)=>{
   const i=start+Math.floor(k/w),c=k%w
   let prior=field.value
   field.onfocus=()=>{prior=field.value;field.rows=field.value.includes('\n')?3:1}
   field.oninput=()=>rows[i][c]=field.value
   field.onblur=()=>{field.rows=1;if(field.value!==prior){const old=prior;remember(()=>rows[i][c]=old)}}
  })
  rows[0].forEach((_,c)=>$b('dropCol'+c).onclick=()=>{
   const old=rows.map(r=>r.splice(c,1)[0]);remember(()=>rows.forEach((r,j)=>r.splice(c,0,old[j])));paint()
  })
  rows.slice(start,start+pageSize).forEach((_,j)=>{
   const i=start+j
   $b('dropRow'+i).onclick=()=>{const old=rows.splice(i,1)[0];remember(()=>rows.splice(i,0,old));paint()}
  })
  $('#rowStatus').textContent='Rows '+(start+1)+'–'+Math.min(start+pageSize,rows.length)+' of '+rows.length+' · '+w+' columns'
  $b('prevRows').disabled=start===0;$b('nextRows').disabled=start+pageSize>=rows.length
  $b('undoTable').disabled=!history.length;$b('addCol').disabled=w>=256
  totals()
 }
 $('#tableSheet').onchange=e=>{idx=+e.target.value;start=0;paint();grid.scrollTo(0,0)}
 $('#tableType').onchange=totals
 $('#tableHeader').onchange=e=>{sheet().header=e.target.checked;paint()}
 if($('#tableInclude'))$('#tableInclude').onchange=e=>{sheet().include=e.target.checked;totals()}
 $b('prevRows').onclick=()=>{start-=pageSize;paint();grid.scrollTop=0}
 $b('nextRows').onclick=()=>{start+=pageSize;paint();grid.scrollTop=0}
 $b('undoTable').onclick=()=>{const last=history.pop();idx=last.idx;start=last.start;last.undo();paint()}
 $b('addRow').onclick=()=>{
  const rows=sheet().rows;remember(()=>rows.pop());rows.push(rows[0].map(()=>''));start=Math.floor((rows.length-1)/pageSize)*pageSize;paint()
  grid.querySelector('tbody tr:last-child textarea').focus()
 }
 $b('addCol').onclick=()=>{
  const rows=sheet().rows;remember(()=>rows.forEach(r=>r.pop()));rows.forEach(r=>r.push(''));paint()
  grid.querySelector('tbody td:last-child textarea').focus()
 }
 $b('exportTable').onclick=()=>{
  const chosen=sheets.filter(s=>s.include),format=$('#tableType').value,orientation=$('#layoutTable').value
  close();task('Creating file',()=>saveTables(chosen,format,title,orientation))
 }
 paint()
}
async function saveTables(sheets,type,title,orientation){
 const n=sheets.length,units=n+' sheet'+(n===1?'':'s')
 if(type==='csv'||type==='tsv'){
  if(n===1)return ready(delimitedBlob(sheets[0].rows,type),title+'.'+type,n,'',units)
  const list=[]
  for(const [i,s] of sheets.entries())list.push([(i+1)+'-'+fileName(s.name)+'.'+type,new Uint8Array(await delimitedBlob(s.rows,type).arrayBuffer())])
  return ready(packZip(list),title+'.zip',n,'One '+type.toUpperCase()+' per sheet.',units)
 }
 if(type==='xlsx'){
  await loadScript('exceljs.js')
  const out=new ExcelJS.Workbook()
  for(const s of sheets){
   const ws=out.addWorksheet(s.name,{views:s.header?[{state:'frozen',ySplit:1}]:[]})
   const widths=s.rows[0].map(()=>12)
   for(const [j,row] of s.rows.entries()){
    const r=ws.addRow(row.map((v,c)=>{
     widths[c]=Math.max(widths[c],Math.min(54,String(v).length+3))
     return (!s.header||j)&&/^-?(0|[1-9]\d{0,12})(\.\d{1,6})?$/.test(v)&&v.length<16?Number(v):String(v)
    }))
    r.eachCell(cell=>{
     cell.alignment={vertical:'middle',wrapText:true}
     if(!j&&s.header){cell.font={bold:true,color:{argb:'FFFFFFFF'}};cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF315CEA'}}}
     else if(j%2===0)cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFF0F4FD'}}
    })
   }
   widths.forEach((w,c)=>ws.getColumn(c+1).width=w)
  }
  return ready(new Blob([await out.xlsx.writeBuffer()],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),title+'.xlsx',n,'',units)
 }
 const wide=orientation==='Landscape'||orientation==='Automatic'&&sheets.some(s=>s.rows[0].length>5)
 const blocks=[],limit=wide?10:7
 for(const s of sheets){
  const count=s.rows[0].length
  for(let col=0;col<count;col+=limit){
   const group=s.rows.map(row=>row.slice(col,col+limit)),widths=group[0].map(()=>8)
   group.forEach(row=>row.forEach((v,i)=>widths[i]=Math.max(widths[i],Math.min(32,v.length))))
   const heading=s.name+(count>limit?'   ·   '+colName(col)+' – '+colName(Math.min(col+limit,count)-1):'')
   blocks.push({page:true,runs:[{text:heading,bold:true,color:'2146AD',size:15}],after:12})
   group.forEach((row,j)=>{
    const header=s.header&&j===0
    blocks.push({header,cells:row.map((v,i)=>({w:widths[i],paras:[{runs:v.split(/\r?\n/).flatMap((t,k)=>[...(k?[{break:'line'}]:[]),{text:t,bold:header,size:10}])}]}))})
   })
  }
 }
 return officeToPdf(null,'table',title,'From document',{blocks,margins:[30,32,30,32],size:wide?[842,595]:[595,842],note:'Check page breaks and values before sharing.'})
}
