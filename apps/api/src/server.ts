import {registerAccess} from './access.js';
import {registerClient} from './client.js';
import {registerVoice} from './voice/routes.js';
import {OpenAIVoice} from './voice/openai.js';
import {registerExecutor} from './tasks/executor.js';
import {registerMemory} from './memory.js';
import {OpenAIProvider} from './ai/provider.js';
import {registerWorkspace} from './workspace.js';
import 'dotenv/config';
import {registerChat,openAIProvider} from './chat.js';
import Fastify from 'fastify';
import {z} from 'zod';
const env=z.object({PORT:z.coerce.number().int().min(1).max(65535).default(4000),HOST:z.string().default('127.0.0.1')}).parse(process.env);
const app=Fastify({logger:true});
registerClient(app);
registerAccess(app,process.env.AUREX_TOKEN);
app.get('/health',async()=>({status:'ok',service:'aurex-api',stage:'foundation'}));
registerChat(app,process.env.AUREX_TOKEN,process.env.OPENAI_API_KEY && process.env.OPENAI_MODEL ? openAIProvider(process.env.OPENAI_API_KEY,process.env.OPENAI_MODEL):undefined);
if(process.env.DATABASE_URL && process.env.AUREX_TOKEN && process.env.AUREX_OWNER_ID) registerWorkspace(app,{databaseUrl:process.env.DATABASE_URL,token:process.env.AUREX_TOKEN,ownerId:process.env.AUREX_OWNER_ID});
if(process.env.DATABASE_URL && process.env.AUREX_TOKEN && process.env.AUREX_OWNER_ID) registerMemory(app,{databaseUrl:process.env.DATABASE_URL,token:process.env.AUREX_TOKEN,ownerId:process.env.AUREX_OWNER_ID,provider:process.env.OPENAI_API_KEY && process.env.OPENAI_MODEL ? new OpenAIProvider(process.env.OPENAI_API_KEY,process.env.OPENAI_MODEL):undefined});
if(process.env.AUREX_EXECUTOR_ENABLED==='true'){
 const cfg=z.object({DATABASE_URL:z.string().min(1),AUREX_OWNER_ID:z.string().uuid(),AUREX_TOKEN:z.string().min(32),OPENAI_API_KEY:z.string().min(1),OPENAI_MODEL:z.string().min(1),AUREX_DAILY_TASK_LIMIT:z.coerce.number().int().min(1).max(100).default(20)}).parse(process.env);
 registerExecutor(app,{databaseUrl:cfg.DATABASE_URL,ownerId:cfg.AUREX_OWNER_ID,token:cfg.AUREX_TOKEN,dailyLimit:cfg.AUREX_DAILY_TASK_LIMIT,provider:new OpenAIProvider(cfg.OPENAI_API_KEY,cfg.OPENAI_MODEL)});
}
if(process.env.AUREX_VOICE_ENABLED==='true'){
 const v=z.object({AUREX_TOKEN:z.string().min(32),OPENAI_API_KEY:z.string().min(1),OPENAI_MODEL:z.string().min(1),OPENAI_STT_MODEL:z.string().min(1),OPENAI_TTS_MODEL:z.string().min(1),AUREX_VOICE_NAME:z.string().min(1)}).parse(process.env);
 registerVoice(app,{token:v.AUREX_TOKEN,voice:new OpenAIVoice(v.OPENAI_API_KEY,v.OPENAI_STT_MODEL,v.OPENAI_TTS_MODEL),ai:new OpenAIProvider(v.OPENAI_API_KEY,v.OPENAI_MODEL),voiceName:v.AUREX_VOICE_NAME});
}
await app.listen({port:env.PORT,host:env.HOST});
