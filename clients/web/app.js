const el=id=>document.getElementById(id);
let token='',busy=false,commandsOnly=true,externalChat=false;
el('lock').onclick=()=>{el('login').reset();location.replace('/')};
let usageVersion=0;
async function showUsage(){
 if(!externalChat)return;
 const version=++usageVersion;
 let label;
 try{
  const {used,limit,resetAt}=await api('usage');
  label=Math.max(0,limit-used)+' of '+limit+' cloud attempts left · resets '+new Date(resetAt).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});
 }catch{label='Cloud usage unavailable'}
 if(version!==usageVersion)return;
 for(const id of ['remaining','liveRemaining']){
  el(id).hidden=false;
  el(id).textContent=label;
 }
}
class DailyLimit extends Error {}
async function api(path,body,method){
 const res=await fetch('/api/v1/'+path,{
  method:method||(body?'POST':'GET'),redirect:'error',cache:'no-store',
  headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},
  body:JSON.stringify(body),signal:AbortSignal.timeout(120000)
 });
 if(['live','chat','advice/send'].includes(path))void showUsage();
 if(path==='live'&&res.status===422)throw Error('Remove the detected credential and try again.');
 if((path==='live'||path==='chat')&&res.status===429){
  const info=await res.json().catch(()=>null);
  if(info?.resetAt)throw new DailyLimit('Daily AI limit reached. Resets '+new Date(info.resetAt).toLocaleString()+'. Built-in commands still work.');
 }
 if(path==='chat'&&res.status===503)throw Error('AI temporarily unavailable. Try again or use built-in commands.');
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
 if(matchMedia('(max-width:760px)').matches && el('toolsMenu').getAttribute('aria-expanded')==='true') el('toolsMenu').click();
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
 externalChat=capabilities.cloud==='conversation';
 if(externalChat){
  void showUsage();
  el('externalState').textContent='Gemini with Groq fallback. Only the message you send is shared. Never enter passwords. Use installed browser AI for private questions.';
  el('cloudNotice').hidden=false;
 }
 if(capabilities.cloud==='reviewed-topics'){
  el('adviceControls').hidden=false;
  el('externalState').textContent='Only the reviewed question is shared. Providers may retain it. No chat history or memory is included.';
 }
 playbackReady=!!capabilities.playback;
 try{el('localChat').checked=!externalChat&&await window.LanguageModel?.availability()==='available'}catch{}
 commandsOnly=capabilities.reasoning==='commands';
 el('mode').textContent=[externalChat?'Gemini · Groq':commandsOnly?'Built-in commands · AI chat off':'Local AI enabled',capabilities.executor?'Worker configured':'Queue only',externalChat?'Single-message AI':'Cloud chat off'].join('   /   ');
 el('message').placeholder=commandsOnly&&!externalChat?'Try “my tasks”':'Ask AUREX…';
 el('speak').hidden=!capabilities.voice;
 el('voiceStatus').textContent=capabilities.voice?'':'File processing is off. Use Tap to talk above.';
 el('workerStatus').textContent=!capabilities.executor?'Worker off. Tasks remain queued.':commandsOnly?'Use /calc or /margin as the task title for automatic calculations. Public indicator research also runs here. Other tasks stay queued.':'The worker processes calculations and local AI plans.';
 el('pause').hidden=el('resume').hidden=!capabilities.executor;
 for(const c of conversations)el('thread').add(new Option(c.title,c.id));
 for(const name of Object.keys(agents)){
  const option=new Option(name,name);
  card('roles',name,agents[name].purpose);
  option.title=agents[name].purpose;
  el('agent').add(option);
 }
 el('agentInfo').textContent=Object.keys(agents).length+' specialist roles. Auto selects a lead and optional reviewer based on the title and instructions.';
 el('agent').onchange=()=>{el('agentInfo').textContent=agents[el('agent').value]?.purpose||'Automatic routing by task and specialty.'};
 el('memory').hidden=!(await api('knowledge/status').catch(()=>({ready:false}))).ready;
 el('recall').hidden=el('memory').hidden;
 if(!el('memory').hidden)await greet().catch(()=>{});
 el('desk').hidden=false;
 resetLock();
 el('login').hidden=true;
 void securityReport();
 el('follow').hidden=!capabilities.executor;
 updateBrief();
 panel(false);
 paint();
},'submit');
let playing,rendering,playbackReady=false;
function stopPlayback(){
 stopInterrupt();
 rendering?.abort();
 rendering=null;
 if(playing){playing.pause();URL.revokeObjectURL(playing.src);playing=null}
 if(orb.dataset.state==='speaking')setOrb('standby');
}
function speechParts(text,liveReply){
 const full=text.slice(0,450);
 if(!liveReply||full.length<80||!Intl.Segmenter)return [full];
 const first=new Intl.Segmenter('en',{granularity:'sentence'}).segment(full)[Symbol.iterator]().next().value?.segment;
 if(!first||first.length<24||full.length-first.length<20||first.length>full.length*0.75)return [full];
 return [first.trimEnd(),full.slice(first.length)];
}
async function say(text,finished){
 stopPlayback();
 if(document.hidden)return;
 const request=rendering=new AbortController();
 async function synthesize(text){
  const generate=()=>fetch('/api/v1/playback',{method:'POST',redirect:'error',cache:'no-store',signal:request.signal,
   headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({text})});
  let res=await generate();
  for(let retry=0;res.status===429&&retry<3&&!request.signal.aborted;retry++){
   await new Promise(resolve=>setTimeout(resolve,800));
   res=await generate();
  }
  if(!res.ok||!res.headers.get('content-type')?.startsWith('audio/wav'))throw Error();
  return res.blob();
 }
 function fail(){
  if(request.signal.aborted)return;
  stopPlayback();
  if(finished)pauseLive('Playback unavailable. Tap to resume.');
  hearing.textContent='Voice unavailable. Tap Read last reply to try again.';
 }
 async function play(blob,rest){
  if(request.signal.aborted||document.hidden)return;
  if(!blob)throw Error();
  const audio=playing=new Audio(URL.createObjectURL(blob));
  audio.playbackRate=Number(el('pace').value);
  const next=rest?synthesize(rest).catch(()=>null):null;
  audio.onended=async()=>{
   if(audio!==playing)return;
   if(!next){stopPlayback();finished?.();return}
   URL.revokeObjectURL(audio.src);
   playing=null;
   setOrb('working');
   el('liveState').textContent=interruption?'Preparing voice · mic on for “AUREX stop”':'Preparing voice';
   try{await play(await next)}catch{fail()}
  };
  audio.onerror=()=>{if(audio===playing)fail()};
  await audio.play();
  if(playing===audio){
   setOrb('speaking');
   if(finished){
    el('liveState').textContent=interruption?'Speaking · mic on for “AUREX stop”':'Speaking';
    if(!interruption)listenForInterrupt();
   }
  }
 }
 try{
  const [first,rest]=speechParts(text,!!finished);
  await play(await synthesize(first),rest);
 }catch{fail()}
}
el('aloud').onchange=()=>{if(!el('aloud').checked)stopPlayback()};
async function historyView(){
 const id=el('thread').value;
 el('history').replaceChildren();
 el('read').hidden=el('quiet').hidden=true;
 stopPlayback();
 if(!id)return;
 const {messages}=await api('conversations/'+id+'/messages');
 for(const m of messages)card('history',m.role,m.content);
 const last=messages.at(-1);
 const synth=playbackReady;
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
bind('chat',()=>{panel(false);updateBrief()});
const resizeMessage=()=>{
 const input=el('message');
 input.style.height='auto';
 if(input.clientHeight)input.style.height=Math.min(180,input.scrollHeight+2)+'px';
};
el('message').addEventListener('input',resizeMessage);
window.addEventListener('resize',resizeMessage);
el('send').addEventListener('reset',()=>requestAnimationFrame(resizeMessage));
bind('send',async()=>{
 let message=el('message').value.trim();
 if(!message)return 'Enter a message.';
 if(identityQuestion(message)){
  const name=el('memory').hidden?undefined:await greetingName();
  localReply(message,name?'I know you as '+name+'. Good to hear from you!':'I don’t have a confirmed name saved yet. In My memory, add a personal entry called “Preferred greeting name” and select “Provided by me”.','Memory search');
  return;
 }
 const recall=message.trim().replace(/[?!.]+$/,'').match(/^(?:what do you remember about|recall|remembered facts about) (.{1,160})$/i);
 if(recall&&!el('memory').hidden){
  const items=await lookup(recall[1]);
  const response=items.slice(0,5).map(r=>r.topic+' ('+r.provenance+', '+new Date(r.updatedAt).toLocaleDateString()+') · '+r.content).join('\n');
  localReply(message,response||'No matching active memory.','Memory search');
  return;
 }
 if((commandsOnly||externalChat)&&!message.startsWith('/')){
  const response=interpret(message);
  if(response.reply){
   localReply(message,response.reply);
   return;
  }
  if(response.draft.startsWith('/'))message=response.draft;
  else if(el('localChat').checked){
   await browserReply(message);
   return;
  }else if(externalChat){
   try{
    const {reply}=await api('chat',{message});
    localReply(message,reply,'AI chat');
   }catch(error){
    if(!(error instanceof DailyLimit))throw error;
    try{await browserReply(message)}catch{throw error}
    return 'Cloud limit reached. Answered privately on this device.';
   }
   return;
  }else return 'No AI provider active. Try “my tasks”, “calculate 8 times 4” or enable installed browser AI in Settings.';
 }
 if(!el('thread').value){
  const {conversation:c}=await api('conversations',{title:message.slice(0,80)});
  el('thread').add(new Option(c.title,c.id,false,true));
 }
 const {reply}=await api('conversations/'+el('thread').value+'/chat',{message});
 stopPlayback();
 localReply(message,reply,'Workspace');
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
 el('sessionList').replaceChildren();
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
 el('sessionList').replaceChildren();
 forgetCompanion();
 return 'All companion tokens revoked.';
});

for(const button of el('quick').querySelectorAll('button')){
 button.onclick=()=>{
  el('message').value=button.dataset.command;resizeMessage();
  el('message').focus();
 };
}


const hearing=el('hearing'),listen=el('listen');

let session,timer;
function endVoice(){
 voiceRequest++;
 el('wake').textContent='Listen for “AUREX”';
 document.body.classList.remove('listening');
 setOrb('standby');
 stopPlayback();
 const previous=session;
 session=null;
 clearTimeout(timer);
 listen.textContent='Tap to talk';
 if(previous){
  previous.abort();
  if(checkingMic){el('checkResult').textContent='Microphone stopped.';checkingMic=false}
  hearing.textContent='Listening stopped.';
 }
}
el('mute').onclick=endVoice;
window.addEventListener('pagehide',endVoice);
document.addEventListener('visibilitychange',()=>{if(document.hidden)endVoice()});
function interpret(input){
 const text=input.trim().replace(/[.?!]+$/,'');
 const words=text.toLowerCase().replace(/^aurex[, ]+/, '');
 let reply;
 if(/^(what time is it|time)$/.test(words))reply='It is '+new Date().toLocaleTimeString('en',{hour:'numeric',minute:'2-digit'});
 if(/^(hello|hi|hey)( aurex)?$/.test(words))reply='Hi there! What can I help you with today?';
 if(/^(what is the date|date)$/.test(words))reply=new Date().toLocaleDateString('en',{dateStyle:'full'});
 if(/^(what can you do|how can you help me)$/.test(words))reply='I can calculate a margin, list your tasks or save a note. Try “calculate 6 times 7”.';
 if(/^(thank you|thanks)$/.test(words))reply='You’re welcome.';
 if(reply)return {reply};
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
 return {draft};
}
function hear(input){
 const {draft,reply}=interpret(input);
 if(reply){
  hearing.textContent=reply;
  if(el('aloud').checked)say(reply);
  return;
 }
 const field=el('message');
 field.value=[field.value,draft].filter(Boolean).join(' ');
 hearing.textContent='Review before sending. Workspace commands are saved.';
 field.focus();
}
let voiceRequest=0;
listen.onclick=()=>startListening(false);
el('wake').onclick=()=>startListening(true);
async function startListening(wake,testing=false){

 if(session){endVoice();return}
 if(recorder?.state==='recording'){hearing.textContent='Stop recording first.';return}
 endVoice();
 const request=voiceRequest;
 const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
 const unavailable='Offline English recognition unavailable. Use a browser with on-device speech or type your command.';
 listen.disabled=true;
 try{
  if(!Recognition?.available||!('processLocally' in Recognition.prototype)){
   hearing.textContent=unavailable;return;
  }
  const options={langs:['en-US'],processLocally:true};
  const state=await Recognition.available(options);
  if(request!==voiceRequest)return;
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
  r.continuous=wake;
  r.onresult=e=>{
   if(session!==r)return;
   const result=e.results[e.resultIndex??0];
   if(!result||result.isFinal===false)return;
   const input=result[0].transcript.trim();
   if(wake&&!/^aurex(?:[,.!? ]|$)/i.test(input))return;
   const phrase=wake?input.replace(/^aurex[,.!? ]*/i,''):input;
   endVoice();
   if(!phrase){hearing.textContent='Say AUREX and your request together.';return}
   if(testing){
    checkingMic=false;
    el('checkResult').textContent=/^good morning[.!?]?$/i.test(phrase)?'Test phrase recognized on this device.':'Phrase did not match. Try again in a quiet room.';
    return;
   }
   if(live.open&&liveActive){liveTurn(phrase);return}
   hear(phrase);
  };
  r.onerror=e=>{
   if(session!==r)return;
   endVoice();
   hearing.textContent=e.error==='not-allowed'?'Allow microphone access to speak.':'Speech unavailable. Check the microphone and English speech pack.';
   if(liveActive)pauseLive(hearing.textContent);
   if(testing)el('checkResult').textContent=hearing.textContent;
  };
  r.onend=()=>{if(session===r){endVoice();if(liveActive)pauseLive('Paused. Tap to resume.')}};
  session=r;
  setOrb('listening');
  listen.textContent='Cancel listening';
  document.body.classList.add('listening');
  if(wake)el('wake').textContent='Stop wake mode';
  hearing.textContent=wake?'Microphone on for up to 2 minutes. Say “AUREX, what time is it?”':'Listening for one phrase…';
  if(testing)hearing.textContent='Microphone on. Say “good morning”.';
  timer=setTimeout(()=>liveActive?pauseLive('Paused after silence.'):endVoice(),wake?120000:20000);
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
function identityQuestion(message){
 const identity=message.toLowerCase().replace(/[’]/g,"'").replace(/^(?:(?:hello|hey|hi|aurex)[, !.]+)+/,'').replace(/[?!.]+$/,'').trim();
 return /^(?:who am i|who is (?:your owner|speaking|this)|who are you (?:speaking|talking) (?:to|with)|do you (?:know|remember|recognize|recognise) (?:me|who i am|my name)|what(?:'s| is) my (?:full )?name|tell me my name|what do you (?:know|remember) about me)$/.test(identity);
}
async function greetingName(){
 const rows=await lookup('preferred greeting name');
 return rows.find(r=>r.topic==='preferred greeting name'&&r.category==='personal'&&r.provenance==='owner')?.content;
 }
async function greet(){
 const name=await greetingName();
 el('welcome').textContent=opening(name);
}
function opening(name){
 const now=new Date();
 const hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Harare',hour:'2-digit',hourCycle:'h23'}).format(now));
 const period=hour<12?'morning':hour<18?'afternoon':'evening';
 const prompts=hour<12?['How did you sleep?','What’s on your mind this morning?','What would you like to get done today?']:hour<18?['How’s your day going?','How’s the weather where you are?','What’s been the highlight of your day so far?']:['How was your day?','What went well today?','What’s on your mind for tomorrow?'];
 return 'Good '+period+(name?', '+name.slice(0,50):'')+'. '+prompts[now.getUTCDate()%prompts.length];
}
for(const category of 'personal business working semantic episodic procedural research conversation decision outcome'.split(' ')){
 el('category').add(new Option(category,category));
}
function clearRecall(){
 el('journal').replaceChildren();
 el('insight').hidden=true;
 void updateBrief();
 const items=el('history').querySelectorAll('[data-recall]');
 if(!items.length)return;
 items.forEach(item=>item.remove());
 endVoice();
 el('read').onclick=null;
 el('read').hidden=el('quiet').hidden=true;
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
    clearRecall();
    if(row.topic==='preferred greeting name')await greet();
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
 clearRecall();
 resetMemory();
 el('query').value='';
 await listEntries();
 if(result.entry.topic==='preferred greeting name')await greet();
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
 const {proposals,gaps,refresh,preferences=[]}=await api('learning');
 el('journal').replaceChildren();
 el('journal').textContent='Review of the latest 100 tasks and active memory. Suggestions only.';
 for(const {statement,topics} of preferences){
  const item=card('journal','Possible preference',statement+' — repeated in '+topics.length+' topics including '+topics.slice(0,3).join(', ')+'.');
  const draft=document.createElement('button');
  draft.textContent='Review preference';
  draft.onclick=()=>{
   if((editing||el('topic').value||el('detail').value)&&!confirm('Replace your unsaved memory draft?'))return;
   resetMemory();
   el('category').value='personal';
   el('topic').value=('Preference · '+statement.slice(9)).slice(0,90);
   el('detail').value=statement;
   el('source').value='owner';
   el('consent').checked=false;
   el('detail').focus();
  };
  item.append(document.createElement('br'),draft);
 }
 for(const p of proposals)card('journal',p.role+' · '+p.succeeded+' succeeded · '+p.failed+' failed',p.proposal);
 for(const item of [...gaps,...refresh])card('journal',item.topic,item.proposal);
 if(!preferences.length&&!proposals.length&&!gaps.length&&!refresh.length)el('journal').textContent='No completed tasks or memory gaps to review.';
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
 el('activity').textContent=orb.dataset.state.toUpperCase();
}
window.addEventListener('offline',()=>setOrb('offline'));
window.addEventListener('online',()=>setOrb(session?'listening':busy?'working':'standby'));
setOrb('standby');

el('insight').onclick=()=>{
 if(el('toolsMenu').getAttribute('aria-expanded')==='false')el('toolsMenu').click();
 el('memory').open=true;
 el('review').focus();
 el('review').click();
};
let reviewRequest,briefVersion=0,reviewTimer;
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden&&!el('desk').hidden&&!el('talk').hidden)void updateBrief();
});
el('followTime').oninput=()=>{reviewRequest=undefined};
bind('scheduleReview',async()=>{
 const time=new Date(el('followTime').value);
 if(!(time.getTime()>Date.now()))return el('followStatus').textContent='Choose a future local time.';
 reviewRequest??=crypto.randomUUID();
 try{
  await api('tasks',{title:'Review patterns and outcomes',followUp:'review',requestId:reviewRequest,runAt:time.toISOString()});
 }catch(error){
  el('followStatus').textContent='Check Tasks for an existing review before retrying.';
  throw error;
 }
 reviewRequest=undefined;
 el('followTime').value='';
 el('followStatus').textContent='Review queued for '+time.toLocaleString()+'. Hosting sleep can delay it. Cancel in Tasks.';
 await updateBrief();
});
async function updateBrief(){
 const version=++briefVersion;
 el('insight').hidden=true;

 try{
  const {tasks}=await api('tasks');
  if(version!==briefVersion)return;
  const pending=tasks.filter(t=>t.status==='pending').length;
  const running=tasks.filter(t=>t.status==='running').length;
  const failed=tasks.filter(t=>t.status==='failed').length;
  const next=tasks.filter(t=>t.status==='pending'&&Date.parse(t.payload.runAt)>Date.now()).sort((a,b)=>Date.parse(a.payload.runAt)-Date.parse(b.payload.runAt))[0];
  const summary=[];
  if(pending)summary.push(pending+' pending');
  if(running)summary.push(running+' running');
  if(failed)summary.push(failed+' to review');
  if(next)summary.push('Next scheduled '+new Date(next.payload.runAt).toLocaleString(undefined,{weekday:'short',hour:'2-digit',minute:'2-digit'}));
  el('brief').textContent=summary.length?(tasks.length===100?'Recent tasks · ':'')+summary.join(' · '):'What would you like to do today?';
  if(el('memory').hidden)return;
  const review=tasks.find(t=>(t.payload.input||t.payload).followUp==='review'&&t.status!=='cancelled');
  clearTimeout(reviewTimer);
  if(review?.status==='pending'){
   const delay=Date.parse(review.payload.runAt)-Date.now()+10000;
   if(delay>0&&delay<2147483647)reviewTimer=setTimeout(()=>{
    if(!document.hidden&&!el('talk').hidden)void updateBrief();
   },delay);
  }
  const report=await api('learning').catch(()=>null);
  if(!report||version!==briefVersion)return;
  const reasons=[];
  if(review?.status==='succeeded'&&Date.now()-Date.parse(review.payload.completedAt)<86400000)reasons.push('Review due');
  if(report.proposals.some(p=>p.failed>=2))reasons.push('Repeated failures');
  if(report.gaps.length)reasons.push('Missing outcomes');
  if(report.refresh.length)reasons.push('Sources to check');
  if(report.preferences?.length)reasons.push('Preferences to confirm');
  if(reasons.length){
   el('insight').textContent=reasons.slice(0,2).join(' · ')+' — Review';
   el('insight').hidden=false;
  }
 }catch{el('brief').textContent='Task summary unavailable.'}
}
for(const d of document.querySelectorAll('aside details')){
 d.addEventListener('toggle',()=>{
  if(d.open)for(const other of document.querySelectorAll('aside details'))if(other!==d)other.open=false;
 });
}
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
function drawOrb(canvas,time,state){
 const c=canvas.getContext('2d'),size=canvas.width;
 if(!c)return;
 c.setTransform(size/600,0,0,size/600,size/2,size/2);
 c.clearRect(-300,-300,600,600);
 const t=time/2100,active=['listening','speaking','working'].includes(state);
 const glow=c.createRadialGradient(0,0,35,0,0,290);
 glow.addColorStop(0,'#0d162d');glow.addColorStop(.64,'#1a488055');glow.addColorStop(1,'#13194000');
 c.fillStyle=glow;c.fillRect(-300,-300,600,600);
 c.lineWidth=.8;
 for(const radius of [245,269]){
  c.strokeStyle='#9bdfff26';c.beginPath();c.arc(0,0,radius,0,7);c.stroke();
 }
 for(let i=0;i<120;i++){
  const a=i*Math.PI/60;
  const r=i%10?247:254;
  c.strokeStyle=i%10?'#93ddff3a':'#99edff9a';
  c.beginPath();c.moveTo(243*Math.cos(a),243*Math.sin(a));c.lineTo(r*Math.cos(a),r*Math.sin(a));c.stroke();
 }
 const palette=c.createLinearGradient(-165,-170,160,170);
 const colors=state==='offline'?['#788392','#b7ccda','#6886a1']:state==='error'?['#ff9cbe','#ffcc94','#bf6a9e']:['#90fff1','#2abfff','#ab83ff'];
 colors.forEach((v,i)=>palette.addColorStop(i/2,v));
 c.strokeStyle=palette;c.globalCompositeOperation='lighter';
 for(let j=0;j<64;j++){
  const k=j/63*Math.PI*2;
  c.globalAlpha=.33+.2*Math.cos(k+t);
  c.lineWidth=1.25;
  c.beginPath();
  for(let i=0;i<=180;i++){
   const a=i*Math.PI/90;
   const r=159+40*Math.sin(3*a+k+t)+16*Math.cos(2*a-k+t*.7)+(active?14:6)*Math.sin(6*a+2*k+t*2);
   const x=r*Math.cos(a),y=r*Math.sin(a);
   if(!i)c.moveTo(x,y);else c.lineTo(x,y);
  }
  c.closePath();c.stroke();
 }
 c.globalAlpha=1;c.globalCompositeOperation='source-over';
 for(let i=0;i<5;i++){
  const h=10+Math.abs(Math.sin(i*1.4+t*3))*(active?55:22);
  c.fillStyle='#bef7ff';c.beginPath();c.roundRect(i*13-29,-h/2,6,h,3);c.fill();
 }
}
let lastFrame='';
function paint(){
 if(document.hidden)return;
 const locked=!el('login').hidden,state=locked?'standby':orb.dataset.state;
 const canvas=locked?document.querySelector('.art canvas'):orb.firstElementChild;
 if(!locked&&el('talk').hidden)return;
 const key=String(locked)+state;
 if(reduced.matches&&lastFrame===key)return;
 lastFrame=key;
 drawOrb(canvas,reduced.matches?0:performance.now(),state);
}
paint();
setInterval(paint,navigator.hardwareConcurrency<=4?160:90);

let deviceModel;
function clearModel(){
 deviceModel?.destroy();
 deviceModel=undefined;
}
el('localChat').onchange=()=>{
 clearModel();
 el('cloudNotice').hidden=!externalChat||el('localChat').checked;
};
window.addEventListener('pagehide',clearModel);
el('thread').addEventListener('change',clearModel);
function localReply(input,answer,source='on device'){
 const question=card('history','You · '+source,input);
 const reply=card('history','AUREX · '+source,answer);
 if(source==='Memory search')question.dataset.recall=reply.dataset.recall='true';
 el('message').value='';resizeMessage();
 el('history').scrollTop=el('history').scrollHeight;
 el('read').hidden=el('quiet').hidden=!playbackReady;
 const sensitive=source==='Memory search'||source==='Private AI';
 el('read').onclick=()=>{if(!sensitive||confirm('Send up to 450 characters of this reply to your AUREX server for speech?'))say(answer)};
 el('quiet').onclick=endVoice;
 if(!sensitive&&el('aloud').checked&&!document.hidden)say(answer);
}
async function browserReply(input,display=true){
 try{
  if(!window.LanguageModel||await LanguageModel.availability()!=='available')throw Error();
  deviceModel??=await LanguageModel.create({initialPrompts:[{role:'system',content:'You are AUREX. Speak warmly and naturally, like a thoughtful friend. Answer concisely. You have no tools, private records or permissions. Never claim to have performed an action.'}]});
  const answer=await deviceModel.prompt(input,{signal:AbortSignal.timeout(60000)});
  if(!answer?.trim())throw Error();
  if(display)localReply(input,answer,'Private AI');
  return answer;
 }catch{
  clearModel();
  throw Error('Browser AI unavailable. Check for an installed device model or use built-in commands.');
 }
}
document.addEventListener('keydown',event=>{
 if(event.key==='Escape' && !document.querySelector('dialog[open]') && el('toolsMenu').getAttribute('aria-expanded')==='true'){
  el('toolsMenu').click();
  el('toolsMenu').focus();
 }
});
el('toolsMenu').onclick=()=>{
 const expanded=el('toolsMenu').getAttribute('aria-expanded')==='true';
 el('toolsMenu').setAttribute('aria-expanded',String(!expanded));
 if(expanded)for(const item of el('toolbox').querySelectorAll('details'))item.open=false;
};
bind('studyForm',async()=>{
 const runAt=el('studyTime').value;
 try{
  await api('tasks',{title:'Public indicator',study:el('study').value,requestId:crypto.randomUUID(),runAt:runAt?new Date(runAt).toISOString():undefined});
 }catch(e){
  if(e.message.includes('already exists'))return 'Check the existing report or queued study for this topic.';
  throw e;
 }
 await refresh();
 return 'Research queued. Refresh Tasks for the result.';
},'submit');
async function sessions(){
 const {devices}=await api('devices');
 el('sessionList').replaceChildren();
 if(!devices.length)el('sessionList').textContent='No active companions.';
 for(const d of devices){
  const row=card('sessionList','Session '+d.id.slice(0,8)+(d.flagged?' · Review access':''),'Expires '+new Date(d.expires).toLocaleTimeString());
  const button=document.createElement('button');
  button.textContent='Disconnect';
  button.id='disconnect-'+d.id;
  row.append(button);
  bind(button.id,async()=>{
   if(!confirm('Disconnect this companion session?'))return;
   await api('devices/'+d.id,undefined,'DELETE');
   forgetCompanion();
   await sessions();
  });
 }
}
bind('sessions',sessions);
let securityVersion=0;
async function securityReport(){
 const version=++securityVersion,output=el('securityReport');
 output.textContent='Checking access activity…';
 try{
  const report=await api('security/report');
  if(version!==securityVersion)return;
  const time=value=>new Date(value).toLocaleTimeString();
  output.textContent='From '+time(report.since)+' to '+time(report.asOf)+' · '+report.denied+' denied · '+report.limited+' rate limited';
  const history=report.history;
  const alert=el('guardianAlert');
  const triggered=report.lastScopeAlert||report.repeated||report.limited||history?.events.some(e=>
   ['guardian.denied','guardian.limited','guardian.scope','guardian.revoked'].includes(e.action)&&Date.parse(e.at)>=report.asOf-86400000);
  alert.hidden=!(triggered||history?.missed||!history?.available);
  alert.textContent=triggered?'Guardian · Review recent access alerts':'Guardian · Check audit history availability';
  card('securityReport','Companion protection',report.autoRevoke?'Automatic session revocation enabled.':'Alert only. Requests outside a session’s permissions are always denied.');
  if(report.lastScopeAlert)card('securityReport','Repeated requests outside permissions · '+new Date(report.lastScopeAlert.at).toLocaleString(),
   report.lastScopeAlert.revoked?'Guardian revoked the affected session.':'Review flagged sessions in Connected devices. Check for outdated clients before disconnecting.');
  if(report.repeated)card('securityReport','Repeated denials','At least five in one minute. Check for expired tokens and review Connected devices. Revoke unfamiliar sessions.');
  if(report.limited)card('securityReport','Request limit enforced','Review active clients for repeated retries.');
  for(const row of report.recent){
   card('securityReport','Last event at '+time(row.lastAt),row.denied+' requests refused and '+row.limited+' throttled in that minute.');
  }
  const labels={
   'guardian.scope':'Out-of-scope requests denied · review companion',
   'guardian.revoked':'Guardian revoked one companion after repeated denials',
   'guardian.denied':'Repeated access attempts refused',
   'guardian.limited':'Request limit enforced',
   'guardian.disconnected':'All companion sessions revoked',
   'executor.paused':'Worker paused',
   'executor.resumed':'Worker resumed'
  };
  if(!history?.available)card('securityReport','History unavailable','Only live counts are available.');
  else{
   if(history.missed)card('securityReport','Incomplete history',history.missed+' audit writes missed since startup.');
   for(const e of history.events)card('securityReport',labels[e.action],new Date(e.at).toLocaleString());
   if(!history.events.length)card('securityReport','Saved history','No matching events in the last 30 days.');
  }
 }catch{
  if(version===securityVersion){
   output.textContent='Report unavailable. Refresh to retry.';
   el('guardianAlert').hidden=false;
   el('guardianAlert').textContent='Guardian · Report unavailable';
  }
 }
}
el('security').addEventListener('toggle',()=>{if(el('security').open)void securityReport()});
bind('securityRefresh',securityReport);
el('businessReview').oninput=()=>el('businessFindings').replaceChildren();
bind('businessReview',async()=>{
 el('businessFindings').replaceChildren();
 const {checks}=await api('security/business-review',{
  denied:el('businessDenied').valueAsNumber,privilegeChanges:el('businessChanges').valueAsNumber,
  backupFailures:el('businessBackups').valueAsNumber
 });
 for(const check of checks)card('businessFindings','Suggested check',check);
},'submit');
el('guardianAlert').onclick=()=>{
 if(el('toolsMenu').getAttribute('aria-expanded')==='false')el('toolsMenu').click();
 el('security').open=true;
 el('securityRefresh').focus();
};
setInterval(()=>{
 if(!document.hidden&&!el('desk').hidden&&!busy)void securityReport();
},60000);
bind('contain',async()=>{
 if(!confirm('Pause new worker jobs and disconnect all companion sessions on this server? Active work can finish. Owner access stays enabled.'))return;
 const output=el('containResult');
 output.textContent='Requesting containment…';
 const [pause,revoke]=await Promise.allSettled([api('executor/pause',{}),api('devices',undefined,'DELETE')]);
 const paused=pause.status==='fulfilled'&&pause.value.paused===true;
 const disconnected=revoke.status==='fulfilled'&&revoke.value.revoked===true;
 if(disconnected){el('sessionList').replaceChildren();forgetCompanion()}
 output.textContent=(paused?'New worker jobs paused.':'Pause unconfirmed. Check the worker.')+' '+
   (disconnected?'Companion sessions revoked.':'Revocation unconfirmed. Review Connected devices.');
 void securityReport();
});

const archiveMagic=new TextEncoder().encode('AUREX01');
function dismissArchive(){
 el('archiveFile').value='';
 el('archiveKey').value='';
 el('restorable').replaceChildren();
 el('dismiss').hidden=true;
}
el('dismiss').onclick=dismissArchive;
el('memory').addEventListener('toggle',()=>{if(!el('memory').open)dismissArchive()});
async function archiveKey(salt){
 const value=el('archiveKey').value;
 el('archiveKey').value='';
 if(value.length<16||value.length>256||value===token)throw Error('Use a separate backup password of at least 16 characters.');
 const base=await crypto.subtle.importKey('raw',new TextEncoder().encode(value),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},base,
  {name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
bind('encrypt',async()=>{
 const salt=crypto.getRandomValues(new Uint8Array(16));
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const key=await archiveKey(salt);
 const rows=await lookup('');
 const bytes=new TextEncoder().encode(JSON.stringify(rows));
 const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:archiveMagic},key,bytes);
 const file=new Blob([archiveMagic,salt,iv,encrypted],{type:'application/octet-stream'});
 const link=document.createElement('a');
 link.download='aurex-'+new Date().toISOString().slice(0,10)+'.aurex';
 link.href=URL.createObjectURL(file);
 link.click();
 setTimeout(()=>URL.revokeObjectURL(link.href),30000);
 return 'Encrypted backup created. Open the file locally to check it.';
});
bind('decrypt',async()=>{
 const file=el('archiveFile').files[0];
 el('restorable').replaceChildren();
 if(!file||file.size>5000000||file.size<51)throw Error('Select a valid AUREX backup.');
 const bytes=new Uint8Array(await file.arrayBuffer());
 if(!archiveMagic.every((v,i)=>bytes[i]===v))throw Error('Unknown backup format.');
 const key=await archiveKey(bytes.slice(7,23));
 let rows;
 try{
  const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(23,35),additionalData:archiveMagic},key,bytes.slice(35));
  rows=JSON.parse(new TextDecoder().decode(clear));
  if(!Array.isArray(rows)||rows.length>500||!rows.every(r=>r&&typeof r.topic==='string'&&typeof r.content==='string'&&typeof r.category==='string'&&typeof r.provenance==='string'&&Number.isFinite(Date.parse(r.expiresAt))))throw Error();
 }catch{throw Error('Incorrect password or damaged backup.')}
 if(!el('memory').open)return;
 el('dismiss').hidden=false;
 const live=rows.filter(r=>Date.parse(r.expiresAt)>Date.now());
 el('restorable').textContent=live.length+' active entries. Review before saving. Expired entries are hidden.';
 for(const r of live){
  const item=card('restorable',r.topic,r.content+'\n'+r.provenance+' · '+r.category);
  const button=document.createElement('button');
  button.textContent='Review draft';
  button.onclick=()=>{
   if(Date.parse(r.expiresAt)<=Date.now()){item.remove();return}
   resetMemory();
   el('category').value=r.category;
   el('source').value=r.provenance;
   el('topic').value=r.topic;
   el('detail').value=r.content;
   el('days').value=Math.max(1,Math.min(365,Math.ceil((Date.parse(r.expiresAt)-Date.now())/86400000)));
   dismissArchive();
   el('detail').focus();
  };
  item.append(document.createElement('br'),button);
 }
});

