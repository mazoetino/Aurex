const el=id=>document.getElementById(id);
let token='',busy=false,commandsOnly=true;
el('lock').onclick=()=>{el('login').reset();location.replace('/')};
async function api(path,body,method){
 const res=await fetch('/api/v1/'+path,{
  method:method||(body?'POST':'GET'),redirect:'error',cache:'no-store',
  headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},
  body:JSON.stringify(body),signal:AbortSignal.timeout(120000)
 });
 if(!res.ok)throw Error(({401:'Invalid owner token.',409:'The entry changed or already exists. Search and review before editing.',404:'Feature unavailable or item missing.',429:'Busy. Try again shortly.',503:'Check owner and provider configuration.'})[res.status]||'Request failed ('+res.status+').');
 return res.json();
}
function bind(id,action,event='click'){
 el(id).addEventListener(event,async e=>{
  e.preventDefault();
  if(busy)return;
  busy=true;
 setOrb('working');
  el('status').textContent='Working…';
  const controls=document.querySelectorAll('button:not(#lock),select,textarea,input');
  controls.forEach(x=>x.disabled=true);
  try{el('status').textContent=(await action())||''}
  catch(error){setOrb('error');el('status').textContent=error.message}
  finally{controls.forEach(x=>x.disabled=false);busy=false;if(orb.dataset.state==='working')setOrb(session?'listening':'standby')}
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
 if(tasks)endVoice();
 if(tasks&&recorder?.state==="recording")recorder.stop();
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
 const capabilities=await api('capabilities');
 commandsOnly=capabilities.reasoning==='commands';
 el('mode').textContent=[commandsOnly?'Built-in commands · AI chat off':'Local AI enabled',capabilities.executor?'Worker configured':'Queue only','Cloud chat off'].join('   /   ');
 el('message').placeholder=commandsOnly?'Try /help or /calc 45 * 12':'Ask AUREX…';
 el('speak').hidden=!capabilities.voice;
 el('voiceStatus').textContent=capabilities.voice?'':'File processing is off. Use Tap to talk above.';
 el('workerStatus').textContent=!capabilities.executor?'Worker off. Tasks remain queued.':commandsOnly?'Use /calc or /margin as the task title for automatic calculations. Other tasks stay queued.':'The worker processes calculations and local AI plans.';
 el('pause').hidden=el('resume').hidden=!capabilities.executor;
 for(const c of conversations)el('thread').add(new Option(c.title,c.id));
 for(const name of Object.keys(agents)){
  const option=new Option(name,name);
  option.title=agents[name].purpose;
  el('agent').add(option);
 }
 el('agentInfo').textContent=Object.keys(agents).length+' specialist roles. Auto selects a lead and optional reviewer based on the title and instructions.';
 el('agent').onchange=()=>{el('agentInfo').textContent=agents[el('agent').value]?.purpose||'Automatic routing by task and specialty.'};
 el('memory').hidden=!(await api('knowledge/status').catch(()=>({ready:false}))).ready;
 if(!el('memory').hidden)await greet().catch(()=>{});
 el('desk').hidden=false;
 resetLock();
 el('login').hidden=true;
 panel(false);
},'submit');
function say(text){
 const synth=window.speechSynthesis;
 const voice=synth?.getVoices().find(v=>v.localService&&v.lang.startsWith('en'));
 if(!voice){hearing.textContent='Install a local English voice for spoken replies.';return}
 const utterance=new SpeechSynthesisUtterance(text.slice(0,2000));
 utterance.voice=voice;
 utterance.onstart=()=>setOrb('speaking');
 utterance.onend=()=>{if(orb.dataset.state==='speaking')setOrb('standby')};
 utterance.onerror=e=>{if(orb.dataset.state==='speaking')setOrb('standby');if(!['interrupted','canceled'].includes(e.error))hearing.textContent='Playback failed. Check device speech settings.'};
 synth.cancel();
 synth.speak(utterance);
}
async function historyView(){
 const id=el('thread').value;
 el('history').replaceChildren();
 el('read').hidden=el('quiet').hidden=true;
 window.speechSynthesis?.cancel();
 if(!id)return;
 const {messages}=await api('conversations/'+id+'/messages');
 for(const m of messages)card('history',m.role,m.content);
 const last=messages.at(-1);
 const synth=window.speechSynthesis;
 if(last&&synth&&['result','assistant'].includes(last.role)){
  el('read').hidden=el('quiet').hidden=false;
  el('read').onclick=()=>{
   say(last.content);
  };
  el('quiet').onclick=endVoice;
 }
 el('history').scrollTop=el('history').scrollHeight;
}
bind('thread',historyView,'change');
bind('chat',()=>panel(false));
bind('send',async()=>{
 const message=el('message').value.trim();
 if(!message)return 'Enter a message.';
 if(commandsOnly&&!message.startsWith('/'))return 'No local AI provider configured. Use /help for available commands.';
 if(!el('thread').value){
  const {conversation:c}=await api('conversations',{title:message.slice(0,80)});
  el('thread').add(new Option(c.title,c.id,false,true));
 }
 await api('conversations/'+el('thread').value+'/chat',{message});
 el('message').value='';
 await historyView();
 if(el('aloud').checked&&!el('read').hidden&&!document.hidden)el('read').onclick();
},'submit');
async function refresh(){
 const {tasks}=await api('tasks');
 el('list').replaceChildren();
 el('prerequisite').replaceChildren(new Option('No prerequisite',''));
 for(const t of tasks){
  const p=t.payload;
  if(['pending','running'].includes(t.status))el('prerequisite').add(new Option(p.title,t.id));
  const due=t.status==='pending'&&p.runAt?'After '+new Date(p.runAt).toLocaleString()+'\n':'';
  const node=card('list',t.status+' · '+(p.input||p).title,due+(p.result||p.error||p.description||''));
  const route=(p.input||p).routing;
  if(route){
   const line=document.createElement('p');
   line.textContent='Lead · '+route.lead+(route.reviewer?'  /  Review · '+route.reviewer+' ('+(p.review||'planned')+')':'')+(route.mode==='calculation'?'  /  Built-in calculation':'');
   node.append(line);
  }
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
let submission;
el('enqueue').addEventListener('input',()=>{submission=undefined});
bind('enqueue',async()=>{
 submission??=crypto.randomUUID();
 await api('tasks',{requestId:submission,priority:el('priority').value,dependsOn:el('prerequisite').value||undefined,title:el('title').value,description:el('description').value,agent:el('agent').value,runAt:el('runAt').value?new Date(el('runAt').value).toISOString():undefined});
 el('enqueue').reset();
 submission=undefined;
 await refresh();
},'submit');
for(const op of ['pause','resume'])bind(op,async()=>{
 const result=await api('executor/'+op,{});
 return result.paused?'Paused. Active work can finish.':'Worker resumed.';
});
bind('speak',async()=>{
 if(recorder?.state==='recording')return 'Stop recording first.';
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

let recorder,stopTimer;
const record=el('record');
if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)record.hidden=true;
record.onclick=async()=>{
 if(recorder?.state==='recording'){recorder.stop();return}
 let stream;
 record.disabled=true;
 try{
  const mimeType=['audio/webm','audio/mp4'].find(type=>MediaRecorder.isTypeSupported(type));
  if(!mimeType)throw Error('No supported recorder');
  stream=await navigator.mediaDevices.getUserMedia({audio:true});
  const chunks=[];
  recorder=new MediaRecorder(stream,{mimeType});
  recorder.ondataavailable=e=>chunks.push(e.data);
  recorder.onstop=()=>{
   clearTimeout(stopTimer);
   stream.getTracks().forEach(track=>track.stop());
   record.textContent='Record voice';
   const selection=new DataTransfer();
   selection.items.add(new File(chunks,'voice.'+mimeType.split('/')[1],{type:mimeType}));
   el('clip').files=selection.files;
   el('recording').textContent='Recording ready.';
  };
  recorder.start();
  record.textContent='Stop recording';
  el('recording').textContent='Recording for up to 60 seconds…';
  stopTimer=setTimeout(()=>{if(recorder.state==='recording')recorder.stop()},60000);
 }catch{
  stream?.getTracks().forEach(track=>track.stop());
  el('recording').textContent='Microphone unavailable. Choose an audio file.';
 }finally{record.disabled=false}
};
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&recorder?.state==='recording')recorder.stop();
});

let clearTokenTimer;
function forgetCompanion(){
 clearTimeout(clearTokenTimer);
 el('companion').value='';
 el('companion').type='password';
 el('companion').hidden=el('reveal').hidden=true;
 el('reveal').textContent='Show token';
}
bind('issue',async()=>{
 forgetCompanion();
 const device=await api('devices',{});
 el('companion').value=device.token;
 el('companion').hidden=el('reveal').hidden=false;
 clearTokenTimer=setTimeout(forgetCompanion,60000);
 return 'Displayed for one minute. Access expires at '+new Date(device.expires).toLocaleTimeString()+'.';
});
el('reveal').onclick=()=>{
 const show=el('companion').type==='password';
 el('companion').type=show?'text':'password';
 el('reveal').textContent=show?'Hide token':'Show token';
};
el('devices').ontoggle=()=>{if(!el('devices').open)forgetCompanion()};
bind('revoke',async()=>{
 if(!confirm('Disconnect all paired devices from this server?'))return;
 await api('devices',undefined,'DELETE');
 forgetCompanion();
 return 'All companion tokens revoked.';
});

for(const button of el('quick').querySelectorAll('button')){
 button.onclick=()=>{
  el('message').value=button.dataset.command;
  el('message').focus();
 };
}
window.addEventListener('pagehide',()=>window.speechSynthesis?.cancel());

const hearing=el('hearing'),listen=el('listen');
window.speechSynthesis?.getVoices();
let session,timer;
function endVoice(){
 setOrb('standby');
 window.speechSynthesis?.cancel();
 const previous=session;
 session=null;
 clearTimeout(timer);
 listen.textContent='Tap to talk';
 if(previous){
  previous.abort();
  hearing.textContent='Listening stopped.';
 }
}
el('mute').onclick=endVoice;
window.addEventListener('pagehide',endVoice);
document.addEventListener('visibilitychange',()=>{if(document.hidden)endVoice()});
function hear(input){
 const text=input.trim().replace(/[.?!]+$/,'');
 const words=text.toLowerCase().replace(/^aurex[, ]+/, '');
 let reply;
 if(/^(what time is it|time)$/.test(words))reply='It is '+new Date().toLocaleTimeString('en',{hour:'numeric',minute:'2-digit'});
 if(/^(hello|hi|hey)( aurex)?$/.test(words))reply='Hello. How can I help?';
 if(/^(what is the date|date)$/.test(words))reply=new Date().toLocaleDateString('en',{dateStyle:'full'});
 if(reply){
  hearing.textContent=reply;
  if(el('aloud').checked)say(reply);
  return;
 }
 const commands=new Map([['my tasks','/tasks'],['my notes','/notes'],['help','/help']]);
 const note=text.match(/^(?:save a note|note)\s+(.+)$/i);
 const calc=words.match(/^(?:calculate|what is) (.+)$/);
 let draft=commands.get(words)??(note?'/note '+note[1]:text);
 if(calc){
  const numbers='zero one two three four five six seven eight nine ten'.split(' ');
  const expr=calc[1].split(/\s+/).map(w=>numbers.includes(w)?numbers.indexOf(w):w).join(' ')
   .replace(/times|multiplied by|×|\bx\b/g,'*').replace(/plus/g,'+').replace(/minus/g,'-').replace(/divided by|÷/g,'/');
  if(/^[\d .+*/()-]+$/.test(expr))draft='/calc '+expr;
 }
 const field=el('message');
 field.value=[field.value,draft].filter(Boolean).join(' ');
 hearing.textContent='Review the text. Send stores it in your workspace.';
 field.focus();
}
listen.onclick=async()=>{
 if(session){endVoice();return}
 if(recorder?.state==='recording'){hearing.textContent='Stop recording first.';return}
 endVoice();
 const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
 const unavailable='Offline English recognition unavailable. Use a browser with on-device speech or type your command.';
 listen.disabled=true;
 try{
  if(!Recognition?.available||!('processLocally' in Recognition.prototype)){
   hearing.textContent=unavailable;return;
  }
  const options={langs:['en-US'],processLocally:true};
  const state=await Recognition.available(options);
  if(state==='downloadable'&&Recognition.install){
   if(confirm('Download the English speech pack to this device?')){
    hearing.textContent='Installing speech pack…';
    hearing.textContent=await Recognition.install(options)?'Ready. Tap to talk.':unavailable;
   }else hearing.textContent=unavailable;
   return;
  }
  if(state!=='available'||document.hidden||el('talk').hidden){
   hearing.textContent=state==='downloading'?'Speech pack downloading. Try again shortly.':unavailable;return;
  }
  const r=new Recognition();
  r.lang='en-US';
  r.processLocally=true;
  if(r.processLocally!==true)throw Error();
  r.onresult=e=>{
   if(session!==r)return;
   endVoice();
   hear(e.results[0][0].transcript);
  };
  r.onerror=e=>{
   if(session!==r)return;
   endVoice();
   hearing.textContent=e.error==='not-allowed'?'Allow microphone access to speak.':'Speech unavailable. Check the microphone and English speech pack.';
  };
  r.onend=()=>{if(session===r)endVoice()};
  session=r;
  setOrb('listening');
  listen.textContent='Cancel listening';
  hearing.textContent='Listening for one phrase…';
  timer=setTimeout(endVoice,20000);
  r.start();
 }catch{endVoice();hearing.textContent=unavailable}
 finally{listen.disabled=false}
};

let editing=null,lockTimer;
function resetLock(){
 if(el('desk').hidden)return;
 clearTimeout(lockTimer);
 lockTimer=setTimeout(()=>location.replace('/'),5*60*1000);
}
for(const event of ['keydown','pointerdown','wheel'])document.addEventListener(event,resetLock,{passive:true});
window.addEventListener('pageshow',e=>{if(e.persisted)location.replace('/')});
const lookup=async query=>(await api('knowledge/search',{query})).entries;
async function greet(){
 const rows=await lookup('preferred greeting name');
 const name=rows.find(r=>r.topic==='preferred greeting name'&&r.category==='personal'&&r.provenance==='owner')?.content;
 const hour=new Date().getHours();
 const greeting=document.createElement('h2');
 greeting.textContent='Good '+(hour<12?'morning':hour<18?'afternoon':'evening')+(name?', '+name.slice(0,50):'')+'.';
 el('desk').prepend(greeting);
}
for(const category of 'personal business working semantic episodic procedural research conversation decision outcome'.split(' ')){
 el('category').add(new Option(category,category));
}
function resetMemory(){
 editing=null;
 el('saveMemory').reset();
 el('topic').readOnly=false;
 el('remember').textContent='Remember';
}
el('resetMemory').onclick=resetMemory;
async function listEntries(){
 const rows=await lookup(el('query').value);
 el('entries').replaceChildren();
 if(!rows.length)el('entries').textContent='No matching entries.';
 for(const row of rows){
  const item=card('entries',row.topic,row.content+'\n'+row.category+' · '+row.provenance+' · expires '+new Date(row.expiresAt).toLocaleString());
  const ref={id:row.id,revision:row.revision};
  const edit=document.createElement('button'),forget=document.createElement('button');
  edit.textContent='Correct';
  edit.onclick=()=>{
   editing={...ref,category:row.category};
   el('topic').readOnly=true;
   el('topic').value=row.topic;
   el('category').value=row.category;
   el('source').value=row.provenance;
   el('detail').value=row.content;
   el('days').value=Math.max(1,Math.ceil((Date.parse(row.expiresAt)-Date.now())/86400000));
   el('consent').checked=false;
   el('remember').textContent='Save correction';
   el('detail').focus();
  };
  forget.textContent='Forget';
  forget.onclick=async()=>{
   if(busy||!confirm('Delete this memory from the active workspace?'))return;
   forget.disabled=true;
   try{
    await api('knowledge/forget',ref);
    if(editing?.id===row.id)resetMemory();
    item.remove();
   }catch(e){el('status').textContent=e.message;forget.disabled=false}
  };
  item.append(document.createElement('br'),edit,forget);
 }
}
bind('findMemory',listEntries,'submit');
bind('saveMemory',async()=>{
 if(editing&&editing.category!==el('category').value)return 'Keep the original category for corrections.';
 const body={...editing,category:el('category').value,topic:el('topic').value,content:el('detail').value,
  provenance:el('source').value,days:Number(el('days').value),consent:el('consent').checked};
 const result=await api('knowledge/'+(editing?'correct':'save'),body);
 resetMemory();
 el('query').value='';
 await listEntries();
 return result.duplicate?'Already stored. Original expiry unchanged.':'Memory saved.';
},'submit');
bind('exportMemory',async()=>{
 if(!confirm('Download all active entries as an unencrypted JSON file?'))return;
 const url=URL.createObjectURL(new Blob([JSON.stringify(await lookup(''),null,2)],{type:'application/json'}));
 const link=document.createElement('a');
 link.href=url;
 link.download='aurex-memory.json';
 link.click();
 setTimeout(()=>URL.revokeObjectURL(url),30000);
});
bind('review',async()=>{
 const {proposals,gaps,refresh}=await api('learning');
 el('journal').replaceChildren();
 el('journal').textContent='Review of the latest 100 tasks and active memory. Suggestions only.';
 for(const p of proposals)card('journal',p.role+' · '+p.succeeded+' succeeded · '+p.failed+' failed',p.proposal);
 for(const item of [...gaps,...refresh])card('journal',item.topic,item.proposal);
 if(!proposals.length&&!gaps.length&&!refresh.length)el('journal').textContent='No completed tasks or memory gaps to review.';
});

let cameraSession=0,videoTimer;
const preview=el('preview');
function releaseCamera(message='Camera off.'){
 cameraSession++;
 clearTimeout(videoTimer);
 preview.srcObject?.getTracks().forEach(track=>track.stop());
 preview.srcObject=null;
 preview.hidden=el('scan').hidden=el('closeCamera').hidden=true;
 el('camera').hidden=false;
 el('cameraState').textContent=message;
}
el('closeCamera').onclick=()=>releaseCamera();
el('vision').ontoggle=()=>{if(!el('vision').open)releaseCamera()};
window.addEventListener('pagehide',()=>releaseCamera());
document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseCamera()});
el('camera').onclick=async()=>{
 const id=++cameraSession;
 el('camera').hidden=true;
 el('closeCamera').hidden=false;
 el('cameraState').textContent='Waiting for camera permission…';
 videoTimer=setTimeout(()=>releaseCamera(),30000);
 try{
  const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:800}}});
  if(id!==cameraSession||document.hidden||!el('vision').open){
   stream.getTracks().forEach(t=>t.stop());
   return;
  }
  preview.srcObject=stream;
  preview.hidden=false;
  stream.getVideoTracks()[0].onended=()=>{if(id===cameraSession)releaseCamera()};
  el('cameraState').textContent='Camera on · live preview';
  await preview.play();
  if(id!==cameraSession)return;
  if(window.BarcodeDetector)el('scan').hidden=false;
  else el('cameraState').textContent='Camera on · this browser supports preview only.';
 }catch{if(id===cameraSession)releaseCamera('Camera unavailable. Check site permissions.')}
};
el('scan').onclick=async()=>{
 if(!preview.srcObject)return;
 const id=cameraSession;
 try{
  const codes=await new BarcodeDetector().detect(preview);
  if(id!==cameraSession)return;
  const match=codes.find(c=>['ean_13','ean_8','upc_a','upc_e'].includes(c.format)&&/^\d{8,13}$/.test(c.rawValue));
  releaseCamera(match?'Product code · '+match.rawValue:'No retail barcode detected.');
 }catch{if(id===cameraSession)releaseCamera('Could not scan this frame.')}
};
const orb=document.querySelector('.aurex-orb');
function setOrb(state){
 orb.dataset.state=navigator.onLine?state:'offline';
 orb.title=orb.dataset.state;
}
window.addEventListener('offline',()=>setOrb('offline'));
window.addEventListener('online',()=>setOrb(session?'listening':busy?'working':'standby'));
setOrb('standby');
