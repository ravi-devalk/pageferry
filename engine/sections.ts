import { validAsset } from './asset-url.ts';

export const collection = 'content/pageferry-pages.json';
export const prefix = 'pf-page-';
export const blocks = {
  hero: {label:'Introduction', fields:['heading','text','image','alt','button','link']},
  text: {label:'Text', fields:['heading','text']},
  photo: {label:'Photo', fields:['image','alt','caption']},
  split: {label:'Image and text', fields:['heading','text','image','alt','button','link']},
  quote: {label:'Quote', fields:['text','by']},
  action: {label:'Call to action', fields:['heading','text','button','link']},
  question: {label:'Question and answer', fields:['heading','text']},
  divider: {label:'Divider', fields:[]},
} as const;
export type Kind = keyof typeof blocks;
export type Section = {kind:Kind; data:Record<string,string>};
export type BuiltPage = {slug:string; title:string; description:string; nav:boolean; sections:Section[]};
export type Builder = {sections:Kind[]};
export const kinds = Object.keys(blocks) as Kind[];
export const validSlug = (slug:string) => /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(slug) && slug.length<=50 && !['index','preview','admin','api','assets'].includes(slug);
export const pagePath = (slug:string) => '/pages/'+slug+'/';
export const imagePaths = (page:BuiltPage) => page.sections.flatMap(s=>s.data.image?[s.data.image]:[]);
export const limits:Record<string,number> = {heading:180,text:8000,button:80,link:1500,image:1500,alt:300,caption:400,by:120};
export function problems(page:BuiltPage, publish:boolean) {
  const issues:{field:string;message:string;index?:number}[]=[];
  if (!validSlug(page.slug)) issues.push({field:'slug',message:'Use letters, numbers and single hyphens. Start with a letter and use up to 50 characters.'});
  if (!page.title.trim() || page.title.length>100) issues.push({field:'title',message:'Give the page a title of up to 100 characters.'});
  if (page.description.length>220) issues.push({field:'description',message:'Use up to 220 characters for the description.'});
  if (page.sections.length>30 || (publish && !page.sections.some(s=>s.kind!=='divider'))) issues.push({field:'sections',message:'Publish between 1 and 30 sections with content.'});
  page.sections.forEach(({kind,data},index)=>{
    const issue=(field:string,message:string)=>issues.push({index,field,message});
    for (const [key,value] of Object.entries(data)) {
      if(value.length>limits[key] || value.includes('\0')) issue(key,'Check the length and characters.');
      if ((key==='link'||key==='image') && !validAsset(value,key)) issue(key,'Use an https:// address or a path starting with /.');
    }
    if(!publish)return;
    if(['hero','split','action','question'].includes(kind)&&!data.heading?.trim()) issue('heading','Add a heading.');
    if(['text','quote','question'].includes(kind)&&!data.text?.trim()) issue('text','Add some text.');
    if(['split','photo'].includes(kind)&&!data.image) issue('image','Choose a photo.');
    if(data.image&&!data.alt?.trim()) issue('alt','Describe the photo for screen readers.');
    if((kind==='action'||data.link||data.button)&&(!data.link||!data.button?.trim())) issue(data.link?'button':'link','Add both a button label and destination.');
  });
  return issues;
}
