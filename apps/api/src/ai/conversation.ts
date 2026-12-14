import type {AIProvider} from './provider.js';
import {adviceProviders} from './advice.js';

export function protectedInput(input:string,secrets:readonly string[]){
 const text=input.normalize('NFKC').replace(/[\p{Cf}\p{Mn}]/gu,'');
 const compact=text.toLowerCase().replace(/[^a-z0-9]/g,'');
 return secrets.some(s=>s.length>=8&&text.includes(s))||
  /password|passwd|passcode|passphrase|apikey|accesskey|accesstoken|privatekey|secretkey|securitycode|verificationcode|recoveryphrase|seedphrase|onetimecode|p4ssw0rd|passw0rd/.test(compact)||
  /\b(?:pwd|otp|pin|bearer|authorization|credentials?|secret|token|2fa|cvv|login|pw|pswd|authcode|mfa)\b|:\/\/[^\s/]+@|(?:sk-|gsk_|ghp_|AIza)[\w-]{8,}|[A-Za-z0-9_=-]{28,}|\b(?!20[0-9][0-9]\b)\d{4,8}\b/i.test(text)||
  /(?=\S*[a-z])(?=\S*\d)(?=\S*[^a-z\d\s])\S{6,}/i.test(text)||
  !/\s/u.test(text);
}

export function conversation(env:NodeJS.ProcessEnv,cloud?:AIProvider){
 if(!cloud||env.AUREX_CLOUD_CHAT_ENABLED!=='true'||!adviceProviders(env).length)return;
 const secrets=[env.AUREX_TOKEN,env.GEMINI_API_KEY,env.GROQ_API_KEY,env.DATABASE_URL].filter((x):x is string=>!!x);
 return {async reply(message:string){
  if(protectedInput(message,secrets))return 'I kept that message out of external AI. Remove credentials, codes or password-like text, and use a full sentence.';
  const answer=await cloud.respond([{role:'user',content:'You are AUREX. Reply warmly and concisely for spoken playback. Never request credentials. You have no tools or private records. User message follows.\n'+message}]);
  return answer.slice(0,8000);
 }};
}
