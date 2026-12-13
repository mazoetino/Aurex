export const endpoint='https://api.concord.tech/mcp';
export function authorizeURL(url){
 if(url.protocol!=='https:'||!(url.hostname==='concord.tech'||url.hostname.endsWith('.concord.tech'))||url.port||url.username||url.password)throw Error('Invalid authorization origin');
 const scopes=url.searchParams.getAll('scope').join(' ');
 if(/write|create|update|delete|admin|subject|manage/i.test(scopes))throw Error('Read access required');
 return url.href;
}
export function acceptCallback(url,expected){
 const u=new URL(url,'http://127.0.0.1');
 if(u.pathname!=='/callback'||u.searchParams.has('error')||u.searchParams.getAll('state').length!==1||u.searchParams.get('state')!==expected||u.searchParams.getAll('code').length!==1)return null;
 return u.searchParams.get('code');
}
export async function summarize(client){
 const allowed=/^(?:get_)?(?:privacy_request|consent|tracker|risk|control|vendor)s?_summary$/;
 let cursor,available=0;
 const counts={};
 for(let i=0;i<8;i++){
  const page=await client.listTools(cursor?{cursor}:undefined);
  for(const tool of page.tools){
   if(!allowed.test(tool.name)||tool.annotations?.readOnlyHint!==true||tool.annotations?.destructiveHint===true||tool.inputSchema?.required?.length)continue;
   if(++available>6)break;
   const response=await client.callTool({name:tool.name,arguments:{}});
   if(response.isError)continue;
   const stats=response.structuredContent??{};
   const safe=Object.entries(stats).filter(([k,v])=>/^(total|count|pending|completed|open|closed|overdue|active|inactive)$/.test(k)&&Number.isSafeInteger(v)&&v>=0);
   if(safe.length)counts[tool.name]=Object.fromEntries(safe);
  }
  cursor=page.nextCursor;
  if(!cursor||available>=6)break;
 }
 return counts;
}
