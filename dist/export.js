// The same page layout drives the on-screen proof and the PDF image placement.
function pageLayout(c,paper,numbered){
 let [w,h]=paper==='Letter'?[612,792]:[595.28,841.89]
 if(c.width>c.height)[w,h]=[h,w]
 if(paper==='Fit image'){
  const factor=841.89/Math.max(c.width,c.height)
  w=c.width*factor;h=c.height*factor
 }
 const footer=numbered?Math.min(31,h*.09):0
 if(paper==='Fit image')h+=footer
 const s=Math.min(w/c.width,(h-footer)/c.height),x=(w-c.width*s)/2,top=(h-footer-c.height*s)/2
 return {w,h,s,x,top,y:h-top-c.height*s,footer}
}
function stamp(c,options){
 if(!options.watermark)return
 const g=c.getContext('2d'),{width:w,height:h}=c
 const repeat=options.pattern==='Tiled'
 const label=options.watermark
 g.save()
 g.fillStyle=options.tone==='Blue'?'#174bce':options.tone==='Red'?'#b7213b':'#303840'
 g.textAlign='center';g.textBaseline='middle'
 g.globalAlpha=options.opacity/100
 const base=Math.min(w,h)
 g.font='700 100px Inter, Arial, sans-serif'
 const maxWidth=repeat?base*.38:Math.min(w,h)*.94
 const size=Math.min(base*(repeat ? .043 : .105),100*maxWidth/Math.max(1,g.measureText(label).width))
 g.font='700 '+size+'px Inter, Arial, sans-serif'
 if(repeat){
  const cols=Math.max(2,Math.round(w/(base*.45))),rows=Math.max(3,Math.round(h/(base*.265)))
  for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
   g.save();g.translate((j+.5)*w/cols,(i+.5)*h/rows);g.rotate(-.43);g.fillText(label,0,0,w/cols*.89);g.restore()
  }
 }else{
  g.translate(w/2,h/2)
  if(options.pattern==='Diagonal')g.rotate(-Math.PI/5)
  g.fillText(label,0,0,maxWidth)
 }
 g.restore()
}
const numberLabel=(opts,pos,total)=>opts.format==='Page 1 of 5'?'Page '+(pos+1)+' of '+total:opts.format==='1 / 5'?(pos+1)+' / '+total:String(pos+1)
function footerPlacement(box,opts,width){
 const right=opts.align==='Right'
 return right?Math.max(0,box.w-width-19):Math.max(0,(box.w-width)/2)
}
function exportPDF(start=''){
 const n=doc.pages.length
 modal('Export PDF',`
 <div id="outputSettings">
 <div class="proofPanel">
 <div class="proofStage"><canvas id="proof" aria-label="PDF page preview"></canvas></div>
 <div class="between">${ib('prevProof','ChevronLeft','Previous preview page')}<span id="proofNumber" class="meta"></span>${ib('nextProof','ChevronRight','Next preview page')}</div>
 </div>
 <div id="exportFields">
 <label>File name<input id="name" maxlength="160" value="${esc(doc.title)}"></label>
 <div class="row"><label class="grow">Pages${select('which',n>1?['All pages','Current page','Custom range']:['All pages'],'All pages')}</label><label id="rangeField" class="grow" hidden>Range<input id="pageRange" maxlength="130" placeholder="1, 3-5"></label></div>
 ${paperFields()}
 <div class="optionLine">${check('waterOn','Watermark',start==='watermark')}
 <div id="waterOpts">
 <label>Watermark text<input id="stampText" value="CONFIDENTIAL" maxlength="100" placeholder="For review only"></label>
 <div class="fieldChips">${['Confidential','Draft','For review only'].map((s,i)=>btn('phrase'+i,'',s)).join('')}</div>
 <div class="row"><label class="grow">Style${select('pattern',['Diagonal','Tiled','Horizontal'],'Diagonal')}</label><label class="grow">Color${select('tone',['Charcoal','Blue','Red'],'Charcoal')}</label></div>
 <label><span class="between">Opacity <output id="opacityValue"></output></span><input id="opacity" type="range" min="8" max="65" step="1" value="24"></label>
 <p class="meta">Watermarks are part of the exported image. Use Redact to hide information.</p>
 </div></div>
 <div class="optionLine">${check('numberOn','Page numbers',start==='numbering')}<div class="row" id="numberOpts">
 <label class="grow">Format${select('numberFormat',['1 / 5','Page 1 of 5','1'],'1 / 5')}</label>
 <label class="grow">Position${select('align',['Center','Right'],'Center')}</label>
 </div></div>
 <div class="optionLine">${check('searchable','Make text searchable ('+ocrLanguage()+')')}</div>
 </div></div>
 <div class="between outputFoot"><span id="exportInfo" class="meta" role="status"></span>${btn('generate','FileDown','Create PDF','primary')}</div>`,true)
 dialog.classList.add('exportDialog')
 if(doc.paper)$('#paper').value=doc.paper
 const view=$('#proof'),status=$('#exportInfo'),generate=$('[data-act=generate]')
 let currentProof=index,source=null,sourceIndex=-1,request=0,options
 const prev=$('[data-act=prevProof]'),next=$('[data-act=nextProof]')
 function readOptions(){
  const which=$('#which').value
  const ids=which==='All pages'?doc.pages.map((_,i)=>i):which==='Current page'?[index]:parseRange($('#pageRange').value,n)
  if(new Set(ids).size!==ids.length)throw Error('Include each page only once.')
  const watermark=$('#waterOn').checked?$('#stampText').value.trim():''
  if($('#waterOn').checked&&!watermark)throw Error('Enter watermark text.')
  return {ids,title:fileName($('#name').value),paper:$('#paper').value,quality:$('#quality').value,ocr:$('#searchable').checked,watermark,
   pattern:$('#pattern').value,tone:$('#tone').value,opacity:+$('#opacity').value,numbered:$('#numberOn').checked,format:$('#numberFormat').value,align:$('#align').value}
 }
 async function refresh(){
  const ticket=++request
  $('#waterOpts').hidden=!$('#waterOn').checked;$('#numberOpts').hidden=!$('#numberOn').checked
  $('#rangeField').hidden=$('#which').value!=='Custom range'
  $('#opacityValue').textContent=$('#opacity').value+'%'
  try{options=readOptions()}catch(err){
   view.hidden=true;$('#proofNumber').textContent='Check settings';generate.disabled=true;status.textContent=err.message;status.classList.add('fieldError');prev.disabled=next.disabled=true;return
  }
  view.hidden=false;status.classList.remove('fieldError')
  const {ids,numbered,paper}=options
  currentProof=clamp(currentProof,0,ids.length-1)
  const from=ids[currentProof]
  status.textContent=pages(ids.length)+' · '+paper+' · '+options.quality
  $('#proofNumber').textContent='Page '+(currentProof+1)+' of '+ids.length
  prev.disabled=currentProof===0;next.disabled=currentProof===ids.length-1
  generate.disabled=false
  if(sourceIndex!==from){
   const p=doc.pages[from],raw=await fromBlob(p.blob,1120)
   if(request!==ticket){raw.width=1;return}
   if(source)source.width=1
   source=render(raw,p,900);raw.width=1;sourceIndex=from
  }
  const image=scaled(source,900),box=pageLayout(image,paper,numbered)
  stamp(image,options)
  const {w,h,s,x,top,footer}=box
  view.width=Math.ceil(w*1.35);view.height=Math.ceil(h*1.35)
  const g=view.getContext('2d');g.scale(1.35,1.35);g.fillStyle='white';g.fillRect(0,0,w+1,h+1)
  g.drawImage(image,x,top,image.width*s,image.height*s);image.width=1
  if(numbered){
   const str=numberLabel(options,currentProof,ids.length),fs=Math.min(10,footer*.4,w*.1)
   g.font=fs+'px Arial, sans-serif';g.fillStyle='#445069'
   g.fillText(str,footerPlacement(box,options,g.measureText(str).width),h-footer*.45+fs*.32)
  }
 }
 prev.onclick=()=>{currentProof--;refresh()};next.onclick=()=>{currentProof++;refresh()}
 for(const [i,t] of ['CONFIDENTIAL','DRAFT','FOR REVIEW ONLY'].entries())$('[data-act=phrase'+i+']').onclick=()=>{$('#stampText').value=t;refresh()}
 $('#exportFields').oninput=e=>{
  if(e.target.id==='which'||e.target.id==='pageRange')currentProof=0
  if(e.target.id!=='name')refresh()
 }
 generate.onclick=()=>{const cfg=readOptions();close();buildPDF(cfg)}
 cleanup=()=>{request++;if(source)source.width=1}
 refresh()
}
