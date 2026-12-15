import {guardian} from './guardian.js';
import {registerLive,describeFrame} from './ai/live.js';
import {conversation} from './ai/conversation.js';
import {registerPlayback} from './voice/playback.js';
import {registerOperations,workspaceProbe} from './operations.js';
import {verifyWorkspace} from './startup.js';
import {localReasoning} from './ai/local.js';
import {registerAccess} from './access.js';
import {registerClient} from './client.js';
import {registerVoice} from './voice/routes.js';
import {localSpeech} from './voice/local.js';
import {registerExecutor} from './tasks/executor.js';
import {registerMemory} from './memory.js';
import {adviceProviders,registerAdvice} from './ai/advice.js';
import {configuredAI} from './ai/free.js';
import {registerSyntheticProbe} from './ai/probe.js';
import {registerWorkspace} from './workspace.js';
import 'dotenv/config';
import {registerChat} from './chat.js';
import Fastify from 'fastify';
import {z} from 'zod';
const env=z.object({PORT:z.coerce.number().int().min(1).max(65535).default(4000),HOST:z.string().default('127.0.0.1')}).parse(process.env);
const app=Fastify({logger:true,disableRequestLogging:true});
registerOperations(app,workspaceProbe(app,process.env.DATABASE_URL,process.env.AUREX_OWNER_ID));
registerClient(app);
const securityLog=process.env.DATABASE_URL&&process.env.AUREX_OWNER_ID&&process.env.AUREX_TOKEN?
 guardian(app,process.env.DATABASE_URL,process.env.AUREX_OWNER_ID):undefined;
const startPublicMonitoring=registerAccess(app,process.env.AUREX_TOKEN,Date.now,securityLog,process.env.AUREX_GUARDIAN_REVOKE==='true');
if(process.env.AUREX_PLAYBACK_MODEL)registerPlayback(app,localSpeech('',process.env.AUREX_PLAYBACK_MODEL));
app.get('/health',async()=>({status:'ok',service:'aurex-api',stage:'preview'}));
const ai=process.env.AUREX_LOCAL_MODEL ? localReasoning(process.env.AUREX_LOCAL_MODEL) : undefined;
const cloud=configuredAI(app,process.env);
const providers=adviceProviders(process.env);
const chatAI=conversation(process.env,cloud);
if(cloud)registerSyntheticProbe(app,process.env,cloud.diagnostic);
registerAdvice(app,cloud,providers);
if(chatAI&&cloud)registerLive(app,cloud,async jpeg=>{
 if(!providers.includes('Gemini')||!await cloud.reserveFrame())throw Error('Unavailable');
 return describeFrame(process.env.GEMINI_API_KEY!,process.env.GEMINI_MODEL!,jpeg);
},process.env);
app.get('/api/v1/capabilities',async()=>({
 playback:!!process.env.AUREX_PLAYBACK_MODEL,reasoning:ai?'local':'commands',voice:process.env.AUREX_VOICE_ENABLED==='true',
 executor:process.env.AUREX_EXECUTOR_ENABLED==='true',cloud:chatAI?'conversation':providers.length?'reviewed-topics':cloud?'synthetic-only':'off'
}));
registerChat(app,process.env.AUREX_TOKEN,chatAI??(ai?{reply:message=>ai.respond([{role:'user',content:message}])}:undefined));
if(process.env.DATABASE_URL && process.env.AUREX_TOKEN && process.env.AUREX_OWNER_ID) registerWorkspace(app,{databaseUrl:process.env.DATABASE_URL,token:process.env.AUREX_TOKEN,ownerId:process.env.AUREX_OWNER_ID});
if(process.env.DATABASE_URL && process.env.AUREX_TOKEN && process.env.AUREX_OWNER_ID) registerMemory(app,{databaseUrl:process.env.DATABASE_URL,token:process.env.AUREX_TOKEN,ownerId:process.env.AUREX_OWNER_ID,provider:ai});
if(process.env.AUREX_EXECUTOR_ENABLED==='true'){
 const cfg=z.object({DATABASE_URL:z.string().min(1),AUREX_OWNER_ID:z.string().uuid(),AUREX_TOKEN:z.string().min(32),AUREX_DAILY_TASK_LIMIT:z.coerce.number().int().min(1).max(100).default(20)}).parse(process.env);
 registerExecutor(app,{databaseUrl:cfg.DATABASE_URL,ownerId:cfg.AUREX_OWNER_ID,token:cfg.AUREX_TOKEN,dailyLimit:cfg.AUREX_DAILY_TASK_LIMIT,provider:ai});
}
if(process.env.AUREX_VOICE_ENABLED==='true'){
 if(!ai)throw Error('Voice requires configured reasoning');
 const v=z.object({AUREX_TOKEN:z.string().min(32),WHISPER_MODEL:z.string().min(1),PIPER_MODEL:z.string().min(1)}).parse(process.env);
 registerVoice(app,{token:v.AUREX_TOKEN,ai,voice:localSpeech(v.WHISPER_MODEL,v.PIPER_MODEL),voiceName:'local'});
}
if(process.env.DATABASE_URL){
 if(!process.env.AUREX_TOKEN||!process.env.AUREX_OWNER_ID)throw Error('Owner configuration required');
 try{
  await verifyWorkspace(app,process.env.AUREX_TOKEN);
  app.log.info('Workspace startup checks passed');
 }catch(error){await app.close();throw error}
}
startPublicMonitoring();
await app.listen({port:env.PORT,host:env.HOST});
if(cloud&&process.env.AUREX_FREE_ACCOUNTS_CONFIRMED==="true"&&process.env.AUREX_AI_CHECK_ID)void cloud.verify(process.env.AUREX_AI_CHECK_ID);
let closing=false;
async function shutdown(){
 if(closing)return;
 closing=true;
 try{await app.close()}catch{app.log.error('Shutdown failed');process.exitCode=1}
}
process.once('SIGTERM',shutdown);
process.once('SIGINT',shutdown);
