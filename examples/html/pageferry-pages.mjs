// Shared by the static generator, hosted site and approved Studio preview.
const escape = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function address(value,image=false) {
  if(typeof value!=='string'||/[\u0000-\u0020\u007f\\]/.test(value)||value.startsWith('//'))return '';
  return /^\/|^https:\/\//.test(value)||(!image&&/^(#|mailto:|tel:)/.test(value))?escape(value):'';
}
export function navigation(pages){
  return pages.filter(p=>p.nav&&/^[a-z][a-z0-9-]*$/.test(p.slug)).map(p=>'<a href="/pages/'+p.slug+'/">'+escape(p.title)+'</a>').join('');
}
export function renderPage(page,media={},edit=false){
  const hero=page.sections.findIndex(s=>s.kind==='hero');
  const title=hero>=0?'':'<h1 class="pf-title">'+escape(page.title)+'</h1>';
  return title+page.sections.map(({kind,data:d},i)=>{
    if(!['hero','text','split','photo','quote','action','question','divider'].includes(kind))return '';
    const h=i===hero?'h1':'h2';
    const heading=d.heading?'<'+h+'>'+escape(d.heading)+'</'+h+'>':'';
    const text=d.text?'<p>'+escape(d.text)+'</p>':'';
    const link=address(d.link);
    const button=d.button&&link?'<a class="pf-action" href="'+link+'">'+escape(d.button)+'</a>':'';
    const src=Object.hasOwn(media,d.image)?('data:image/'+(d.image.endsWith('.webp')?'webp':'jpeg')+';base64,')+escape(media[d.image]):address(d.image,true);
    const image=src?'<img src="'+src+'" alt="'+escape(d.alt)+'" loading="lazy">':'';
    const contents={
      hero:'<div>'+heading+text+button+'</div>'+image,
      split:'<div>'+heading+text+button+'</div>'+image,
      action:heading+text+button,
      text:heading+text,
      quote:'<blockquote>'+text+(d.by?'<cite>'+escape(d.by)+'</cite>':'')+'</blockquote>',
      question:'<details'+(edit?' open':'')+'><summary>'+escape(d.heading)+'</summary>'+text+'</details>',
      photo:'<figure>'+image+(d.caption?'<figcaption>'+escape(d.caption)+'</figcaption>':'')+'</figure>',
      divider:'<hr>'
    }[kind];
    const hint=edit&&!Object.values(d).some(Boolean)&&kind!=='divider'?(typeof document!=='undefined'&&document.documentElement.lang==='nl'?'<small>Klik om dit onderdeel te bewerken</small>':'<small>Click to edit this section</small>'):'';
    return '<section class="pf-section pf-'+kind+(image?' pf-illustrated':'')+'" data-pf-row="'+i+'"'+(edit?' tabindex="0"':'')+'>'+contents+hint+'</section>';
  }).join('');
}
if(typeof document!=='undefined'){
  const root=document.querySelector('[data-pf-canvas]');
  const trusted=root?.dataset.editor;
  if(root&&trusted&&parent!==window&&(!document.querySelector('[data-pf-static]')||location.pathname.replace(/\/$/,'')==='/pages/preview')){
    const send=(type,extra={})=>parent.postMessage({pageferryBuilder:1,type,...extra},trusted);
    let editing=false;
    addEventListener('message',e=>{
      if(e.source!==parent||e.origin!==trusted||e.data?.pageferryBuilder!==1)return;
      const msg=e.data;
      if(msg.type==='hello')return send('ready');
      if(msg.type!=='paint')return;
      editing=msg.edit;
      root.innerHTML=renderPage(msg.page,msg.media,editing);
      const selected=root.children;
      for(const row of selected)if(row.dataset.pfRow===String(msg.index)){
        if(editing)row.setAttribute('data-selected','');
        if(msg.reveal)row.scrollIntoView({block:'nearest'});
      }
    });
    function choose(event){
      const row=event.target.closest('[data-pf-row]');
      if(event.target.closest('a,form')||(editing&&row))event.preventDefault();
      if(editing&&row)send('select',{index:Number(row.dataset.pfRow)});
    }
    document.addEventListener('click',choose,true);
    document.addEventListener('keydown',e=>{if(editing&&['Enter',' '].includes(e.key))choose(e);});
    send('ready');
  } else if(document.querySelector('[data-pf-static]')){
    const nav=document.querySelector('[data-pf-nav]');
    fetch('/content/pageferry-pages.json').then(r=>r.json()).then(({pages})=>{
      if(nav)nav.innerHTML=navigation(pages);
      if(!root)return;
      const page=pages.find(p=>location.pathname.replace(/\/$/,'')==='/pages/'+p.slug);
      if(!page){root.textContent='Page not found.';return;}
      document.title=page.title;
      const meta=document.createElement('meta');
      meta.name='description';meta.content=page.description;document.head.append(meta);
      root.innerHTML=renderPage(page);
    }).catch(()=>{if(root)root.textContent='This page could not be loaded.';});
  }
}
