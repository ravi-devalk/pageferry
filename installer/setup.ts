import {previewSource} from '../engine/preview-source.ts';
import {integrity,previewFile,previewTag} from '../engine/preview-tag.ts';
import {discover,candidate} from '../engine/install.ts';
import {readConfig,readValues,validateValues,parseJson,documentLimit,safeSite,type Document} from '../engine/content.ts';
const editor='https://pageferry.app';
export const admin='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="robots" content="noindex"><title>Pageferry Studio</title><meta http-equiv="refresh" content="0;url='+editor+'/admin/"><a href="'+editor+'/admin/">Pageferry Studio</a></html>\n';
const shortcut=(site?:string)=>site?admin.replaceAll(editor+'/admin/',editor+'/admin/?site='+encodeURIComponent(new URL(site).host)):admin;
type Source={size:number, text:()=>Promise<string>};
export type Sources=Map<string,Source>;
export const json=(v:unknown)=>JSON.stringify(v,null,2)+'\n';
const config='pageferry.json';
export async function inspect(files:Sources,nl:boolean){
 const t=(en:string,n:string)=>nl?n:en;
 const names=[...files.keys()];
 const installed=files.has(config);
 const {framework,possible}=discover(names.filter(path=>path.toLowerCase()!==config).map(path=>({path,size:files.get(path)!.size,mode:'100644'})));
 const astro=framework==='Astro';
 const adminPath=(astro?'public/':'')+'admin/index.html';
 const asset=(astro?'public/':'')+previewFile;
 const conflict=names.some(p=>/^(public\/|src\/pages\/)?admin([./]|$)/i.test(p)||/^functions\/admin[./]/i.test(p));
 const issues:string[]=[], fixes=new Map<string,string>();
 const read=async(path:string)=>{
   const file=files.get(path);
   if(!file||file.size>documentLimit)throw Error(path+' '+t('missing or over 200 KB','ontbreekt of is groter dan 200 kB'));
   return file.text();
 };
 const pages:{path:string,count:number}[]=[];
 const supported=astro||framework==='HTML';
 if(!supported)issues.push(t('Use Studio to map content manually for this framework.','Koppel de inhoud voor dit framework handmatig in Studio.'));
 if(supported&&!conflict)fixes.set(adminPath,admin);
 else if(supported&&!files.has(adminPath)&&!files.has('src/pages/admin.astro'))issues.push(t('Check the existing /admin route.','Controleer de bestaande route /admin.'));
 if(installed){
   const cfg=readConfig(parseJson(await read(config)));
   for(const name of ['deployment/worker.js','public/_worker.js','_worker.js']){
     if(!fixes.has(adminPath)||!files.has(name)||files.get(name)!.size>documentLimit)continue;
     const js=await read(name);
     if(/["']\/admin\/?["']/.test(js)&&js.includes(editor+'/admin/')&&js.includes('Location')){
       fixes.delete(adminPath);
       issues.push(t('Worker route detected. Test /admin on your deployed site.','Worker-route gevonden. Test /admin op je live website.'));
     }
   }
   const routes=(astro?'public/':'')+'_redirects';
   if(fixes.has(adminPath)&&files.has(routes)){
     const rules=(await read(routes)).split(/\r?\n/).map(line=>line.trim().split(/\s+/));
     const rule=rules.find(([path])=>path==='/admin'||path==='/admin/');
     if(rule){
       fixes.delete(adminPath);
       const target=editor+'/admin/';
       if(![target,...(cfg.site?[target+'?site='+encodeURIComponent(new URL(cfg.site).host)]:[])].includes(rule[1])||
          !['301','302','303','307','308'].includes(rule[2]||'302'))
         issues.push(t('Check the existing /admin route.','Controleer de bestaande route /admin.'));
     }
   }
   if(fixes.has(adminPath))fixes.set(adminPath,shortcut(cfg.site));
   for(const doc of cfg.documents){
     try{
       const contents=await read(doc.file);
       validateValues(readValues(contents,doc),doc);
       pages.push({path:doc.file,count:doc.fields.length});
       if(/\.html?$/.test(doc.file)&&!contents.includes('pageferry-preview.js')&&doc.page){
         const script=previewTag(editor);
         if(contents.includes('data-pageferry-field')&&/<\/body>/i.test(contents)&&new TextEncoder().encode(contents+script).length<=documentLimit)
            fixes.set(doc.file,contents.replace(/<\/body>/i,script+'$&'));
         else issues.push(doc.file+' · '+t('Check preview script','Controleer het voorbeeldscript'));
       }
     }catch(e){issues.push(doc.file+' · '+(e as Error).message)}
   }
   const legacy='<script src="'+editor+'/pageferry-preview.js" data-pageferry-editor="'+editor+'" defer></script>';
   let needsAsset=false;
   for(const path of names.filter(p=>/\.html?$|^src\/pages\/.*\.astro$/.test(p)&&files.get(p)!.size<=documentLimit)){
     if(!cfg.documents.some(d=>d.file===path || (path.endsWith('.astro') && d.file==='content/pageferry/'+path.slice(10,-6)+'.json')))continue;
     const html=fixes.get(path)??await read(path);
     const inline=path.endsWith('.astro');
     const old=inline?legacy.replace('<script ','<script is:inline '):legacy;
     if(html.includes(old))fixes.set(path,html.replaceAll(old,previewTag(editor,inline)));
     if(html.includes(old)||html.includes('src="/pageferry-preview.js"'))needsAsset=true;
   }
   if(needsAsset){
     if(!files.has(asset))fixes.set(asset,previewSource);
     else if(await read(asset)!==previewSource){
       const bytes=new TextEncoder().encode(await read(asset));
       const digest='sha384-'+btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-384',bytes))));
       const known=['sha384-sIoyQV0VNVOZenWnKCbQUYzKaD/HZyIZyMbdmye+JSKJd8gAA/ZDOCJGdBfFTOLL','sha384-U61/ymx1M9CUPWDNAm0awnGWyEn3452fdR9yuYr2UnpineJ8OxFkttBhB9qEkUEh'];
       const stop=()=>Error(asset+' '+t('differs. Check it before continuing.','wijkt af. Controleer het bestand eerst.'));
       if(!known.includes(digest))throw stop();
       let count=0;
       for(const path of names.filter(p=>/\.(?:html?|astro|js|mjs|jsx|tsx|vue|svelte)$/.test(p)&&p!==asset)){
         if(files.get(path)!.size>documentLimit){
           if(/\.(?:html?|astro)$/.test(path))throw stop();
           continue;
         }
         const html=fixes.get(path)??await read(path);
         if(!html.includes('pageferry-preview.js'))continue;
         const original=previewTag(editor,path.endsWith('.astro')).replace(integrity,digest);
         if(!html.includes(original)||html.replaceAll(original,'').includes('pageferry-preview.js'))throw stop();
         fixes.set(path,html.replaceAll(original,previewTag(editor,path.endsWith('.astro'))));count++;
       }
       if(!count)throw stop();
       fixes.set(asset,previewSource);
     }
   }
   if(!cfg.site)issues.push(t('Set your HTTPS address under Preview setup in Studio.','Stel je HTTPS-adres in bij Voorvertoning in Studio.'));
   if(cfg.builder&&!files.has('content/pageferry-pages.json'))issues.push('content/pageferry-pages.json '+t('missing','ontbreekt'));
 }
 const found=new Map<string,NonNullable<ReturnType<typeof candidate>>>();
 if(!installed&&supported){
   const paths=new Set(names.map(s=>s.toLowerCase()));
   for(const path of possible.filter(p=>/\.html?$|\.astro$/.test(p)&&!p.includes('[')).slice(0,100)){
     const match=candidate(path,await read(path),paths);
     if(!match?.plan||match.info.fields.length>50)continue;
     found.set(path,match);
     pages.push({path,count:match.info.fields.length});
   }
   if(!pages.length)issues.push(t('No static fields found. Try the GitHub scan in Studio.','Geen statische velden gevonden. Probeer de GitHub-scan in Studio.'));
 }
 function plan(selected:string[],url:string){
   if(installed||!selected.length||selected.length>30)throw Error(t('Choose 1 to 30 pages.','Kies 1 tot 30 pagina’s.'));
   const site=url?safeSite(url):undefined;
   if(site===editor||site==='https://pageferry.pages.dev')throw Error(t('Enter your own site.','Vul je eigen website in.'));
   const changes=new Map(fixes);
   if(names.some(n=>n.toLowerCase()===asset))throw Error(asset+' '+t('already exists.','bestaat al.'));
   changes.set(asset,previewSource);
   const theme=(astro?'public/':'')+'pageferry-theme.json';
   if(!names.some(n=>n.toLowerCase()===theme))changes.set(theme,'{"version":1,"brand":{},"palette":[],"fonts":[],"pages":{}}\n');
   if(changes.has(adminPath))changes.set(adminPath,shortcut(site));
   const documents=selected.map((path,i)=>{
     const {info,plan}=found.get(path)!;
     const built=plan!.build(info.fields.map(f=>f.id),editor,'../'.repeat(path.split('/').length-1)+info.file);
     changes.set(path,built.source);
     if(path!==info.file)changes.set(info.file,json(built.values));
     const doc:Document={id:'page-'+(i+1),file:info.file,fields:built.fields,label:info.page==='/'?t('Home','Startpagina'):info.page.slice(1,80),...(site?{page:info.page}:{})};
     validateValues(readValues(changes.get(doc.file)!,doc),doc);
     return doc;
   });
   changes.set(config,json(readConfig({version:1,name:site?new URL(site).hostname:'Pageferry',site,documents,mediaRoot:astro?'public':'root'})));
   for(const [path,value] of changes)if(new TextEncoder().encode(value).length>documentLimit)throw Error(path+' > 200 KB');
   return changes;
 }
 return {installed,framework,issues,fixes,pages,plan,detected:[...found.values()].map(item=>item!.info)};
}
