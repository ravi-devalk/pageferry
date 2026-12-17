import { blocks, kinds, problems, validSlug, type Builder, type BuiltPage, type Kind } from './sections.ts';
import { dictionary, InputError, parseJson } from './schema.ts';

export function builderConfig(raw:unknown):Builder {
  const options=dictionary(raw);
  if(!Array.isArray(options.sections)||!options.sections.length||options.sections.some(k=>!kinds.includes(k))||new Set(options.sections).size!==options.sections.length)
    throw new InputError('Choose supported, unique page sections.');
  return {sections:options.sections};
}
function exact(raw:unknown,keys:readonly string[]) {
  const obj=dictionary(raw);
  if(Object.keys(obj).some(k=>!keys.includes(k))) throw new InputError('Unexpected page data. Check the builder configuration.');
  return obj;
}
export function builtPage(raw:unknown, options:Builder, publish=false):BuiltPage {
  const obj=exact(raw,['slug','title','description','nav','sections']);
  if(typeof obj.title!=='string'||typeof obj.slug!=='string'||typeof obj.description!=='string'||typeof obj.nav!=='boolean'||!Array.isArray(obj.sections)||obj.sections.length>30)
    throw new InputError('Check the page settings and section count.');
  const page:BuiltPage={slug:obj.slug,title:obj.title,description:obj.description,nav:obj.nav,sections:obj.sections.map(item=>{
    const row=exact(item,['kind','data']);
    const kind=row.kind as Kind;
    if(!options.sections.includes(kind)) throw new InputError('This section is unavailable for your website.');
    const data=exact(row.data,blocks[kind].fields);
    if(Object.values(data).some(v=>typeof v!=='string'))throw new InputError('Section values must be text.');
    return {kind,data:data as Record<string,string>};
  })};
  const first=problems(page,publish)[0];
  if(first)throw new InputError(first.message);
  return page;
}
export function readPages(source:string,options:Builder){
  const root=exact(parseJson(source),['pages']);
  if(!Array.isArray(root.pages)||root.pages.length>100) throw new InputError('Use up to 100 pages.');
  const pages=root.pages.map(item=>builtPage(item,options,true));
  if(new Set(pages.map(page=>page.slug)).size!==pages.length)throw new InputError('Each page needs a unique address.');
  return pages;
}
export function parsePage(value:unknown, options:Builder, slug:string,publish=false){
  if(typeof value!=='string'||!validSlug(slug))throw new InputError('Invalid page.');
  const page=builtPage(parseJson(value),options,publish);
  if(page.slug!==slug)throw new InputError('This address belongs to another page.');
  return page;
}
