import { paintCanvas } from './renderAssets'
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
export const PI=Math.PI
export function seeded(seed:number){return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)}
export const smooth=(a:number,b:number,t:number)=>{const f=T.MathUtils.clamp((t-a)/(b-a),0,1);return f*f*(3-2*f)}
export function group(parent:T.Object3D,x=0,y=0,z=0){let g=new T.Group();parent.add(g);g.position.set(x,y,z);return g}
const materials=new Map<string,T.MeshStandardMaterial>()
export function mat(c:string){
 if(!materials.has(c))materials.set(c,new T.MeshStandardMaterial({color:c,roughness:.82}))
 return materials.get(c)!
}
export function mesh(parent:T.Object3D,geo:T.BufferGeometry,m:string|T.Material,x=0,y=0,z=0){
 let obj=new T.Mesh(geo,typeof m==='string'?mat(m):m);obj.position.set(x,y,z);obj.castShadow=obj.receiveShadow=true;parent.add(obj);return obj
}
const cube=new T.BoxGeometry(),round=new T.CylinderGeometry(1,1,1,20)
export function box(p:T.Object3D,m:string|T.Material,x:number,y:number,z:number,w:number,h:number,d:number){
 let o=mesh(p,cube,m,x,y,z);o.scale.set(w,h,d);return o
}
export function cyl(p:T.Object3D,m:string|T.Material,x:number,y:number,z:number,r:number,h:number){let o=mesh(p,round,m,x,y,z);o.scale.set(r,h,r);return o}
// Batch only static siblings. Animated parent groups retain their pivots.
export function batch(g:T.Group){
 let subsets=new Map<T.Material,T.BufferGeometry[]>()
 for(const o of [...g.children]){
 if(!(o instanceof T.Mesh)||!o.geometry.attributes.uv||o.material.transparent)continue
 o.updateMatrix()
 // Keep shared corners indexed instead of expanding every triangle into three vertices.
 const geo=o.geometry.clone().applyMatrix4(o.matrix)
 if(!geo.index)geo.setIndex(Array.from({length:geo.attributes.position.count},(_,i)=>i))
 geo.clearGroups()
 if(!subsets.has(o.material)) subsets.set(o.material,[])
 subsets.get(o.material)!.push(geo);g.remove(o)
 }
 for(const [m,geos] of subsets){const combined=mergeGeometries(geos);mesh(g,combined,m);geos.forEach(geo=>geo.dispose())}
}
export function texture(kind:'oak'|'stone'|'grass'|'soil'){
 const canvas=paintCanvas();canvas.width=canvas.height=512
 const ctx=canvas.getContext('2d')!,data=ctx.createImageData(512,512),rng=seeded(23)
 for(let i=0;i<512**2;i++){
 const x=i%512,y=i>>9
 let v=214+rng()*36+6*Math.sin((x+y)*.061)
 if(kind==='oak')v-=14*Math.sin(y*.71+Math.sin(x*.025)*3)+rng()*12+(y%64<2?50:0)
 else if(kind==='grass'||kind==='soil')v-=rng()*48+10*Math.cos(x*.037)*Math.sin(y*.025)
 else if(y%128===0||x%256===0)v-=22
 const j=i*4
 data.data[j]=data.data[j+1]=data.data[j+2]=v
 data.data[j+3]=255
 }
 ctx.putImageData(data,0,0)
 const map=new T.CanvasTexture(canvas);map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(kind==='oak'?2:4,kind==='grass'?5:3);map.anisotropy=4;return map
}