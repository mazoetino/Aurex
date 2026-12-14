import type {AIProvider} from './provider.js';
import {adviceProviders} from './advice.js';

export function protectedInput(input:string,secrets:readonly string[]){
 const text=input.normalize('NFKC').replace(/[\p{Cf}\p{Mn}]/gu,'').trim();
 // Protect service credentials without guessing passwords from ordinary text.
 return secrets.some(s=>s.length>=8&&(input.includes(s)||text.includes(s)))||
  /\b(?:otp|verification code|api[ _-]?key|access[ _-]?token)\s*(?:[:=]|is\b)\s*\S/i.test(text)||
  /\bbearer\s+[\w.-]+|(?:sk-|gsk_|ghp_|AIza)[\w-]{8,}|-----BEGIN [A-Z ]*PRIVATE KEY-----/i.test(text);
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
