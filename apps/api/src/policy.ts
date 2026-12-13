export type Action = 'read'|'routine'|'external-write'|'critical';
export function authorize(action:Action, scopes:readonly string[], approved=false):boolean {
 if(!scopes.includes(action)) return false;
 return action==='read'||action==='routine'||approved;
}
