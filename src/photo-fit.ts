import {localePrefix} from './i18n/studio';
export type Fit={width:number;height:number;cover:boolean};
export type Point={x:number;y:number};
const t=(n:string,e:string)=>localePrefix?n:e;
const clamp=(v:number,limit:number)=>Math.max(0,Math.min(v,limit));
export function framing(image:ImageBitmap,box?:Fit,point?:Point){
 const {width:w,height:h}=image;
 const canvas=document.createElement('canvas');
 canvas.width=canvas.height=96;
 const ctx=canvas.getContext('2d',{willReadFrequently:true})!;
 ctx.drawImage(image,0,0,96,96);
 const pixels=ctx.getImageData(0,0,96,96).data;
 const luma=(i:number)=>pixels[i*4]*.3+pixels[i*4+1]*.6+pixels[i*4+2]*.1;
 let energy=0,dx=0,dy=0,total=0;
 for(let y=1;y<95;y++)for(let x=1;x<95;x++){
   const i=y*96+x;
   const edge=Math.abs(4*luma(i)-luma(i-1)-luma(i+1)-luma(i-96)-luma(i+96));
   const weight=Math.min(edge,100)+1;
   energy+=edge*edge;dx+=x*weight;dy+=y*weight;total+=weight;
 }
 const focus=point??{x:dx/total/95,y:dy/total/95};
 const ratio=box?.cover?box.width/box.height:w/h;
 const width=Math.min(w,Math.round(h*ratio)),height=Math.min(h,Math.round(w/ratio));
 const left=clamp(Math.round(w*focus.x-width/2),w-width),top=clamp(Math.round(h*focus.y-height/2),h-height);
 const limit=box?Math.max(960,Math.min(2000,2*Math.max(box.width,box.height))):2000;
 const soft=energy/8836<35||!!box&&(width<box.width*.8||height<box.height*.8);
 return {width,height,left,top,focus,soft,limit,cropped:width<w-2||height<h-2};
}
export function adjustPhoto(file:File,point:Point,onPick:(point:Point)=>void){
 const popup=document.createElement('dialog'),info=document.createElement('p'),image=new Image(),cancel=document.createElement('button');
 info.textContent=t('Tik op het deel dat in beeld moet blijven.','Tap the part you want to keep in view.');
 popup.setAttribute('aria-label',info.textContent);
 image.src=URL.createObjectURL(file);image.alt=info.textContent;image.tabIndex=0;
 image.setAttribute('role','button');image.className='photo-focus';
 const indicator=document.createElement('i'),area=document.createElement('section');
 area.className='photo-target';area.append(image,indicator);
 function draw(){indicator.style.left=point.x*100+'%';indicator.style.top=point.y*100+'%'}
 draw();
 const pick=()=>{popup.close();onPick(point)};
 image.onclick=e=>{
  const r=image.getBoundingClientRect();
  point={x:clamp((e.clientX-r.left)/r.width,1),y:clamp((e.clientY-r.top)/r.height,1)};pick();
 };
 image.onkeydown=e=>{
  if(e.key==='Enter'||e.key===' '){e.preventDefault();return pick()}
  if(!e.key.startsWith('Arrow'))return;
  e.preventDefault();
  point={x:clamp(point.x+(e.key==='ArrowRight'?.05:e.key==='ArrowLeft'?-.05:0),1),y:clamp(point.y+(e.key==='ArrowDown'?.05:e.key==='ArrowUp'?-.05:0),1)};draw();
 };
 cancel.className='quiet-button';cancel.textContent=t('Annuleren','Cancel');cancel.onclick=()=>popup.close();
 popup.onclose=()=>{URL.revokeObjectURL(image.src);popup.remove()};
 popup.append(info,area,cancel);document.body.append(popup);popup.showModal();
}
