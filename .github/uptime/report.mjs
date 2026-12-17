import {appendFileSync} from 'node:fs';
const names=['Homepage','Nederlandse homepage','www','Inloggen','Nederlands inloggen','Sessie-API','Editor (demo)'];
export async function report(env,request=fetch){
  const {STATE,GH_TOKEN,GITHUB_REPOSITORY:repo,GITHUB_RUN_ID:id,RESEND_KEY,RECIPIENT}=env;
  if(!/^[01]{7}$/.test(STATE)||!RESEND_KEY||!RECIPIENT||!GH_TOKEN) throw Error('Invalid monitor configuration');
  async function github(path){
    const r=await request('https://api.github.com/repos/'+repo+'/actions/'+path,{
      headers:{Authorization:'Bearer '+GH_TOKEN},redirect:'error',signal:AbortSignal.timeout(15000)
    });
    if(!r.ok)throw Error('GitHub API '+r.status);
    return r.json();
  }
  const {workflow_runs:runs}=await github('workflows/uptime.yml/runs?branch=main&status=success&per_page=5');
  const last=runs.find(run=>String(run.id)!==id);
  let before='0000000';
  if(last){
    const {jobs}=await github('runs/'+last.id+'/jobs');
    before=jobs.find(j=>j.conclusion==='success'&&/^Status [01]{7}$/.test(j.name))?.name.slice(7);
    if(!before)throw Error('Missing previous status');
  }
  const down=names.filter((_,i)=>STATE[i]==='1');
  const restored=names.filter((_,i)=>STATE[i]==='0'&&before[i]==='1');
  const status=down.length?'Onbereikbaar na twee controles — '+down.join(', '):'Alle zeven controles zijn geslaagd.';
  if(env.GITHUB_STEP_SUMMARY)appendFileSync(env.GITHUB_STEP_SUMMARY,status+'\n');
  if(STATE===before&&env.TEST_MAIL!=='true')return;
  const subject=down.length?'Storing bij Pageferry — '+down.join(', '):restored.length?'Pageferry is weer bereikbaar':'Pageferry-test geslaagd';
  const text=[status,restored.length?'Weer bereikbaar — '+restored.join(', '):'',
    new Date().toLocaleString('nl-NL',{timeZone:'Europe/Amsterdam'})+' (Amsterdam)',
    'https://pageferry.app/','https://pageferry.app/admin/','https://github.com/'+repo+'/actions/runs/'+id
  ].filter(Boolean).join('\n\n');
  const result=await request('https://api.resend.com/emails',{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
    headers:{Authorization:'Bearer '+RESEND_KEY,'Content-Type':'application/json','Idempotency-Key':'pageferry-uptime-'+id},
    body:JSON.stringify({from:'Pageferry <status@mail.pageferry.app>',to:[RECIPIENT],subject,text})
  });
  if(!result.ok)throw Error('Mail service '+result.status);
  console.log('Notification accepted');
}
if(process.env.GITHUB_ACTIONS==='true' && process.argv[1]?.endsWith('/report.mjs'))await report(process.env);
