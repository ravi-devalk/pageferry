import test from 'node:test';
import assert from 'node:assert/strict';
import {attachSeo,checkSeo} from '../engine/seo.ts';
import {readValues,updateSource} from '../engine/content.ts';
import {inspect} from '../installer/setup.ts';
const html='<!doctype html><html><head><title>Fruit &amp; flowers</title><meta name="robots" content="noindex"><meta charset="utf-8"></head><body><h1 data-pageferry-field="title">Hello</h1></body></html>';
const doc=attachSeo({id:'home',label:'Home',file:'index.html',fields:[{id:'title',label:'Heading',path:'/html/title',kind:'text'}]},html);
test('SEO roundtrip escapes HTML, preserves unrelated head data and validates canonical',()=>{
  const values=readValues(html,doc);
  assert.equal(values['pf-seo-title'],'Fruit & flowers');
  assert.equal(values['pf-seo-robots'],'noindex');
  const next={...values,'pf-seo-title':'Title </title><script>','pf-seo-description':'A "quote" & more','pf-seo-canonical':'https://example.org/','pf-seo-social':'Test','pf-seo-image':'https://example.org/fruit.webp','pf-seo-summary':'Fruit'};
  checkSeo(next,values,'https://example.org');
  assert.throws(()=>checkSeo(next,values,'https://wrong.example.org'));
  const result=updateSource(html,doc,next);
  assert.deepEqual(readValues(result,doc),next);
  assert.ok(result.includes('<meta charset="utf-8">'));
  assert.ok(!result.includes('<script>'));
  assert.equal(updateSource(result,doc,next),result);
  assert.deepEqual(readValues(updateSource(result,doc,values),doc),values);
});
test('Astro maps static head metadata to the same content document as the body',async()=>{
 const source=html.replace(' data-pageferry-field="title"','');
 const path='src/pages/index.astro';
 const plan=(await inspect(new Map([[path,{size:source.length,text:async()=>source}]]),false)).plan([path],'https://example.org');
 assert.match(plan.get(path),/pageferryCopy\["pf-seo-title"\]/);
 assert.equal(JSON.parse(plan.get('content/pageferry/index.json'))['pf-seo-robots'],'noindex');
});
