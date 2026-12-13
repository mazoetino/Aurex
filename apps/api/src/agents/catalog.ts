export const agents = {
 privacy:{purpose:'Concord privacy and trust review using approved aggregate information only. Flag missing consent and exclude individual records.',scopes:['read']},
 quality:{purpose:'Test strategy, acceptance criteria, regression analysis and edge cases',scopes:['read']},
 infrastructure:{purpose:'Deployment, uptime, backups and recovery planning',scopes:['read']},
 data:{purpose:'Dataset analysis, SQL reasoning and metric validation',scopes:['read']},
 procurement:{purpose:'Compare supplier terms, sourcing risks and purchasing options',scopes:['read']},
 logistics:{purpose:'Stock levels, delivery planning and warehouse constraints',scopes:['read']},
 marketing:{purpose:'Audience selection, campaign drafts and performance metrics',scopes:['read']},
 editor:{purpose:'Rewrite documents for clarity, tone and factual consistency',scopes:['read']},
 design:{purpose:'Interface layout, accessibility and interaction design',scopes:['read']},
 support:{purpose:'Customer support response drafts and issue triage',scopes:['read']},
 personal:{purpose:'Personal planning and organization',scopes:['read']},
 business:{purpose:'Business analysis and planning',scopes:['read']},
 research:{purpose:'Research and synthesis',scopes:['read']},
 developer:{purpose:'Code review and development planning',scopes:['read']},
 operator:{purpose:'Device operation planning',scopes:['read']},
 finance:{purpose:'Financial record analysis',scopes:['read']},
 sentinel:{purpose:'Security review and risk detection',scopes:['read']}
} as const;
export type AgentId=keyof typeof agents;
