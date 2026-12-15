import {readFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
const origin='https://aurex-assistant.onrender.com';
async function check(path,status){
 const response=await fetch(origin+path,{redirect:'error',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(90000)});
 assert.equal(response.status,status,'Unexpected HTTP status for '+path);
 return response;
}
const health=await (await check('/health',200)).json();
assert.equal(health.service,'aurex-api');
assert.equal(health.status,'ok');
const ready=await (await check('/ready',200)).json();
assert.deepEqual(ready,{ready:true});
const page=await check('/',200);
assert.ok(page.headers.get('content-security-policy')?.includes("frame-ancestors 'none'"));
assert.equal(page.headers.get('cache-control')?.includes('no-store'),true);
const html=await page.text();
assert.ok(html.includes('id="login"')&&html.includes('id="sessions"'));
for(const path of ['/api/v1/tasks','/api/v1/devices','/api/v1/knowledge/status','/api/v1/learning']){
 const denial=await check(path,401);
 assert.equal(denial.headers.get('cache-control')?.includes('no-store'),true);
}
console.log('Hosted readiness, workspace HTML, privacy headers and four access denials verified');
assert.ok(html.includes('id="archiveKey"')&&html.includes('id="diagnostics"'));
const script=await (await check('/app.js',200)).text();
assert.ok(script.includes('crypto.subtle.encrypt')&&script.includes('Test phrase recognized'));
console.log('Hosted encrypted backup and device check controls verified');
assert.ok(html.includes('id="adviceReview"')&&html.includes('id="adviceSend"'));
assert.ok(script.includes("api('advice/review'")&&script.includes("api('advice/send'"));
console.log('External advice review and consent controls shipped');

for(const [file,body] of [['index.html',html],['app.js',script],['app.css',await (await check('/app.css',200)).text()]]){
 const expected=readFileSync(new URL('../../clients/web/'+file,import.meta.url),'utf8');
 assert.ok(body===expected,'Hosted file differs from release: '+file);
}
assert.ok(html.includes('id="contain"')&&script.includes("api('security/report')"));
console.log('Hosted HTML, JavaScript and CSS match the release.');
// Keep the scheduled checks below Guardian's five denials in one minute.
await new Promise(resolve=>setTimeout(resolve,61000));
const report=await check('/api/v1/security/report',401);
assert.ok(report.headers.get('cache-control')?.includes('no-store'));
console.log('Guardian rejects anonymous access.');