bind('checkLocal',async()=>{
 const area=el('capabilityResult');
 area.replaceChildren();
 const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
 const supportsLocal=Recognition?.available&&'processLocally' in Recognition.prototype;
 async function status(probe){
  try{
   const state=await probe();
   return ['available','downloadable','downloading','unavailable'].includes(state)?state:'unknown';
  }catch{return 'unavailable'}
 }
 const speech=supportsLocal?await status(()=>Recognition.available({langs:['en-US'],processLocally:true})):'unavailable';
 const voice=playbackReady;
 const model=await status(()=>window.LanguageModel.availability());
 for(const [name,state] of [['Offline recognition',speech],['AUREX Piper voice',voice?'available':'unavailable'],['Browser AI',model],['Camera API',navigator.mediaDevices?.getUserMedia?'supported':'unavailable'],['Retail barcode API',window.BarcodeDetector?'supported':'unavailable']]){
  card('capabilityResult',name,state);
 }
});
let checkingMic=false;
el('checkSpeaker').onclick=()=>{
 endVoice();
 checkingMic=false;
 el('checkResult').textContent='Listen for “Good morning”. If silent, check the device volume and connection.';
 say('Good morning. This is your AUREX. It’s good to hear from you.');
};
el('checkMic').onclick=async()=>{
 if(el('talk').hidden){
  el('checkResult').textContent='Open Conversations before testing the microphone.';
  return;
 }
 endVoice();
 checkingMic=true;
 await startListening(false,true);
 if(checkingMic)el('checkResult').textContent=hearing.textContent;
 if(!session)checkingMic=false;
};
el('stopCheck').onclick=()=>{
 checkingMic=false;
 endVoice();
 el('checkResult').textContent='Test stopped.';
};
el('diagnostics').addEventListener('toggle',()=>{
 if(!el('diagnostics').open){
  checkingMic=false;
  endVoice();
 }
});

