import { createInterface } from 'node:readline/promises';
import { stripVTControlCharacters } from 'node:util';
import { pathToFileURL } from 'node:url';

export async function askJarvis(question, key, request = fetch) {
  if (!/^[!-~]{16,256}$/.test(key ?? '')) throw Error('Invalid OpenJarvis key.');
  if (!question.trim() || question.length > 2000) throw Error('Enter 1 to 2000 characters.');
  const response = await request('http://127.0.0.1:8765/v1/chat/completions', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(300000),
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
    body: JSON.stringify({
      model: 'qwen2.5:0.5b', stream: false, max_tokens: 96,
      messages: [{ role: 'user', content: question }]
    })
  });
  if (!response.ok) throw Error('OpenJarvis HTTP ' + response.status);
  const reply = (await response.json())?.choices?.[0]?.message?.content;
  if (typeof reply !== 'string' || !reply.trim()) throw Error('No text from OpenJarvis.');
  return stripVTControlCharacters(reply).replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, '');
}

async function main() {
  const key = process.env.AUREX_JARVIS_SESSION;
  delete process.env.AUREX_JARVIS_SESSION;
  if (!key) throw Error('Start with Start-Private.ps1 -OpenJarvis');
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  console.log('AUREX | OpenJarvis preview. The server may log prompts. Test data only. /exit closes chat.');
  try {
    for (;;) {
      const line = (await terminal.question('You > ')).trim();
      if (line === '/exit') break;
      if (!line) continue;
      if (line.startsWith('/')) { console.log('Only /exit is available here.'); continue; }
      try {
        console.log('AUREX >', await askJarvis(line, key));
      } catch (error) {
        console.error('OpenJarvis unavailable. Check port 8765, key and model. No fallback used.',
          error.message.match(/^OpenJarvis HTTP \d{3}$|^Enter 1 to 2000 characters\.$/)?.[0] ?? '');
      }
    }
  } finally { terminal.close(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
