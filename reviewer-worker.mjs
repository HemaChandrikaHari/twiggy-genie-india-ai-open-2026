// Separate proposed reviewer entry. Never used by gated pilot or deployed
// publicly without explicit user review, free-plan and real-browser proof.
import app from './passkey-worker.mjs';
const denial=(status=404)=>new Response(status===404?'Not found':'Reviewer mode unavailable',{status,headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow','Content-Type':'text/plain; charset=utf-8','X-Content-Type-Options':'nosniff'}});
export default {async fetch(request,env){
 if(env.PUBLIC_DEMO_ENABLED!=='reviewer-approved')return denial();
 const url=new URL(request.url);
 let origin;try{origin=new URL(env.AUTH_ORIGIN)}catch{return denial()}
 if(origin.origin!==env.AUTH_ORIGIN||origin.origin!==url.origin||origin.protocol!=='https:'&&origin.hostname!=='localhost')return denial();
 if(request.headers.has('Origin')&&request.headers.get('Origin')!==origin.origin)return denial(403);
 if(!['true','false'].includes(env.ENABLE_AI))return denial(503);
 const model=env.ENABLE_AI==='true',cap=Number(env.AI_DAILY_CALLS);
 if(model&&(env.AI_MODEL!=='@cf/google/gemma-4-26b-a4b-it'||typeof env.AI?.run!=='function'||!Number.isSafeInteger(cap)||cap<1||cap>40))return denial(503);
 const r=await app.fetch(request,env);
 const headers=new Headers(r.headers);headers.set('X-Robots-Tag','noindex, nofollow');headers.set('Cache-Control','no-store');headers.set('X-Genie-Mode',model?'workers-ai':'deterministic');
 if(request.method==='GET'&&url.pathname==='/'&&r.ok){
  const html=(await r.text()).replace('Gated synthetic Workers AI pilot: text and minimized food preferences are sent to Gemma; no real orders. AI may stop at daily quota.','AI-assisted demo: minimized food preferences are sent to Gemma; no real orders. AI may stop at daily quota.').replace('Safe simulated food ordering • local pilot • no real payments','Safe simulated food ordering • no real payments').replace('<h2>Welcome</h2>','<h2>Welcome</h2><p>Use any valid email or a fictional test identifier. Use a fictional delivery address and do not enter real medical information. Supported allergen labels: dairy, egg, gluten, peanut, shellfish, soy, tree_nut. Unknown labels are rejected.</p>');
  return new Response(html,{status:r.status,headers});
 }
 return new Response(r.body,{status:r.status,statusText:r.statusText,headers});
}};
