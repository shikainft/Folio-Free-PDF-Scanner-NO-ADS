function webExport(parts,type,title,note){
 if(type==='html'){
  const sections=parts.map((p,i)=>'<section aria-label="Page '+(i+1)+'">'+p.lines.map(l=>l.heading?'<h2>'+esc(l.text)+'</h2>':'<p>'+esc(l.text)+'</p>').join('\n')+'</section>')
  const html='<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+'</title><style>body{background:#f1f4fa;color:#17233c;font:17px/1.6 system-ui,sans-serif;margin:0}section{background:white;margin:24px auto;max-width:760px;padding:5%;overflow-wrap:anywhere;break-after:page}section:last-child{break-after:auto}p{white-space:pre-wrap;margin:0 0 .45em}@media print{body{background:white}section{margin:0;padding:0}}</style></head><body>'+sections.join('\n')+'</body></html>'
  ready(new Blob([html],{type:'text/html;charset=utf-8'}),title+'.html',parts.length,note)
 }else{
  const md=parts.map(p=>p.lines.map(l=>(l.heading?'## ':'')+l.text.replace(/([\\`*_{}\[\]<>#!|])/g,'\\$1')).join('  \n')).join('\n\n---\n\n')
  ready(new Blob([md],{type:'text/markdown;charset=utf-8'}),title+'.md',parts.length,note)
 }
}
async function webToPDF(file,kind,title,paper){
 if(file.size>5e6)throw Error('Choose a text-based file under 5 MB.')
 const text=await file.text(),blocks=[]
 function paragraph(value,level=0,mono=false){
  if(!value.trim())return
  const size=level?[23,19,16,14,13,12][level-1]:mono?10:11
  blocks.push({runs:[{text:value,size,bold:!!level,family:mono?'mono':'sans',color:level?'203D7B':'20283C'}],before:level?9:0,after:level?8:mono?2:6})
 }
 if(kind==='web'){
  // Keep the parsed tree inert. No source elements are added to the active document.
  const template=document.createElement('template');template.innerHTML=text
  const source=template.content
  source.querySelectorAll('script,style,noscript,svg,iframe,object,embed,canvas,head,title,template,form input,[hidden]').forEach(n=>n.remove())
  let buffer=''
  function flush(){paragraph(buffer.replace(/\s+/g,' ').trim());buffer=''}
  function visit(node){
   if(node.nodeType===3){buffer+=node.textContent;return}
   const tag=node.localName
   if(!tag)return
   if(/^h[1-6]$/.test(tag)){flush();paragraph(node.textContent.trim(),+tag[1]);return}
   if(tag==='pre'){flush();node.textContent.split('\n').forEach(l=>paragraph(l,0,true));return}
   if(tag==='table'){
    flush()
    for(const row of node.rows){
     const cells=Array.from(row.cells,el=>({w:1,paras:[{runs:[{text:el.textContent.replace(/\s+/g,' ').trim(),bold:el.localName==='th',size:10}]}]}))
     if(cells.length)blocks.push({cells,header:row.cells[0].localName==='th'})
    }
    return
   }
   const block=/^(p|li|div|section|article|main|header|footer|aside|nav|address|blockquote|hr|br|tr|ul|ol)$/.test(tag)
   if(block)flush()
   if(tag==='li')buffer+='• '
   if(tag==='img'&&node.alt)buffer+=node.alt
   for(const c of node.childNodes)visit(c)
   if(block)flush()
  }
  for(const n of source.childNodes)visit(n)
  flush()
 }else{
  let code=false
  for(const line of text.split(/\r?\n/)){
   if(/^\s*(```|~~~)/.test(line)){code=!code;continue}
   if(code){paragraph(line,0,true);continue}
   const heading=line.match(/^(#{1,6})\s+(.+)/)
   const clean=(heading?heading[2]:line).replace(/^\s*[-+*]\s+/,'• ').replace(/!?\[([^\]]*)\]\([^)]*\)/g,'$1').replace(/\*\*(.+?)\*\*/g,'$1').replace(/`([^`]+)`/g,'$1').replace(/\\([\\`*_{}\[\]<>#!|])/g,'$1')
   paragraph(clean,heading?heading[1].length:0)
  }
 }
 return officeToPdf(null,kind,title,paper,{blocks,margins:[48,48,48,48],note:'Converted readable text and basic formatting. External resources were skipped.'})
}
