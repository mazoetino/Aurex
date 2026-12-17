import { createServer } from 'node:net';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { askJarvis } from './openjarvis.mjs';

export function usbServer(key, ask) {
  const seen = new Set();
  let busy = false;
  const server = createServer(socket => {
    socket.on('error', () => socket.destroy());
    socket.setTimeout(10000, () => socket.destroy());
    let frame = Buffer.alloc(0);
    socket.on('data', async chunk => {
      if (frame.length + chunk.length > 6032) return socket.destroy();
      frame = Buffer.concat([frame, chunk]);
      if (frame.length < 4) return;
      const length = frame.readUInt32BE();
      if (length < 29 || length > 6028 || frame.length > length + 4) return socket.destroy();
      if (frame.length < length + 4) return;
      socket.pause();
      socket.removeAllListeners("data");
      socket.setTimeout(310000);
      try {
        const nonce = frame.subarray(4,16);
        const id = nonce.toString('hex');
        if (seen.has(id) || seen.size >= 1000) return socket.destroy();
        const dec = createDecipheriv('aes-128-gcm', key, nonce);
        dec.setAAD(Buffer.from('ask'));
        dec.setAuthTag(frame.subarray(-16));
        const question = Buffer.concat([dec.update(frame.subarray(16,-16)), dec.final()]).toString();
        if (!question.trim() || question.length > 2000) return socket.destroy();
        seen.add(id);
        let answer = 'PC busy. Try again shortly.';
        if (!busy) {
          busy = true;
          try { answer = await ask(question); }
          catch { answer = 'OpenJarvis failed. Check the PC. No cloud retry.'; }
          finally { busy = false; }
        }
        if (socket.destroyed) return;
        const iv = randomBytes(12);
        const enc = createCipheriv('aes-128-gcm', key, iv);
        enc.setAAD(Buffer.concat([Buffer.from('reply'), nonce]));
        const body = Buffer.concat([iv, enc.update(answer.slice(0,12000)), enc.final(), enc.getAuthTag()]);
        const size = Buffer.alloc(4);
        size.writeUInt32BE(body.length);
        socket.end(Buffer.concat([size,body]));
        socket.resume();
      } catch { socket.destroy(); }
    });
  });
  server.maxConnections = 8;
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const token = process.env.AUREX_JARVIS_SESSION;
  delete process.env.AUREX_JARVIS_SESSION;
  if (!token) throw Error('Start with -AndroidUsb');
  const key = randomBytes(16);
  const server = usbServer(key, question => askJarvis(question, token));
  server.listen(18765, '127.0.0.1', () => {
    console.log('AUREX USB key (one hour):', key.toString('hex').match(/.{4}/g).join(' '));
    console.log('Press Enter to stop. Test data only. OpenJarvis may log questions.');
    process.stdin.once('data', () => process.exit(0));
    setTimeout(() => process.exit(0), 3600000);
  });
}
