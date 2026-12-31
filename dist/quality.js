// Scan recipes keep geometry independent of color and lighting corrections.
const recipes={
 Document:{shadow:94,sharp:36,light:1,contrast:9},
 Receipt:{shadow:100,sharp:54,light:0,contrast:12},
 Whiteboard:{shadow:100,sharp:22,light:3,contrast:14},
 Photo:{shadow:0,sharp:15,light:0,contrast:0},
 Gray:{shadow:80,sharp:30,light:0,contrast:5},
 'B&W':{shadow:100,sharp:15,light:0,contrast:0},
 Original:{shadow:0,sharp:0,light:0,contrast:0}
}
const recipe=filter=>({filter,...recipes[filter]})
const scanTypes=[
 ['Document','FileText','Remove shadows and sharpen printed text.'],
 ['Receipt','Receipt','Bring out faint ink on receipts.'],
 ['Whiteboard','Presentation','Brighten the board and strengthen marker colors.'],
 ['Photo','Image','Keep natural colors and the full frame.']
]
function geometry(src,p,limit){
 let out=JSON.stringify(p.q)===JSON.stringify(rect())?scaled(src,limit):warp(src,p.q,limit)
 if(!p.rot&&!p.tilt)return out
 // Expand the page to keep all four corners after fine rotation.
 const a=(p.rot*90+(p.tilt||0))*Math.PI/180
 const cos=Math.abs(Math.cos(a)),sin=Math.abs(Math.sin(a))
 const w=out.width*cos+out.height*sin,h=out.height*cos+out.width*sin,s=Math.min(1,limit/Math.max(w,h))
 const c=canvas(w*s,h*s),ctx=c.getContext('2d')
 ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height)
 ctx.translate(c.width/2,c.height/2);ctx.rotate(a);ctx.scale(s,s)
 ctx.drawImage(out,-out.width/2,-out.height/2)
 out.width=1
 return c
}
// Estimate the paper color from high percentiles instead of averaging over printed ink.
function illumination(d,w,h){
 const tile=Math.max(9,Math.ceil(Math.min(w,h)/32),Math.ceil(Math.max(w,h)/85))
 const cols=Math.ceil(w/tile),rows=Math.ceil(h/tile)
 const grid=new Float32Array(cols*rows*3),hist=new Uint32Array(768)
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
  const x0=Math.floor(x*w/cols),x1=Math.floor((x+1)*w/cols),y0=Math.floor(y*h/rows),y1=Math.floor((y+1)*h/rows)
  hist.fill(0)
  const stride=tile>32?2:1
  let total=0
  for(let j=y0;j<y1;j+=stride){
   for(let i=(j*w+x0)*4;i<(j*w+x1)*4;i+=4*stride){
    hist[d[i]]++;hist[256+d[i+1]]++;hist[512+d[i+2]]++;total++
   }
  }
  for(let k=0;k<3;k++){
   let n=0,v=255
   while(v>0&&(n+=hist[k*256+v])<total*.13)v--
   grid[3*(y*cols+x)+k]=v
  }
 }
 // Fill small dark patches under lettering. Low-pass the field for smooth interpolation.
 const field=new Float32Array(grid.length)
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)for(let k=0;k<3;k++){
  const pos=3*(y*cols+x)+k
  let mean=0,weight=0
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
   const ix=3*(clamp(y+j,0,rows-1)*cols+clamp(x+i,0,cols-1))+k
   const scale=(i?1:2)*(j?1:2)
   weight+=scale;mean+=grid[ix]*scale
  }
  const v=grid[pos]
  field[pos]=Math.max(88,v*.35+.65*mean/weight,mean/weight-6)
 }
 return {cols,rows,field}
}
function colorPage(out,p){
 const {filter,shadow=0,sharp=0,contrast=0,light=0}=p
 if(!shadow&&!sharp&&!light&&!contrast&&['Photo','Original'].includes(filter))return out
 const w=out.width,h=out.height,ctx=out.getContext('2d',{willReadFrequently:true})
 const im=ctx.getImageData(0,0,w,h),d=im.data
 const receipt=filter==='Receipt',board=filter==='Whiteboard',bw=filter==='B&W',gray=receipt||filter==='Gray'||bw
 const gain=(1+contrast/100)*(filter==='Enhance'?1.34:1),offset=128*(1-gain)+light*2+(filter==='Enhance'?15:0)
 const shadows=shadow*.01,level=board?254:251
 const {cols,rows,field}=shadow?illumination(d,w,h):{}
 const scales=new Float32Array(w*3)
 const lum=sharp?new Uint8Array(w*h):null
 for(let y=0,i=0;y<h;y++){
  if(shadow){
   const fy=clamp((y+.5)*rows/h-.5,0,rows-1),y0=fy|0,dy=fy-y0,oy=3*cols*y0,ny=Math.min(rows-1,y0+1)*3*cols
   for(let x=0,t=0;x<w;x++){
    const fx=clamp((x+.5)*cols/w-.5,0,cols-1),x0=fx|0,dx=fx-x0
    for(let k=0;k<3;k++,t++){
     const a=3*x0+k,b=Math.min(cols-1,x0+1)*3+k
     const paper=(field[oy+a]*(1-dx)+field[oy+b]*dx)*(1-dy)+(field[ny+a]*(1-dx)+field[ny+b]*dx)*dy
     scales[t]=1+shadows*(level/paper-1)
    }
   }
  }
  for(let x=0,j=0;x<w;x++,i+=4,j+=3){
   let r=d[i],g=d[i+1],b=d[i+2]
   if(shadow){
    // Avoid whitening solid artwork and deep, saturated inks.
    const low=Math.min(r,g,b),saturation=Math.max(r,g,b)-low
    const s=clamp((low-12)/65)*(1-clamp((saturation-42)/85))
    r*=1+s*(scales[j]-1);g*=1+s*(scales[j+1]-1);b*=1+s*(scales[j+2]-1)
   }
   let l=.299*r+.587*g+.114*b
   if(gray){
    if(receipt)l=255-1.74*Math.max(0,249-l)
    l=l*gain+offset
    d[i]=d[i+1]=d[i+2]=l
   }else{
    if(board){
     const saturation=1.48
     r=l+(r-l)*saturation;g=l+(g-l)*saturation;b=l+(b-l)*saturation
    }
    d[i]=r*gain+offset;d[i+1]=g*gain+offset;d[i+2]=b*gain+offset
   }
   if(lum)lum[i>>2]=(.299*d[i]+.587*d[i+1]+.114*d[i+2]+.5)|0
  }
 }
 // Bounded luminance-only high pass with a dead band for small JPEG variations.
 if(sharp){
  const radius=Math.max(1,Math.round(Math.max(w,h)/1300)),off=radius*w,strength=sharp*.016
  for(let y=radius;y<h-radius;y++)for(let x=radius,i=y*w+x;x<w-radius;x++,i++){
   const diff=lum[i]-(lum[i-radius]+lum[i+radius]+lum[i-off]+lum[i+off])*.25
   if(Math.abs(diff)<3)continue
   const delta=clamp(diff*strength,-47,34),k=i*4
   d[k]+=delta;d[k+1]+=delta;d[k+2]+=delta
  }
 }
 if(bw)for(let k=0;k<d.length;k+=4)d[k]=d[k+1]=d[k+2]=d[k]<(shadow?201:157)?0:255
 ctx.putImageData(im,0,0);return out
}
// Score the alignment of text baselines using a projection of strong horizontal edges.
function textAngle(src,p){
 const c=geometry(src,{...p,tilt:0},690),w=c.width,h=c.height
 const d=c.getContext('2d').getImageData(0,0,w,h).data
 let xs=[],ys=[]
 for(let y=6;y<h-6;y++)for(let x=5;x<w-5;x++){
  let i=4*(y*w+x)
  if(d[i-4*w+1]-d[i+1]>38){xs.push(x-w/2);ys.push(y)}
 }
 c.width=1
 if(xs.length<Math.max(90,w*.45))return null
 const bins=new Uint32Array(h+2*w)
 function score(degrees){
  bins.fill(0);const slope=Math.tan(degrees*Math.PI/180)
  let sum=0
  for(let i=0;i<xs.length;i++){
   const slot=Math.round(ys[i]+xs[i]*slope)+w
   sum+=2*bins[slot]+1;bins[slot]++
  }
  return sum
 }
 let top=0,angle=0,total=0
 for(let a=-10;a<=10;a+=.5){
  const s=score(a);total+=s
  if(s>top){top=s;angle=a}
 }
 if(top<1.17*total/41)return null
 const center=angle
 for(let k=-4;k<=4;k++){
  const a=clamp(center+k/10,-10,10),s=score(a)
  if(s>top){top=s;angle=a}
 }
 return Math.round(angle*10)/10
}
