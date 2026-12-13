import test from 'node:test';
import assert from 'node:assert/strict';
import {agents} from '../src/agents/catalog.js';
import {agentSchema,planTask,workOnTask} from '../src/agents/router.js';
test('all roles selectable and routing ranks unique strengths, prioritizing privacy review',()=>{
 assert.equal(Object.keys(agents).length,17);
 for(const name of Object.keys(agents))assert.equal(agentSchema.parse(name),name);
 const plan=planTask('Review GitHub code','Concord consent privacy and testing');
 assert.equal(plan.lead,'developer');
 assert.equal(plan.reviewer,'privacy');
 assert.equal(planTask('budget budget budget','code bug github software').lead,'developer');
 assert.equal(planTask('compare suppliers','', 'finance').lead,'finance');
 assert.equal(planTask('Concord.tech privacy','').lead,'privacy');
 assert.equal(planTask('/calc 1 + 2','security').reviewer,undefined);
});
test('mixed tasks receive a second pass, simple tasks cost one call and review failure is visible',async()=>{
 let n=0;
 const provider={async respond(){return String(++n)}};
 const basic={title:'budget',description:'',agent:'auto' as const};
 assert.equal((await workOnTask(provider,basic)).review,'single');
 assert.equal(n,1);
 const mixed={...basic,description:'supplier'};
 assert.equal((await workOnTask(provider,mixed)).result,'3');
 assert.equal(n,3);
 const failure=await workOnTask({async respond(){if(++n===5)throw Error();return 'draft'}},mixed);
 assert.equal(failure.review,'unavailable');
 assert.equal(failure.result,'draft');
});
