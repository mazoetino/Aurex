import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,existsSync,chmodSync} from 'node:fs';
import {createHash,X509Certificate} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {join,resolve} from 'node:path';
import {homedir} from 'node:os';

const [apk,expected,output]=process.argv.slice(2);
const hash=file=>createHash('sha256').update(readFileSync(file)).digest('hex');
if(!apk||!output||!expected?.match(/^[a-f0-9]{64}$/i)||hash(apk)!==expected.toLowerCase()||existsSync(output))
 throw Error('Supply the unsigned APK, its verified SHA-256 and a new output path.');
const dir=join(process.env.LOCALAPPDATA||homedir(),'AUREX-Signing');
const key=join(dir,'owner.p12'),pin=join(dir,'certificate.sha256'),alias='aurex';
const fixture=process.env.CI==='true'&&process.env.GITHUB_ACTIONS==='true'&&process.env.AUREX_FIXTURE_PASSWORD;
if(!fixture&&(process.env.CI||process.env.AUREX_FIXTURE_PASSWORD))throw Error('Use a private local console.');
if(!fixture&&!process.stdin.isTTY)throw Error('Interactive console required');
const extra=fixture?['-storepass:env','AUREX_FIXTURE_PASSWORD']:[];
const sdk=process.env.ANDROID_SDK_ROOT||process.env.ANDROID_HOME||join(process.env.LOCALAPPDATA||homedir(),'Android','Sdk');
const jar=process.env.AUREX_APKSIGNER_JAR||join(sdk,'build-tools','35.0.0','lib','apksigner.jar');
if(!existsSync(jar))throw Error('Install Android SDK Build Tools 35.0.0 or set AUREX_APKSIGNER_JAR.');
process.env.AUREX_APKSIGNER_JAR=jar;
execFileSync('java',['-jar',jar,'version'],{stdio:'inherit'});
mkdirSync(dir,{recursive:true,mode:0o700});
if(!existsSync(key)){
 if(existsSync(pin))throw Error('Restore the original owner.p12 from backup. Refusing to replace the signing identity.');
 console.log('Creating your Android release key in',dir);
 console.log('Use a unique password from your password manager. Do not lose it.');
 execFileSync('keytool',['-genkeypair','-storetype','PKCS12','-keystore',key,'-alias',alias,'-keyalg','RSA','-keysize','3072','-validity','10950','-dname','CN=AUREX Android Release',...extra],{stdio:'inherit'});
 if(process.platform!=='win32')chmodSync(key,0o600);
}
const der=execFileSync('keytool',['-exportcert','-keystore',key,'-alias',alias,...extra],{stdio:['inherit','pipe','inherit']});
const fingerprint=new X509Certificate(der).fingerprint256.replaceAll(':','').toLowerCase();
if(!existsSync(pin))writeFileSync(pin,fingerprint+'\n',{flag:'wx',mode:0o600});
if(readFileSync(pin,'utf8').trim()!==fingerprint)throw Error('Signing identity mismatch.');
console.log('Keep an encrypted backup of',dir,'and retain this certificate fingerprint:',fingerprint);
execFileSync(process.execPath,[fileURLToPath(new URL('./sign-android.mjs',import.meta.url)),resolve(apk),expected,key,alias,fingerprint,resolve(output)],{stdio:'inherit'});
