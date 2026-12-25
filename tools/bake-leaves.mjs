// Build two variations from intact leaves in the existing Island Tree atlas.
import sharp from 'sharp'
let seed=1234
const rng=()=> (seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296
const image=await sharp('public/coast/leaves.webp').ensureAlpha().raw().toBuffer()
const leaves=[]
for(const [x,y,w,h] of [[6,19,71,171],[112,55,54,165]]){
 const out=Buffer.alloc(w*h*4)
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const src=((j+y)*512+x+i)*4,k=(j*w+i)*4
  const lum=image[src+1]
  if(lum<18||image[src+3]<30)continue
  out[k]=Math.min(255,image[src]*1.56)
  out[k+1]=Math.min(255,lum*1.87)
  out[k+2]=Math.min(255,image[src+2]*1.45+lum*.47)
  out[k+3]=image[src+3]
 }
 leaves.push(await sharp(out,{raw:{width:w,height:h,channels:4}}).png().toBuffer())
}
const layers=[]
for(let n=0;n<2;n++){
 let stems='<svg width="384" height="384" xmlns="http://www.w3.org/2000/svg"><g stroke="#675030" fill="none" stroke-width="3"><path d="M192 384 Q190 210 191 45"/>'
 for(let j=0;j<12;j++){
  const side=j%2?1:-1,y=360-23*j
  const dx=side*(97+30*rng()-j*4),dy=-64-rng()*30
  stems+='<path d="M190 '+y+' l'+dx+' '+dy+'"/>'
  for(let i=0;i<8;i++){
   const t=.22+i*.106,angle=side*(i%2?78:14)+rng()*34-17
   const x=190+t*dx+side*(i%2?18:-5),z=y+t*dy-(i%2?0:24)
   const {data,info}=await sharp(leaves[(i+j+n)%2]).resize(30+Math.floor(rng()*15),64+Math.floor(32*rng()),{fit:'fill'}).modulate({brightness:.7+rng()*.75}).rotate(angle,{background:'#0000'}).png().toBuffer({resolveWithObject:true})
   layers.push({input:data,left:384*n+Math.max(1,Math.min(383-info.width,Math.round(x-info.width/2))),top:Math.max(1,Math.min(383-info.height,Math.round(z-info.height/2)))})
  }
 }
 layers.unshift({input:Buffer.from(stems+'</g></svg>'),left:n*384,top:0})
}
const atlas=await sharp({create:{width:768,height:384,channels:4,background:'#0000'}}).composite(layers).png().toBuffer()
await sharp(atlas).resize(640).webp({quality:89}).toFile('public/coast/branches.webp')