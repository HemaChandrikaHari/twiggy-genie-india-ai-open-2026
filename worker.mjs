import restaurants from './data/restaurants.json' with {type:'json'};
import dishes from './data/dishes.json' with {type:'json'};
import {withD1,D1Conflict} from './d1.mjs';
import {makeMcp} from './mcp-tools.mjs';
import {WebStandardStreamableHTTPServerTransport} from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import {Genie} from './genie.mjs';
import {ProviderGenie,workersAIProvider} from './planner.mjs';
import {page,css,script} from './worker-ui.mjs';
import {rateLimit,boundedBody,publicError,reserveModelCall} from './worker-security.mjs';
const secureHeaders={'Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const reply=(data,status=200)=>Response.json(data,{status,headers:secureHeaders});
export default {async fetch(request,env){
 const url=new URL(request.url),path=url.pathname;
 if(request.headers.has('Origin')&&request.headers.get('Origin')!==url.origin)return reply({error:'ORIGIN'},403);
 const match=/^Bearer ([A-Za-z0-9-]+)$/.exec(request.headers.get('Authorization')??'');
 try{
  if(request.method==='GET'&&['/','/app.js','/app.css'].includes(path))return new Response(path==='/'?page:path==='/app.js'?script:css,{headers:{...secureHeaders,'Content-Type':path==='/'?'text/html; charset=utf-8':path==='/app.js'?'text/javascript; charset=utf-8':'text/css; charset=utf-8'}});
  const kind=path==='/api/login'?'login':path==='/api/signup'?'signup':path==='/api/eval/token'?'eval':'api';
  if(!await rateLimit(env.DB,request,kind))return reply({error:'RATE_LIMIT'},429);
  if(path==='/mcp'){
   if(!match)return reply({error:'AUTH'},401);
   if(request.method==='POST')request=new Request(request,{body:await boundedBody(request)});
   return await withD1(env.DB,restaurants,dishes,{kind:'token',token:match[1]},async(app)=>{
    app.cart(match[1]);
    const server=makeMcp(app,match[1]);
    const transport=new WebStandardStreamableHTTPServerTransport({sessionIdGenerator:undefined,enableJsonResponse:true});
    await server.connect(transport);
    const response=await transport.handleRequest(request);
    return response;
   });
  }
  if(request.method!=='POST')return reply({error:'METHOD_NOT_ALLOWED'},405);
  const raw=await boundedBody(request);
  const b=JSON.parse(raw);if(!b||typeof b!=='object'||Array.isArray(b))return reply({error:'INVALID_BODY'},400);
  const identity=kind==='eval'?{kind:'eval'}:kind==='signup'?{kind:'signup',email:b.email}:kind==='login'?{kind:'login',email:b.email}:{kind:'token',token:match?.[1]};
  return await withD1(env.DB,restaurants,dishes,identity,async(app,dialogue)=>{
   if(path==='/api/eval/token')return reply({token:app.createUser(b)});
   if(path==='/api/signup')return reply({token:await app.signupWorker(b.email,b.password,b.profile)});
   if(path==='/api/login')return reply({token:await app.loginWorker(b.email,b.password)});
   if(!match)return reply({error:'AUTH'},401);
   const t=match[1];
   switch(path){
    case '/api/profile':return reply(app.profile(t));
    case '/api/orders':return reply(app.orders(t));
    case '/api/logout':dialogue.delete(t);return reply(app.logout(t));
    case '/api/chat':{
     // Both the binding and explicit model configuration must be present; default remains local.
     const trace=[];const traced=new Proxy(app,{get(target,key){const value=Reflect.get(target,key,target);return typeof value==='function'?(...args)=>{trace.push(String(key));return value.apply(target,args)}:value}});
     const events=[],modelEnabled=env.ENABLE_AI==='true'&&env.AI&&env.AI_MODEL;
     const genie=modelEnabled?new ProviderGenie(traced,workersAIProvider(env.AI,env.AI_MODEL,()=>reserveModelCall(env.DB,env.AI_DAILY_CALLS),e=>events.push(e)),dialogue):new Genie(traced,dialogue);
     const result=await genie.chat(t,b.text);
     return reply({...result,trace,model_mode:modelEnabled?'workers-ai':'deterministic',model:modelEnabled?env.AI_MODEL:null,model_events:events});
    }
    case '/api/search':if(['maxTotal','maxPrice','excludeAllergens','requiredDiet','maxEta','spiceMin'].some(k=>b[k]!==undefined))app.setIntent(t,{...(b.maxTotal!==undefined||b.maxPrice!==undefined?{cap:Math.floor(b.maxTotal??b.maxPrice)}:{}),excludeAllergens:b.excludeAllergens,requiredDiet:b.requiredDiet,maxEta:b.maxEta,spiceMin:b.spiceMin});return reply(app.search(t,b));
    case '/api/menu':return reply(app.menu(t,b.restaurant_id));
    case '/api/cart/add':return reply(app.add(t,b.dish_id,b.quantity));
    case '/api/cart':return reply(app.cart(t));
    case '/api/preview':return reply(app.preview(t));
    case '/api/place':return reply(app.place(t,b.confirmation_id,b.second_confirmation));
    case '/api/track':return reply(app.track(t,b.order_id));
    case '/api/cancel':return reply(app.cancel(t,b.order_id));
    default:return reply({error:'NOT_FOUND'},404);
   }
  });
 }catch(e){const error=publicError(e);return reply({error},e instanceof D1Conflict?409:error==='AUTH'?401:error==='NOT_FOUND'?404:error==='BODY_TOO_LARGE'?413:error==='UNAVAILABLE'?503:400)}
}};
