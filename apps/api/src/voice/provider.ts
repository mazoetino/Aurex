export interface VoiceProvider {
 transcribe(audio:Uint8Array,mimeType:string):Promise<string>;
 synthesize(text:string,voice:string):Promise<{audio:Uint8Array;mimeType:string}>;
}
