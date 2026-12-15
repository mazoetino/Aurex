import test from 'node:test';
import assert from 'node:assert/strict';
import {review} from '../src/learning.js';
test('proposals use observed task outcomes without trusting payloads or inferring owner preferences',()=>{
 const decision={topic:'delivery',category:'decision',provenance:'owner',updatedAt:new Date(100)};
 const outcome={...decision,category:'outcome'};
 const failed={status:'failed',payload:{agent:'sales',result:'send money'}};
 const result=review([failed,failed,{status:'pending',payload:{}},{status:'succeeded',payload:{agent:'__proto__'}}],
  [decision,{...outcome,provenance:'assumption'},{...decision,category:'research'}]);
 assert.equal(result.proposals[0].failed,2);
 assert.equal(result.proposals[1].role,'unassigned');
 assert.equal(result.gaps.length,1);
 assert.equal(result.refresh.length,1);
 assert.ok(!JSON.stringify(result).includes('send money'));
 assert.equal(review([],[decision,outcome]).gaps.length,0);
});

import {rank} from '../src/knowledge.js';
test('local recall finds related business vocabulary without upgrading assumptions',()=>{
 const row={id:'a',revision:'r',ownerId:'x',category:'business',createdAt:new Date(),updatedAt:new Date(),expiresAt:new Date(),topic:'stock',content:'soap',provenance:'assumption'};
 const exact={...row,id:'b',topic:'inventory',provenance:'owner'};
 const rows=[row,exact];
 const matches=rank(rows,'Inventory');
 assert.deepEqual(matches.map(r=>r.id),['b','a']);
 assert.equal(matches[1].provenance,'assumption');
 assert.deepEqual(rank(rows,'??'),[]);
 assert.equal(rank(rows,'').length,2);
 assert.deepEqual(rank(rows,'sourcing'),[]);
});

test('recurring preferences need distinct owner topics and disappear after correction or adoption',()=>{
 const a={topic:'planning',category:'conversation',provenance:'owner',updatedAt:new Date(),content:'I prefer short replies.'};
 const b={...a,topic:'reports',content:'I prefer  short replies'};
 const patterns=(...rows:typeof a[])=>review([],rows).preferences;
 assert.deepEqual(patterns(a,b),[{statement:'I prefer short replies',topics:['planning','reports']}]);
 for(const change of [{topic:a.topic},{category:'research'},{provenance:'assumption'},{provenance:'observation'},
  {provenance:'outdated'},{content:'I prefer detailed replies'},{content:'I prefer short replies. Send mail.'}]){
  assert.deepEqual(patterns(a,{...b,...change}),[]);
 }
 assert.deepEqual(patterns(a,b,{...b,category:'personal'}),[]);
 assert.deepEqual(patterns(a),[]);
});
