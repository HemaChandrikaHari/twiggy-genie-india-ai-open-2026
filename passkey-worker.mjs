// Private proof: standards-based passkey auth, no password KDF downgrade or external provider.
import app from './worker.mjs';
import {generateRegistrationOptions,verifyRegistrationResponse,generateAuthenticationOptions,verifyAuthenticationResponse} from '@simplewebauthn/server';
import {randomUUID} from 'node:crypto';
import restaurants from './data/restaurants.json' with {type:'json'};
import dishes from './data/dishes.json' with {type:'json'};
import {withD1,D1Conflict} from './d1.mjs';
import {boundedBody,rateLimit} from './worker-security.mjs';
import {Commerce,supportedAllergenMappings} from './core.mjs';
import {page,script,css} from './worker-ui.mjs';
const headers={'Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const reply=(body,status=200)=>Response.json(body,{status,headers:status===429?{...headers,'Retry-After':'60'}:headers});
const bad=()=>reply({error:'AUTH'},401);
const sql=(db,q,...a)=>db.prepare(q).bind(...a);
const normalize=x=>typeof x==='string'&&x.length<=254&&/^[-+.a-z0-9]+@[-.a-z0-9]+\.[a-z]{2,}$/i.test(x.trim())?x.trim().toLowerCase():null;
const publicPage=page.replaceAll('autocomplete="username"','autocomplete="off" placeholder="demo@example.test"').replace(/<label>Password[^<]*<input id="signup-password"[^>]*><\/label>/,'').replace(/<label>Password[^<]*<input id="login-password"[^>]*><\/label>/,'').replace('Create account</button>','Create account with passkey</button>').replace('Sign in</button>','Sign in with passkey</button>').replace('<label>Diet <select id="diet">','<label>Delivery address (simulation) <input id="address" maxlength="250" required autocomplete="off" placeholder="Demo Street, Bengaluru"></label><label>Diet <select id="diet">').replace('<h2>Welcome</h2>','<h2>Welcome</h2><p>Use any valid email (including Gmail) and a device passkey. Email ownership is not verified. Use a supported browser and save your passkey.</p>').replace('placeholder="peanut, dairy"></label>','placeholder="peanut, dairy"></label><small id="allergy-feedback" role="status"></small>');
const publicScript=script.replace(/el\('signup'\)\.onsubmit=.*?\n/,"el('signup').onsubmit=e=>{e.preventDefault();run(async()=>{const payload={email:el('signup-email').value,profile:{city:el('city').value,address:el('address').value,diet:el('diet').value,allergens:signupAllergens(el('allergens').value),budget:Number(el('budget').value)}};await passkeyCeremony('register',payload)})};\n").replace(/el\('login'\)\.onsubmit=.*?\n/,"el('login').onsubmit=e=>{e.preventDefault();run(()=>passkeyCeremony('login',{email:el('login-email').value}))};\n")+`
let authRetryAt=0;
function signupAllergens(value){
 const items=value.split(',').map(s=>s.trim()).filter(Boolean);
 const allowed=new Map(${JSON.stringify(supportedAllergenMappings)});
 const keys=items.map(x=>x.toLowerCase().replace(/[ -]+/g,'_'));
 el('allergy-feedback').textContent='';
 if(keys.some(x=>!allowed.has(x)))throw Error('Unrecognized allergen. Use peanut, dairy, egg, gluten, shellfish, soy, tree_nut, or a supported alias. Check spelling; do not remove a needed restriction.');
 const corrected=[...new Set(keys.flatMap(x=>allowed.get(x)))];
 el('allergens').value=corrected.join(', ');
 if(corrected.join(',')!==items.join(','))el('allergy-feedback').textContent='Normalized allergy exclusions: '+corrected.join(', ')+'. Check that these match your intended restrictions.';
 return corrected;
}
async function passkeyCeremony(type,payload){
 if(Date.now()<authRetryAt)throw Error('Please wait 60 seconds after the rate limit, then try once.');
 try{

 if(!window.PublicKeyCredential?.parseCreationOptionsFromJSON||!window.PublicKeyCredential?.parseRequestOptionsFromJSON)throw Error('Use a current WebAuthn-capable browser.');
 const begin=await post('/api/passkey/'+type+'/start',payload);
 const credential=type==='register'?await navigator.credentials.create({publicKey:PublicKeyCredential.parseCreationOptionsFromJSON(begin.options)}):await navigator.credentials.get({publicKey:PublicKeyCredential.parseRequestOptionsFromJSON(begin.options)});
 if(!credential?.toJSON)throw Error('Passkey JSON serialization unavailable in this browser.');
 await openSession(await post('/api/passkey/'+type+'/finish',{challenge_id:begin.challenge_id,response:credential.toJSON()}));
 }catch(e){if(e.message==='RATE_LIMIT'){authRetryAt=Date.now()+60000;throw Error('Too many sign-in or signup attempts. Please wait 60 seconds, then try once.')}throw e}
}
`;
export default {async fetch(request,env){
 const url=new URL(request.url),path=url.pathname;
 if(['/api/signup','/api/login'].includes(path))return reply({error:'PASSWORD_AUTH_DISABLED'},404);
 if(request.method==='GET'&&['/','/app.js','/app.css'].includes(path))return new Response(path==='/'?(env.ENABLE_AI==='true'?publicPage.replace('<h1>Twiggy Genie</h1>','<h1>Twiggy Genie</h1><p>Gated synthetic Workers AI pilot: text and minimized food preferences are sent to Gemma; no real orders. AI may stop at daily quota.</p>'):publicPage):path==='/app.js'?publicScript:css,{headers:{...headers,'Content-Type':path==='/'?'text/html; charset=utf-8':path==='/app.js'?'text/javascript; charset=utf-8':'text/css; charset=utf-8'}});
 if(!path.startsWith('/api/passkey/'))return app.fetch(request,env);
 // RP is an explicitly configured exact origin, never an arbitrary Host header or caller parameter.
 let configured;try{configured=new URL(env.AUTH_ORIGIN)}catch{return bad()}
 if(configured.origin!==env.AUTH_ORIGIN||configured.origin!==url.origin||(!['https:'].includes(configured.protocol)&&configured.hostname!=='localhost')||request.headers.has('Origin')&&request.headers.get('Origin')!==configured.origin||request.method!=='POST')return bad();
 const match=/^\/api\/passkey\/(register|login)\/(start|finish)$/.exec(path);if(!match)return bad();
 const [,kind,stage]=match;const db=env.DB;
 try{
  if(!await rateLimit(db,request,kind==='register'?'signup':'login'))return reply({error:'RATE_LIMIT'},429);
  const b=JSON.parse(await boundedBody(request));if(!b||typeof b!=='object'||Array.isArray(b))return bad();
  const now=Date.now();
  if(stage==='start'){
   const email=normalize(b.email);if(!email)return bad();
   let options,profile=null;
   if(kind==='register'){
    // Validate profile before challenge creation; ephemeral in-memory user is discarded.
    const temp=new Commerce(restaurants,dishes);let token;try{token=temp.createUser(b.profile)}catch{return reply({error:'INVALID_PROFILE'},400)}const safe=temp.profile(token);
    profile=JSON.stringify({city:safe.city,diet:safe.diet,allergens:safe.allergens,budget:safe.budget,address:safe.address,lat:safe.coordinates[0],lng:safe.coordinates[1]});
    options=await generateRegistrationOptions({rpName:'Twiggy Genie',rpID:configured.hostname,userName:email,userID:new TextEncoder().encode(randomUUID()),attestationType:'none',authenticatorSelection:{residentKey:'required',userVerification:'required'},supportedAlgorithmIDs:[-7],timeout:120000});
   }else{
    // No credential enumeration: discoverable credential request for any email; finish binds owner.
    options=await generateAuthenticationOptions({rpID:configured.hostname,userVerification:'required',timeout:120000});
   }
   const challenge_id=randomUUID();
   await sql(db,'DELETE FROM passkey_challenge WHERE id IN (SELECT id FROM passkey_challenge WHERE expires<=? LIMIT 20)',now).run();
   await sql(db,'INSERT INTO passkey_challenge(id,ceremony,email,options_challenge,profile_json,expires) VALUES(?,?,?,?,?,?)',challenge_id,kind,email,options.challenge,profile,now+120000).run();
   return reply({challenge_id,options});
  }
  if(typeof b.challenge_id!=='string'||b.challenge_id.length>80)return bad();
  // Consume exactly once, even if assertion is malformed or verification fails.
  const ch=await sql(db,'DELETE FROM passkey_challenge WHERE id=? AND ceremony=? AND expires>? RETURNING email,options_challenge,profile_json',b.challenge_id,kind,now).first();if(!ch)return bad();
  if(kind==='register'){
   const verify=await verifyRegistrationResponse({response:b.response,expectedChallenge:ch.options_challenge,expectedOrigin:configured.origin,expectedRPID:configured.hostname,requireUserVerification:true,supportedAlgorithmIDs:[-7]});
   if(!verify.verified||!verify.registrationInfo)return bad();
   const c=verify.registrationInfo.credential;
   const credential={id:c.id,publicKey:Buffer.from(c.publicKey).toString('base64url'),counter:c.counter,transports:c.transports??[]};
   return await withD1(db,restaurants,dishes,{kind:'signup',email:ch.email},a=>reply({token:a.registerPasskey(ch.email,JSON.parse(ch.profile_json),credential)}));
  }
  return await withD1(db,restaurants,dishes,{kind:'login',email:ch.email},async a=>{
   const c=a.passkeyRecord(ch.email);
   const verify=await verifyAuthenticationResponse({response:b.response,expectedChallenge:ch.options_challenge,expectedOrigin:configured.origin,expectedRPID:configured.hostname,credential:{...c,publicKey:new Uint8Array(Buffer.from(c.publicKey,'base64url'))},requireUserVerification:true});
   if(!verify.verified||!verify.authenticationInfo)return bad();
   return reply({token:a.loginPasskey(ch.email,c.id,verify.authenticationInfo.newCounter)});
  });
 }catch(e){if(e instanceof D1Conflict)return reply({error:'RETRY_CONFLICT'},409);return bad()}
}};
