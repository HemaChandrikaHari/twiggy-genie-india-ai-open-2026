// Separate guarded model pilot. Default mode disabled, no live account calls in local tests.
import app from './passkey-worker.mjs';
import {createHash,timingSafeEqual} from 'node:crypto';
const digest=s=>createHash('sha256').update(s).digest();
const keyFormat=/^[A-Za-z0-9_-]{32,128}$/;
const safeHeaders={'Cache-Control':'no-store','Content-Type':'text/plain; charset=utf-8','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff'};
const denied=()=>new Response('Not found',{status:404,headers:safeHeaders});
export default {async fetch(request,env){
 const secret=env.PILOT_KEY,supplied=request.headers.get('X-Pilot-Key');
 if(typeof secret!=='string'||!keyFormat.test(secret)||typeof supplied!=='string'||!keyFormat.test(supplied)||!timingSafeEqual(digest(secret),digest(supplied)))return denied();
 const optIn=env.PILOT_AI_OPT_IN==='confirmed-free-synthetic-only';
 const cap=Number(env.AI_DAILY_CALLS);
 if(optIn&&(env.ENABLE_AI!=='true'||env.AI_MODEL!=='@cf/google/gemma-4-26b-a4b-it'||typeof env.AI?.run!=='function'||!Number.isSafeInteger(cap)||cap<1||cap>40))return new Response('Pilot model configuration unavailable',{status:503,headers:safeHeaders});
 const headers=new Headers(request.headers);headers.delete('X-Pilot-Key');
 const response=await app.fetch(new Request(request,{headers}),{...env,ENABLE_AI:optIn?'true':'false'});
 const out=new Headers(response.headers);out.set('X-Robots-Tag','noindex, nofollow');out.set('Cache-Control','no-store');out.set('X-Genie-Mode',optIn?'workers-ai':'deterministic');
 return new Response(response.body,{status:response.status,statusText:response.statusText,headers:out});
}};
