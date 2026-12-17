import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { askJarvis } from './openjarvis.mjs';

const key = 'test-only-key-12345';
test('one question per request, auth, sanitized text, no redirect or fallback', async t => {
  const seen = [];
  const server = createServer(async (req, res) => {
    let data = '';
    for await (const chunk of req) data += chunk;
    seen.push([req.url, req.method, req.headers.authorization, JSON.parse(data)]);
    if (seen.length === 2) res.writeHead(307, {location: '/elsewhere'});
    else if (seen.length === 3) res.writeHead(401);
    res.end(JSON.stringify({choices:[{message:{content:'\x1b[31m42\x1b[0m'}}]}));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const request = (url, options) => {
    assert.equal(url, 'http://127.0.0.1:8765/v1/chat/completions');
    return fetch(url.replace(':8765', ':' + server.address().port), options);
  };
  assert.equal(await askJarvis('6*7', key, request), '42');
  assert.deepEqual(seen[0], ['/v1/chat/completions','POST','Bearer ' + key, {
    model:'qwen2.5:0.5b', stream:false, max_tokens:96, messages:[{role:'user',content:'6*7'}]
  }]);
  await assert.rejects(askJarvis('redirect', key, request), /fetch failed/);
  await assert.rejects(askJarvis('unauthorized', key, request), /HTTP 401/);
  assert.equal(seen.length, 3);
});
test('reject invalid inputs and non-text answers', async () => {
  await assert.rejects(askJarvis('Hello', ''), /key/);
  await assert.rejects(askJarvis(' ', key), /characters/);
  await assert.rejects(askJarvis('x'.repeat(2001), key), /characters/);
  await assert.rejects(askJarvis('Hello', key, async () => Response.json({choices:[]})), /No text/);
});
