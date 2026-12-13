import 'dotenv/config';
import pg from 'pg';
import {z} from 'zod';
const id=z.string().uuid().parse(process.env.AUREX_OWNER_ID);
const db=new pg.Client({connectionString:z.string().min(1).parse(process.env.DATABASE_URL)});
await db.connect();
try {
 await db.query('insert into users(id,name) values ($1,$2) on conflict (id) do nothing',[id,'Owner']);
 console.log('Owner provisioned');
} finally {await db.end()}
