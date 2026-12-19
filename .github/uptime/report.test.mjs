import test from 'node:test';
import assert from 'node:assert/strict';
import {report} from './report.mjs';
const ok='0000000',fail='0000001';
for(const [before,STATE,expected,manual=false] of [
  [ok,ok,null],[ok,fail,/Storing/],[fail,fail,null],[fail,ok,/weer bereikbaar/],
  [fail,'1000000',/Homepage/],[ok,ok,/test geslaagd/,true],[null,fail,/Storing/]
]){
  test([before,STATE,manual].join(' '),async()=>{
    const mail=[];
    await report({STATE,RESEND_KEY:'dummy',RECIPIENT:'test@example.invalid',GH_TOKEN:'dummy',TEST_MAIL:String(manual)},async(url,params)=>{
      if(url.includes('/workflows/'))return Response.json({workflow_runs:before?[{id:1}]:[]});
      if(url.endsWith('/jobs'))return Response.json({jobs:[{name:'Status '+before,conclusion:'success'}]});
      assert.equal(url,'https://api.resend.com/emails');
      mail.push(JSON.parse(params.body));
      return Response.json({});
    });
    assert.equal(mail.length,expected?1:0);
    if(expected){
      assert.match(mail[0].subject,expected);
      assert.match(mail[0].html,/pageferry-mail.png/);
      assert.match(mail[0].text,/pageferry.app\/admin/);
    }
  });
}
