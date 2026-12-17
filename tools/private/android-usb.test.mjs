import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { connect } from 'node:net';
import { randomBytes, createCipheriv, createDecipheriv } from 'node:crypto';
import { usbServer } from './android-usb.mjs';

test('USB chat accepts fragmented authenticated messages and refuses tampering and replay', async t => {
  const key = randomBytes(16);
  const calls = [];
  const server = usbServer(key, async question => { calls.push(question); return '42 ✓'; });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(() => server.close());
  async function send(frame) {
    const socket = connect(server.address().port,'127.0.0.1');
    await once(socket,'connect');
    socket.write(frame.subarray(0,2));
    await new Promise(resolve => setTimeout(resolve,10));
    socket.write(frame.subarray(2));
    const chunks = [];
    for await (const chunk of socket) chunks.push(chunk);
    return Buffer.concat(chunks);
  }
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-128-gcm',key,iv);
  cipher.setAAD(Buffer.from('ask'));
  const frame = Buffer.concat([Buffer.alloc(4),iv,cipher.update('6 × 7'),cipher.final(),cipher.getAuthTag()]);
  frame.writeUInt32BE(frame.length-4);
  const bad = Buffer.from(frame);
  bad[16] ^= 1;
  assert.equal((await send(bad)).length,0);
  const result = await send(frame);
  assert.equal(result.readUInt32BE(),result.length-4);
  const dec = createDecipheriv('aes-128-gcm',key,result.subarray(4,16));
  dec.setAAD(Buffer.concat([Buffer.from('reply'),iv]));
  dec.setAuthTag(result.subarray(-16));
  assert.equal(Buffer.concat([dec.update(result.subarray(16,-16)),dec.final()]).toString(),'42 ✓');
  assert.equal((await send(frame)).length,0);
  assert.deepEqual(calls,['6 × 7']);
});
