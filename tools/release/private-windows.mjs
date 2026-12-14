// Private detached signature over a domain-separated SHA-256 manifest.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdtempSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
const [mode,file,hash,key]=process.argv.slice(2);
if(!['sign','verify'].includes(mode)||!key||!file?.endsWith('.exe')||!/^[a-f0-9]{64}$/i.test(hash))
 throw Error('Expected sign or verify, installer.exe, expected SHA256 and key path');
const digest=()=>createHash('sha256').update(readFileSync(file)).digest('hex');
if(digest()!==hash.toLowerCase()) throw Error('Unexpected installer digest');
const signature=resolve(file+'.sig');
if(mode==='sign' && existsSync(signature)) throw Error('Signature already exists');
const pub=readFileSync(mode==='sign'?key+'.pub':key,'utf8').trim().split(/\s+/);
if(pub[0]!=='ssh-ed25519'||!/^[a-zA-Z0-9+/]+=*$/.test(pub[1])) throw Error('Expected Ed25519 public key');
const dir=mkdtempSync(join(tmpdir(),'aurex-check-'));
try {
 const allowed=join(dir,'allowed'),pending=join(dir,'pending');
 writeFileSync(allowed,'owner ssh-ed25519 '+pub[1]+'\n');
 const run=args=>execFileSync('ssh-keygen',['-Y',...args,'-n','aurex-windows-v1'],{
  input:Buffer.from('SHA256 '+hash.toLowerCase()+'\n'),stdio:['pipe','pipe','inherit']
 });
 if(mode==='sign') writeFileSync(pending,run(['sign','-f',resolve(key)]));
 run(['verify','-f',allowed,'-I','owner','-s',mode==='sign'?pending:signature]);
 if(digest()!==hash.toLowerCase()) throw Error('Installer changed');
 if(mode==='sign') writeFileSync(signature,readFileSync(pending),{flag:'wx'});
 console.log('Private signature verified. Windows publisher trust is unchanged.');
} finally {rmSync(dir,{recursive:true,force:true})}
