import {inspect} from './setup.ts';
import {readdirSync,readFileSync,writeFileSync,mkdirSync,mkdtempSync,renameSync,lstatSync,unlinkSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {tmpdir} from 'node:os';
import {parseArgs} from 'node:util';
import {createInterface} from 'node:readline/promises';
const {values:flags,positionals:[cmd,...selection]}=parseArgs({allowPositionals:true,options:{site:{type:'string'},yes:{type:'boolean'},fix:{type:'boolean'},dry:{type:'boolean'},lang:{type:'string'}}});
const nl=(flags.lang||Intl.DateTimeFormat().resolvedOptions().locale).startsWith('nl');
const t=(en,n)=>nl?n:en;
const sources=new Map(), originals=new Map();
function walk(dir=''){
 for(const entry of readdirSync(dir||'.',{withFileTypes:true})){
  if(entry.name.startsWith('.')||/^(node_modules|dist|vendor|coverage|build)$/.test(entry.name))continue;
  const path=dir+entry.name;
  if(entry.isSymbolicLink())continue;
  if(entry.isDirectory())walk(path+'/');
  if(entry.isFile())sources.set(path,{size:lstatSync(path).size,text:()=>{
    const s=readFileSync(path,'utf8');
    originals.set(path,s);
    return s;
  }});
 }
}
function check(path){
 let part='';
 for(const name of path.split('/')){
  if(!name||name==='..'||name==='.')throw Error(path);
  part+=name;
  if(lstatSync(part,{throwIfNoEntry:false})?.isSymbolicLink())throw Error('Symlink '+part);
  part+='/';
 }
}
async function run(){
 if(!['init','doctor'].includes(cmd)){
  console.log('Pageferry 1.1.0\nnode pageferry.mjs init [index.html …] [--site https://…] [--dry] [--yes]\nnode pageferry.mjs doctor [--fix] [--lang nl]');
  if(cmd)process.exitCode=1;
  return;
 }
 walk();
 const {framework,installed,pages,issues,fixes,plan}=await inspect(sources,nl);
 console.log(framework,installed?'· pageferry.json':'');
 for(const p of pages)console.log(p.path,p.count,t('fields','velden'));
 issues.forEach(i=>console.log('! '+i));
 if(cmd==='doctor'&&!installed)throw Error(t('Run init first.','Voer eerst init uit.'));
 if(installed&&fixes.size)console.log('doctor --fix',...fixes.keys());
 if(installed&&(cmd==='init'||!flags.fix||!fixes.size)){
   if(fixes.size||issues.length)process.exitCode=1;
   else console.log(t('Local checks passed','Lokale controle geslaagd'));
   return;
 }
 const selected=selection.length?selection:pages.map(p=>p.path);
 if(selection.some(p=>!pages.some(f=>f.path===p))||new Set(selection).size!==selection.length)throw Error(t('Check the file selection','Controleer de bestandskeuze'));
 const changes=installed?fixes:plan(selected,flags.site);
 for(const path of changes.keys()){
   check(path);
   if(lstatSync(path,{throwIfNoEntry:false})&&!originals.has(path))throw Error('Conflict '+path);
   console.log(originals.has(path)?'~':'+',path);
 }
 if(flags.dry)return;
 if(!flags.yes){
   if(!process.stdin.isTTY)throw Error('--yes');
   const rl=createInterface({input:process.stdin,output:process.stdout});
   const answer=await rl.question(t('Apply these changes? [y/N] ','Wijzigingen toepassen? [j/N] '));
   rl.close();
   if(!/^[jy]$/i.test(answer))return;
 }
 const backup=mkdtempSync(join(tmpdir(),'pageferry-'));
 console.log('Backup',backup);
 const done=[];
 try{
  for(const [path,value] of changes){
   check(path);
   mkdirSync(dirname(path),{recursive:true});
   const old=originals.get(path);
   if(old!==undefined){
     if(old!==readFileSync(path,'utf8'))throw Error('Conflict '+path);
     mkdirSync(dirname(join(backup,path)),{recursive:true});
     writeFileSync(join(backup,path),old,{flag:'wx'});
     const temp=path+'.pageferry-tmp';
     writeFileSync(temp,value,{flag:'wx',mode:lstatSync(path).mode});
     renameSync(temp,path);
   }else writeFileSync(path,value,{flag:'wx'});
   done.push(path);
  }
 }catch(e){
   for(const p of done.reverse())originals.has(p)?writeFileSync(p,originals.get(p)):unlinkSync(p);
   throw e;
 }
 console.log(t('Review and commit the files. Connect GitHub in Studio.','Controleer en commit de bestanden. Koppel GitHub in Studio.'),'https://pageferry.app/admin/?connect=1');
 if(installed&&issues.length)process.exitCode=1;
}
run().catch(e=>{console.error(e.message);process.exitCode=1});
