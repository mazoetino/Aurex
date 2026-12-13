import {pgTable,boolean,uuid,text,timestamp,jsonb} from 'drizzle-orm/pg-core';
export const users=pgTable('users',{id:uuid().defaultRandom().primaryKey(),name:text().notNull()});
export const conversations=pgTable('conversations',{id:uuid().defaultRandom().primaryKey(),ownerId:uuid().notNull().references(()=>users.id),title:text().notNull()});
export const messages=pgTable('messages',{id:uuid().defaultRandom().primaryKey(),conversationId:uuid().notNull().references(()=>conversations.id),role:text().notNull(),content:text().notNull(),createdAt:timestamp({withTimezone:true}).defaultNow().notNull()});
export const tasks=pgTable('tasks',{id:uuid().defaultRandom().primaryKey(),ownerId:uuid().notNull().references(()=>users.id),claimedAt:timestamp({withTimezone:true}),status:text().default('pending').notNull(),payload:jsonb().notNull(),createdAt:timestamp({withTimezone:true}).defaultNow().notNull()});
export const auditEvents=pgTable('audit_events',{id:uuid().defaultRandom().primaryKey(),ownerId:uuid().notNull().references(()=>users.id),action:text().notNull(),details:jsonb(),createdAt:timestamp({withTimezone:true}).defaultNow().notNull()});

export const executorControls=pgTable('executor_controls',{
 ownerId:uuid().primaryKey().references(()=>users.id),
 paused:boolean().notNull().default(false)
});
