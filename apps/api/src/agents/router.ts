import {z} from 'zod';
import {agents,type AgentId} from './catalog.js';
export const agentSchema=z.enum(['auto','personal','business','research','developer','operator','finance','sentinel']);
export type AgentChoice=z.infer<typeof agentSchema>;
const rules:readonly [AgentId,RegExp][]=[
 ['sentinel',/\b(security|vulnerability|incident|malware|audit)\b/i],
 ['developer',/\b(code|software|repository|github|bug|typescript|programming)\b/i],
 ['finance',/\b(budget|invoice|cashflow|accounting|expense|profit)\b/i],
 ['operator',/\b(windows|device|computer|desktop|browser)\b/i],
 ['business',/\b(supplyhub|supplier|customer|inventory|sales|marketing|business)\b/i],
 ['research',/\b(research|compare|investigate|sources)\b/i]
];
export function selectAgent(title:string,description:string,choice:AgentChoice='auto'):AgentId{
 if(choice!=='auto')return choice;
 return rules.find(([,pattern])=>pattern.test(title+' '+description))?.[0]??'personal';
}
export function buildAgentPrompt(agent:AgentId,task:{title:string;description:string}):string{
 return 'Specialist: '+agent+'. Purpose: '+agents[agent].purpose+'. Produce a text-only analysis or plan. No tools or external actions are available. Never claim to have executed external work. Distinguish facts from assumptions. Task: '+JSON.stringify(task);
}
