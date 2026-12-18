import {renderPage} from '../engine/canvas.mjs';
import {ui,localePrefix} from './i18n/studio';
import { blocks, limits, pagePath, problems, prefix, validSlug, imagePaths, type BuiltPage, type Section, type Builder, type Kind } from '../engine/sections';
import { optimize, type Media } from './media';

type Options={demo:boolean;project:string;name:string;site?:string;config:Builder;api:<T>(path:string,data?:object)=>Promise<T>;back:string};
type Entry={slug:string;title:string;draft:boolean;published:boolean};
type RecordData={values:{page:string};media?:Media;revision:string;base:string;configSha:string};
type Open={values:{page:string};sha:string;configSha:string;draft:RecordData|null;preview:string|null};
type DemoData={live?:RecordData;draft?:RecordData};
const esc=(v:string)=>v.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const root=document.querySelector<HTMLElement>('#studio')!;
const el=<T extends HTMLElement=HTMLElement>(s:string)=>root.querySelector<T>(s)!;
const btn=(s:string)=>el<HTMLButtonElement>(s);
const read=(slug:string):DemoData=>JSON.parse(localStorage.getItem('pf-example-'+slug)||'{}');
const label:Record<string,string>={heading:ui("Heading"),text:ui("Text"),image:ui("Photo URL"),alt:ui("Photo description"),caption:ui("Caption"),link:ui("Button destination"),button:ui("Button label"),by:ui("Attribution")};
const mark:Record<Kind,string>={hero:'M3 5h18v14H3zM6 9h6m-6 4h4m4-5h4v8h-4z',text:'M4 5h16M4 10h16M4 15h13M4 20h8',photo:'M3 4h18v16H3zM3 18l6-6 4 4 4-6 4 6M8 8h1',split:'M3 6h8v12H3zM14 7h7m-7 5h7m-7 5h5',action:'M3 7h18v10H3zM8 12h8',quote:'M9 5Q3 8 3 16v2h6v-6H5M20 5q-6 3-6 11v2h6v-6h-4',question:'M7 8a5 5 0 1 1 8 4q-3 2-3 4m0 3v1',divider:'M3 12h18'};
const icon=(k:Kind)=>`<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${mark[k]}"/></svg>`;
const slugify=(v:string)=>v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').slice(0,50).replace(/^-|-$/g,'');
const empty=(title:string,slug:string):BuiltPage=>({slug,title,description:'',nav:true,sections:[]});
const keyFor=(o:Options)=>o.demo?`${localePrefix}/admin/?demo=1&builder=1`:`${localePrefix}/admin/?project=`+encodeURIComponent(o.project)+'&builder=1';
const endpoint=(o:Options)=>'/api/projects/'+encodeURIComponent(o.project);
function message(error:unknown){return error instanceof Error?error.message:ui("Please try again.")}
function demoList(){
  const pages:Entry[]=[];
  for(const key of Object.keys(localStorage).filter(k=>k.startsWith('pf-example-'))){
    const slug=key.slice('pf-example-'.length);
    if(!validSlug(slug))continue;
    const record=read(slug);
    const page=record.draft||record.live;
    if(page)pages.push({slug,title:JSON.parse(page.values.page).title,draft:!!record.draft,published:!!record.live});
  }
  return pages;
}
export async function builder(o:Options){
  const pages=o.demo?demoList():await o.api<Entry[]>(endpoint(o)+'/pages');
  const current=new URLSearchParams(location.search).get('page');
  root.removeAttribute('aria-busy');
  root.dataset.state='ready';
  if(current&&validSlug(current)&&pages.some(p=>p.slug===current))return edit(o,current);
  const templates:[string,Kind[]][]=[[ui("Start blank"),[]],[ui("Simple page"),['hero','text']],[ui("Story"),['hero','text','quote','text']],[ui("Services"),['hero','split','action']],[ui("FAQ"),['text','question','question']]];
  const available=templates.filter(([,types])=>types.every(type=>o.config.sections.includes(type)));
  root.innerHTML=`<section class="studio-panel pages-hub">
    <a class="quiet-link" href="${esc(o.back)}">${ui("← Back to editor")}</a>
    <div class="page-heading"><h1>${ui("Pages")}</h1><button class="button button-blue" data-new>${ui("New page +")}</button></div>
    <p>${esc(o.name)} · ${o.demo?ui("Example pages stay in this browser."):ui("Each page has its own private draft.")}</p>
    ${pages.length?`<ul class="line-list">${pages.map(p=>`<li><a href="${esc(keyFor(o))}&amp;page=${esc(p.slug)}"><strong>${esc(p.title)}</strong><span>${esc(pagePath(p.slug))}</span><span class="item-end">${p.draft?ui("Draft"):ui("Published")} →</span></a></li>`).join('')}</ul>`:`<p>${ui("Create your first page from a template or start blank.")}</p>`}
    <dialog aria-labelledby="create-heading"><h2 id="create-heading">${ui("New page")}</h2><form>
      <label class="stack-label" for="new-title">${ui("Page title")}</label><input id="new-title" required maxlength="100" placeholder="${ui("About us")}">
      <label class="stack-label" for="new-slug">${ui("Page address")}</label><input id="new-slug" required maxlength="50" autocapitalize="off" spellcheck="false">
      <small class="field-help" data-address></small>
      <label class="stack-label" for="new-template">${ui("Starting point")}</label><select id="new-template">${available.map(([name],i)=>`<option value="${i}">${name}</option>`).join('')}</select>
      <p data-template></p><p role="alert"></p>
      <div class="action-row"><button type="button" class="quiet-button" data-cancel>${ui("Cancel")}</button><button type="submit" class="button button-blue">${ui("Create page")}</button></div>
    </form></dialog></section>`;
  const dialog=el<HTMLDialogElement>('dialog');
  const title=el<HTMLInputElement>('#new-title'),slug=el<HTMLInputElement>('#new-slug'),template=el<HTMLSelectElement>('#new-template');
  const describe=()=>{el('[data-address]').textContent=(o.site||'')+pagePath(slug.value||'…');el('[data-template]').textContent=available[template.selectedIndex][1].map(k=>ui(blocks[k].label)).join(' · ')||ui("Choose your own sections.");};
  let custom=false;
  title.oninput=()=>{if(!custom)slug.value=slugify(title.value);describe();};
  slug.oninput=()=>{custom=!!slug.value;describe();};
  template.onchange=describe;
  btn('[data-new]').onclick=()=>{describe();dialog.showModal();};
  btn('[data-cancel]').onclick=()=>dialog.close();
  el('form').onsubmit=async e=>{
    e.preventDefault();
    const page=empty(title.value.trim(),slug.value.trim());
    const error=el('[role=alert]');
    if(pages.some(p=>p.slug===page.slug)){error.textContent=ui("That address is taken. Choose another.");return;}
    const issue=problems(page,false)[0];
    if(issue){error.textContent=ui(issue.message);return;}
    page.sections=available[template.selectedIndex][1].map(kind=>({kind,data:kind==='hero'?{heading:page.title}:{} as Record<string,string>}));
    const submit=btn('[type=submit]');
    submit.disabled=true;
    try{await edit(o,page.slug,page);}
    catch(err){error.textContent=message(err);submit.disabled=false;}
  };
}

