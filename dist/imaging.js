const rect=()=>[[0,0],[1,0],[1,1],[0,1]]
const clamp=(x,low=0,high=1)=>Math.min(high,Math.max(low,x))
function canvas(w,h){
 const c=document.createElement('canvas')
 c.width=Math.max(1,Math.round(w)); c.height=Math.max(1,Math.round(h))
 return c
}
function scaled(img,limit=2600){
 const s=Math.min(1,limit/Math.max(img.width,img.height)), c=canvas(s*img.width,s*img.height)
 const ctx=c.getContext('2d')
 ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height)
 ctx.imageSmoothingQuality='high';ctx.drawImage(img,0,0,c.width,c.height)
 return c
}
async function fromBlob(blob,limit){
 const img=new Image(),url=URL.createObjectURL(blob)
 try{img.src=url;await img.decode();return scaled(img,limit)}
 catch{throw Error('This image could not be opened. Try a JPEG or PNG copy.')}
 finally{URL.revokeObjectURL(url)}
}
const jpeg=(c,q=.95)=>new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('Could not render this page. Try a smaller image.')),'image/jpeg',q))
const thumb=c=>scaled(c,340).toDataURL('image/jpeg',.84)
function validQuad(q){
 return q.every(([x,y],i)=>{
  let [u,v]=q[(i+1)%4],[a,b]=q[(i+2)%4]
  return (u-x)*(b-y)-(v-y)*(a-x)>.004
 })
}
// Search for a connected light sheet. Reject small or irregular regions.
function detect(img){
 const c=scaled(img,360),w=c.width,h=c.height,n=w*h
 const rgba=c.getContext('2d').getImageData(0,0,w,h).data
 let lum=new Uint8Array(n),hist=new Uint32Array(256),total=0
 for(let i=0;i<n;i++){let k=i*4,a=(rgba[k]*3+rgba[k+1]*6+rgba[k+2])/10|0;lum[i]=a;hist[a]++;total+=a}
 let count=0,sum=0,best=0,cut=0
 for(let i=0;i<255;i++){
  count+=hist[i];sum+=hist[i]*i
  if(count===0||count===n)continue
  let score=count*(n-count)*(sum/count-(total-sum)/(n-count))**2
  if(score>best){best=score;cut=i}
 }
 let out=null,top=0
 for(const th of [cut,Math.round(total/n),180]){
  let used=new Uint8Array(n),todo=new Int32Array(n)
  for(let i=0;i<n;i++){
   if(used[i]||lum[i]<=th)continue
   let size=1,points=[],scores=[-Infinity,-Infinity,-Infinity,-Infinity]
   todo[0]=i;used[i]=1
   for(let j=0;j<size;j++){
    const a=todo[j],x=a%w,y=(a/w)|0
    const vals=[-x-y,x-y,x+y,y-x]
    for(let k=0;k<4;k++)if(vals[k]>scores[k]){scores[k]=vals[k];points[k]=[x/(w-1),y/(h-1)]}
    for(const b of [x>0?a-1:-1,x<w-1?a+1:-1,a-w,a+w]){
     if(b>=0&&b<n&&!used[b]&&lum[b]>th){todo[size++]=b;used[b]=1}
    }
   }
   if(size<n*.14||!validQuad(points))continue
   const area=points.reduce((s,[x,y],i)=>{let [a,b]=points[(i+1)%4];return s+(x*b-y*a)/2},0)
   if(area>.982||area<.18||size/(n*area)<.62||size/(n*area)>1.12)continue
   const score=area*(1-Math.abs(1-size/(n*area)))
   if(score>top){top=score;out=points.map(([x,y])=>[clamp(x+(x-.5)*.014),clamp(y+(y-.5)*.014)])}
  }
 }
 return out
}
function warp(src,points,limit){
 const sw=src.width,sh=src.height
 const q=points.map(([x,y])=>[x*(sw-1),y*(sh-1)])
 const len=(i,j)=>Math.hypot(q[i][0]-q[j][0],q[i][1]-q[j][1])
 const width=Math.max(len(0,1),len(2,3)),height=Math.max(len(0,3),len(1,2))
 const s=Math.min(1,limit/Math.max(width,height)),out=canvas(width*s,height*s)
 const w=out.width,h=out.height,ctx=out.getContext('2d')
 const data=src.getContext('2d').getImageData(0,0,sw,sh).data,pixels=ctx.createImageData(w,h),dst=pixels.data
 const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=q
 const dx=x0-x1+x2-x3,dy=y0-y1+y2-y3
 const det=(x1-x2)*(y3-y2)-(x3-x2)*(y1-y2)
 const g=(dx*(y3-y2)-dy*(x3-x2))/det,t=(dy*(x1-x2)-dx*(y1-y2))/det
 const a=x1-x0+g*x1,b=x3-x0+t*x3,d=y1-y0+g*y1,e=y3-y0+t*y3
 for(let j=0,k=0;j<h;j++){
  const v=j/Math.max(1,h-1)
  for(let i=0;i<w;i++,k+=4){
   const u=i/Math.max(1,w-1),z=1/(g*u+t*v+1)
   const x=clamp((a*u+b*v+x0)*z,0,sw-1),y=clamp((d*u+e*v+y0)*z,0,sh-1)
   const ix=x|0,iy=y|0,fx=x-ix,fy=y-iy
   const p=(iy*sw+ix)*4,r=p+(ix+1<sw?4:0),off=iy+1<sh?sw*4:0
   for(let m=0;m<3;m++)dst[k+m]=(1-fy)*((1-fx)*data[p+m]+fx*data[r+m])+fy*((1-fx)*data[p+m+off]+fx*data[r+m+off])
   dst[k+3]=255
  }
 }
 ctx.putImageData(pixels,0,0);return out
}
function render(src,p,limit=2600){
 return colorPage(geometry(src,p,limit),p)
}
let pdfjs
async function readPDF(blob){
 pdfjs??=await import('./lib/pdf.min.mjs')
 pdfjs.GlobalWorkerOptions.workerSrc=new URL('lib/pdf.worker.min.mjs',location.href).href
 const lib=new URL('lib/',location.href).href
 return pdfjs.getDocument({data:new Uint8Array(await blob.arrayBuffer()),isEvalSupported:false,standardFontDataUrl:lib+'standard_fonts/',cMapUrl:lib+'cmaps/',cMapPacked:true,wasmUrl:lib+'wasm/'}).promise
}
async function pdfPage(doc,i,limit){
 const page=await doc.getPage(i),v=page.getViewport({scale:1}),viewport=page.getViewport({scale:limit/Math.max(v.width,v.height)})
 const c=canvas(viewport.width,viewport.height)
 await page.render({canvasContext:c.getContext('2d'),viewport}).promise
 page.cleanup()
 return {c,format:[v.width,v.height]}
}
