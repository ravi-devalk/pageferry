import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync,rmSync} from 'node:fs';
import {join,dirname,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
for(const path of ['index.html','src/pages/index.astro']){
  test('Preview, install and check '+path,t=>{
    const cwd=mkdtempSync(join(tmpdir(),'pageferry-test-'));
    t.after(()=>rmSync(cwd,{recursive:true,force:true}));
    const file=join(cwd,path);
    mkdirSync(dirname(file),{recursive:true});
    const html='<html><body><main><h1>Orchard in bloom</h1><p>Our first pears arrive this September.</p></main></body></html>';
    writeFileSync(file,html);
    const run=(...args)=>execFileSync(process.execPath,[resolve('dist/pageferry.mjs'),...args],{cwd,encoding:'utf8'});
    const args=['init','--site','https://example.org','--lang','en'];
    run(...args,'--dry');
    assert.equal(readFileSync(file,'utf8'),html);
    assert.ok(!existsSync(join(cwd,'pageferry.json')));
    run(...args,'--yes');
    assert.equal(JSON.parse(readFileSync(join(cwd,'pageferry.json'))).documents.length,1);
    assert.match(run('doctor','--lang','en'),/Local checks passed/);
  });
}
