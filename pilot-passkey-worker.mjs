// PILOT ONLY. Never use this entry as a public competition submission.
import app from './passkey-worker.mjs';
import {createHash,timingSafeEqual} from 'node:crypto';
const digest=s=>createHash('sha256').update(s).digest();
const keyFormat=/^[A-Za-z0-9_-]{32,128}$/;
const denied=()=>new Response('Not found',{status:404,headers:{'Cache-Control':'no-store','Content-Type':'text/plain; charset=utf-8','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff'}});
export default {async fetch(request,env){
 const secret=env.PILOT_KEY,supplied=request.headers.get('X-Pilot-Key');
 // Check before parsing a body, constructing a server, accessing D1, or invoking AI.
 if(typeof secret!=='string'||!keyFormat.test(secret)||typeof supplied!=='string'||!keyFormat.test(supplied)||!timingSafeEqual(digest(secret),digest(supplied)))return denied();
 const headers=new Headers(request.headers);headers.delete('X-Pilot-Key');
 const response=await app.fetch(new Request(request,{headers}),{...env,ENABLE_AI:'false'});
 const out=new Headers(response.headers);out.set('X-Robots-Tag','noindex, nofollow');out.set('Cache-Control','no-store');
 return new Response(response.body,{status:response.status,statusText:response.statusText,headers:out});
}};
