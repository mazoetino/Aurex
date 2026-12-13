const allowedAssets=new Set(['/','/index.html','/icon.svg','/app.js','/app.css','/manifest.webmanifest']);
export default {
 async fetch(request,env){
  const url=new URL(request.url);
  const error=status=>new Response(null,{status});
  if(url.search||url.protocol!=='https:')return error(400);
  if(allowedAssets.has(url.pathname)&&request.method==='GET'){
   if(url.pathname==='/')url.pathname='/index.html';
   const asset=await env.ASSETS.fetch(new Request(url));
   const out=new Response(asset.body,asset);
   out.headers.set('Content-Security-Policy',"default-src 'self'; media-src 'self' blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
   out.headers.set('X-Content-Type-Options','nosniff');
   return out;
  }
  if(!/^\/api\/v1\/[a-z0-9/-]+$/.test(url.pathname)||!['GET','POST','DELETE'].includes(request.method))return error(404);
  if(!/^https:\/\/aurex[a-z0-9-]*\.onrender\.com$/.test(env.AUREX_ORIGIN||''))return error(503);
  const auth=request.headers.get('Authorization');
  if(!auth?.startsWith('Bearer '))return error(401);
  if(request.headers.has('Origin')&&request.headers.get('Origin')!==url.origin)return error(403);
  const response=await fetch(env.AUREX_ORIGIN+url.pathname,{method:request.method,
   headers:{Authorization:auth,...(request.body?{'Content-Type':'application/json'}:{})},
   body:request.body,redirect:'manual'});
  if(response.status>=300&&response.status<400)return error(502);
  return new Response(response.body,{status:response.status,headers:{
   'Cache-Control':'no-store','Content-Type':'application/json','X-Content-Type-Options':'nosniff'
  }});
 }
};
