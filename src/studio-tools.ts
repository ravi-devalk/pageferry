import {ui} from './i18n/studio';
import type {Document,Field} from '../engine/content';
import {optimize} from './media';
type Api=<T>(path:string,body?:object)=>Promise<T>;
type Send=(type:string,data?:object)=>void;
function modal(title:string,markup:string){
  const dialog=document.createElement('dialog');
  dialog.className='studio-tool';
  dialog.setAttribute('aria-label',title);
  dialog.innerHTML=`<header><h2></h2><button class="quiet-button" type="button" data-dismiss>${ui("Close")}</button></header>`+markup+'<p role="status" data-info></p>';
  dialog.querySelector('h2')!.textContent=title;
  dialog.querySelector('button')!.onclick=()=>dialog.close();
  document.querySelector('.workbench')!.append(dialog);
  dialog.onclose=()=>dialog.remove();
  dialog.showModal();
  return dialog;
}

export function pageTree(docs:Document[],current:string,open:(id:string)=>void){
  const dialog=modal(ui("Pages"),`<input type="search" aria-label="${ui("Find a page")}" placeholder="${ui("Find a page or address")}"><nav aria-label="${ui("Website pages")}"></nav>`);
  dialog.classList.add('page-drawer');
  const search=dialog.querySelector('input')!;
  const tree=dialog.querySelector('nav')!;
  const groups=new Map<string,HTMLDetailsElement>();
  const entries: [Document,HTMLButtonElement][]=[];
  for(const doc of docs){
    const paths=doc.page?.split('/').filter(Boolean)??[];
    const group=paths[0];
    const nested=group && docs.some(d=>d.page?.startsWith('/'+group+'/')&&d.page!=='/'+group+'/');
    let parent:HTMLElement=tree;
    if(nested){
      if(!groups.has(group)){
        const details=document.createElement('details');
        const summary=document.createElement('summary');
        summary.textContent=group.replaceAll('-',' ');
        details.append(summary);groups.set(group,details);tree.append(details);
      }
      parent=groups.get(group)!;
      if(doc.id===current)(parent as HTMLDetailsElement).open=true;
    }
    const button=document.createElement('button');
    button.type='button';
    button.textContent=doc.label.split(' · ').at(-1)!;
    const hint=document.createElement('small');hint.textContent=doc.page??doc.file;
    button.append(hint);
    if(doc.id===current)button.setAttribute('aria-current','page');
    button.onclick=()=>{dialog.close();open(doc.id)};
    parent.append(button);entries.push([doc,button]);
  }
  if(![...groups.values()].some(d=>d.open))groups.values().next().value?.setAttribute('open','');
  search.oninput=()=>{
    const term=search.value.trim().toLowerCase();
    for(const [doc,btn] of entries)btn.hidden=![doc.label,doc.page,doc.file].join(' ').toLowerCase().includes(term);
    for(const group of groups.values()){
      group.hidden=!group.querySelector('button:not([hidden])');
      group.open=!!term||!!group.querySelector('[aria-current]');
    }
    dialog.querySelector('[data-info]')!.textContent=entries.some(([,b])=>!b.hidden)?'':ui("No matching pages.");
  };
  search.focus();
}

export function designer(field:Field,save:(settings:object)=>Promise<void>){
  const dialog=modal(ui("Field settings"),`
    <form><label class="stack-label">${ui("Field name")}<input required maxlength="80" name="label"></label>
    <p data-kind></p>
    <label><input type="checkbox" name="editable"> ${ui("Clients can edit this field")}</label>
    <label><input type="checkbox" name="required"> ${ui("Require a value")}</label>
    <label class="stack-label">${ui("Character limit")}<input name="max" type="number" min="1" placeholder="${ui("Default")}"></label>
    <p>${ui("These settings apply to this page. The website layout stays the same.")}</p>
    <button class="button button-blue" type="submit">${ui("Save field settings")}</button></form>`);
  const form=dialog.querySelector('form')!;
  const input=(key:string)=>form.elements.namedItem(key) as HTMLInputElement;
  input('label').value=field.label;
  dialog.querySelector('[data-kind]')!.textContent=`${ui("Source type ·")} `+ui(field.kind);
  input('editable').checked=!field.locked;
  input('required').checked=!!field.required;
  input('max').max=String(field.kind==='paragraph'?12000:field.kind==='text'?400:field.kind==='markdown'?100000:1500);
  if(field.max)input('max').value=String(field.max);
  form.onsubmit=async event=>{
    event.preventDefault();
    const submit=form.querySelector('button')!;
    submit.disabled=true;
    try{
      await save({field:field.id,label:input('label').value,locked:!input('editable').checked,required:input('required').checked,max:Number(input('max').value)});
      dialog.close();
    }catch(error){dialog.querySelector('[data-info]')!.textContent=(error as Error).message;}
    finally{submit.disabled=false;}
  };
  input('label').focus();
}

