import { metadata } from './seo.ts';
import { parse, type DefaultTreeAdapterTypes as Tree } from 'parse5';
import type { Document, Field, Values } from './content.ts';
import { InputError } from './schema.ts';
import { validAsset } from './asset-url.ts';

export const htmlFile=(path:string)=>/\.html?$/i.test(path);
type Edit={start:number;end:number;value:string};
type Slot={field:Field;value:string;start:number;end:number;insert:number};
const marker='data-pageferry-field';
const fail=()=>new InputError('The page structure changed. Check its Pageferry field markers.');
function replace(source:string,edits:Edit[]){
  let boundary=source.length;
  for(const {start,end,value} of edits.sort((a,b)=>b.start-a.start)){
    if(end>boundary||start>end)throw fail();
    source=source.slice(0,start)+value+source.slice(end);
    boundary=start;
  }
  return source;
}
function inspect(source:string,marked=false,astro=false){
  const tree=parse(source,{sourceCodeLocationInfo:true});
  const slots:Slot[]=[];
  let bodyEnd=-1;
  const stack:Tree.Node[]=[tree];
  while(stack.length){
    const node=stack.pop()!;
    if('tagName' in node){
      const tag=node.tagName,loc=node.sourceCodeLocation;
      if(/^(script|style|template|svg|math|noscript|textarea|code|pre|iframe|object|head|select|picture)$/.test(tag))continue;
      if(tag==='body'&&loc?.endTag)bodyEnd=loc.endTag.startOffset;
      if(astro&&loc?.startTag&&/[A-Z]/.test(source[loc.startTag.startOffset+1])&&/^(img|button|a|span|p|label|h[1-6])$/.test(tag))continue;
      if(node.attrs.some(a=>['hidden','contenteditable','inert','data-pageferry-ignore','set:html','set:text'].includes(a.name)))continue;
      const key=node.attrs.find(a=>a.name===marker)?.value;
      if(loc?.startTag&&!!key===marked&&(!astro||!/[{}]/.test(source.slice(loc.startTag.startOffset,loc.startTag.endOffset)))){
        const insert=loc.startTag.startOffset+tag.length+1;
        const id=key||'item-'+(slots.length+1);
        const add=(start:number,end:number,value:string,kind:Field['kind'],label:string)=>{
          if(marked&&slots.some(s=>s.field.id===id))throw fail();
          slots.push({field:{id,label:label+' '+(slots.length+1),path:'/html/'+id,kind},value,start,end,insert});
        };
        if(tag==='img'&&!node.attrs.some(a=>a.name==='srcset')){
          const attr=loc.attrs?.src;
          const value=node.attrs.find(a=>a.name==='src')?.value;
          if(attr&&value&&validAsset(value,'image')&&value.length<=1500&&/^src\s*=\s*(["']).*\1$/i.test(source.slice(attr.startOffset,attr.endOffset))){
            add(attr.startOffset,attr.endOffset,value,'image','Photo');
          }
        }else if(/^(h[1-6]|p|figcaption|blockquote|li|span|a|button|strong|em|small|label|dt|dd|summary)$/.test(tag)&&loc.endTag){
          const start=loc.startTag.endOffset,end=loc.endTag.startOffset;
          const child=node.childNodes[0];
          const text=child&&'value' in child?child.value:'';
          if(node.childNodes.length<=1&&(!child||child.nodeName==='#text')&&(marked||text.trim())&&text.length<=(marked?12000:10000)&&
            (marked||!/[{}]|<%|%>/.test(source.slice(start,end)))){
            add(start,end,text,text.length>400||/[\r\n]/.test(text)||tag==='p'?'paragraph':'text',tag.startsWith('h')?'Heading':tag==='a'?'Link text':tag==='button'?'Button':'Text');
          }
        }
      }
    }
    if('childNodes' in node)for(let i=node.childNodes.length-1;i>=0;i--)stack.push(node.childNodes[i]);
    if(!marked&&slots.length>=50)break;
  }
  return {slots,bodyEnd};
}
function match(source:string,doc:Document){
  const slots=inspect(source,true).slots;
  if(doc.fields.some(f=>f.path.startsWith('/seo/')))slots.push(...metadata(source).map(s=>({...s,insert:s.start})));
  return doc.fields.map(f=>{
    const slot=slots.find(s=>s.field.id===f.id);
    if(slot && f.path.startsWith('/seo/') && slot.field.path===f.path && slot.field.kind===f.kind)return slot;
    if(!slot||slot.field.path!==f.path||(f.kind==='image')!==(slot.field.kind==='image')||!['text','paragraph','image'].includes(f.kind))throw fail();
    return slot;
  });
}
export function htmlValues(source:string,doc:Document){
  return Object.fromEntries(match(source,doc).map(s=>[s.field.id,s.value]));
}
function escape(text:string){return text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');}
export function editHtml(source:string,doc:Document,values:Values){
  const updated=replace(source,match(source,doc).filter(s=>values[s.field.id]!==s.value).map(s=>{
    if('render' in s && typeof s.render==='function')return {...s,value:s.render(values[s.field.id])};
    const v=escape(values[s.field.id]);
    return {...s,value:s.field.kind==='image'?'src="'+v+'"':v};
  }));
  const after=htmlValues(updated,doc);
  if(doc.fields.some(f=>after[f.id]!==values[f.id].replace(/\r\n?/g,'\n')))throw fail();
  return updated;
}

export function markupPlan(source:string,astro:boolean){
  if(/data-pageferry-field|pageferry-preview\.js|pageferryCopy|\{%|<\?|<%/.test(source))return null;
  const front=astro?source.match(/^---[ \t]*\r?\n[\s\S]*?^---[ \t]*(?:\r?\n|$)/m):null;
  if(astro&&source.startsWith('---')&&(!front||front.index!==0))return null;
  const offset=front?.index===0?front[0].length:0;
  const template=source.slice(offset);
  if(astro&&/\{[\s\S]*?<[a-zA-Z][^>]*>[\s\S]*?\}/.test(template.replace(/\{[^{}<>]*\}/g,'')))return null;
  const {slots,bodyEnd}=inspect(template,false,astro);
  if(!slots.length)return null;
  return {slots,build(ids:string[],bridge:string,importPath:string){
    const edits:Edit[]=[];
    const values:Values={};
    const fields:Field[]=[];
    for(const slot of slots.filter(s=>ids.includes(s.field.id))){
      const {id,kind}=slot.field;
      fields.push({...slot.field,path:astro?'/'+id:slot.field.path});
      values[id]=slot.value;
      edits.push({start:slot.insert,end:slot.insert,value:' '+marker+'="'+id+'"'});
      if(astro)edits.push({...slot,value:(kind==='image'?'src=':'')+'{pageferryCopy["'+id+'"]}'});
    }
    if(bridge){
      const end=bodyEnd<0?template.length:bodyEnd;
      edits.push({start:end,end,value:'\n<script '+(astro?'is:inline ':'')+'src="'+bridge+'/pageferry-preview.js" data-pageferry-editor="'+bridge+'" defer></script>\n'});
    }
    if(astro){
      for(const slot of metadata(template)){
        if(/[{}]/.test(template.slice(slot.start,slot.end))||template.slice(slot.start,slot.end).includes('set:'))continue;
        const id=slot.field.id;
        const expr='pageferryCopy["'+id+'"]';
        const marker='__PAGEFERRY_SEO_VALUE__';
        const markup=slot.render(marker);
        const replacement=id==='pf-seo-title'?markup.replace(marker,'{'+expr+'}'):markup.replace('"'+marker+'"','{'+expr+'}');
        if(!replacement.includes(expr))continue;
        edits.push({start:slot.start,end:slot.end,value:'{'+expr+' && ('+replacement.trim()+')}'});
        fields.push({...slot.field,path:'/'+id});
        values[id]=slot.value;
      }
    }
    const imp='import pageferryCopy from "'+importPath+'";\n';
    const prefix=!astro?'':offset?source.slice(0,offset).replace(/^---[ \t]*\r?\n/,m=>m+imp):'---\n'+imp+'---\n';
    return {source:prefix+replace(template,edits),fields,values};
  }};
}
