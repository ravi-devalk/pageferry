import {connect} from 'node:tls';
import {resolve4,resolve6} from 'node:dns/promises';
import {BlockList,isIPv4} from 'node:net';

const api='https://pageferry.app/api/checks/certificates';
const blocked=new BlockList();
for(const cidr of ['0.0.0.0/8','10.0.0.0/8','100.64.0.0/10','127.0.0.0/8','169.254.0.0/16','172.16.0.0/12','192.0.0.0/24','192.0.2.0/24','192.88.99.0/24','192.168.0.0/16','198.18.0.0/15','198.51.100.0/24','203.0.113.0/24','224.0.0.0/3']){
  const [addr,len]=cidr.split('/');
  blocked.addSubnet(addr,Number(len));
}
async function check(origin){
  const url=new URL(origin);
  if(origin!==url.origin||url.protocol!=='https:'||url.port)throw Error('Invalid origin');
  const host=url.hostname;
  const addresses=await resolve4(host).catch(()=>[]);
  const addr=addresses.find(a=>isIPv4(a)&&!blocked.check(a))||
    (await resolve6(host).catch(()=>[])).find(a=>/^[23][\da-f]{3}:/i.test(a)&&!/^200[12]:/i.test(a));
  if(!addr)throw Error('No public address');
  return new Promise((resolve,reject)=>{
    const socket=connect({host:addr,servername:host,port:443,rejectUnauthorized:true},()=>{
      const expires=Date.parse(socket.getPeerCertificate().valid_to)/1000;
      socket.destroy();
      resolve(expires);
    });
    socket.setTimeout(12000,()=>socket.destroy(Error('TLS timeout')));
    socket.once('error',reject);
  });
}
async function request(data){
  const endpoint=new URL(process.env.ACTIONS_ID_TOKEN_REQUEST_URL);
  endpoint.searchParams.set('audience',api);
  const credentials=await fetch(endpoint,{redirect:'error',headers:{Authorization:'Bearer '+process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN},signal:AbortSignal.timeout(10000)});
  if(!credentials.ok)throw Error('Identity unavailable');
  const {value}=await credentials.json();
  const response=await fetch(api,{method:'POST',redirect:'error',headers:{Origin:new URL(api).origin,Authorization:'Bearer '+value,'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(30000)});
  if(!response.ok)throw Error('Certificate service HTTP '+response.status);
  return response.json();
}
if(process.env.GITHUB_ACTIONS==='true'){
  const {origins}=await request({action:'list'});
  const results=[];
  for(let i=0;i<origins.length;i+=5){
    const part=await Promise.all(origins.slice(i,i+5).map(async origin=>({origin,expires:await check(origin).catch(()=>null)})));
    results.push(...part);
  }
  if(results.length)await request({action:'save',results});
  console.log('Checked %d certificates. %d unavailable.',results.length,results.filter(x=>!x.expires).length);
  if(results.some(x=>!x.expires))process.exitCode=1;
}
export {check};
