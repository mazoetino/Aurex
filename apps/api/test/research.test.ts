import {test} from 'node:test';
import assert from 'node:assert/strict';
import {research} from '../src/research.js';
const example={countryiso3code:'ZWE',indicator:{id:'IT.NET.USER.ZS'},date:'2024',value:55.1};
const response=(items:unknown[])=>Response.json([{untrusted:'override'},items]);
test('research has a fixed destination, dated evidence and fails closed on contradictory observations',async()=>{
 const report=await research('connectivity',async(url,options)=>{
  assert.equal(String(url),'https://api.worldbank.org/v2/country/ZWE/indicator/IT.NET.USER.ZS?format=json&per_page=12');
  assert.equal(options?.redirect,'error');
  assert.equal(options?.body,undefined);
  assert.equal(options?.headers,undefined);
  return response([example,example,{...example,date:'2025',value:null}]);
 },new Date('2026-12-14'));
 assert.match(report,/2024 · 55.10%/);
 assert.match(report,/Retrieved 2026-12-14/);
 assert.ok(!report.includes('override'));
 for(const rows of [[],[{...example,countryiso3code:'XXX'}],[example,{...example,value:32}],[{...example,date:'2999'}]]){
  await assert.rejects(research('connectivity',async()=>response(rows)));
 }
});
