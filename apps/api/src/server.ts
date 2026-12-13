import 'dotenv/config';
import Fastify from 'fastify';
import {z} from 'zod';
const env=z.object({PORT:z.coerce.number().int().min(1).max(65535).default(4000),HOST:z.string().default('127.0.0.1')}).parse(process.env);
const app=Fastify({logger:true});
app.get('/health',async()=>({status:'ok',service:'aurex-api',stage:'foundation'}));
await app.listen({port:env.PORT,host:env.HOST});
