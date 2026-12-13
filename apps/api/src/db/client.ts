import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema.js';
export function connectDatabase(url:string){
 const pool=new pg.Pool({connectionString:url,max:5});
 return {db:drizzle(pool,{schema}),close:()=>pool.end()};
}
