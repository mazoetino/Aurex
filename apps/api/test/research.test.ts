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

test('annual comparisons use adjacent years, percentage points and practical checks',async()=>{
 const report=(key:Parameters<typeof research>[0],id:string,values:[string,number|null][])=>research(key,
  async()=>response(values.map(([date,value])=>({...example,date,value,indicator:{id}}))),new Date('2026-12-15'));
 const internet=(rows:[string,number|null][])=>report('connectivity',example.indicator.id,rows);
 const up=await internet([['2024',50],['2026',null],['2025',53.5]]);
 assert.match(up,/2024 to 2025 · Up 3.50 percentage points/);
 assert.match(up,/paid orders per enquiry/);
 const inflation=await report('inflation','FP.CPI.TOTL.ZG',[['2025',12],['2024',15]]);
 assert.match(inflation,/Down 3.00 percentage points/);
 assert.match(inflation,/does not prove prices fell/);
 assert.match(await report('growth','NY.GDP.MKTP.KD.ZG',[['2024',-4],['2025',-2]]),/Up 2.00 percentage points/);
 const gap=await internet([['2025',50],['2024',null],['2023',41]]);
 assert.match(gap,/Missing data for 2024/);
 assert.doesNotMatch(gap,/percentage points/);
 const old=await internet([['2019',12],['2020',14]]);
 assert.match(old,/Historical data only/);
 assert.doesNotMatch(old,/paid orders per enquiry/);
 assert.match(await internet([['2025',22.002],['2024',22.001]]),/Unchanged at displayed precision/);
});