let adviceTicket;
function clearReview(){
 adviceTicket=undefined;
 el('advicePreview').hidden=el('adviceSend').hidden=true;
}
el('adviceTopic').onchange=clearReview;
el('external').ontoggle=()=>{if(!el('external').open)clearReview()};
bind('adviceReview',async()=>{
 clearReview();
 el('adviceAnswer').hidden=true;
 const usage=await api('usage');
 el('adviceQuota').textContent=usage.used+' of '+usage.limit+' daily attempts used. Each fallback counts.';
 if(usage.suspended)return 'Daily limit reached.';
 const review=await api('advice/review',{topic:el('adviceTopic').value});
 adviceTicket=review.ticket;
 el('advicePreview').textContent=review.providers.join(' with fallback to ')+' · Valid for one minute\n'+review.question;
 el('advicePreview').hidden=el('adviceSend').hidden=false;
});
bind('adviceSend',async()=>{
 const ticket=adviceTicket;
 clearReview();
 if(!ticket)return 'Review the question again.';
 const {answer}=await api('advice/send',{ticket,consent:true});
 el('adviceAnswer').textContent='AI suggestion · Verify before use\n'+answer;
 el('adviceAnswer').hidden=false;
});

const live=el('live'),selfView=el('selfView'),liveButton=el('liveStart');
let liveActive=false,liveEpoch=0,camEpoch=0;
const orbHome=orb.parentNode;
function pauseLive(label){
 liveActive=false;
 liveEpoch++;
 endVoice();
 liveButton.textContent='Resume';
 el('liveState').textContent=label;
}
function stopSelf(){
 el('captureFrame').hidden=true;
 camEpoch++;
 selfView.srcObject?.getTracks().forEach(t=>t.stop());
 selfView.srcObject=null;
 selfView.hidden=true;
 el('liveCam').textContent='Camera off';
}
function closeLive(){
 if(!live.open)return;

 pauseLive('Ready');
 liveHistory.length=0;
 memoryCursor=null;
 el('readMemory').checked=false;
 clearModel();
 discardFrame();
 el('handsFree').checked=false;
 stopSelf();
 orbHome.prepend(orb);
 el('liveWords').textContent='';
 live.close();
}
el('openLive').onclick=()=>{
 if(busy||recorder?.state==='recording')return;
 releaseCamera();
 endVoice();
 live.showModal();
 el('liveStage').append(orb);
 el('liveWords').textContent=el('welcome').textContent;
 liveButton.textContent='Start conversation';
 void showUsage();
};
live.oncancel=e=>{e.preventDefault();closeLive()};
el('liveEnd').onclick=closeLive;
document.addEventListener('visibilitychange',()=>{if(document.hidden)closeLive()});
window.addEventListener('pagehide',closeLive);
el('liveCam').onclick=async()=>{
 if(selfView.srcObject){stopSelf();return}
 const id=++camEpoch;
 try{
  const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:'user',width:{ideal:480}}});
  if(camEpoch!==id||!live.open||document.hidden){stream.getTracks().forEach(t=>t.stop());return}
  selfView.srcObject=stream;
  selfView.hidden=false;
  el('captureFrame').hidden=!externalChat||el('localChat').checked;
  stream.getVideoTracks()[0].onended=()=>{if(id===camEpoch)stopSelf()};
  el('liveCam').textContent='Camera on · preview';
 }catch{if(id===camEpoch)el('liveCam').textContent='Camera unavailable'}
};
async function liveListen(id){
 if(!liveActive||id!==liveEpoch)return;
 el('liveState').textContent='Starting microphone';
 await startListening(false);
 if(id!==liveEpoch)return;
 if(!session){pauseLive(hearing.textContent);return}
 liveButton.textContent='Pause';
 el('liveState').textContent='Listening';
}
function liveSpeak(text,id){
 if(!liveActive||id!==liveEpoch)return;
 el('liveWords').textContent=text;
 el('liveState').textContent='Preparing voice';
 liveButton.textContent='Interrupt';
 say(text,()=>liveListen(id));
}
liveButton.onclick=()=>{
 if(liveActive&&session){pauseLive('Paused');return}
 const first=liveButton.textContent==='Start conversation';
 endVoice();
 liveActive=true;
 const id=++liveEpoch;
 if(first)liveSpeak(el('welcome').textContent,id);
 else liveListen(id);
};
let memoryCursor=null;
el('readMemory').onchange=()=>{
 if(!el('readMemory').checked&&memoryCursor&&liveActive)pauseLive('Memory audio off · tap to resume');
};
async function recallLive(text,id){
 const words=text.trim().replace(/^aurex[, ]+/i,'').replace(/[?!.]+$/,'').trim();
 const search=words.match(/^(?:recall|what do you (?:remember|know) about|remembered facts about|search my memory for)(?: +(.*))?$/i);
 const date=/^when was (?:that|it|this) (?:saved|updated)$/i.test(words);
 const source=/^where did (?:that|this) come from$/i.test(words);
 const next=/^(?:next memory|what else do you remember)$/i.test(words);
 const repeat=/^(?:repeat that memory|read that memory)$/i.test(words);
 if(!search&&!date&&!source&&!next&&!repeat){memoryCursor=null;return false}
 const previous=search?null:memoryCursor;
 const query=search?search[1]?.trim():previous?.query;
 function show(answer){
  if(!liveActive||id!==liveEpoch)return true;
  if(el('readMemory').checked)liveSpeak(answer,id);
  else{
   el('liveWords').textContent=answer;
   pauseLive('Private memory · tap Resume to continue');
  }
  return true;
 }
 if(search)memoryCursor=null;
 if(!query||query.length>160)return show('Say “Recall” followed by a topic of up to 160 characters.');
 if(el('memory').hidden)return show('Saved memory is unavailable.');
 const rows=await lookup(query);
 if(!liveActive||id!==liveEpoch)return true;
 const index=previous?rows.findIndex(row=>row.id===previous.id):0;
 if(index<0||!rows.length){
  memoryCursor=null;
  return show('No active memory found for that topic.');
 }
 const row=rows[index+Number(next&&!!previous)];
 if(!row)return show('That was the last matching memory.');
 memoryCursor={query,id:row.id};
 const label=({owner:'You told me',assumption:'Unconfirmed assumption',observation:'Observation',outdated:'Outdated information'})[row.provenance]??'Unverified';
 const updated=new Date(row.updatedAt).toLocaleDateString('en-GB',{timeZone:'Africa/Harare',dateStyle:'long'});
 if(date)return show('I last updated “'+row.topic+'” on '+updated+'.');
 if(source)return show('Source for “'+row.topic+'” — '+label+'.');
 const detail=row.content.length>300?row.content.slice(0,300)+'… Open My memory for the rest.':row.content;
 return show(label+' · '+row.topic+' — '+detail);
}
async function liveTurn(text){
 const id=++liveEpoch;
 if(/^(end call|stop listening|goodbye)( aurex)?[.!]?$/i.test(text)){closeLive();return}
 el('liveWords').textContent=text;
 el('liveState').textContent='Thinking';
 liveButton.textContent='Interrupt';
 setOrb('working');
 try{
  if(!identityQuestion(text)&&await recallLive(text,id))return;
  if(id!==liveEpoch||!liveActive)return;
  memoryCursor=null;
  const {draft,reply}=interpret(text);
  if(identityQuestion(text)){
   const name=await greetingName();
   liveSpeak(name?'I know you as '+name+'.':'I don’t have a confirmed greeting name yet.',id);
  }else if(reply)liveSpeak(reply,id);
  else if(draft.startsWith('/')&&!/^\/(calc|margin) /.test(draft))liveSpeak('Please review that command in the conversation window.',id);
  else if(!draft.startsWith('/')&&(!externalChat||el('localChat').checked))pauseLive('External chat off. Use the conversation window for private AI.');
  else{
   const local=draft.startsWith('/');
   const result=local?await api('chat',{message:draft}):await api('live',{message:draft,history:liveHistory});
   if(id!==liveEpoch||!liveActive)return;
   if(!local){
    liveHistory.push({question:draft,answer:result.reply});
    if(liveHistory.length>3)liveHistory.shift();
   }
   liveSpeak(result.reply,id);
  }
 }catch(error){
  if(id!==liveEpoch)return;
  if(error instanceof DailyLimit){
   try{
    const answer=await browserReply(text,false);
    if(id===liveEpoch){
     el('liveWords').textContent=answer;
     pauseLive('Private AI · text only. Resume to speak.');
    }
    return;
   }catch{}
  }
  if(id===liveEpoch)pauseLive(error.message);
 }
}
const liveHistory=[];
let interruption;
function stopInterrupt(){
 const r=interruption;
 interruption=null;
 if(r)try{r.abort()}catch{}
}
function listenForInterrupt(){
 if(!liveActive||!el('handsFree').checked||!playing||session)return;
 const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
 try{
  const r=new Recognition();
  r.lang='en-US';
  r.processLocally=true;
  if(r.processLocally!==true||!('processLocally' in Recognition.prototype))return;
  r.continuous=true;
  r.onresult=e=>{
   if(interruption!==r||!liveActive)return;
   const result=e.results[e.resultIndex??0];
   if(!result||result.isFinal===false)return;
   const command=/^aurex[, ]+(stop|pause|interrupt|end call)[.!?]?$/i.exec(result[0]?.transcript?.trim()??'');
   if(!command)return;
   switch(command[1].toLowerCase()){
    case 'end call':closeLive();return;
    case 'pause':pauseLive('Paused · microphone off');return;
    default:endVoice();liveListen(++liveEpoch);
   }
  };
  r.onend=r.onerror=()=>{if(interruption===r){interruption=null;el('liveState').textContent=playing?'Speaking':'Preparing voice'}};
  interruption=r;
  r.start();
  el('liveState').textContent='Speaking · mic on for “AUREX stop”';
 }catch{stopInterrupt()}
}
el('handsFree').onchange=()=>{
 if(el('handsFree').checked)listenForInterrupt();
 else{stopInterrupt();if(rendering)el('liveState').textContent=playing?'Speaking':'Preparing voice'}
};
const frame=el('liveFrame');
function discardFrame(){
 frame.width=frame.height=0;
 el('reviewFrame').hidden=true;
 liveButton.disabled=el('liveCam').disabled=false;
}
el('discardFrame').onclick=discardFrame;
el('captureFrame').onclick=()=>{
 if(!selfView.srcObject||!selfView.videoWidth||!selfView.videoHeight)return;
 pauseLive('Paused for review');
 const scale=Math.min(1,640/Math.max(selfView.videoWidth,selfView.videoHeight));
 frame.width=Math.round(selfView.videoWidth*scale);
 frame.height=Math.round(selfView.videoHeight*scale);
 frame.getContext('2d').drawImage(selfView,0,0,frame.width,frame.height);
 stopSelf();
 el('reviewFrame').hidden=false;
 liveButton.disabled=el('liveCam').disabled=true;
};
el('sendFrame').onclick=async()=>{
 if(!frame.width||!live.open||!externalChat||el('localChat').checked)return;
 const jpeg=frame.toDataURL('image/jpeg',0.72).split(',')[1];
 discardFrame();
 const id=++liveEpoch;
 liveActive=true;
 liveButton.textContent='Interrupt';
 el('liveState').textContent='Describing frame';
 try{
  const result=await api('live',{jpeg,consent:true});
  liveSpeak(result.reply,id);
 }catch(err){if(id===liveEpoch)pauseLive(err.message)}
};
