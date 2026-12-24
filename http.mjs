import {createServer as nodeServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {Commerce} from './core.mjs';
import {serveMcp} from './mcp.mjs';
import {Genie} from './genie.mjs';
import {ProviderGenie} from './planner.mjs';
import {SnapshotStore} from './persistence.mjs';
const load=(name)=>JSON.parse(readFileSync(new URL('./data/'+name+'.json',import.meta.url)));
export function createServer({onDomainCall=()=>{},stateFile=null,provider=null}={}){
 const app=new Commerce(load('restaurants'),load('dishes'),undefined,stateFile?new SnapshotStore(stateFile):null);
 const traced=new Proxy(app,{get(target,key){const value=Reflect.get(target,key,target);return typeof value==='function' ? (...args)=>{onDomainCall(String(key)); return value.apply(target,args)} : value}});
 const genie=provider?new ProviderGenie(traced,provider):new Genie(traced);
 const routes={
 '/api/chat':(t,b)=>genie.chat(t,b.text),
 '/api/search':(t,b)=>{if(['maxTotal','maxPrice','excludeAllergens','requiredDiet','maxEta','spiceMin'].some(k=>b[k]!==undefined))app.setIntent(t,{...(b.maxTotal!==undefined||b.maxPrice!==undefined?{cap:Math.floor(b.maxTotal??b.maxPrice)}:{}),excludeAllergens:b.excludeAllergens,requiredDiet:b.requiredDiet,maxEta:b.maxEta,spiceMin:b.spiceMin});return app.search(t,b)},
 '/api/menu':(t,b)=>app.menu(t,b.restaurant_id),
 '/api/cart/add':(t,b)=>app.add(t,b.dish_id,b.quantity),
 '/api/cart':(t)=>app.cart(t),
 '/api/preview':(t)=>app.preview(t),
 '/api/place':(t,b)=>app.place(t,b.confirmation_id,b.second_confirmation),
 '/api/track':(t,b)=>app.track(t,b.order_id),
 '/api/cancel':(t,b)=>app.cancel(t,b.order_id)};
 return nodeServer(async(req,res)=>{
  const reply=(status,x)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(x))};
  if(req.method==='GET'&&req.url==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});return res.end(readFileSync(new URL('./index.html',import.meta.url)))}
  if(new URL(req.url,'http://localhost').pathname==='/mcp'){
    const match=/^Bearer ([A-Za-z0-9-]+)$/.exec(req.headers.authorization??'');
    if(!match)return reply(401,{error:'AUTH'});
    try{app.cart(match[1])}catch{return reply(401,{error:'AUTH'})}
    // No browser cross-origin access; restrict explicit Origin to same local origin.
    if(req.headers.origin && req.headers.origin!=='http://'+req.headers.host)return reply(403,{error:'ORIGIN'});
    return serveMcp(req,res,app,match[1]).catch(()=>{if(!res.headersSent)reply(500,{error:'MCP_ERROR'})})
  }
  if(req.method!=='POST')return reply(405,{error:'METHOD_NOT_ALLOWED'});
  const path=new URL(req.url,'http://localhost').pathname;if(!['/api/eval/token','/api/signup','/api/login'].includes(path)&&!Object.hasOwn(routes,path))return reply(404,{error:'NOT_FOUND'});
  try{let bytes=0,chunks=[];for await(const chunk of req){bytes+=chunk.length;if(bytes>16384)return reply(413,{error:'BODY_TOO_LARGE'});chunks.push(chunk)}
   const b=JSON.parse(Buffer.concat(chunks).toString());if(!b||typeof b!=='object'||Array.isArray(b))return reply(400,{error:'INVALID_BODY'});
   if(path==='/api/eval/token')return reply(200,{token:app.createUser(b)});
   if(path==='/api/signup')return reply(200,{token:app.signup(b.email,b.password,b.profile)});
   if(path==='/api/login')return reply(200,{token:app.login(b.email,b.password)});
   const match=/^Bearer ([A-Za-z0-9-]+)$/.exec(req.headers.authorization??'');if(!match)return reply(401,{error:'AUTH'});
   return reply(200,await routes[path](match[1],b))
  }catch(e){const code=e instanceof SyntaxError?'INVALID_JSON':e.message;return reply(code==='AUTH'?401:code==='NOT_FOUND'?404:400,{error:code})}
 })
}
if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href)createServer({stateFile:process.env.TWIGGY_STATE_FILE||null}).listen(3000,'127.0.0.1',()=>console.log('Local HTTP demo on http://127.0.0.1:3000'));
