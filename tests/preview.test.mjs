import test from 'node:test';
import assert from 'node:assert/strict';
import {inspect} from '../installer/setup.ts';
const files=obj=>new Map(Object.entries(obj).map(([path,s])=>[path,{size:Buffer.byteLength(s),text:async()=>s}]));
const page='<html><body><h1>My garden</h1><p>Picking today</p></body></html>';
test('the installer respects excluded paths and existing admin routes',async()=>{
 const scan=await inspect(files({'index.html':page,'private/data.html':page,'404.html':page,'admin/index.html':page}),true);
 assert.deepEqual(scan.pages,[{path:'index.html',count:2}]);
 assert.throws(()=>scan.plan(['index.html'],'http://example.com'));
 const plan=scan.plan(['index.html'],'https://example.com');
 assert.equal(plan.has('admin/index.html'),false);
 assert.equal(JSON.parse(plan.get('pageferry.json')).documents[0].page,'/');
});
test('a second scan repairs removed HTML bridge and missing shortcut',async()=>{
 const scan=await inspect(files({'index.html':page}),false);
 const plan=scan.plan(['index.html'],'https://example.org');
 const ok=await inspect(files(Object.fromEntries(plan)),false);
 assert.equal(ok.fixes.size,0);
 assert.deepEqual(ok.issues,[]);
 plan.delete('admin/index.html');
 plan.set('index.html',plan.get('index.html').replace(/<script.*<\/script>/,''));
 const repair=await inspect(files(Object.fromEntries(plan)),false);
 assert.match(repair.fixes.get('admin/index.html'),/site=example.org/);
 assert.match(repair.fixes.get('index.html'),/pageferry-preview.js/);
});
test('Astro nested content imports and setup do not overwrite existing JSON',async()=>{
 const route='src/pages/team/index.astro';
 const scan=await inspect(files({[route]:page,'src/pages/index.astro':page,'content/pageferry/index.json':'{}'}),false);
 assert.deepEqual(scan.pages,[{path:route,count:2}]);
 const plan=scan.plan([route],'https://example.com');
 assert.ok(plan.has('public/admin/index.html'));
 assert.match(plan.get(route),/\.\.\/\.\.\/\.\.\/content\/pageferry\/team\/index.json/);
 assert.equal(JSON.parse(plan.get('pageferry.json')).documents[0].page,'/team/');
});
test('recognizes the Cloudflare shortcut only for the configured site',async()=>{
 const scan=await inspect(files({'index.html':page}),false);
 const plan=scan.plan(['index.html'],'https://example.org');
 plan.delete('admin/index.html');
 plan.set('_redirects','/admin https://pageferry.app/admin/?site=example.org 302');
 const ok=await inspect(files(Object.fromEntries(plan)),false);
 assert.equal(ok.fixes.size,0);
 assert.deepEqual(ok.issues,[]);
 plan.set('_redirects','/admin https://pageferry.app/admin/?site=wrong.example 302');
 assert.equal((await inspect(files(Object.fromEntries(plan)),false)).issues.length,1);
});

test('preview is local, immutable by default, verified and repairable',async()=>{
 const {readFileSync}=await import('node:fs');
 const {createHash}=await import('node:crypto');
 const js=readFileSync('public/pageferry-preview.js','utf8');
 const digest='sha384-'+createHash('sha384').update(js).digest('base64');
 for(const path of ['index.html','src/pages/index.astro']){
   const astro=path.endsWith('.astro');
   const asset=(astro?'public/':'')+'pageferry-preview.js';
   const scan=await inspect(files({[path]:page}),false);
   const plan=scan.plan([path],'https://example.org');
   assert.equal(plan.get(asset),js);
   assert.ok(plan.get(path).includes('src="/pageferry-preview.js" integrity="'+digest+'"'));
   plan.delete(asset);
   plan.set(path,plan.get(path).replace('src="/pageferry-preview.js" integrity="'+digest+'"','src="https://pageferry.app/pageferry-preview.js"'));
   const repair=await inspect(files(Object.fromEntries(plan)),false);
   assert.equal(repair.fixes.get(asset),js);
   assert.ok(repair.fixes.get(path).includes(digest));
   plan.set(asset,'custom');
   await assert.rejects(inspect(files(Object.fromEntries(plan)),false),/differs/);
 }
});
