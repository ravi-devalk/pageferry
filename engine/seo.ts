import {parse,type DefaultTreeAdapterTypes as Tree} from 'parse5';
import type {Document,Field,Values} from './content.ts';
import {InputError} from './schema.ts';

const specs=[
  ['title','Page title','title',''],
  ['description','Search description','name','description'],
  ['canonical','Canonical URL','rel','canonical'],
  ['robots','Indexing','name','robots'],
  ['social','Social title','property','og:title'],
  ['summary','Social description','property','og:description'],
  ['image','Social image URL','property','og:image'],
] as const;
const attr=(el:Tree.Element,name:string)=>el.attrs.find(a=>a.name===name)?.value;
const escape=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
type Slot={field:Field;value:string;start:number;end:number;render:(v:string)=>string};
export function metadata(source:string){
  const tree=parse(source,{sourceCodeLocationInfo:true});
  const html=tree.childNodes.find((n):n is Tree.Element=>'tagName' in n&&n.tagName==='html');
  const head=html?.childNodes.find((n):n is Tree.Element=>'tagName' in n&&n.tagName==='head');
  const end=head?.sourceCodeLocation?.endTag?.startOffset;
  if(!head||end===undefined)return [];
  const slots:Slot[]=[];
  for(const [key,label,selector,match] of specs){
    const tag=selector==='title'?'title':selector==='rel'?'link':'meta';
    const list=head.childNodes.filter((n):n is Tree.Element=>'tagName' in n && n.tagName===tag &&
      (tag==='title'||attr(n,selector)?.toLowerCase()===match));
    if(list.length>1)continue;
    const el=list[0], loc=el?.sourceCodeLocation;
    const name=tag==='link'?'href':'content';
    const value=!el?'':tag==='title'?el.childNodes.map(n=>'value' in n?n.value:'').join(''):attr(el,name)??'';
    const part=loc?.attrs?.[name];
    if(el&&(!loc||(tag==='title'?!loc.endTag:!part)))continue;
    const field:Field={id:'pf-seo-'+key,path:'/seo/'+key,label,kind:key==='image'||key==='canonical'?'link':'text',locked:key==='robots'||key==='canonical'};
    const render=(v:string)=>tag==='title'?'<title>'+v+'</title>':'<'+tag+' '+selector+'="'+match+'" '+name+'="'+v+'">';
    slots.push({field,value,start:loc?.startOffset??end,end:loc?.endOffset??end,render:v=>{
      if(!v)return '';
      if(!loc)return render(escape(v))+'\n';
      const a=tag==='title'?loc.startTag!.endOffset:part!.startOffset;
      const b=tag==='title'?loc.endTag!.startOffset:part!.endOffset;
      return source.slice(loc.startOffset,a)+(tag==='title'?escape(v):name+'="'+escape(v)+'"')+source.slice(b,loc.endOffset);
    }});
  }
  return slots;
}
export function attachSeo(doc:Document,source:string){
  if(!/\.html?$/i.test(doc.file)||doc.fields.some(f=>f.id.startsWith('pf-seo-')))return doc;
  return {...doc,fields:[...doc.fields,...metadata(source).map(s=>s.field)]};
}
export function checkSeo(values:Values,original:Values,site?:string){
  for(const [key] of specs){
    const id='pf-seo-'+key;
    const v=values[id];
    if(!v||v===original[id])continue;
    if(key==='robots'&&!['noindex','noindex,follow','index,follow'].includes(v))throw new InputError('Choose an indexing option.');
    if(key==='canonical'||key==='image'){
      let url;
      try{url=new URL(v)}catch{throw new InputError('Enter an absolute HTTPS address.')}
      if(url.protocol!=='https:'||url.username||url.password||url.hash||(site&&key==='canonical'&&url.origin!==site))throw new InputError('Check the HTTPS address and website domain.');
    }
  }
}
