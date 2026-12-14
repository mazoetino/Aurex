import {execFileSync} from 'node:child_process';
import {createHash,X509Certificate} from 'node:crypto';
import {existsSync,readFileSync,mkdtempSync,rmSync,copyFileSync,constants} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
const [apk,hash,keystore,alias,pin,output]=process.argv.slice(2);
const digest=file=>createHash('sha256').update(readFileSync(file)).digest('hex');
if(!apk||!output||!keystore||!alias||!/^\w[\w.-]*$/.test(alias)||!/^([a-f0-9]{64})$/i.test(pin)||digest(apk)!==hash?.toLowerCase()||existsSync(output))
 throw Error('Check the original artifact hash, signing parameters and unused output path.');
const jar=process.env.AUREX_APKSIGNER_JAR;
if(process.platform==='win32'&&!jar) throw Error('Set AUREX_APKSIGNER_JAR to the trusted Android SDK build-tools lib/apksigner.jar');
const invoke=(args,options)=>jar?execFileSync('java',['-jar',resolve(jar),...args],options):execFileSync('apksigner',args,options);
const work=mkdtempSync(join(dirname(resolve(output)),'.aurex-sign-'));
try{
 const input=join(work,'input.apk'),signed=join(work,'signed.apk');
 copyFileSync(apk,input);
 if(digest(input)!==hash.toLowerCase())throw Error('Input changed');
 const args=['sign','--ks',resolve(keystore),'--ks-key-alias',alias,'--out',signed];
 if(process.env.CI==='true'&&process.env.AUREX_FIXTURE_PASSWORD)args.push('--ks-pass','env:AUREX_FIXTURE_PASSWORD','--key-pass','env:AUREX_FIXTURE_PASSWORD');
 invoke([...args,input],{stdio:'inherit'});
 const result=invoke(['verify','--print-certs','--print-certs-pem',signed],{encoding:'utf8'});
 const certs=result.match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g)??[];
 if(certs.length!==1)throw Error('Expected one Android signing certificate, found '+certs.length);
 const signer=new X509Certificate(certs[0]).fingerprint256.replaceAll(':','').toLowerCase();
 if(signer!==pin.toLowerCase())throw Error('Unexpected Android signer');
 copyFileSync(signed,output,constants.COPYFILE_EXCL);
 console.log('Verified signed APK SHA-256',digest(output));
}finally{rmSync(work,{recursive:true,force:true})}
