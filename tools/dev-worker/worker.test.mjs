import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
test('roadmap has unique milestones and valid states',async()=>{
 const {jobs}=JSON.parse(await readFile(new URL('./plan.json',import.meta.url),'utf8'));
 assert.ok(jobs.length);
 assert.equal(new Set(jobs.map(j=>j.id)).size,jobs.length);
 for(const j of jobs) assert.ok(['pending','verified'].includes(j.status));
});