type Photo={url:string;name:string;folder:string;alt:string;site?:boolean};
export function library(api:Api,path:string,send:Send,targets:Field[],target:string,apply:(id:string,url:string,encoded?:string,alt?:string)=>void){
  const dialog=modal(ui("Media library"),`
    <p>${ui("Website photos and your private uploads. Files are published only when used on a published page.")}</p>
    <section class="library-tools">
    <label>${ui("Replace")}<select data-target></select></label>
    <label>${ui("Find photos")}<input type="search" placeholder="${ui("Name, folder or description")}"></label>
    <label>${ui("Upload folder")}<input maxlength="60" value="${ui("Uploads")}" data-folder></label>
    <label class="quiet-button">${ui("Upload photos")}<input type="file" accept="image/jpeg,image/png,image/webp" multiple></label>
    </section>
    <section class="photo-grid" aria-label="${ui("Photos")}"></section>
    <section data-crop hidden>
      <canvas width="360" height="240"></canvas>
      <label>${ui("Shape")}<select data-shape><option value="0">${ui("Original")}</option><option value="1">${ui("Square")}</option><option value="1.5">${ui("Landscape")}</option><option value="0.8">${ui("Portrait")}</option></select></label>
      <label>${ui("Zoom")}<input type="range" min="1" max="4" step=".05" value="1"></label>
      <label>${ui("Horizontal position")}<input type="range" min="0" max="100" value="50"></label>
      <label>${ui("Vertical position")}<input type="range" min="0" max="100" value="50"></label>
      <label>${ui("Description")}<input data-alt maxlength="300"></label>
      <p class="action-row"><button type="button" class="quiet-button" data-rotate>${ui("Rotate")}</button><button type="button" class="button button-blue" data-copy-photo>${ui("Save a copy")}</button><button type="button" class="quiet-button" data-cancel>${ui("Cancel")}</button></p>
    </section>`);
  dialog.classList.add('media-dialog');
  const q=<T extends HTMLElement=HTMLElement>(s:string)=>dialog.querySelector<T>(s)!;
  const info=q('[data-info]'), grid=q('.photo-grid'), targetSelect=q<HTMLSelectElement>('[data-target]');
  if(!targets.length)targetSelect.add(new Option(ui("No image fields on this page"),''));
  targets.forEach(f=>targetSelect.add(new Option(f.label,f.id,false,f.id===target)));
  const folder=q<HTMLInputElement>('[data-folder]'), search=q<HTMLInputElement>('[type=search]');
  const crop=q('[data-crop]'),canvas=q<HTMLCanvasElement>('canvas');
  const ranges=crop.querySelectorAll('input[type=range]') as NodeListOf<HTMLInputElement>;
  const shape=q<HTMLSelectElement>('[data-shape]'),alt=q<HTMLInputElement>('[data-alt]');
  const cache=new Map<string,string>();
  const pending=new Map<string,Map<boolean,(src:string)=>void>>();
  const fail=(e:unknown)=>{info.textContent=(e as Error).message};
  const source=async(item:Photo,large=false)=>{
    if(!item.site){
      if(!cache.has(item.url))cache.set(item.url,(await api<{photo:string}>(path,{action:'get',url:item.url})).photo);
      return ('data:image/'+(item.url.endsWith('.webp')?'webp':'jpeg')+';base64,')+cache.get(item.url);
    }
    return new Promise<string>((resolve,reject)=>{
      const timer=setTimeout(()=>reject(new Error(ui("Unlock the website preview to view its photos."))),12000);
      const requests=pending.get(item.url)??new Map();
      requests.set(large,(src:string)=>{clearTimeout(timer);requests.delete(large);resolve(src)});
      pending.set(item.url,requests);
      send('thumbnail',{url:item.url,large});
    });
  };
  const upload=async(file:File,description='')=>{
    const {url,encoded}=await optimize(file);
    await api(path,{url,photo:encoded,folder:folder.value.trim()||ui("Uploads"),name:file.name.slice(0,120),alt:description});
    cache.set(url,encoded);
  };
  let photos:Photo[]=[];
  let rotation=0,current:Photo,bitmap:HTMLImageElement;
  function draw(){
    const w=rotation%2?bitmap.height:bitmap.width,h=rotation%2?bitmap.width:bitmap.height;
    const ratio=Number(shape.value)||w/h,scale=Number(ranges[0].value);
    const cw=Math.min(w,h*ratio)/scale,ch=cw/ratio;
    const factor=Math.min(1,2000/Math.max(cw,ch));
    canvas.width=Math.max(1,Math.round(cw*factor));canvas.height=Math.max(1,Math.round(ch*factor));
    const ctx=canvas.getContext('2d')!;
    ctx.scale(factor,factor);
    ctx.translate(w/2-(w-cw)*Number(ranges[1].value)/100,h/2-(h-ch)*Number(ranges[2].value)/100);
    ctx.rotate(rotation*Math.PI/2);
    ctx.drawImage(bitmap,-bitmap.width/2,-bitmap.height/2);
  }
  async function edit(item:Photo){
    const img=new Image();
    img.src=await source(item,true);await img.decode();
    current=item;bitmap=img;rotation=0;shape.value='0';alt.value=item.alt;
    ranges.forEach((range,i)=>range.value=i?'50':'1');
    grid.hidden=true;crop.hidden=false;draw();
  }
  ranges.forEach(r=>r.oninput=draw);shape.onchange=draw;
  q('[data-rotate]').onclick=()=>{rotation=(rotation+1)%4;draw()};
  q('[data-cancel]').onclick=()=>{crop.hidden=true;grid.hidden=false};
  q('[data-copy-photo]').onclick=()=>canvas.toBlob(blob=>{
    if(blob)void upload(new File([blob],'crop-'+current.name.replace(/\.[^.]+$/,'')+'.jpg',{type:'image/jpeg'}),alt.value)
      .then(()=>{q('[data-cancel]').click();return load()}).catch(fail);
  },'image/jpeg',.94);
  const observer=new IntersectionObserver(entries=>{
    for(const entry of entries)if(entry.isIntersecting){
      const img=entry.target as HTMLImageElement;observer.unobserve(img);
      const item=photos[Number(img.dataset.index)];
      if(item)void source(item).then(src=>img.src=src).catch(fail);
    }
  },{root:dialog});
  dialog.addEventListener('close',()=>observer.disconnect());
  function render(){
    grid.replaceChildren();observer.disconnect();
    const term=search.value.trim().toLowerCase();
    photos.forEach((photo,index)=>{
      if(![photo.name,photo.folder,photo.alt].join(' ').toLowerCase().includes(term))return;
      const tile=document.createElement('article');
      const img=new Image();img.alt=photo.alt;img.dataset.index=String(index);
      const name=document.createElement('strong');name.textContent=photo.name;
      const group=document.createElement('small');group.textContent=photo.folder;
      tile.append(img,name,group);
      const action=(label:string,run:()=>Promise<void>)=>{
        const button=document.createElement('button');button.type='button';button.className='quiet-button';button.textContent=label;
        button.onclick=async()=>{button.disabled=true;try{await run()}catch(e){fail(e)}finally{button.disabled=false}};
        tile.append(button);
      };
      if(targets.length)action(ui("Use"),async()=>{
        if(!photo.site)await source(photo);
        apply(targetSelect.value,photo.url,photo.site?undefined:cache.get(photo.url),photo.alt);dialog.close();
      });
      action(ui("Crop"),()=>edit(photo));
      if(!photo.site)action(ui("Remove"),async()=>{
        if(!confirm(ui("Remove this private upload from your library? Published pages and saved drafts stay unchanged.")))return;
        await api(path,{action:'remove',url:photo.url});await load();
      });
      grid.append(tile);observer.observe(img);
    });
    info.textContent=grid.children.length?'':ui("No matching photos.");
  }
  async function load(){photos=await api<Photo[]>(path);render()}
  search.oninput=render;
  const picker=q<HTMLInputElement>('[type=file]');
  picker.onchange=async()=>{
    picker.disabled=true;
    try{
      for(const file of Array.from(picker.files??[])){info.textContent=`${ui("Uploading")} `+file.name;await upload(file)}
      search.value='';await load();
    }catch(e){fail(e)}
    finally{picker.disabled=false;picker.value=''}
  };
  info.textContent=ui("Loading photos…");void load().catch(fail);
  return (data:{url:string;large:boolean;photo:string})=>{
    if(dialog.open && typeof data.photo==='string' && data.photo.startsWith('data:image/jpeg;base64,'))pending.get(data.url)?.get(data.large)?.(data.photo);
  };
}
