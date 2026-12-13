import {createServer} from 'node:http';
import {randomBytes} from 'node:crypto';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {UnauthorizedError} from '@modelcontextprotocol/sdk/client/auth.js';
import {authorizeURL,acceptCallback,endpoint,summarize} from './policy.mjs';

const state=randomBytes(32).toString('hex');
let redirect,verifier,credentials,session,finish;
const done=new Promise(resolve=>{finish=resolve});
const server=createServer((req,res)=>{
 res.setHeader('Cache-Control','no-store');
 res.setHeader('Referrer-Policy','no-referrer');
 res.setHeader('Content-Security-Policy',"default-src 'none'");
 if(req.method!=='GET'||req.headers.host!==server.address().address+':'+server.address().port){
  res.writeHead(400).end();return;
 }
 if(req.url==='/login'&&redirect){res.writeHead(302,{Location:redirect}).end();return}
 const code=acceptCallback(req.url,state);
 if(!code||!redirect){res.writeHead(400).end('Invalid authorization response');return}
 redirect=undefined;
 res.end('Return to the AUREX Concord terminal.');
 finish(code);
});
const client=()=>new Client({name:'aurex-concord-readonly',version:'1.0.0'},{capabilities:{}});
let active=client();
const timeout=setTimeout(()=>finish(null),180000);
try{
 await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 const redirectUrl=origin+'/callback';
 const authProvider={
  redirectUrl,state:()=>state,
  clientMetadata:{client_name:'AUREX aggregate review',redirect_uris:[redirectUrl],grant_types:['authorization_code'],response_types:['code'],token_endpoint_auth_method:'none'},
  clientInformation:()=>credentials,saveClientInformation:v=>{credentials=v},
  tokens:()=>session,saveTokens:v=>{session=v},
  codeVerifier:()=>verifier,saveCodeVerifier:v=>{verifier=v},
  redirectToAuthorization:url=>{
   redirect=authorizeURL(url);
   console.log('Open '+origin+'/login and approve read-only access for your chosen organization. Decline writes and data-subject access.');
  }
 };
 const transport=()=>new StreamableHTTPClientTransport(new URL(endpoint),{authProvider,requestInit:{redirect:'error'}});
 const connection=transport();
 try{await active.connect(connection)}
 catch(error){
  if(!(error instanceof UnauthorizedError)||!redirect)throw error;
  const code=await done;
  if(!code)throw Error('Timeout');
  await connection.finishAuth(code);
  await active.close();
  active=client();
  await active.connect(transport());
 }
 const report=await summarize(active);
 console.log(Object.keys(report).length?JSON.stringify(report,null,2):'No compatible aggregate summaries available. No record access attempted.');
}catch{
 console.error('Concord connection unavailable. Check organization permissions, OAuth support and network access.');
 process.exitCode=1;
}finally{
 clearTimeout(timeout);
 await active.close().catch(()=>{});
 server.close();
 server.closeAllConnections();
}
