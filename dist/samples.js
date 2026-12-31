const examples=['Studio invoice','Meeting notes','Café receipt']
function sample(i){
 const c=canvas(i===2?780:1200,i===2?1410:1620),g=c.getContext('2d')
 const ink='#19263d',blue='#2f5eea',gray='#56627a'
 function box(x,y,w,h,color){g.fillStyle=color;g.fillRect(x,y,w,h)}
 function text(str,x,y,size,weight=400,color=ink,font='Inter',align='left'){
  g.font=weight+' '+size+'px '+font;g.fillStyle=color;g.textAlign=align;g.fillText(str,x,y)
 }
 function line(x,y,w){box(x,y,w,2,'#ced4df')}
 box(0,0,c.width,c.height,'white')
 if(i===0){
  g.fillStyle=blue
  for(let k=0;k<3;k++){
   let x=82+32*k
   g.beginPath();g.moveTo(x,147);g.lineTo(x+31,85);g.lineTo(x+59,85);g.lineTo(x+28,147);g.fill()
  }
  text('Forma',222,144,63,760);text('INVOICE',1116,143,60,650,blue,'Inter','right')
  text('Design Studio',86,208,32,500,gray);text('No. 0248',1116,206,32,500,gray,'Inter','right')
  line(86,265,1030)
  ;['BILL TO','ISSUED','DUE DATE'].forEach((s,j)=>{let x=[86,545,875][j];text(s,x,348,26,650,blue);text(['Olive & Oak','15 May 2026','14 Jun 2026'][j],x,410,36,600)})
  text('Lisbon, Portugal',86,464,31,400,gray)
  box(86,565,1030,90,blue)
  ;['Description','Qty','Rate','Total'].forEach((s,j)=>text(s,[114,620,740,952][j],623,31,600,'white'))
  ;[['Identity design','1','€800','€800'],['Brand guidelines','1','€350','€350'],['Art direction','2','€120','€240']].forEach((row,k)=>{
   row.forEach((s,j)=>text(s,[114,626,740,952][j],734+k*126,32,480));line(86,780+k*126,1030)
  })
  text('Total due',600,1155,40,630);text('€1,390',1110,1155,46,690,blue,'Inter','right')
  text('Thank you for your business.',86,1410,36,620);text('Sample invoice  /  Folio',86,1480,26,450,gray)
 }else if(i===1){
  box(0,0,c.width,c.height,'#fffef9')
  for(let y=53;y<1620;y+=78)box(0,y,1200,2,'#bcd4ed')
  box(114,0,2,1620,'#ef9998')
  function note(s,y,size=63,x=155,col='#1d345d'){text(s,x,y,size,400,col,'Caveat, cursive')}
  box(156,152,532,45,'#ffec92');note('Meeting notes',198,96)
  note('May 15',194,60,896)
  note('Project kickoff',355,72)
  ;['Review the new concepts','Choose a direction for the launch','Set a date for the first draft'].forEach((s,k)=>note('•  '+s,435+78*k))
  note('Timeline',750,72)
  g.strokeStyle='#2d5699';g.lineWidth=5;g.beginPath();g.moveTo(185,889);g.lineTo(1050,889);g.stroke()
  ;['Ideas','Design','Feedback','Launch'].forEach((s,k)=>{let x=235+238*k;g.beginPath();g.arc(x,889,16,0,Math.PI*2);g.fillStyle='#ffec92';g.fill();g.stroke();note(s,977,53,x-70)})
  box(155,1130,318,37,'#ffec92');note('Next steps',1159,72);note('•  Send the brief to the team',1244);note('•  Book the studio',1323);note('•  Share a progress update',1402)
 }else{
  const center=(s,y,size=38,w=400)=>text(s,390,y,size,w,'#262627','monospace','center')
  center('CAFÉ  NORTE',135,78,800);center('LISBOA  •  PORTUGAL',208,36);center('--------------------------------',283)
  center('15 MAY 2026     10:25',354);center('RECEIPT  #0138',423,40,700)
  center('--------------------------------',480)
  ;[['2  Flat white','6.00'],['1  Sourdough toast','5.50'],['2  Pastel de nata','3.00']].forEach(([s,v],j)=>{text(s,55,572+88*j,38,400,'#262627','monospace');text(v,725,572+88*j,38,400,'#262627','monospace','right')})
  center('--------------------------------',844);center('TOTAL      EUR 14.50',937,53,700)
  center('Thank you!',1084,46)
  for(let x=112;x<656;){let w=2+(x*x%11);box(x,1160,w,100,'#181818');x+=w+3+(x%5)}
  center('SAMPLE',1330,30)
 }
 return c
}
// A simulated warm-light scan makes the effect visible in the interactive samples.
function sampleScan(i){
 const c=sample(i),ctx=c.getContext('2d')
 const g=ctx.createLinearGradient(0,c.height*.72,c.width,c.height*.24)
 g.addColorStop(0,'#90867b');g.addColorStop(.52,'#d7cdbd');g.addColorStop(1,'#faf5e8')
 ctx.globalCompositeOperation='multiply';ctx.fillStyle=g;ctx.fillRect(0,0,c.width,c.height)
 ctx.globalCompositeOperation='source-over'
 return c
}
function practiceForm(){
 const c=canvas(1400,1880),ctx=c.getContext('2d')
 const navy='#142441',blue='#345ef5',gray='#5e7088'
 const rect=(x,y,w,h,fill)=>{ctx.fillStyle=fill;ctx.fillRect(x,y,w,h)}
 const text=(s,x,y,sz=32,weight=500,color=navy)=>{
  ctx.font=weight+' '+sz+'px Inter, Arial, sans-serif';ctx.fillStyle=color;ctx.fillText(s,x,y)
 }
 rect(0,0,c.width,c.height,'white')
 rect(0,0,c.width,28,blue)
 text('Folio',100,148,62,760,blue);text('PRACTICE FORM',985,144,36,700,gray)
 text('Workshop registration',100,313,78,720)
 text('Use this sample to try placing text, check marks and a signature.',100,395,34,400,gray)
 const line=(x,y,w)=>rect(x,y,w,3,'#9babc3')
 function field(title,x,y,w){text(title,x,y,35,600);line(x,y+98,w)}
 field('Full name',100,570,1200)
 field('Email address',100,806,1200)
 text('Choose a session',100,1050,35,600)
 ;['Morning','Afternoon','Evening'].forEach((label,i)=>{
  const x=100+420*i
  ctx.lineWidth=3;ctx.strokeStyle='#899ab3';ctx.strokeRect(x,1118,48,48)
  text(label,x+78,1156,36,450)
 })
 field('Signature',100,1390,678);field('Date',900,1390,400)
 rect(100,1630,1200,137,'#eff4ff')
 text('Practice only',136,1688,32,650,blue)
 text('Nothing on this form is submitted or sent to anyone.',136,1737,30,430,gray)
 return c
}
function practiceCard(back){
 const c=canvas(1200,757),g=c.getContext('2d')
 g.fillStyle=back?'#153b7b':'#dceaff';g.fillRect(0,0,1200,757)
 g.fillStyle=back?'#badbff':'#2454ef';g.font='600 40px Inter, sans-serif';g.fillText('FOLIO   /   SAMPLE CARD',72,100)
 g.fillStyle=back?'#fff':'#173e7a';g.font='700 92px Inter, sans-serif';g.fillText(back?'Back':'Front',72,384)
 g.font='400 41px Inter, sans-serif';g.fillText('Example for layout testing',72,472)
 for(let i=0;i<5;i++){
  g.beginPath();g.strokeStyle=back?'#4165d9':'#aacbff';g.lineWidth=12;g.arc(1160,708,400-i*54,0,Math.PI*2);g.stroke()
 }
 return {raw:c,rot:0,tilt:0,...recipe('Photo'),q:rect()}
}
