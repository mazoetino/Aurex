import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema.js';
export function connectDatabase(url:string){
 const pool=new pg.Pool({connectionString:url,max:5,connectionTimeoutMillis:8000,query_timeout:15000});
 return {db:drizzle(pool,{schema}),close:()=>pool.end()};
}
