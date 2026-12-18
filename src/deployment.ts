import {ui} from './i18n/studio';
import type {Field,Values} from '../engine/content';

export function watchDeployment(panel:HTMLElement, site:URL, fields:Field[], published:Values) {
  const status=panel.querySelector<HTMLElement>('output')!;
  const retry=panel.querySelector<HTMLButtonElement>('button')!;
  const link=panel.querySelector<HTMLAnchorElement>('a')!;
  if(site.origin===location.origin || site.protocol!=='https:' || site.username || site.password)return ()=>{};
  link.href=site.href;
  panel.hidden=false;
  const expected=fields.map(({id,kind})=>[id,kind,published[id]] as const);
  let frame:HTMLIFrameElement|undefined;
  let timer=0, attempts=0;
  function clear(){
    clearTimeout(timer);
    frame?.remove();
    frame=undefined;
    window.removeEventListener('message',receive);
  }
  function stop(){
    clear();
    retry.onclick=null;
    panel.hidden=true;
    window.removeEventListener('pagehide',stop);
  }
  function receive(event:MessageEvent){
    if(!frame || event.source!==frame.contentWindow || event.origin!==site.origin ||
       event.data?.pageferry!==1 || event.data.type!=='public-fields' || event.data.path!==site.pathname)return;
    const items=event.data.items;
    if(!Array.isArray(items)||!expected.every(([id,kind,value])=>{
      const matches=items.filter(item=>item?.id===id&&item.kind===kind);
      return matches.length>0&&matches.every(item=>{
        if(item.value===value)return true;
        // A loader can resolve a site-relative image path before assigning img.src.
        if(kind!=='image'||typeof item.value!=='string'||!item.value||!value)return false;
        try {
          return new URL(item.value,site).href===new URL(value,site).href;
        } catch { return false; }
      });
    }))return;
    clear();
    status.textContent=ui("Published changes verified on the live page.");
    panel.dataset.result='live';
    retry.hidden=true;
  }
  function poll(){
    clear();
    if(!panel.isConnected)return stop();
    if(attempts>=7){
      status.textContent=ui("Live version unconfirmed. Check your host’s build or try again.");
      panel.dataset.result='unknown';
      retry.hidden=false;
      return;
    }
    const url=new URL(site);
    url.searchParams.set('pf_verify',crypto.randomUUID());
    frame=document.createElement('iframe');
    frame.hidden=true;
    frame.title=ui("Check published content");
    frame.setAttribute('sandbox','allow-scripts allow-same-origin');
    frame.referrerPolicy='no-referrer';
    frame.src=url.href;
    window.addEventListener('message',receive);
    panel.append(frame);
    timer=window.setTimeout(poll,[5000,8000,12000,15000,20000,25000,30000][attempts++]);
  }
  function begin(){
    attempts=0;
    panel.dataset.result='waiting';
    status.textContent=ui("Checking the live page…");
    retry.hidden=true;
    poll();
  }
  window.addEventListener('pagehide',stop);
  if(!fields.length || fields.some(f=>!['text','paragraph','image','link'].includes(f.kind))){
    status.textContent=ui("Open the site to check this publication.");
    retry.hidden=true;
  }else{
    retry.onclick=begin;
    begin();
  }
  return stop;
}
