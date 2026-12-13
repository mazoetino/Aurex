import type {VoiceProvider} from './provider.js';
const formats:Record<string,string>={'audio/wav':'wav','audio/mpeg':'mp3','audio/webm':'webm','audio/mp4':'m4a'};
export class OpenAIVoice implements VoiceProvider{
 constructor(private key:string,private sttModel:string,private ttsModel:string){}
 async transcribe(audio:Uint8Array,mimeType:string):Promise<string>{
 const ext=formats[mimeType];if(!ext||!audio.length||audio.length>5*1024*1024)throw new Error('Invalid audio');
 const form=new FormData();
 form.append('file',new Blob([Uint8Array.from(audio)],{type:mimeType}),'recording.'+ext);
 form.append('model',this.sttModel);
 const r=await fetch('https://api.openai.com/v1/audio/transcriptions',{method:'POST',headers:{Authorization:'Bearer '+this.key},body:form,signal:AbortSignal.timeout(60000)});
 if(!r.ok)throw new Error('Transcription unavailable');
 const data=await r.json() as {text?:string};
 if(typeof data.text!=='string'||!data.text.trim())throw new Error('Empty transcription');
 return data.text;
 }
 async synthesize(text:string,voice:string){
 if(!text.trim()||text.length>4000)throw new Error('Invalid speech text');
 const r=await fetch('https://api.openai.com/v1/audio/speech',{method:'POST',headers:{Authorization:'Bearer '+this.key,'Content-Type':'application/json'},body:JSON.stringify({model:this.ttsModel,input:text,voice,response_format:'mp3'}),signal:AbortSignal.timeout(60000)});
 if(!r.ok)throw new Error('Speech unavailable');
 return {audio:new Uint8Array(await r.arrayBuffer()),mimeType:'audio/mpeg'};
 }
}
