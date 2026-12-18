import {execFileSync} from 'node:child_process';
import {copyFileSync,mkdirSync,readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';

const pkg=JSON.parse(readFileSync('installer/package-template.json'));
assert.equal(pkg.version,JSON.parse(readFileSync('package.json')).version);
const files=['pageferry.mjs','README.md','START-NL.md','LICENSE','NOTICE','THIRD-PARTY-NOTICES.txt','package.json'];
const folder=mkdtempSync(join(tmpdir(),'pageferry-pack-'));
try{
  const dir=join(folder,'package');
  mkdirSync(dir);
  for(const name of files){
    const src=name==='pageferry.mjs'?'dist/'+name:name==='package.json'?'installer/package-template.json':
      ['LICENSE','NOTICE'].includes(name)?name:'installer/'+name;
    copyFileSync(src,join(dir,name));
  }
  const verify=process.argv[2]==='verify';
  const target=verify?'pageferry@'+pkg.version:'./package';
  const pack=JSON.parse(execFileSync('npm',['pack',target,'--ignore-scripts','--json','--registry=https://registry.npmjs.org/'],{cwd:folder,encoding:'utf8'}))[0];
  const archive=join(folder,pack.filename);
  assert.deepEqual(pack.files.map(f=>f.path).sort(),files.sort());
  for(const name of files){
    const actual=execFileSync('tar',['-xOf',archive,'package/'+name],{maxBuffer:10_000_000});
    const expected=readFileSync(join(dir,name));
    if(name==='package.json')assert.deepEqual(JSON.parse(actual),JSON.parse(expected));
    else assert.ok(actual.equals(expected),'Mismatch in '+name);
  }
  if(!verify)copyFileSync(archive,'dist/'+pack.filename);
  console.log(target,'verified',pack.integrity);
}finally{rmSync(folder,{recursive:true,force:true})}
