import type {AIProvider} from './provider.js';
import {adviceProviders} from './advice.js';

export function protectedInput(input:string,secrets:readonly string[]){
 const text=input.normalize('NFKC').replace(/[\p{Cf}\p{Mn}]/gu,'').trim();
 // Match credential disclosures, not message length, punctuation or standalone numbers.
 const label=String.raw`(?:p[\s_-]*[a4][\s_-]*s[\s_-]*s[\s_-]*w[\s_-]*[o0][\s_-]*r[\s_-]*d|passwd|pwd|pswd|pass[ _-]?(?:phrase|code)|(?:api|secret|access|private)[ _-]?key|access[ _-]?token|(?:security|verification|one.time|auth)[ _-]?code|(?:seed|recovery)[ _-]?phrase|otp|pin|cvv|token|secret)`;
 const assignment=new RegExp(String.raw`\b${label}\b\s*(?:[:=]|(?:is|was)\b)\s*\S`,'i');
 return secrets.some(s=>s.length>=8&&text.includes(s))||
  assignment.test(text)||
  /\b(?:my|the|your)\s+(?:password|passphrase|passwd|passcode)\s+(?!reset\b|manager\b|policy\b|requirements?\b|security\b|for\b|on\b)\S+/i.test(text)||
  /\b(?:pin|otp|cvv|verification code|passcode|authentication code)\s+\d{3,10}\b/i.test(text)||
  /\bbearer\s+[\w.-]+|:\/\/[^\s/]+:[^\s/]+@|(?:sk-|gsk_|ghp_|AIza)[\w-]{8,}|-----BEGIN [A-Z ]*PRIVATE KEY-----/i.test(text)||
  /(?:^|\s)(?=\S*[a-z])(?=\S*[A-Z])(?=\S*\d)[a-zA-Z0-9]*[!@#$%^&*][a-zA-Z0-9!@#$%^&*]{3,}(?:\s|$)/.test(text);
}
export function conversation(env:NodeJS.ProcessEnv,cloud?:AIProvider){
 if(!cloud||env.AUREX_CLOUD_CHAT_ENABLED!=='true'||!adviceProviders(env).length)return;
 const secrets=[env.AUREX_TOKEN,env.GEMINI_API_KEY,env.GROQ_API_KEY,env.DATABASE_URL].filter((x):x is string=>!!x);
 return {async reply(message:string){
  if(protectedInput(message,secrets))return 'I kept that message out of external AI. It appears to contain a credential. Remove the credential and try again.';
  const answer=await cloud.respond([{role:'user',content:'You are AUREX. Reply warmly and concisely for spoken playback. Never request credentials. You have no tools or private records. User message follows.\n'+message}]);
  return answer.slice(0,8000);
 }};
}
