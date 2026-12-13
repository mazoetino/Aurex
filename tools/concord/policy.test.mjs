import {test} from 'node:test';
import assert from 'node:assert/strict';
import {acceptCallback,authorizeURL,summarize} from './policy.mjs';
test('Concord callback binds state and refuses writes or foreign authorization hosts',()=>{
 assert.equal(acceptCallback('/callback?code=x&state=y','z'),null);
 assert.equal(acceptCallback('/callback?state=y&code=x','y'),'x');
 assert.throws(()=>authorizeURL(new URL('https://concord.tech.other.example/')));
 assert.throws(()=>authorizeURL(new URL('https://api.concord.tech/?scope=write')));
});
test('only read-only aggregate results with numeric fields survive',async()=>{
 const calls=[];
 const item={name:'get_consent_summary',annotations:{readOnlyHint:true},inputSchema:{}};
 const summary=await summarize({
  async listTools(){return {tools:[item,{...item,name:'delete_user'},{...item,name:'list_privacy_requests'},{...item,annotations:{}},{...item,inputSchema:{required:['organization']}}]}},
  async callTool(x){calls.push(x.name);return {structuredContent:{total:3,name:'private',pending:'secret'}}}
 });
 assert.deepEqual(calls,['get_consent_summary']);
 assert.deepEqual(summary,{get_consent_summary:{total:3}});
});