async function edit(o:Options,slug:string,created?:BuiltPage){
  const api=endpoint(o)+'/documents/'+prefix+slug;
  const demo=o.demo?read(slug):{};
  const opened:Open=o.demo?{values:demo.live?.values||{page:''},draft:demo.draft||null,sha:demo.live?.revision||'new',preview:null,configSha:'example'}:await o.api(api);
  if(created&&(opened.values.page||opened.draft))throw new Error(ui("The address is already in use. Reopen Pages."));
  if(opened.draft&&(!opened.draft.values||opened.draft.configSha!==opened.configSha))throw new Error(ui("The available sections changed. Ask the owner to check the saved draft."));
  let page:BuiltPage=created||JSON.parse((opened.draft?.values||opened.values).page);
  let live=opened.values.page;
  let revision=opened.draft?.revision;
  let base=opened.sha;
  let stale=!!opened.draft&&opened.draft.base!==base;
  let saved=opened.draft?.values.page??live;
  const media:Media={...demo.live?.media,...opened.draft?.media};
  let selected=page.sections.length?0:-1;
  let busy=false,ready=false,preview=false,locked=false;
  const past:string[]=[],future:string[]=[];
  const home=keyFor(o);
  history.replaceState(null,'',home+'&page='+slug);
  document.title=page.title+' | Pageferry';
  root.innerHTML=`<section class="workbench builder" aria-label="${ui("Page builder")}">
    <header class="editor-strip">
      <div class="toolbar">
        <div class="toolbar-title"><a class="quiet-link" href="${esc(home)}">${ui("← Pages")}</a><span class="toolbar-separator"></span><h1></h1><button type="button" class="quiet-button" data-jump>${ui("Preview")}</button></div>
        <div class="toolbar-actions">
          <button type="button" class="quiet-button" data-undo>${ui("Undo")}</button><button type="button" class="quiet-button" data-redo>${ui("Redo")}</button>
          <button type="button" class="quiet-button" data-save>${ui("Save draft")}</button><button type="button" class="button button-accent" data-publish>${o.demo?ui("Try publishing"):ui("Publish")}</button>
        </div>
      </div>
      <div class="workspace-feedback"><span data-state role="status"></span><span data-notice role="status"></span><a class="text-link" data-receipt hidden target="_blank" rel="noopener">${ui("View commit")}</a><span class="demo-banner">${o.demo?`${ui("Example only ·")} `:''}${esc(pagePath(slug))}</span></div>
    </header>
    <div class="work-area">
      <div class="preview-panel">
        <div class="preview-bar" tabindex="-1"><strong>${esc(o.name)}</strong><div class="preview-actions"><button class="quiet-button" data-mobile aria-pressed="false">${ui("Mobile")}</button><button class="quiet-button" data-preview aria-pressed="false">${ui("Full preview")}</button></div></div>
        <div class="frame-stage"><iframe title="${ui("Page preview")}" referrerpolicy="no-referrer"></iframe></div>
        <p class="preview-help" data-help>${ui("Opening the preview…")}</p>
      </div>
      <aside class="edit-panel" aria-label="${ui("Page settings and sections")}">
        <p class="state-message" data-conflict hidden>${ui("The published page changed. Review it before replacing it with your draft.")} <button class="quiet-button" data-compare>${ui("Compare versions")}</button></p>
        <details data-options><summary>${ui("Page settings")}</summary>
          <label class="stack-label" for="page-name">${ui("Page title")}</label><input id="page-name" maxlength="100">
          <label class="stack-label" for="page-description">${ui("Search description")}</label><textarea rows="3" maxlength="220" id="page-description"></textarea>
          <label class="nav-check"><input type="checkbox" id="page-nav"> ${ui("Show in navigation")}</label>
        </details>
        <div class="panel-top"><h2>${ui("Sections")}</h2><button class="quiet-button" data-add>${ui("Add section +")}</button></div>
        <ol class="outline" aria-label="${ui("Section order")}"></ol>
        <section data-settings></section>

      </aside>
    </div>
    <dialog data-library aria-labelledby="library-title"><h2 id="library-title">${ui("Add a section")}</h2>
      <ul class="library">${o.config.sections.map(k=>`<li><button data-kind="${k}">${icon(k)}${ui(blocks[k].label)}</button></li>`).join('')}</ul>
      <form method="dialog"><button class="quiet-button">${ui("Cancel")}</button></form></dialog>
    <dialog data-review aria-labelledby="review-title"><h2 id="review-title"></h2><p data-destination></p><ol class="review-list"></ol>
      <div class="action-row"><button class="quiet-button" data-close>${ui("Go back")}</button><button class="button button-blue" data-confirm>${ui("Publish")}</button></div></dialog>
  </section>`;
  const frame=el<HTMLIFrameElement>('iframe');
  const origin=opened.preview?new URL(opened.preview).origin:location.origin;
  const notice=(v:string)=>el('[data-notice]').textContent=v;
  const snapshot=()=>JSON.stringify(page);
  const files=()=>Object.fromEntries(imagePaths(page).filter(url=>Object.hasOwn(media,url)).map(url=>[url,media[url]]));
  const options=el<HTMLDetailsElement>('[data-options]');
  const name=el<HTMLInputElement>('#page-name'),description=el<HTMLTextAreaElement>('#page-description'),nav=el<HTMLInputElement>('#page-nav');
  const panel=el('[data-settings]');
  const library=el<HTMLDialogElement>('[data-library]'),review=el<HTMLDialogElement>('[data-review]');
  const send=(type:string,data={})=>frame.contentWindow?.postMessage({pageferryBuilder:1,type,...data},origin);
  function paint(reveal=false){
    if(!ready)return;
    if(!opened.preview){
      const canvas=frame.contentDocument?.querySelector<HTMLElement>('[data-pf-canvas]');
      if(!canvas)return;
      canvas.innerHTML=renderPage(page,files(),!preview);
      const row=canvas.querySelector('[data-pf-row="'+selected+'"]');
      if(!preview)row?.setAttribute('data-selected','');
      if(reveal)row?.scrollIntoView({block:'nearest'});
      return;
    }
    send('paint',{page,media:files(),edit:!preview,index:selected,reveal});
  }
  const help=el('[data-help]');
  frame.onload=()=>send('hello');
  window.addEventListener('message',e=>{
    if(!opened.preview||e.origin!==origin||e.source!==frame.contentWindow||e.data?.pageferryBuilder!==1)return;
    if(e.data.type==='login-required'){
      clearTimeout(connectionTimer);
      ready=false;
      help.textContent=ui("Enter the website password in the preview to continue.");
      return;
    }
    if(e.data.type==='ready'){
      ready=true;
      help.textContent=opened.preview||o.demo?ui("Select a section on the page to edit it."):ui("Content preview · Connect the website preview for its own design.");
      paint();
    }
    const i=e.data.index;
    if(e.data.type==='select'&&!busy&&!locked&&!preview&&Number.isInteger(i)&&i>=0&&i<page.sections.length)choose(i,true);
  });
  if(opened.preview){
    frame.setAttribute('sandbox','allow-scripts allow-same-origin');
    frame.src=opened.preview;
  }else{
    frame.setAttribute('sandbox','allow-same-origin');
    frame.onload=()=>{
      const doc=frame.contentDocument;
      if(!doc?.querySelector('[data-pf-canvas]'))return;
      function select(event:Event){
        const target=event.target as Element;
        const row=target.closest?.('[data-pf-row]');
        if(target.closest?.('a,form')||(!preview&&row))event.preventDefault();
        const i=Number(row?.getAttribute('data-pf-row'));
        if(row&&!preview&&!busy&&!locked&&Number.isInteger(i)&&i>=0&&i<page.sections.length)choose(i,true);
      }
      doc.addEventListener('click',select,true);
      doc.addEventListener('keydown',e=>{if(!preview&&['Enter',' '].includes(e.key))select(e)});
      ready=true;
      help.textContent=o.demo?ui("Select a section on the page to edit it."):ui("Content preview · Connect the website preview for its own design.");
      paint();
    };
    frame.srcdoc=`<!doctype html><html lang="${localePrefix?'nl':'en'}"><meta charset="utf-8"><link rel="stylesheet" href="/pageferry-pages.css">${o.demo?'<link rel="stylesheet" href="/pageferry-orchard.css">':''}<header>${esc(o.name)}</header><main data-pf-canvas></main></html>`;
  }
  const connectionTimer=setTimeout(()=>{if(!ready)help.textContent=ui("Preview unavailable. Check /pages/preview/ and frame permissions. You can still save a draft.");},4500);
  let autoTimer=0,touched=false,pending:Promise<void>|undefined;
  function sync(){
    clearTimeout(autoTimer);
    if(touched&&!locked&&!busy&&!stale&&!pending&&snapshot()!==saved&&!problems(page,false).length){
      autoTimer=window.setTimeout(()=>void save().catch(e=>{touched=false;notice(message(e));}).finally(sync),1500);
    }
    if(locked){
      for(const button of root.querySelectorAll('button'))button.disabled=true;
      el('[data-state]').textContent=ui("Published");
      return;
    }
    const dirty=snapshot()!==saved;
    el('h1').textContent=page.title||ui("Untitled page");
    el('[data-state]').textContent=busy?ui("Working…"):stale?ui("Needs review"):dirty?ui("Unsaved changes"):revision?ui("Draft saved."):ui("Published version");
    el('[data-state]').dataset.dirty=String(dirty);
    el('[data-conflict]').hidden=!stale;
    btn('[data-undo]').disabled=busy||!past.length;
    btn('[data-redo]').disabled=busy||!future.length;
    btn('[data-save]').disabled=busy||stale||!dirty;
    btn('[data-publish]').disabled=busy||stale||snapshot()===live;
    btn('[data-add]').disabled=busy||page.sections.length>=30;
    el('.edit-panel').inert=busy;
  }
  let group='',time=0;
  function remember(key=''){
    touched=true;
    if(!key||key!==group||performance.now()-time>650||future.length){
      past.push(snapshot());
      if(past.length>50)past.shift();
    }
    group=key;time=performance.now();future.length=0;notice('');
    el('[data-receipt]').hidden=true;
  }
  function restore(from:string[],to:string[]){
    if(busy||!from.length)return;
    to.push(snapshot());page=JSON.parse(from.pop()!);
    group='';notice('');selected=Math.min(selected,page.sections.length-1);render();
  }
  btn('[data-undo]').onclick=()=>restore(past,future);
  btn('[data-redo]').onclick=()=>restore(future,past);
  name.oninput=()=>{remember('title');page.title=name.value;sync();paint();};
  description.oninput=()=>{remember('description');page.description=description.value;sync();};
  nav.onchange=()=>{remember();page.nav=nav.checked;sync();};
  function showPreview(){
    const bar=el('.preview-bar');
    bar.focus({preventScroll:true});
    bar.scrollIntoView({block:'start'});
    paint(true);
  }
  function showAddedSection(index:number){
    const mobile=matchMedia('(max-width: 50rem)').matches;
    choose(index,!mobile);
    if(mobile)showPreview();
  }
  function choose(index:number,focus=false){
    selected=index;
    render();
    if(focus){
      const target=panel.querySelector<HTMLElement>('input,textarea,button');
      target?.focus({preventScroll:true});
      target?.scrollIntoView({block:'center'});
    }
  }
  function move(from:number,to:number){
    if(busy||from===to||from<0||to<0||from>=page.sections.length||to>=page.sections.length)return;
    remember();page.sections.splice(to,0,page.sections.splice(from,1)[0]);choose(to);
    el('[data-row="'+to+'"] .select-row').focus({preventScroll:true});
    notice(`${ui("Section moved to position")} `+(to+1)+'.');
  }
  function outline(){
    const list=el('.outline');
    list.innerHTML=page.sections.map(({kind},i)=>`<li data-row="${i}" class="${i===selected?'current':''}">
      <span class="handle" draggable="true" aria-hidden="true" title="${ui("Drag to reorder")}">⠿</span>
      <button class="select-row" aria-pressed="${selected===i}">${icon(kind)}<span>${i+1}. ${ui(blocks[kind].label)}</span></button>
      <button aria-label="${ui("Move section")} ${i+1} ${ui("up")}" ${i?'':'disabled'}>↑</button><button aria-label="${ui("Move section")} ${i+1} ${ui("down")}" ${i===page.sections.length-1?'disabled':''}>↓</button>
    </li>`).join('');
    if(!page.sections.length)list.innerHTML=`<li>${ui("Start by adding a section above.")}</li>`;
    let drag=-1;
    list.querySelectorAll<HTMLElement>('[data-row]').forEach((row,i)=>{
      const [select,up,down]=row.querySelectorAll('button');
      select.onclick=()=>choose(i,true);up.onclick=()=>move(i,i-1);down.onclick=()=>move(i,i+1);
      const handle=row.querySelector<HTMLElement>('.handle')!;
      handle.ondragstart=e=>{drag=i;e.dataTransfer!.effectAllowed='move';e.dataTransfer!.setData('text/plain',String(i));};
      handle.ondragend=()=>{drag=-1;list.querySelectorAll('.drop').forEach(l=>l.classList.remove('drop'));};
      row.ondragover=e=>{if(drag>=0){e.preventDefault();row.classList.add('drop');}};
      row.ondragleave=()=>row.classList.remove('drop');
      row.ondrop=e=>{e.preventDefault();row.classList.remove('drop');move(drag,i);drag=-1;};
      handle.onpointerdown=e=>{
        if(e.pointerType==='mouse')return;
        handle.setPointerCapture(e.pointerId);
        let to=i;
        handle.onpointermove=event=>{
          const hit=document.elementFromPoint(event.clientX,event.clientY)?.closest<HTMLElement>('[data-row]');
          if(!hit||!list.contains(hit))return;
          list.querySelectorAll('.drop').forEach(l=>l.classList.remove('drop'));
          hit.classList.add('drop');to=Number(hit.dataset.row);
        };
        handle.onpointerup=()=>{list.querySelectorAll('.drop').forEach(l=>l.classList.remove('drop'));move(i,to);};
        handle.onpointercancel=()=>{list.querySelectorAll('.drop').forEach(l=>l.classList.remove('drop'));};
      };
    });
  }
  function render(){
    name.value=page.title;description.value=page.description;nav.checked=page.nav;
    outline();
    const item=page.sections[selected];
    panel.innerHTML='';
    if(item){
      panel.innerHTML=`<h3>${ui(blocks[item.kind].label)}</h3>`+blocks[item.kind].fields.map(key=>{
        const attr=`id="part-${key}" maxlength="${limits[key]}" data-key="${key}"`;
        return `<label class="stack-label" for="part-${key}">${label[key]}</label>`+(key==='text'?`<textarea rows="5" ${attr}></textarea>`:`<input ${attr} ${['link','image'].includes(key)?'inputmode="url"':''}>`)+(key==='image'?`<input id="builder-file" type="file" accept="image/jpeg,image/png,image/webp" hidden><button class="quiet-button" data-upload>${ui("Upload photo")}</button>`:'');
      }).join('')+`<div class="action-row"><button type="button" class="quiet-button" data-clone ${page.sections.length>=30?'disabled':''}>${ui("Duplicate")}</button><button type="button" class="quiet-button" data-remove>${ui("Remove section")}</button></div>`;
      panel.querySelectorAll<HTMLInputElement|HTMLTextAreaElement>('[data-key]').forEach(input=>{
        const key=input.dataset.key!;
        input.value=item.data[key]||'';
        input.oninput=()=>{remember(selected+'-'+key);item.data[key]=input.value;paint();sync();};
      });
      const file=panel.querySelector<HTMLInputElement>('#builder-file');
      if(file){
        btn('[data-upload]').onclick=()=>file.click();
        file.onchange=async()=>{
          const first=file.files?.[0];file.value='';
          if(!first||busy)return;
          busy=true;sync();notice(ui("Preparing photo…"));
          try{
            const {url,encoded}=await optimize(first);
            const test=structuredClone(page);
            test.sections[selected].data.image=url;
            const paths=[...new Set(imagePaths(test))];
            const size=paths.reduce((sum,key)=>sum+(key===url?encoded.length:media[key]?.length||0),0);
            if(size>1200000||paths.filter(k=>k===url||Object.hasOwn(media,k)).length>10)throw new Error(ui("Use up to 10 new photos and 900 KB per publication."));
            remember();media[url]=encoded;item.data.image=url;
            el<HTMLInputElement>('#part-image').value=url;
            notice(ui("Photo ready. Add a description."));paint();
          }catch(e){notice(message(e));}finally{busy=false;sync();}
        };
      }
      btn('[data-clone]').onclick=()=>{remember();page.sections.splice(selected+1,0,structuredClone(item));showAddedSection(selected+1);};
      btn('[data-remove]').onclick=()=>{remember();page.sections.splice(selected,1);choose(Math.min(selected,page.sections.length-1));notice(ui("Section removed. Undo to bring it back."));btn('[data-add]').focus();};
    }
    sync();paint(true);
  }
  btn('[data-add]').onclick=()=>library.showModal();
  library.querySelectorAll<HTMLButtonElement>('[data-kind]').forEach(b=>b.onclick=()=>{
    if(page.sections.length>=30)return;
    const kind=b.dataset.kind as Kind;
    remember();library.close();
    page.sections.splice(selected+1,0,{kind,data:kind==='hero'?{heading:page.title}:{}});
    showAddedSection(selected+1);
  });
  const narrow=btn('[data-mobile]');
  narrow.onclick=()=>narrow.setAttribute('aria-pressed',String(frame.classList.toggle('phone-preview')));
  const full=btn('[data-preview]');
  function toggle(){
    preview=!preview;
    el('.work-area').classList.toggle('expanded',preview);
    el('.edit-panel').hidden=preview;
    full.textContent=preview?ui("Back to editing"):ui("Full preview");
    full.setAttribute('aria-pressed',String(preview));paint();
  }
  full.onclick=toggle;
  btn('[data-jump]').onclick=showPreview;
  function check(publish:boolean){
    const issue=problems(page,publish)[0];
    if(!issue)return true;
    if(preview)toggle();
    if(issue.index!==undefined)choose(issue.index);
    else if(issue.field!=='sections')options.open=true;
    const selector=issue.index!==undefined?'#part-'+issue.field:issue.field==='sections'?'[data-add]':issue.field==='description'?'#page-description':'#page-name';
    const target=el(selector);target.focus({preventScroll:true});target.scrollIntoView({block:'center'});
    notice(ui(issue.message));return false;
  }
  async function save(){
    while(pending)await pending;
    if(saved===snapshot()&&revision)return;
    pending=writeDraft();
    try{await pending;}finally{pending=undefined;}
  }
  async function writeDraft(){
    const values={page:snapshot()};
    const data={values,media:files(),base,configSha:opened.configSha,previous:revision};
    if(o.demo){
      const current=read(slug);
      if(current.draft?.revision!==revision||(current.live?.revision||'new')!==base)throw new Error(ui("The example changed in another tab. Reload it first."));
      const next=crypto.randomUUID();
      localStorage.setItem('pf-example-'+slug,JSON.stringify({...current,draft:{...data,revision:next}}));
      revision=next;
    }else{
      const result=await o.api<{revision:string}>(api+'/draft',data);
      revision=result.revision;
    }
    saved=values.page;group='';
  }
  async function run(fn:()=>Promise<void>){
    if(busy)return;busy=true;sync();notice('');
    try{await fn();}catch(e){notice(message(e));}finally{busy=false;sync();}
  }
  btn('[data-save]').onclick=()=>{if(check(false))void run(save);};
  function showReview(conflict:boolean){
    const old:BuiltPage|null=live?JSON.parse(live):null;
    el('#review-title').textContent=conflict?ui("Review the newer page"):old?ui("Publish your changes?"):ui("Publish a new page?");
    el('[data-destination]').textContent=(o.demo?`${ui("This example stays in your browser.")} `:conflict?`${ui("Compare before keeping your draft.")} `:`${ui("This sends this page to GitHub. Your host handles deployment.")} `)+(o.site||'')+pagePath(slug);
    const list=el('.review-list');list.replaceChildren();
    function row(title:string,before:string,after:string){
      if(before===after)return;
      const li=document.createElement('li');
      const heading=document.createElement('strong');heading.textContent=title;li.append(heading);
      for(const [key,value] of [[ui("Published"),before],[ui("Draft"),after]]){
        if(!old&&key===ui("Published"))continue;
        const p=document.createElement('p'),label=document.createElement('strong');
        label.textContent=key;p.append(label,value||'—');li.append(p);
      }
      list.append(li);
    }
    row(ui("Page title"),old?.title||'',page.title);
    row(ui("Search description"),old?.description||'',page.description);
    row(ui("Navigation"),old?old.nav?ui("Shown"):ui("Hidden"):'',page.nav?ui("Shown"):ui("Hidden"));
    const describe=(s?:Section)=>s?[ui(blocks[s.kind].label),...blocks[s.kind].fields.map(k=>s.data[k]?label[k]+': '+s.data[k]:'').filter(Boolean)].join('\n'):'';
    for(let i=0;i<Math.max(old?.sections.length||0,page.sections.length);i++)row(`${ui("Section")} `+(i+1),describe(old?.sections[i]),describe(page.sections[i]));
    btn('[data-confirm]').textContent=conflict?ui("Keep my draft"):ui("Publish");
    review.showModal();review.scrollTop=0;
  }
  btn('[data-compare]').onclick=()=>showReview(true);
  btn('[data-publish]').onclick=()=>{if(check(true))showReview(false);};
  btn('[data-close]').onclick=()=>review.close();
  btn('[data-confirm]').onclick=()=>{
    review.close();
    if(stale){stale=false;saved='';sync();notice(ui("Review and save the draft again."));return;}
    void run(async()=>{
      if(pending||saved!==snapshot()||!revision)await save();
      if(o.demo){
        const current=read(slug);
        if(!current.draft||current.draft.revision!==revision||(current.live?.revision||'new')!==base)throw new Error(ui("The example changed. Reload it first."));
        localStorage.setItem('pf-example-'+slug,JSON.stringify({live:current.draft}));
        base=revision!;
      }else{
        const result=await o.api<{url:string}>(api+'/publish',{revision});
        const receipt=el<HTMLAnchorElement>('[data-receipt]');receipt.href=result.url;receipt.hidden=false;
      }
      live=snapshot();saved=live;revision=undefined;

      past.length=future.length=0;
      notice(o.demo?ui("Example published in this browser."):ui("Commit published to GitHub."));
      if(!o.demo){
        try{
          const next=await o.api<Open>(api);
          if(next.values.page!==live||next.configSha!==opened.configSha)throw new Error();
          base=next.sha;
        }catch{
          locked=true;
          notice(`${ui("Published.")} `);
          const reload=document.createElement('a');
          reload.href=location.href;reload.textContent=ui("Reload the latest version");
          el('[data-notice]').append(reload);
          el('.edit-panel').setAttribute('hidden','');
          el('.work-area').classList.add('expanded');
          el('[data-conflict]').removeAttribute('hidden');
          full.disabled=true;
        }
      }
    });
  };
  window.addEventListener('beforeunload',event=>{if(snapshot()!==saved||busy)event.preventDefault();});
  window.addEventListener('keydown',event=>{
    if(root.querySelector('dialog[open]'))return;
    if(event.key==='Escape'&&preview)toggle();
    if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='s'){
      event.preventDefault();btn('[data-save]').click();
    }
  });
  render();
  if(!page.sections.length)btn('[data-add]').focus({preventScroll:true});
}
