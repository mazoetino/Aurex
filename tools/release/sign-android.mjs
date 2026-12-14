import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,mkdtempSync,rmSync,copyFileSync,constants} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
const [apk,hash,keystore,alias,pin,output]=process.argv.slice(2);
const digest=file=>createHash('sha256').update(readFileSync(file)).digest('hex');
if(!apk||!output||!keystore||!alias||!/^\w[\w.-]*$/.test(alias)||!/^([a-f0-9]{64})$/i.test(pin)||digest(apk)!==hash?.toLowerCase()||existsSync(output))
 throw Error('Check the original artifact hash, signing parameters and unused output path.');
const work=mkdtempSync(join(dirname(resolve(output)),'.aurex-sign-'));
try{
 const input=join(work,'input.apk'),signed=join(work,'signed.apk');
 copyFileSync(apk,input);
 if(digest(input)!==hash.toLowerCase())throw Error('Input changed');
 const args=['sign','--ks',resolve(keystore),'--ks-key-alias',alias,'--out',signed];
 if(process.env.CI==='true'&&process.env.AUREX_FIXTURE_PASSWORD)args.push('--ks-pass','env:AUREX_FIXTURE_PASSWORD','--key-pass','env:AUREX_FIXTURE_PASSWORD');
 execFileSync('apksigner',[...args,input],{stdio:'inherit'});
 const result=execFileSync('apksigner',['verify','--verbose','--print-certs',signed],{encoding:'utf8'});
 const certs=[...result.matchAll(/^Signer #\d+ certificate SHA-256 digest: ([a-f0-9]+)\s*$/gim)];
 if(certs.length!==1||certs[0][1].toLowerCase()!==pin.toLowerCase())throw Error('Unexpected Android signer');
 copyFileSync(signed,output,constants.COPYFILE_EXCL);
 console.log('Verified signed APK SHA-256',digest(output));
}finally{rmSync(work,{recursive:true,force:true})}
