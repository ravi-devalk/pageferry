import { chromium } from 'playwright-core';
import { appendFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const base = 'https://pageferry.app';
const browser = await chromium.launch({channel: 'chrome', headless: true});
const checks = [
  ['Homepage', '/', 'main h1'],
  ['Dutch homepage', '/nl/', 'main h1'],
  ['www', 'https://www.pageferry.app/', 'main h1'],
  ['Login', '/admin/', '#client-password'],
  ['Dutch login', '/nl/admin/', '#client-password'],
  ['Session', '/api/session'],
  ['Editor', '/admin/?demo=1', '#edit-title']
];

async function probe([label, path, selector]) {
  const page = await browser.newPage({locale: 'en-US', serviceWorkers:'block'});
  page.setDefaultTimeout(12000);
  try {
    const url = new URL(path,base).href;
    if (!selector) {
      const r = await page.request.get(url,{maxRedirects:0, timeout:12000});
      if(r.status()!==200 || (await r.json()).user!==null) throw Error('session');
    } else {
      const r = await page.goto(url,{waitUntil:'domcontentloaded',timeout:15000});
      if(!r?.ok() || new URL(page.url()).origin!==base) throw Error('navigation');
      await page.locator(selector).first().waitFor({state:'visible'});
      if(label==='Editor'){
        const preview=page.frameLocator('iframe').locator('[data-pageferry-field=title]');
        await preview.click();
        await page.fill('#edit-title','Pageferry preview check');
        await page.frameLocator('iframe').getByText('Pageferry preview check',{exact:true}).waitFor({state:'visible'});
      }else if(path.includes('admin')){
        await page.locator('[data-client-login] button[type=submit]').waitFor({state:'visible'});
      }else if(!(await page.title()).includes('Pageferry')) throw Error('title');
    }
    console.log(label,'OK');
    return false;
  }catch(e){
    console.log(label,'failed',e.name);
    return true;
  }finally{await page.close()}
}
try{
  const bad=await Promise.all(checks.map(probe));
  if(bad.some(Boolean)){
    await sleep(30000);
    await Promise.all(checks.map(async(c,i)=>{if(bad[i])bad[i]=await probe(c)}));
  }
  const state=bad.map(Number).join('');
  console.log('Status',state);
  if(process.env.GITHUB_OUTPUT)appendFileSync(process.env.GITHUB_OUTPUT,'state='+state+'\n');
}finally{await browser.close()}
