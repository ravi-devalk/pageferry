import {ui} from './i18n/studio';
import type {Field,Values} from '../engine/content';

export function seoPanel(root:HTMLElement, fields:Field[], values:()=>Values,site:string){
  const metadata=fields.filter(f=>f.id.startsWith('pf-seo-'));
  if(!metadata.length)return ()=>{};
  const group=document.createElement('details');
  group.className='seo-panel';
  group.innerHTML=`<summary>${ui("SEO and sharing")}</summary>
    <p class="field-help">${ui("The canonical URL tells search engines which address to show. It does not move your page.")}</p>
    <section class="seo-result"><small></small><strong></strong><p></p></section>
    <section class="seo-social"><img hidden alt=""><strong></strong><p></p></section>`;
  root.querySelector('.edit-fields')!.prepend(group);
  for(const f of metadata){
    const row=root.querySelector<HTMLElement>('[data-row="'+f.id+'"]')!;
    group.append(row);
    if(f.id==='pf-seo-robots'){
      const input=row.querySelector('input')!;
      input.hidden=true;
      const select=document.createElement('select');
      select.setAttribute('aria-label',ui('Indexing'));
      const options=[['',ui('Use site default')],['index,follow',ui('Allow indexing')],['noindex',ui('Keep out of search results')]];
      for(const [v,label] of options)select.add(new Option(label,v));
      select.onchange=()=>{input.value=select.value;input.dispatchEvent(new Event('input',{bubbles:true}))};
      input.after(select);
    }
    row.querySelector('input')?.addEventListener('focus',()=>{group.open=true});
  }
  root.querySelector('[data-search]')?.addEventListener('input',()=>{
    if(metadata.some(f=>!root.querySelector<HTMLElement>('[data-row="'+f.id+'"]')?.hidden))group.open=true;
  });
  const result=group.querySelector<HTMLElement>('.seo-result')!;
  const social=group.querySelector<HTMLElement>('.seo-social')!;
  function render(){
    const v=(key:string)=>values()['pf-seo-'+key]||'';
    const select=group.querySelector('select');
    if(select){
      if(![...select.options].some(o=>o.value===v('robots')))select.add(new Option(v('robots'),v('robots')));
      select.value=v('robots');
      const input=group.querySelector<HTMLInputElement>('#edit-pf-seo-robots')!;
      select.disabled=input.disabled||input.readOnly;
    }
    result.querySelector('small')!.textContent=v('canonical')||site;
    result.querySelector('strong')!.textContent=v('title')||ui('Page title');
    result.querySelector('p')!.textContent=v('description')||ui('Search description');
    social.querySelector('strong')!.textContent=v('social')||v('title');
    social.querySelector('p')!.textContent=v('summary')||v('description');
    const img=social.querySelector('img')!;
    img.hidden=true;
    if(v('image')&&group.open)try{
      const url=new URL(v('image'),site||location.origin);
      if(url.protocol==='https:'&&url.origin===new URL(site||location.origin).origin){
        img.referrerPolicy='no-referrer';
        if(img.src!==url.href)img.src=url.href;
        img.hidden=false;
        img.onerror=()=>{img.hidden=true};
      }
    }catch{}
  }
  group.ontoggle=render;
  return render;
}

export function firstSteps(root:HTMLElement){
  const guide=document.createElement('aside');
  guide.className='first-steps';
  guide.setAttribute('aria-live','polite');
  const steps=[
    ['.edit-fields',ui('Select text in the preview or edit a field in the panel.')],
    ['[data-save]',ui('Save a draft to keep your changes private. You can come back later.')],
    ['[data-publish]',ui('Choose Publish to review your changes. The next confirmation sends them to the website.')],
    ['[data-history]',ui('History lets you restore an earlier version as a draft.')]
  ];
  let pos=0;
  function show(){
    root.querySelectorAll('.tour-focus').forEach(el=>el.classList.remove('tour-focus'));
    if(pos>=steps.length){guide.remove();return}
    const [target,message]=steps[pos];
    root.querySelector(target)?.classList.add('tour-focus');
    guide.innerHTML=`<strong>${pos+1} / ${steps.length}</strong><p>${message}</p><button class="quiet-button" type="button">${ui('Skip tour')}</button><button type="button" class="button button-blue">${pos===steps.length-1?ui('Done'):ui('Next')}</button>`;
    guide.querySelector('button')!.onclick=()=>{pos=steps.length;show()};
    guide.querySelector<HTMLButtonElement>('.button')!.onclick=()=>{pos++;show()};
  }
  root.append(guide);
  show();
}
