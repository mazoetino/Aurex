import 'dotenv/config';
import {registerChat,openAIProvider} from './chat.js';
import Fastify from 'fastify';
import {z} from 'zod';
const env=z.object({PORT:z.coerce.number().int().min(1).max(65535).default(4000),HOST:z.string().default('127.0.0.1')}).parse(process.env);
const app=Fastify({logger:true});
app.get('/health',async()=>({status:'ok',service:'aurex-api',stage:'foundation'}));
registerChat(app,process.env.AUREX_TOKEN,process.env.OPENAI_API_KEY && process.env.OPENAI_MODEL ? openAIProvider(process.env.OPENAI_API_KEY,process.env.OPENAI_MODEL):undefined);
await app.listen({port:env.PORT,host:env.HOST});
