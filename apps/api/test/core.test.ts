import {test} from 'node:test';
import assert from 'node:assert/strict';
import {authorize} from '../src/policy.js';
import {transition} from '../src/tasks/state.js';
test('critical action requires scope and approval',()=>{assert.equal(authorize('critical',[],true),false);assert.equal(authorize('critical',['critical']),false);assert.equal(authorize('critical',['critical'],true),true);});
test('task state machine rejects terminal transitions',()=>{assert.equal(transition('pending','running'),'running');assert.throws(()=>transition('succeeded','running'));});
