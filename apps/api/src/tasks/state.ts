export type TaskState='pending'|'running'|'succeeded'|'failed'|'cancelled';
const allowed:Record<TaskState,readonly TaskState[]>={pending:['running','cancelled'],running:['succeeded','failed','cancelled'],succeeded:[],failed:[],cancelled:[]};
export function transition(from:TaskState,to:TaskState):TaskState{
 if(!allowed[from].includes(to))throw new Error('Invalid task transition');return to;
}
