(() => {
  const parentWindow = window.parent;
  const source = document.currentScript;
  const configuredEditor = source?.dataset.pageferryEditor;
  const editor = configuredEditor === 'self' ? location.origin : configuredEditor;
  // Only a local data file supplies public styles. Never execute values as code.
  const path=location.pathname.replace(/\/+$/,'')||'/';
  const hex=v=>typeof v==='string'&&/^#[a-f0-9]{6}$/i.test(v);
  const family=v=>typeof v==='string'&&/^[\p{L}\p{N} _-]{1,60}$/u.test(v);
  const logoSelector='img[data-pageferry-logo],header img[alt*="logo" i],header img[src*="logo" i],.brand img,.logo img';
  const buttons='button:not([disabled]),a[role="button"],a.button,a.btn,a.cta,a[class*="button" i],a[class*="cta" i],input[type="submit"]';
  const converted=new Map();
  let pixel;
  const getColor=v=>{
    // Convert wide-gamut CSS colors once to the opaque sRGB palette Studio stores.
    if(/^(?:oklch|oklab|lch|lab|color)\(/.test(v)){
      if(converted.has(v))return converted.get(v);
      try{
        if(!pixel){
          const canvas=document.createElement('canvas');canvas.width=canvas.height=1;
          pixel=canvas.getContext('2d',{willReadFrequently:true});
        }
        pixel.clearRect(0,0,1,1);
        pixel.fillStyle='transparent';pixel.fillStyle=v;pixel.fillRect(0,0,1,1);
        const [r,g,b,a]=pixel.getImageData(0,0,1,1).data;
        const value=a===255?getColor('rgb('+r+', '+g+', '+b+')'):'';
        converted.set(v,value);return value;
      }catch{return ''}
    }
    const m=/^rgba?\((\d+), (\d+), (\d+)(?:, 1)?\)$/.exec(v);
    return m?'#'+m.slice(1).map(n=>Number(n).toString(16).padStart(2,'0')).join(''):'';
  };
  const top=map=>[...map.entries()].sort((a,b)=>b[1]-a[1]).slice(0,16).map(entry=>entry[0]);
  const fontName=s=>s.fontFamily.split(',')[0].trim().replace(/["']/g,'');
  function detect(){
    const colors=new Map(),fonts=new Map(),samples={};
    const tally=(m,v)=>{if(v)m.set(v,(m.get(v)||0)+1)};
    const seen=new Set();
    for(const node of [document.body,...document.querySelectorAll('h1,h2,h3,p,a,header,section,main,footer,button,[data-pageferry-field]')]){
      if(!node||seen.has(node)||seen.size>=300)continue;
      seen.add(node);
      const s=getComputedStyle(node);
      if(s.display==='none')continue;
      const font=fontName(s),color=getColor(s.color),background=getColor(s.backgroundColor);
      if(family(font))tally(fonts,font);
      tally(colors,color);tally(colors,background);
      const key=node.matches(buttons)?'button':node.matches('h1,h2,h3')?'heading':node.matches('p')?'body':null;
      if(key&&!samples[key]&&node.getBoundingClientRect().width>1)samples[key]={font,size:s.fontSize,line:s.lineHeight,color,background,radius:s.borderRadius};
    }
    return {colors:top(colors),fonts:top(fonts),samples,logo:!!document.querySelector(logoSelector)};
  }
  let css,marks=[],draftStyle,known,applied;
  function paintTheme(theme){
    if(!theme||typeof theme!=='object')return;
    css?.remove();marks.forEach(undo=>undo());marks=[];
    const b=theme.brand||{};
    const rows=[];
    const rule=(sel,name,v)=>{if(v)rows.push(sel+'{'+name+':'+v+'!important}')};
    const font=v=>family(v)?(/^(system-ui|sans-serif|monospace|serif|cursive|fantasy|ui-serif|ui-sans-serif)$/i.test(v)?v:'"'+v+'"'):'';
    const color=v=>hex(v)?v:'';
    const px=(v,min,max)=>typeof v==='string'&&Number(v)>=min&&Number(v)<=max?Number(v)+'px':'';
    const heads='h1,h2,h3,h4,h5,h6',body='body,p,li,blockquote,label,input,textarea,select,button';
    rule(heads,'font-family',font(b.headingFont));rule(body,'font-family',font(b.bodyFont));
    rule('h1','font-size',px(b.headingSize,20,120));rule('body,p,li','font-size',px(b.bodySize,12,28));
    rule('body,p,li','line-height',Number(b.line)>=1&&Number(b.line)<=2?String(Number(b.line)):'');
    rule('html,body','background-color',color(b.background));rule('body,p,li','color',color(b.ink));
    rule(heads,'color',color(b.secondary));rule('a','color',color(b.primary));
    rule(buttons,'border-radius',px(b.radius,0,99));
    if(b.button==='outline'||b.button==='plain'){
      rule(buttons,'background','transparent');rule(buttons,'color',color(b.primary)||'inherit');
      rule(buttons,'border',b.button==='plain'?'none':'0.12em solid currentColor');
    }else if(hex(b.primary)){
      rule(buttons,'background',b.primary);
      const luminance=[1,3,5].map(i=>parseInt(b.primary.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
      rule(buttons,'color',luminance[0]*.2126+luminance[1]*.7152+luminance[2]*.0722>.179?'black':'white');
    }else if(b.button==='solid'){
      rule(buttons,'background',color(b.ink)||'CanvasText');rule(buttons,'color',color(b.background)||'Canvas');
    }
    for(const [id,f] of Object.entries(theme.fields||{})){
      if(!/^[a-z0-9][a-z0-9_-]{0,59}$/i.test(id)||!f)continue;
      const sel=':root [data-pageferry-field="'+id+'"]';
      rule(sel,'font-family',font(f.font));rule(sel,'color',color(f.color));rule(sel,'background-color',color(f.background));
      for(const [k,name,allowed] of [['bold','font-weight',['normal','bold']],['italic','font-style',['normal','italic']],['underline','text-decoration',['underline','none']],['align','text-align',['left','right','center']]]){
        if(allowed.includes(f[k]))rule(sel,name,f[k]);
      }
    }
    if(rows.length){
      css=document.createElement('style');css.textContent=rows.join('\n');document.head.append(css);
    }
    for(const node of document.querySelectorAll('[data-pageferry-field]')){
      const size=theme.fields?.[node.getAttribute('data-pageferry-field')]?.size;
      if(!['small','normal','large'].includes(size))continue;
      const prior=node.style.getPropertyValue('font-size'),priority=node.style.getPropertyPriority('font-size');
      const value=parseFloat(getComputedStyle(node).fontSize)*({small:.85,normal:1,large:1.25})[size];
      node.style.setProperty('font-size',Math.max(12,value)+'px','important');
      marks.push(()=>node.style.setProperty('font-size',prior,priority));
    }
    const asset=v=>typeof v==='string'&&(/^\/pageferry-media\/[a-f0-9]{64}\.(?:jpg|webp)$/.test(v)||parentWindow!==window&&/^data:image\/(?:jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v));
    const swap=(el,k,v)=>{const prev=el.getAttribute(k);if(v)el.setAttribute(k,v);else el.removeAttribute(k);marks.push(()=>prev===null?el.removeAttribute(k):el.setAttribute(k,prev))};
    if(asset(b.logo)){
      const logos=[...document.querySelectorAll(logoSelector)];
      if(!logos.length&&document.querySelector('header')){
        const img=new Image();img.height=40;img.alt='';document.querySelector('header').prepend(img);logos.push(img);marks.push(()=>img.remove());
      }
      for(const img of logos){swap(img,'srcset','');swap(img,'src',b.logo)}
    }
    if(asset(b.icon)){
      const link=document.createElement('link');link.rel='icon';link.href=b.icon;document.head.append(link);marks.push(()=>link.remove());
    }
  }
  // Identify runs of sibling sections and repeated content, never controls or forms.
  let catalog,activeLayout={},layoutDraft=false;
  const unsafe='form,iframe,script,style,object,embed,canvas,input,textarea,select,dialog,template,video,audio';
  function parts(root){
    const slots=[];
    for(const n of [root,...root.querySelectorAll('h1,h2,h3,h4,p,strong,summary,li,small,a,img,[data-pageferry-field]')]){
      if(n.matches('img'))slots.push([n,'image'],[n,'alt']);
      if(n.matches('a[href]'))slots.push([n,'link']);
      if(!n.children.length&&n.textContent.trim()&&!n.matches('svg *,[aria-hidden=true]'))slots.push([n,'text']);
    }
    return slots;
  }
  function discover(){
    if(catalog)return catalog;
    catalog=[];
    const parents=document.querySelectorAll('main,main :is(section,article,ul,ol,div,dl),.orchard,[data-pageferry-sections]');
    for(const parent of parents){
      const top=parent.matches('main,.orchard,[data-pageferry-sections]');
      let nodes=[];
      function flush(){
        const originals=nodes;nodes=[];
        if(!originals.length||originals.length>40||catalog.length>=40||(!top&&originals.length<2))return;
        const signature=originals.map(n=>[n.tagName,n.classList[0],n.id,n.querySelector('[data-pageferry-field]')?.dataset.pageferryField,n.dataset.pageferryField].join(':')).join('|');
        let hash=2166136261;
        for(const c of signature)hash=Math.imul(hash^c.charCodeAt(0),16777619);
        const key='g-'+(hash>>>0).toString(36);
        if(catalog.some(g=>g.key===key))return;
        const rows=originals.map((node,i)=>{
          const label=node.querySelector('h1,h2,h3,h4,summary strong,summary')?.textContent||node.textContent;
          const values={};
          parts(node).forEach(([el,kind],j)=>{
            const value=kind==='text'?el.textContent.trim():el.getAttribute(kind==='link'?'href':kind==='image'?'src':'alt')||'';
            if(value.length<=4000&&j<80)values[kind+'-'+j]=value;
          });
          return {source:'r'+i,label:label.trim().replace(/\s+/g,' ').slice(0,75),values};
        });
        const title=top?'':(parent.closest('section,article')?.querySelector('h2,h3')?.textContent||rows[0].label).trim().slice(0,60);
        catalog.push({key,title,top,originals,rows,templates:originals.map(n=>n.cloneNode(true)),reset:null});
      }
      for(const node of parent.children){
        const valid=!node.querySelector('button,header nav,nav,footer,.orchard-header')&&node.matches(top?'section,article,.orchard-body,[data-pageferry-section]':'article,details,li,section,div[class],a[class]')&&
          !node.querySelector(unsafe)&&!node.hidden&&!node.closest('nav,footer,header,[hidden]')&&
          (node.querySelector('[data-pageferry-field],h1,h2,h3,h4,summary')||node.matches('[data-pageferry-field]'));
        if(!valid){flush();continue}
        if(!top&&nodes.length&&(nodes[0].tagName!==node.tagName||nodes[0].classList[0]!==node.classList[0]))flush();
        nodes.push(node);
      }
      flush();
    }
    return catalog;
  }
  function makeCopy(template,data){
    const node=template.cloneNode(true);
    parts(node).forEach(([el,kind],i)=>{
      const value=data[kind+'-'+i];
      if(typeof value!=='string')return;
      if(kind==='text'){el.textContent=value;return}
      if(kind==='alt'){el.alt=value;return}
      if(!value||/[\s\\]/.test(value)||value.startsWith('//'))return;
      try{
        const u=new URL(value,location.origin);
        if(u.username||u.password||!(u.protocol==='https:'||u.origin===location.origin||kind==='link'&&['mailto:','tel:'].includes(u.protocol)))return;
        if(kind==='link')el.setAttribute('href',value);
        else{el.removeAttribute('srcset');el.setAttribute('src',value)}
      }catch{}
    });
    for(const el of [node,...node.querySelectorAll('*')]){
      for(const attr of [...el.attributes])if(/^(id$|on|data-pageferry|aria-labelledby|aria-controls|aria-describedby|autofocus)/i.test(attr.name))el.removeAttribute(attr.name);
    }
    node.dataset.pfCopy='';return node;
  }
  function rearrange(layout){
    activeLayout=layout||{};
    if(!catalog&&!Object.keys(activeLayout).length)return;
    const groups=discover();
    for(const g of [...groups].reverse()){g.reset?.();g.reset=null}
    for(const g of groups){
      const rows=activeLayout[g.key];
      if(!Array.isArray(rows)||!rows.length||rows.length>60||!g.originals.every(n=>n.isConnected))continue;
      const parent=g.originals[0].parentNode;
      if(!g.originals.every(n=>n.parentNode===parent))continue;
      const ordered=rows.map(row=>{
        if(row&&typeof row.title==='string'&&g.top){
          const section=document.createElement('section');
          section.className=g.originals[0].classList.contains('wrap')?'wrap':'';
          for(const [tag,value] of [['h2',row.title],['p',row.text]])if(value){const el=document.createElement(tag);el.textContent=value;section.append(el)}
          return section;
        }
        const i=g.rows.findIndex(r=>r.source===row?.source);
        return i<0?null:row.copy?makeCopy(g.templates[i],row.copy):g.originals[i];
      });
      if(ordered.includes(null)||new Set(ordered).size!==ordered.length)continue;
      const markers=g.originals.map(n=>{const m=document.createComment('pf');n.replaceWith(m);return m});
      markers[0].after(...ordered);
      g.reset=()=>{ordered.forEach(n=>n.remove());markers.forEach((m,i)=>m.replaceWith(g.originals[i]))};
    }
  }
  function outline(){
    const links=[...document.links].filter(a=>a.origin===location.origin);
    const broken=links.filter(a=>a.pathname===location.pathname&&a.hash&&!document.getElementById(a.hash.slice(1))).map(a=>a.hash.slice(0,100));
    const missing=[...document.images].filter(img=>!img.hasAttribute('alt')).map(img=>img.src.split('/').pop().split('?')[0].slice(0,70));
    return {title:document.title.slice(0,200),description:document.querySelector('meta[name=description]')?.content.slice(0,500)||'',headings:document.querySelectorAll('h1').length,links:links.length,broken:broken.slice(0,15),missing:missing.slice(0,15)};
  }
  const published=configuredEditor==='self'?Promise.resolve(null):fetch('/pageferry-theme.json',{redirect:'error',cache:'no-cache'}).then(r=>r.ok&&r.headers.get('content-type')?.includes('json')?r.json():null).catch(()=>null);
  const loaded=document.readyState==='loading'?new Promise(resolve=>document.addEventListener('DOMContentLoaded',resolve,{once:true})):Promise.resolve();
  Promise.all([published,loaded]).then(([theme])=>{
    if(parentWindow!==window)known=detect();
    if(!layoutDraft)rearrange(theme?.layouts?.[path]);
    applied=theme?.version===1?{brand:theme.brand,fields:theme.pages?.[path]}:{};
    if(draftStyle||theme?.version===1)paintTheme(draftStyle||applied);
  });
  if (parentWindow === window || !editor) return;
  let editorOrigin;
  try { editorOrigin = new URL(editor).origin; } catch { return; }
  if (editor !== editorOrigin) return;
  let connected = false;
  let visible = true;
  let active, editing, pending;
  let designing=false;
  let kinds=new Map();
  let locked=new Set();
  const mapped = new Set();
  const original = new Map();

  function send(type, message = {}) {
    parentWindow.postMessage({ pageferry: 1, type, ...message }, editorOrigin);
  }

  function fieldId(node) { return node.getAttribute('data-pageferry-field'); }

  // Read only the original public markup. Never attach the draft bridge in a verification frame.
  if(new URLSearchParams(location.search).has('pf_verify')){
    const report=()=>{
      const items=[];
      for(const node of document.querySelectorAll('[data-pageferry-field]')){
        if(items.length>=500)break;
        const id=fieldId(node);
        if(node.tagName==='IMG'){
          if(node.complete && node.naturalWidth)items.push({id,kind:'image',value:node.getAttribute('src')});
        }else if(!/^(SCRIPT|STYLE|TITLE|IFRAME|OBJECT|INPUT|TEXTAREA)$/i.test(node.tagName)){
          if(node.tagName==='A')items.push({id,kind:'link',value:node.getAttribute('href')||''});
          if(!node.childElementCount){
            for(const kind of ['text','paragraph'])items.push({id,kind,value:node.textContent});
          }
        }
      }
      for(const [key,selector,attribute] of [
        ['title','title',''],['description','meta[name="description"]','content'],
        ['canonical','link[rel="canonical"]','href'],['robots','meta[name="robots"]','content'],
        ['social','meta[property="og:title"]','content'],['summary','meta[property="og:description"]','content'],
        ['image','meta[property="og:image"]','content']
      ]){
        const el=document.head.querySelector(selector);
        items.push({id:'pf-seo-'+key,kind:key==='canonical'||key==='image'?'link':'text',value:(attribute?el?.getAttribute(attribute):el?.textContent)||''});
      }
      send('public-fields',{path:location.pathname,items});
    };
    function checkPublicFields(){
      // Content loaders may attach this script after window.load, while a photo is still loading.
      for(const img of document.querySelectorAll('img[data-pageferry-field]')){
        if(!img.complete)img.addEventListener('load',report,{once:true});
      }
      report();
    }
    if(document.readyState==='complete')checkPublicFields();
    else window.addEventListener('load',checkPublicFields,{once:true});
    return;
  }

  function repaint(node, selected) {
    const state = original.get(node);
    const highlight = selected || node.matches(':hover, :focus-visible');
    node.style.outline = highlight ? 'medium solid CanvasText' : state.outline;
    node.style.outlineOffset = highlight ? '0.15rem' : state.offset;
  }

  function map(fields) {
    kinds = new Map(fields);
    for (const node of document.querySelectorAll('[data-pageferry-field]')) {
      const kind = kinds.get(fieldId(node));
      if (!kind || locked.has(fieldId(node)) || mapped.has(node)) continue;
      if ((kind === 'image' && node.tagName !== 'IMG') || (kind === 'link' && node.tagName !== 'A')) continue;
      if ((kind === 'text' || kind === 'paragraph') && (node.childElementCount || /^(SCRIPT|STYLE|TITLE|IFRAME|OBJECT)$/i.test(node.tagName))) continue;
      mapped.add(node);
      original.set(node, { outline: node.style.outline, offset: node.style.outlineOffset, cursor: node.style.cursor, tabindex: node.getAttribute('tabindex') });
      node.setAttribute('tabindex', '0');
      node.style.cursor = 'pointer';
      for (const event of ['pointerenter', 'pointerleave', 'focus', 'blur']) {
        node.addEventListener(event, () => {
          if (visible && connected) repaint(node, node === active);
        });
      }
      repaint(node, false);
    }
    send('mapped', { count: mapped.size });
  }

  function activate(target) {
    const node = target instanceof Element ? target.closest('[data-pageferry-field]') : null;
    return node && mapped.has(node) ? node : null;
  }

  function choose(node) {
    if (active) repaint(active, false);
    repaint(node, true);
    active = node;
    send('select', { id: fieldId(node) });
  }

  let direct=false;
  function selectableImage(node){
    const box=node.getBoundingClientRect();
    return {id:fieldId(node),width:Math.round(box.width),height:Math.round(box.height),cover:getComputedStyle(node).objectFit==='cover'};
  }
  function editable(node) {
    return visible && !designing && !locked.has(fieldId(node)) && ['text','paragraph'].includes(kinds.get(fieldId(node)));
  }
  function begin(node) {
    if (!editable(node) || editing===node) return;
    clearTimeout(pending);
    editing?.blur();
    editing=node;
    const before=node.textContent;
    const spell=node.getAttribute('spellcheck');
    node.setAttribute('spellcheck','true');
    const id=fieldId(node);
    const previous=node.getAttribute('contenteditable');
    const sendText=()=>{
      let value=(kinds.get(id)==='text'?node.textContent:node.innerText).replace(/\r/g,'');
      if(kinds.get(id)==='text')value=value.replace(/\n/g,' ');
      const limit=kinds.get(id)==='text'?400:12000;
      if(value.length>limit){value=value.slice(0,limit);node.textContent=value;}
      send('inline',{id,value});
    };
    node.setAttribute('contenteditable','plaintext-only');
    node.style.cursor='text';
    node.addEventListener('input',sendText);
    node.addEventListener('blur',()=>{
      node.removeEventListener('input',sendText);
      if(previous===null)node.removeAttribute('contenteditable');
      else node.setAttribute('contenteditable',previous);
      node.style.cursor=visible?'pointer':original.get(node).cursor;
      if(spell===null)node.removeAttribute('spellcheck');else node.setAttribute('spellcheck',spell);
      editing=null;
      send('inline-end',{id});
    },{once:true});
    const key=e=>{
      if(e.isComposing)return;
      if(e.key==='Escape'){ e.preventDefault();node.textContent=before;send('inline',{id,value:before});node.blur(); }
      if(e.key==='Enter'&&(kinds.get(id)==='text'||e.ctrlKey||e.metaKey)){e.preventDefault();node.blur();}
    };
    node.addEventListener('keydown',key);
    node.addEventListener('blur',()=>node.removeEventListener('keydown',key),{once:true});
    node.focus({preventScroll:true});
    window.getSelection()?.selectAllChildren(node);
  }
  document.addEventListener('dblclick',event=>{
    const node=activate(event.target);
    if(node && editable(node) && !event.target.closest('[data-pageferry-navigate]')){
      event.preventDefault();begin(node);
    }
  },true);
  function dropTarget(event){
    const node=activate(event.target);
    return node && visible && !designing && !locked.has(fieldId(node)) && kinds.get(fieldId(node))==='image' ? node : null;
  }
  document.addEventListener('dragover',e=>{if(dropTarget(e))e.preventDefault();},true);
  document.addEventListener('drop',e=>{
    if(!connected)return;
    e.preventDefault();
    const node=dropTarget(e),file=e.dataTransfer?.files[0];
    if(node&&file)send('drop',{id:fieldId(node),file});
  },true);
  document.addEventListener('click', event => {
    if (!connected) return;
    const node = activate(event.target);
    if(node && node===editing){if(node.closest('a,button'))event.preventDefault();return;}
    clearTimeout(pending);
    if(node && designing){event.preventDefault();event.stopImmediatePropagation();choose(node);return;}
    const link = event.target instanceof Element && event.target.closest('a[href]');
    if (link && (!node || !visible || link.hasAttribute('data-pageferry-navigate'))) {
      event.preventDefault();
      event.stopImmediatePropagation();
      const url = new URL(link.href, location.href);
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname && url.hash) {
        document.getElementById(url.hash.slice(1))?.scrollIntoView();
      } else send('navigate', { path: url.pathname });
      return;
    }
    if (!node && event.target instanceof Element && event.target.closest('button[type="button"][aria-expanded][aria-controls]')) return;
    if (node || (event.target instanceof Element && event.target.closest('a, button, input, select, textarea'))) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
    if(node && visible && !locked.has(fieldId(node))){
      if(direct&&editable(node)){
        begin(node);
        send('editing',{id:fieldId(node)});
      }else if(direct&&kinds.get(fieldId(node))==='image'){
        const picker=document.createElement('input');
        picker.type='file';picker.accept='image/jpeg,image/png,image/webp';
        picker.onchange=()=>{
          const file=picker.files[0];
          if(file)send('drop',{...selectableImage(node),file});
        };
        picker.click();
        choose(node);
      }else if(editable(node)){
        if(event.detail>=2)begin(node);
        else pending=setTimeout(()=>choose(node),290);
      }else choose(node);
    }
  }, true);
  document.addEventListener('keydown', event => {
    if (!visible || !connected || editing) return;
    const selected=activate(event.target);
    if(event.key==='F2' && selected){event.preventDefault();begin(selected);return;}
    if(![' ', 'Enter'].includes(event.key))return;
    if (event.key === 'Enter' && event.target instanceof Element && event.target.matches('a[data-pageferry-navigate]')) return;
    const node = activate(event.target);
    if (!node) return;
    event.preventDefault();
    choose(node);
  }, true);
  document.addEventListener('submit', event => {
    if (connected) event.preventDefault();
  }, true);

  function update(data) {
    if (typeof data.value !== 'string' || typeof data.id !== 'string') return;
    for (const node of mapped) {
      if (fieldId(node) !== data.id || node===editing) continue;
      if (data.kind === 'image' || data.kind === 'link') {
        if (/[\u0000-\u0020\u007f\\]/u.test(data.value) || data.value.startsWith('//')) continue;
        const attribute = data.kind === 'image' ? 'src' : 'href';
        if (!data.value) { node.removeAttribute(attribute); continue; }
        if (data.kind === 'image' && typeof data.image === 'string' && data.image.length <= 600000 && /^[A-Za-z0-9+/]+={0,2}$/.test(data.image)) {
          node.removeAttribute('srcset');
          node.src = ('data:image/'+(data.value.endsWith('.webp')?'webp':'jpeg')+';base64,') + data.image;
          continue;
        }
        let url;
        try { url = new URL(data.value, document.baseURI); } catch { continue; }
        if (data.kind === 'image' && (url.protocol === 'https:' || url.origin === location.origin) && !url.username && !url.password) {
          if (node.getAttribute('src') === data.value) continue;
          node.removeAttribute('srcset');
          node.setAttribute(attribute, url.href);
        }
        if (data.kind === 'link' && ['https:', 'mailto:', 'tel:'].includes(url.protocol)) node.setAttribute(attribute, url.href);
      } else {
        node.textContent = data.value;
      }
    }
  }

  window.addEventListener('message', event => {
    if (event.source !== parentWindow || event.origin !== editorOrigin || event.data?.pageferry !== 1) return;
    const data = event.data;
    if (data.type === 'hello' && Array.isArray(data.fields)) {
      if(!connected&&source?.hasAttribute('data-pageferry-focus')){
        const focus=document.createElement('link');
        focus.rel='stylesheet';focus.href='/pageferry-focus.css';document.head.append(focus);
      }
      if(!connected&&document.body)discover();
      connected = true;
      direct=data.direct===true;
      locked=new Set(data.locked||[]);
      map(data.fields);
      loaded.then(()=>send('photo-sizes',{sizes:[...mapped].filter(n=>n.tagName==='IMG').map(selectableImage)}));
      loaded.then(()=>{known??=detect();send('brand-info',known)});
    }
    if(connected&&data.type==='inspect-page'){
      loaded.then(()=>send('page-outline',{groups:discover().map(({key,title,top,rows})=>({key,title,top,rows})),seo:outline()}));
    }
    if(connected&&data.type==='layout-preview'){
      layoutDraft=true;rearrange(data.layout);
      if(data.focus)catalog?.find(g=>g.key===data.focus)?.originals[0]?.parentElement?.scrollIntoView({block:'center'});
    }
    if(connected&&data.type==='brand-preview'){
      draftStyle=data.theme||undefined;
      paintTheme(draftStyle||applied);
      if(data.commit&&draftStyle)applied=draftStyle;
    }
    if(connected && data.type==='designer'){
      clearTimeout(pending);
      editing?.blur();
      designing=!!data.enabled;
    }
    if(connected && data.type==='thumbnail' && typeof data.url==='string' && /^\/[\w./-]+\.(?:jpe?g|webp|png|avif)$/i.test(data.url) && !data.url.includes('..') && !data.url.startsWith('//')){
      const img=new Image();
      img.onload=()=>{
        const canvas=document.createElement('canvas');
        const factor=Math.min(1,(data.large?2000:240)/Math.max(img.naturalWidth,img.naturalHeight));
        canvas.width=Math.max(1,Math.round(img.naturalWidth*factor));
        canvas.height=Math.max(1,Math.round(img.naturalHeight*factor));
        canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
        try{send('thumbnail',{url:data.url,large:!!data.large,photo:canvas.toDataURL('image/jpeg',.9)});}catch{}
      };
      img.src=data.url;
    }
    if(connected&&data.type==='check-edits'&&Array.isArray(data.ids)){
      const issues=[];
      const inspect=async()=>{
      const checks=[];
      for(const node of mapped){
        const id=fieldId(node);
        if(!data.ids.includes(id)||!node.getClientRects().length)continue;
        if(node.tagName==='IMG'){
          node.loading='eager';
          checks.push(node.decode().catch(()=>{if(!node.naturalWidth)issues.push([id,'image'])}));
        }
        if(node.tagName==='A'&&node.origin===location.origin&&node.pathname!==location.pathname&&checks.length<8)
          checks.push(fetch(node.href,{method:'HEAD',credentials:'omit',redirect:'manual',signal:AbortSignal.timeout(3000)}).then(r=>{if([404,410].includes(r.status))issues.push([id,'link'])}).catch(()=>{}));
        const rect=node.getBoundingClientRect();
        if(rect.width>0&&((node.clientWidth&&node.scrollWidth>node.clientWidth+3)||rect.right>innerWidth+3||
            (node.clientHeight&&node.scrollHeight>node.clientHeight+3&&getComputedStyle(node).overflowY!=='visible')))issues.push([id,'overflow']);
        if(innerWidth<=480&&editable(node)&&parseFloat(getComputedStyle(node).fontSize)<12)issues.push([id,'small']);
        if(node.tagName==='A'&&node.hash&&node.pathname===location.pathname&&node.origin===location.origin&&!document.getElementById(node.hash.slice(1)))issues.push([id,'link']);
      }
      await Promise.allSettled(checks);
      send('edit-check',{issues,nonce:data.nonce});
      };
      requestAnimationFrame(()=>void inspect());
    }
    if (connected && data.type === 'value') update(data);
    if (connected && visible && data.type === 'focus') {
      const matches = [...mapped].filter(candidate => fieldId(candidate) === data.id);
      const node = matches.find(candidate => candidate.getClientRects().length) || matches[0];
      if (node) {
        if (active) repaint(active, false);
        repaint(node, true);
        active = node;
        node.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    }
    if (connected && data.type === 'marks') {
      visible = data.visible === true;
      if(!visible){clearTimeout(pending);editing?.blur();}
      for (const node of mapped) {
        if (visible) {
          node.style.cursor = 'pointer';
          node.setAttribute('tabindex', '0');
          repaint(node, node === active);
        }
        else {
          const state = original.get(node);
          node.style.cursor = state.cursor;
          if (state.tabindex === null) node.removeAttribute('tabindex');
          else node.setAttribute('tabindex', state.tabindex);
          node.style.outline = state.outline;
          node.style.outlineOffset = state.offset;
        }
      }
    }
  });
  send('ready');
})();
