const el=id=>document.getElementById(id);
let token='',busy=false;
el('lock').onclick=()=>{el('login').reset();location.replace('/')};
async function api(path,body){
 const res=await fetch('/api/v1/'+path,{
  method:body?'POST':'GET',redirect:'error',cache:'no-store',
  headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},
  body:JSON.stringify(body),signal:AbortSignal.timeout(120000)
 });
 if(!res.ok)throw Error(({401:'Invalid owner token.',404:'Feature unavailable or item missing.',429:'Busy. Try again shortly.',503:'Check owner and provider configuration.'})[res.status]||'Request failed ('+res.status+').');
 return res.json();
}
function bind(id,action,event='click'){
 el(id).addEventListener(event,async e=>{
  e.preventDefault();
  if(busy)return;
  busy=true;
  el('status').textContent='Working…';
  const controls=document.querySelectorAll('button:not(#lock),select,textarea,input');
  controls.forEach(x=>x.disabled=true);
  try{el('status').textContent=(await action())||''}
  catch(error){el('status').textContent=error.message}
  finally{controls.forEach(x=>x.disabled=false);busy=false}
 });
}
function card(parent,title,text){
 const node=document.createElement('article'),heading=document.createElement('b');
 heading.textContent=title;
 node.append(heading,'\n'+text);
 el(parent).append(node);
 return node;
}
function panel(tasks){
 el('talk').hidden=tasks;
 el('work').hidden=!tasks;
 el('chat').setAttribute('aria-pressed',String(!tasks));
 el('jobs').setAttribute('aria-pressed',String(tasks));
}
bind('login',async()=>{
 if(!window.isSecureContext)throw Error('Use HTTPS or localhost.');
 token=el('token').value;
 el('token').value='';
 const {conversations}=await api('conversations');
 const {agents}=await api('agents');
 for(const c of conversations)el('thread').add(new Option(c.title,c.id));
 for(const name of Object.keys(agents))el('agent').add(new Option(name,name));
 el('desk').hidden=false;
 el('login').hidden=true;
 panel(false);
},'submit');
async function historyView(){
 const id=el('thread').value;
 el('history').replaceChildren();
 if(!id)return;
 const {messages}=await api('conversations/'+id+'/messages');
 for(const m of messages)card('history',m.role,m.content);
 el('history').scrollTop=el('history').scrollHeight;
}
bind('thread',historyView,'change');
bind('chat',()=>panel(false));
bind('send',async()=>{
 const message=el('message').value.trim();
 if(!message)return 'Enter a message.';
 if(!el('thread').value){
  const {conversation:c}=await api('conversations',{title:message.slice(0,80)});
  el('thread').add(new Option(c.title,c.id,false,true));
 }
 await api('conversations/'+el('thread').value+'/chat',{message});
 el('message').value='';
 await historyView();
},'submit');
async function refresh(){
 const {tasks}=await api('tasks');
 el('list').replaceChildren();
 for(const t of tasks){
  const p=t.payload;
  const node=card('list',t.status+' · '+(p.input||p).title,p.result||p.error||p.description||'');
  if(t.status==='pending'){
   const button=document.createElement('button');
   button.id='cancel-'+t.id;
   button.textContent='Cancel';
   node.append(document.createElement('br'),button);
   bind(button.id,async()=>{await api('tasks/'+t.id+'/cancel',{});await refresh()});
  }
 }
}
bind('jobs',async()=>{panel(true);await refresh()});
bind('refresh',refresh);
bind('enqueue',async()=>{
 await api('tasks',{title:el('title').value,description:el('description').value,agent:el('agent').value});
 el('enqueue').reset();
 await refresh();
},'submit');
for(const op of ['pause','resume'])bind(op,async()=>{
 const result=await api('executor/'+op,{});
 return result.paused?'Paused. Active work can finish.':'Worker resumed.';
});
bind('speak',async()=>{
 const file=el('clip').files[0];
 if(!file||file.size>5242880)return 'Choose audio up to 5 MiB.';
 const bytes=new Uint8Array(await file.arrayBuffer());
 let raw='';
 for(const byte of bytes)raw+=String.fromCharCode(byte);
 const result=await api('voice/chat',{audio:btoa(raw),mimeType:file.type});
 el('spoken').textContent=result.transcript+' — '+result.reply;
 const player=el('player');
 if(player.src)URL.revokeObjectURL(player.src);
 player.src=URL.createObjectURL(new Blob([Uint8Array.from(atob(result.audio),c=>c.charCodeAt(0))],{type:result.mimeType}));
});
