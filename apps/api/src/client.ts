import type {FastifyInstance} from 'fastify';
import {readFileSync} from 'node:fs';

export function registerClient(app:FastifyInstance){
 const files = {
  'index.html':'text/html; charset=utf-8','app.js':'text/javascript',
  'app.css':'text/css','manifest.webmanifest':'application/manifest+json',
  'icon.svg':'image/svg+xml'
 };
 for(const [file,type] of Object.entries(files)){
  const body=readFileSync(new URL('../../../clients/web/'+file,import.meta.url));
  app.get(file==='index.html'?'/':'/'+file,async(_,res)=>res.type(type)
   .header('Cache-Control','no-store')
   .header('Referrer-Policy','no-referrer')
   .header('Permissions-Policy','camera=(self), microphone=(self), geolocation=()')
   .header('X-Content-Type-Options','nosniff')
   .header('Content-Security-Policy',"default-src 'self'; media-src 'self' blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
   .send(body));
 }
}
