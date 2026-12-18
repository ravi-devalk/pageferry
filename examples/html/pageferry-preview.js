(() => {
  const parentWindow = window.parent;
  const source = document.currentScript;
  const configuredEditor = source?.dataset.pageferryEditor;
  const editor = configuredEditor === 'self' ? location.origin : configuredEditor;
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

  function editable(node) {
    return visible && !designing && !locked.has(fieldId(node)) && ['text','paragraph'].includes(kinds.get(fieldId(node)));
  }
  function begin(node) {
    if (!editable(node) || editing===node) return;
    clearTimeout(pending);
    editing?.blur();
    editing=node;
    const before=node.textContent;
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
      if(editable(node)){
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
      connected = true;
      locked=new Set(data.locked||[]);
      map(data.fields);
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
