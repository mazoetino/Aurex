import time
import os
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch(args=['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
 first_run=time.monotonic()
 for width in [390,1280]:
  # Both viewports share the owner quota. Start desktop in a fresh minute.
  if width==1280: time.sleep(max(0,62-(time.monotonic()-first_run)))
  page=b.new_page(viewport=dict(width=width,height=800))
  page.set_default_timeout(6500)
  errors=[]
  page.on("pageerror",lambda e:errors.append(e))
  page.goto('http://127.0.0.1:4000/')
  page.emulate_media(reduced_motion='reduce')
  page.wait_for_selector('#login canvas')
  page.screenshot(path=f'preview/login-{width}.png')
  page.fill('#token',os.environ['AUREX_TOKEN'])
  page.click('#login button')
  page.wait_for_selector('#brief:not(:empty)')
  assert page.is_checked('#aloud')
  assert page.locator('#message').evaluate('e=>e.scrollHeight<=e.clientHeight+1')
  if width==390:
   for w,h in [(320,640),(360,800),(412,915),(740,360),(390,800)]:
    page.set_viewport_size(dict(width=w,height=h))
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"),w
    assert page.locator('#send button').evaluate('e=>e.offsetHeight>=48')
    assert page.locator('#listen').evaluate('e=>e.offsetHeight>=48')
   page.fill('#message','line one\nline two\nline three')
   assert page.locator('#message').evaluate('e=>e.scrollHeight<=e.clientHeight+1')
   page.fill('#message','')
   page.click('#toolsMenu')
   page.keyboard.press('Escape')
   assert page.get_attribute('#toolsMenu','aria-expanded')=='false'
  page.click('#voiceOptions summary')
  page.uncheck('#aloud')
  page.on('response',lambda r: print('playback status',r.status) if r.url.endswith('/playback') else None)
  page.screenshot(path=f'preview/desk-{width}.png',full_page=True)
  assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
  if width==390 and page.get_attribute('#toolsMenu','aria-expanded')=='false': page.click('#toolsMenu')
  page.click('#specialists summary')
  assert page.locator('#roles article').count()==24
  page.click('#specialists summary')
  page.click('#vision summary')
  page.evaluate("""()=>{
    window.BarcodeDetector=class {
      async detect(video){
        window.testStream=video.srcObject;
        return [{format:'qr_code',rawValue:'https://example.invalid/'},{format:'ean_13',rawValue:'4006381333931'}];
      }
    };
  }""")
  page.click('#camera')
  page.wait_for_selector('#scan')
  page.click('#scan')
  page.wait_for_selector('#cameraState:has-text("4006381333931")')
  assert page.evaluate("testStream.getTracks().every(t=>t.readyState==='ended') && testStream.getAudioTracks().length===0")
  page.click('#vision summary')
  page.click('#memory summary')
  page.click('#review')
  page.wait_for_selector('#journal:not(:empty)')
  page.fill('#topic','Preferred greeting name')
  page.fill('#detail','Example')
  page.check('#consent')
  page.click('#remember')
  page.wait_for_selector('#entries article:has-text("Example")')
  page.wait_for_selector('#welcome:has-text("Example")')
  page.fill('#message','AUREX, do you know who I am?')
  page.click('#send button')
  page.wait_for_selector('#history article:has-text("I know you as Example")')
  page.fill('#message','Recall preferred greeting name')
  page.click('#send button')
  page.wait_for_selector('#history article:has-text("Example")')
  page.click('#entries button:has-text("Correct")')
  assert not page.is_checked('#consent')
  page.fill('#detail','Updated example')
  page.check('#consent')
  page.click('#remember')
  page.wait_for_selector('#entries article:has-text("Updated example")')
  page.once('dialog',lambda d:d.accept())
  with page.expect_download() as download:
   page.click('#exportMemory')
  assert 'Updated example' in download.value.path().read_text()
  passphrase='synthetic backup phrase 2026'
  page.fill('#archiveKey',passphrase)
  with page.expect_download() as vault:
   page.click('#encrypt')
  archive=vault.value.path()
  assert b'Updated example' not in archive.read_bytes()
  damaged=bytearray(archive.read_bytes())
  damaged[-1]^=1
  page.set_input_files('#archiveFile',dict(name='damaged.aurex',mimeType='application/octet-stream',buffer=bytes(damaged)))
  page.fill('#archiveKey',passphrase)
  page.click('#decrypt')
  page.wait_for_selector('#status:has-text("damaged backup")')
  assert not page.locator('#restorable article').count()
  page.set_input_files('#archiveFile',archive)
  page.fill('#archiveKey','incorrect synthetic password')
  page.click('#decrypt')
  page.wait_for_selector('#status:has-text("Incorrect password")')
  page.fill('#archiveKey',passphrase)
  page.click('#decrypt')
  page.wait_for_selector('#restorable article:has-text("Updated example")')
  page.click('#restorable button')
  assert page.input_value('#detail')=='Updated example'
  assert not page.is_checked('#consent') and not page.input_value('#archiveKey')
  page.click('#resetMemory')
  page.once('dialog',lambda d:d.accept())
  page.click('#entries button:has-text("Forget")')
  page.wait_for_selector('#entries article',state='detached')
  def memory(op,data):
   result=page.request.post('http://127.0.0.1:4000/api/v1/knowledge/'+op,headers={'Authorization':'Bearer '+os.environ['AUREX_TOKEN']},data=data)
   assert result.ok
   return result.json()
  preference=dict(category='conversation',content='I prefer brief replies.',provenance='owner',days=2,consent=True)
  evidence=[memory('save',dict(preference,topic=t))['entry'] for t in ('weekly plans','daily reports')]
  page.click('#jobs')
  page.click('#chat')
  page.click('#insight:has-text("Preferences to confirm")')
  page.click('#journal button:has-text("Review preference")')
  assert page.input_value('#detail')=='I prefer brief replies'
  assert page.input_value('#category')=='personal' and not page.is_checked('#consent')
  page.click('#resetMemory')
  page.fill('#followTime','2035-12-15T09:00')
  page.click('#scheduleReview')
  page.wait_for_selector('#followStatus:has-text("Review queued")')
  page.click('#jobs')
  page.click('#list article:has-text("Review patterns and outcomes") button')
  page.wait_for_selector('#list article:has-text("cancelled"):has-text("Review patterns and outcomes")')
  page.click('#chat')
  if width==390:
   assert page.get_attribute('#toolsMenu','aria-expanded')=='false'
   page.click('#toolsMenu')
   page.click('#memory summary')
  for row in evidence:
   memory('forget',dict(id=row['id'],revision=row['revision']))
  page.click('#review')
  page.wait_for_selector('#journal button',state='detached')
  page.click('#memory summary')
  page.click('#security summary')
  page.wait_for_selector('#securityReport:has-text("rate limited")')
  page.click('#securityRefresh')
  page.wait_for_selector('#securityReport:has-text("rate limited")')
  page.fill('#businessDenied','6')
  page.fill('#businessChanges','1')
  page.fill('#businessBackups','0')
  page.click('#businessReview button')
  page.wait_for_selector('#businessFindings:has-text("permission changes")')
  assert page.locator('#businessFindings article').count()==2
  page.once('dialog',lambda d:d.dismiss())
  page.click('#contain')
  assert not page.text_content('#containResult')
  page.once('dialog',lambda d:d.accept())
  page.click('#contain')
  page.wait_for_selector('#containResult:has-text("New worker jobs paused. Companion sessions revoked.")')
  page.wait_for_selector('#securityReport:has-text("Worker paused")')
  assert page.request.post('http://127.0.0.1:4000/api/v1/executor/resume',headers={'Authorization':'Bearer '+os.environ['AUREX_TOKEN']},data={}).ok
  page.click('#devices summary')
  page.click('#issue')
  page.wait_for_selector('#companion')
  page.click('#sessions')
  page.wait_for_selector('#sessionList button:has-text("Disconnect")')
  assert len(page.input_value('#companion')) > 32
  page.once('dialog',lambda dialog: dialog.accept())
  page.click('#revoke')
  page.wait_for_selector('#companion',state='hidden')
  page.click('#devices summary')
  page.click('#jobs')
  page.fill('#title','budget')
  page.click('#enqueue button')
  page.click('#list button')
  page.wait_for_selector('article:has-text("cancelled")')
  page.click('#chat')
  page.fill('#message','test')
  page.click('#send button')
  page.wait_for_selector('#status:has-text("provider")')
  for command,expected in [('/calc 45 * 12','540'),('/note sample reminder','Note saved'),('/notes','• sample reminder'),('/tasks','cancelled')]:
   page.fill('#message',command)
   page.click('#send button')
   page.wait_for_selector('#history article:has-text("'+expected+'")')
  assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
  if width==390 and page.get_attribute('#toolsMenu','aria-expanded')=='false': page.click('#toolsMenu')
  page.evaluate("""()=>{
   window.spokenTexts=[];
   window.SpeechRecognition=class {
    static async available(o){return o.processLocally?'available':'unavailable'}
    get processLocally(){return this.local}
    set processLocally(v){this.local=v}
    start(){if(!this.local)throw Error();window.listener=this}
    abort(){this.stopped=true}
   };
   const original=window.fetch;
   window.fetch=async(url,options)=>{
    const result=await original(url,options);
    if(url==='/api/v1/playback' && result.ok && (await result.clone().blob()).size>44)document.body.dataset.spoken=spokenTexts.push(JSON.parse(options.body).text);
    return result;
   };
  }""")
  page.check('#aloud')
  page.click('#diagnostics summary')
  page.click('#checkLocal')
  page.wait_for_selector('#capabilityResult article:has-text("Offline recognition")')
  page.click('#checkMic')
  page.evaluate("listener.onresult({results:[[{transcript:'Good morning.'}]]})")
  page.wait_for_selector('#checkResult:has-text("Speech detected")')
  assert page.input_value('#message')==''
  page.click('#checkMic')
  page.evaluate("listener.onresult({results:[[{transcript:'  '}]]})")
  page.wait_for_selector('#checkResult:has-text("No speech detected")')
  assert page.input_value('#message')==''
  page.click('#diagnostics summary')
  page.click('#listen')
  assert page.get_attribute('.aurex-orb','data-state')=='listening'
  page.evaluate("listener.onresult({results:[[{transcript:'What time is it?'}]]})")
  page.wait_for_selector('body[data-spoken="1"]',timeout=30000)
  assert page.evaluate("spokenTexts[0].startsWith('It is ') && listener.stopped")
  page.click('#listen')
  page.evaluate("listener.onresult({results:[[{transcript:'Calculate six times seven.'}]]})")
  assert page.input_value('#message')=='/calc 6 * 7'
  page.click('#send button')
  page.wait_for_selector('#history article:has-text("42")')
  page.wait_for_selector('body[data-spoken="2"]',timeout=30000)
  assert page.evaluate("spokenTexts.at(-1).includes('42')")
  page.wait_for_selector('#history article:has-text("sample reminder")')
  page.click('#openLive')
  page.click('#liveCam')
  page.wait_for_selector('#selfView:visible')
  page.evaluate("window.selfStream=document.querySelector('#selfView').srcObject")
  page.check('#handsFree')
  page.click('#liveStart')
  page.wait_for_selector('#liveState:has-text("mic on for")',timeout=30000)
  page.evaluate("listener.onresult({results:[[{transcript:'AUREX stop'}]]})")
  page.wait_for_selector('#liveState:text-is("Listening")',timeout=30000)
  page.evaluate("listener.onresult({results:[[{transcript:'Hello'}]]})")
  page.wait_for_selector('#liveWords:has-text("Hi there")')
  page.wait_for_selector('#liveState:has-text("mic on for")',timeout=30000)
  page.evaluate('''()=>{
    window.oldMic=listener
    listener.onresult({results:[Object.assign([{transcript:'AUREX end call'}],{isFinal:false})]})
    listener.onresult({results:[[{transcript:'AUREX pause tomorrow'}]]})
  }''')
  assert page.evaluate('!listener.stopped')
  page.evaluate("listener.onresult({results:[[{transcript:'AUREX, pause.'}]]})")
  assert page.text_content('#liveState')=='Paused · microphone off' and page.evaluate('listener.stopped')
  page.click('#liveStart')
  page.wait_for_selector('#liveState:text-is("Listening")')
  page.evaluate("oldMic.onresult({results:[[{transcript:'AUREX end call'}]]})")
  assert page.evaluate('listener!==oldMic && !listener.stopped')
  page.evaluate("listener.onresult({results:[[{transcript:'What can you do?'}]]})")
  page.wait_for_selector('#liveState:has-text("mic on for")',timeout=30000)
  assert page.evaluate("spokenTexts.includes('I can calculate a margin, list your tasks or save a note.')")
  page.wait_for_selector('#liveState:text-is("Listening")',timeout=30000)
  assert page.evaluate("spokenTexts.at(-1)==='I can calculate a margin, list your tasks or save a note.'")
  sample=dict(topic='orchard',category='personal',content='Blue pears',provenance='assumption',days=1,consent=True)
  entry=memory('save',sample)['entry']
  def ref(entry):
   return dict(id=entry['id'],revision=entry['revision'])
  def recall(phrase,expected):
   page.evaluate("phrase=>listener.onresult({results:[[{transcript:phrase}]]})",phrase)
   page.wait_for_selector('#liveWords:has-text("'+expected+'")')
   assert page.evaluate('listener.stopped && !spokenTexts.some(s=>s.includes("pears"))')
   page.click('#liveStart')
   page.wait_for_selector('#liveState:text-is("Listening")')
  recall('AUREX, recall orchard','Unconfirmed assumption')
  recall('When was that saved?','last updated')
  entry=memory('correct',dict(sample,**ref(entry),content='Green pears'))['entry']
  recall('Repeat that memory','Green pears')
  memory('forget',ref(entry))
  recall('Repeat that memory','No active memory')
  page.evaluate("listener.onresult({results:[[{transcript:'Hello'}]]})")
  page.wait_for_selector('#liveState:has-text("mic on for")',timeout=30000)
  page.evaluate("listener.onresult({results:[[{transcript:'AUREX end call'}]]})")
  assert not page.is_visible('#live')
  assert page.evaluate('listener.stopped && selfStream.getTracks().every(t=>t.readyState==="ended")')
  page.click('#wake')
  page.evaluate("listener.onresult({results:[[{transcript:'Background chatter'}]]})")
  assert page.input_value('#message')=='' and page.evaluate('listener.continuous && !listener.stopped')
  page.evaluate("listener.onresult({results:[[{transcript:'AUREX, my notes'}]]})")
  assert page.input_value('#message')=='/notes' and page.evaluate('listener.stopped')
  page.fill('#message','')
  page.evaluate("""()=>{
    window.LanguageModel={
     availability:async()=> 'available',
     create:async()=>({prompt:async text=>'Local response to '+text,destroy:()=>{window.destroyed=true}})
    };
  }""")
  page.click('aside details:has(#localChat) summary')
  page.check('#localChat')
  page.fill('#message','synthetic question')
  calls=[]
  def check(req):
   if '/api/' in req.url: calls.append(req.method)
  page.on('request',check)
  page.click('#send button')
  page.wait_for_selector('#history article:has-text("Local response to synthetic question")')
  page.remove_listener('request',check)
  assert not calls
  page.uncheck('#localChat')
  assert page.evaluate('window.destroyed')
  page.click('aside details:has(#localChat) summary')
  page.evaluate("()=>{window.SpeechRecognition=class {start(){window.unsafe=true}}}")
  page.click('#listen')
  page.wait_for_selector('#hearing:has-text("unavailable")')
  assert not page.evaluate('window.unsafe')
  page.click('#voiceMessage summary')
  page.click('#record')
  page.wait_for_selector('#record:has-text("Stop recording")')
  page.wait_for_timeout(500)
  page.click('#record')
  page.wait_for_selector('#recording:has-text("ready")')
  assert page.eval_on_selector('#clip','e => e.files[0].size > 0')
  page.click('#lock')
  page.wait_for_selector('#login')
  page.route('**/api/v1/capabilities',lambda route: route.fulfill(json={'cloud':'conversation','reasoning':'commands','playback':False}))
  page.route('**/api/v1/usage',lambda route: route.fulfill(json={'used':10,'limit':10,'resetAt':'2030-01-01T00:00:00Z'}))
  page.route('**/api/v1/chat',lambda route: route.fulfill(status=429,json={'resetAt':'2030-01-01T00:00:00Z'}))
  page.evaluate('()=>{window.LanguageModel={availability:async()=>"available",create:async()=>({prompt:async()=>"Local fallback confirmed",destroy:()=>{}})}}')
  page.fill('#token',os.environ['AUREX_TOKEN'])
  page.click('#login button')
  page.wait_for_selector('#remaining:has-text("0 of 10")')
  page.fill('#message','Explain a rainbow')
  page.click('#send button')
  page.wait_for_selector('#history article:has-text("Local fallback confirmed")')
  assert not errors,errors
  print('passed',width)
 b.close()
