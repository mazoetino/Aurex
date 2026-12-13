export const agents = {
 personal:{purpose:'Personal planning and organization',scopes:['read']},
 business:{purpose:'Business analysis and planning',scopes:['read']},
 research:{purpose:'Research and synthesis',scopes:['read']},
 developer:{purpose:'Code review and development planning',scopes:['read']},
 operator:{purpose:'Device operation planning',scopes:['read']},
 finance:{purpose:'Financial record analysis',scopes:['read']},
 sentinel:{purpose:'Security review and risk detection',scopes:['read']}
} as const;
export type AgentId=keyof typeof agents;
