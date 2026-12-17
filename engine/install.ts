import { configPath, documentLimit, InputError, readValues, repoFile, suggestFields, validateValues, type Document, type Field } from './content.ts';
import { htmlFile, markupPlan } from './markup.ts';
import { collection } from './sections.ts';
type Candidate={path:string;page:string;file:string;fields:(Field&{sample:string})[]};
const adapter=['src/pages/pages/[slug].astro','src/lib/pageferry-pages.mjs','public/pageferry-pages.mjs','public/pageferry-pages.css',collection];
const staticAstro=(path:string)=>/^src\/pages\/.+\.astro$/.test(path);
const content=/^(?:(?:src\/)?(?:content|data|copy|locales?)\/|(?:home|content|index)\.)/i;
const blocked=/(^|\/)(?:dist|coverage|build|tests?|fixtures?|vendor|scripts?|node_modules|admin|api|private|internal|drafts?|examples?|backup|config|auth|secrets?|credentials?|tokens?)([./_-]|$)/i;
const allowed=/^(?:[a-zA-Z0-9][\w.-]*\/)*[a-zA-Z0-9][\w.-]*$/;
const credentials=/password|secret|token|private.?key|api.?key|credential|access.?key|webhook|signing|auth|session|^\/(?:id|slug|layout|draft|status|permalink|template|component)$/i;

export function discover(tree:Array<{mode:string;path:string;size:number}>){
  const paths=new Set(tree.map(x=>x.path.toLowerCase()));
  if(paths.has(configPath))throw new InputError('Pageferry is already installed. Open the editor to continue.',409);
  const frameworks=[['Astro','astro.config.'],['Next.js','next.config.'],['Nuxt','nuxt.config.'],['SvelteKit','svelte.config.'],['Hugo','hugo.'],['Eleventy','eleventy.config.'],['Vite','vite.config.'],['Jekyll','_config.yml']];
  const framework=frameworks.find(([,prefix])=>[...paths].some(p=>p.startsWith(prefix)))?.[0]||
    ([...paths].some(staticAstro)?'Astro':paths.has('index.html')?'HTML':'Static site');
  const possible=tree.filter(({mode,path,size})=>{
    if(!/^100(644|755)$/.test(mode)||!size||size>documentLimit||path.length>180||!allowed.test(path)||blocked.test(path))return false;
    if(/(?:^|\/)(404|500)\.(astro|html?)$/i.test(path))return false;
    if(staticAstro(path))return true;
    if(htmlFile(path))return ['HTML','Static site'].includes(framework)&&!path.startsWith('src/');
    if(!content.test(path)||path===collection)return false;
    try{repoFile(path);return true;}catch{return false;}
  }).map(x=>x.path);
  const rank=(p:string)=>/^(src\/pages\/)?index\.(astro|html?)$/.test(p)?0:/(^|\/)(home|index)\./.test(p)?1:staticAstro(p)||htmlFile(p)?2:3;
  possible.sort((a,b)=>rank(a)-rank(b)||a.localeCompare(b));
  const builder=framework==='Astro'&&!adapter.some(f=>paths.has(f.toLowerCase()))&&
    ![...paths].some(p=>/^src\/pages\/pages[./]/.test(p));
  return {framework,possible,builder,paths};
}

export function candidate(path:string,source:string,paths:Set<string>){
  const astro=staticAstro(path);
  const markup=astro||htmlFile(path);
  const page=markup?'/'+path.replace(/^src\/pages\//,'').replace(/(^|\/)index\.(astro|html?)$/,'$1').replace(/\.astro$/,'/'):'';
  const file=astro?'content/pageferry/'+path.slice(10,-6)+'.json':path;
  if(astro&&paths.has(file.toLowerCase()))return;
  const plan=markup?markupPlan(source,astro):null;
  if(markup&&!plan)return;
  const fields:Candidate['fields']=plan?plan.slots.map(({field,value})=>({...field,sample:value.slice(0,100)})):[];
  if(!markup){
    const suggested=suggestFields(source,path);
    const all=readValues(source,{file,id:'item',label:'Item',fields:suggested});
    for(const f of suggested){
      if(credentials.test(f.path)||(!/\.md|\.markdown/i.test(path)&&!/(?:title|name|text|heading|intro|headline|description|image|photo|label|caption|url|href|link|copy|summary|paragraph|body|message|subtitle|alt|button|quote|content|answer|question|author|description|titel|tekst|naam|omschrijving|kop|foto)$/i.test(f.path)))continue;
      try{
        const doc={file,id:'item',label:'Item',fields:[f]};
        const values={[f.id]:all[f.id]};
        validateValues(values,doc);
        fields.push({...f,sample:values[f.id].slice(0,100)});
      }catch{continue;}
    }
  }
  if(!fields.length)return;
  return {info:{path,file,page,fields},plan,source};
}