import { randomUUID, createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import {derivePassword,iterations} from './password.mjs';
// In-memory, single-process development core. Production adapter must provide ACID transactions.
const centers={Bengaluru:[12.9716,77.5946],Mumbai:[19.076,72.8777],Delhi:[28.6139,77.209],Hyderabad:[17.385,78.4867],Chennai:[13.0827,80.2707],Pune:[18.5204,73.8567]};
const hashToken=x=>createHash('sha256').update(x).digest('hex');
const diets=new Set(['veg','jain','eggetarian','nonveg']);
const err=(code)=>{throw Error(code)};
// Dataset allergen labels are bounded, not free-text allergy knowledge.
// Normalize common aliases; reject labels the catalogue cannot reliably represent.
const allergenAliases=new Map([
 ['peanut',['peanut']],['peanuts',['peanut']],['tree_nut',['tree_nut']],['tree_nuts',['tree_nut']],
 ['nut',['peanut','tree_nut']],['nuts',['peanut','tree_nut']],['dairy',['dairy']],['milk',['dairy']],
 // Bounded, unambiguous spelling shortcuts. Unknown terms remain rejected.
 ['diary',['dairy']],['diari',['dairy']],['dairi',['dairy']],['dariy',['dairy']],['peanutt',['peanut']],['peanutes',['peanut']],
 ['egg',['egg']],['eggs',['egg']],['gluten',['gluten']],['shellfish',['shellfish']],
 ['soy',['soy']],['soya',['soy']]
]);
export const supportedAllergenInputs=Object.freeze([...allergenAliases.keys()]);
export const supportedAllergenMappings=Object.freeze([...allergenAliases].map(([key,values])=>Object.freeze([key,Object.freeze([...values])])));
export function canonicalAllergens(values,code){
 if(!Array.isArray(values)||values.length>32)err(code);
 const out=new Set();
 for(const v of values){
  if(typeof v!=='string'||v.length>64)err(code);
  const matches=allergenAliases.get(v.trim().toLowerCase().replace(/[ -]+/g,'_'));
  if(!matches)err(code);
  for(const a of matches)out.add(a);
 }
 return [...out];
}

const eligibleDiet=(d,diet)=>diet==='nonveg'||(diet==='eggetarian'&&d.veg_type!=='nonveg')||(diet==='veg'&&d.veg_type==='veg')||(diet==='jain'&&d.veg_type==='veg'&&d.jain_friendly);
function distance(a,b){let [lat1,lon1]=a.map(x=>x*Math.PI/180),[lat2,lon2]=b.map(x=>x*Math.PI/180);let h=Math.sin((lat2-lat1)/2)**2+Math.cos(lat1)*Math.cos(lat2)*Math.sin((lon2-lon1)/2)**2;return 6371*2*Math.asin(Math.min(1,Math.sqrt(h)))}
const catalogCache=new WeakMap();
function catalog(restaurants,dishes){let index=catalogCache.get(dishes);if(index?.source===restaurants)return index;const byRestaurant=new Map(restaurants.map(r=>[r.id,r])),byDish=new Map(dishes.map(d=>[d.id,d])),byCity=new Map();for(const d of dishes){const city=byRestaurant.get(d.restaurant_id)?.city;if(!byCity.has(city))byCity.set(city,[]);byCity.get(city).push(d)}index={source:restaurants,byRestaurant,byDish,byCity};catalogCache.set(dishes,index);return index}
export class Commerce {
 #users=new Map();#orders=new Map();#confirmations=new Map();#sessions=new Map();#accounts=new Map();#restaurants;#dishes;#byCity;#clock;#store;
 constructor(restaurants,dishes,clock=()=>Date.now(),store=null){const idx=catalog(restaurants,dishes);this.#restaurants=idx.byRestaurant;this.#dishes=idx.byDish;this.#byCity=idx.byCity;this.#clock=clock;this.#store=store;
  let saved=store?.load();if(saved){this.#users=new Map(saved.users.map(([id,u])=>[id,{...u,profile:{...u.profile,allergens:canonicalAllergens(u.profile.allergens,'INVALID_PROFILE')},...(u.intent?{intent:{...u.intent,excludeAllergens:canonicalAllergens(u.intent.excludeAllergens,'INVALID_INTENT')}}:{}),items:new Map(u.items)}]));this.#orders=new Map(saved.orders);this.#confirmations=new Map(saved.confirmations);this.#sessions=new Map(saved.sessions);this.#accounts=new Map(saved.accounts)}
 }
 #save(){if(!this.#store)return;this.#store.save({users:[...this.#users].map(([id,u])=>[id,{...u,items:[...u.items]}]),orders:[...this.#orders],confirmations:[...this.#confirmations],sessions:[...this.#sessions],accounts:[...this.#accounts]})}
 #session(userId){const token=randomUUID();this.#sessions.set(hashToken(token),{userId,expires:this.#clock()+86400000});return token}
 #sessionUserId(token){if(typeof token!=='string')err('AUTH');let s=this.#sessions.get(hashToken(token));if(!s||s.expires<=this.#clock())err('AUTH');return s.userId}
 signup(email,password,profile){
  if(typeof email!=='string'||!/^[-+.a-z0-9]+@[-.a-z0-9]+\.[a-z]{2,}$/i.test(email)||email.length>254||typeof password!=='string'||password.length<12||password.length>128)err('INVALID_CREDENTIALS');
  email=email.trim().toLowerCase();if(this.#accounts.has(email))err('ACCOUNT_EXISTS');
  const salt=randomBytes(16).toString('hex'),digest=scryptSync(password,salt,32).toString('hex');
  let token=this.createUser(profile);this.#accounts.set(email,{userId:this.#sessionUserId(token),salt,digest});this.#save();return token
 }
 login(email,password){
  if(typeof email!=='string'||typeof password!=='string'||password.length>128)err('AUTH');
  let account=this.#accounts.get(email.trim().toLowerCase());if(!account)err('AUTH');
  const candidate=scryptSync(password,account.salt,32);if(!timingSafeEqual(candidate,Buffer.from(account.digest,'hex')))err('AUTH');
  const token=this.#session(account.userId);this.#save();return token
 }
 async signupWorker(email,password,profile){
  if(typeof email!=='string'||!/^[-+.a-z0-9]+@[-.a-z0-9]+\.[a-z]{2,}$/i.test(email)||email.length>254||typeof password!=='string'||password.length<12||password.length>128)err('INVALID_CREDENTIALS');
  email=email.trim().toLowerCase();if(this.#accounts.has(email))err('ACCOUNT_EXISTS');
  const salt=randomBytes(16).toString('hex'),digest=(await derivePassword(password,salt)).toString('hex');
  const token=this.createUser(profile);this.#accounts.set(email,{userId:this.#sessionUserId(token),salt,digest,algorithm:'pbkdf2-sha256',iterations});this.#save();return token;
 }
 async loginWorker(email,password){
  if(typeof email!=='string'||typeof password!=='string'||password.length>128)err('AUTH');
  const account=this.#accounts.get(email.trim().toLowerCase());
  if(!account||account.algorithm!=='pbkdf2-sha256'||account.iterations!==iterations)err('AUTH');
  const candidate=await derivePassword(password,account.salt);if(!timingSafeEqual(candidate,Buffer.from(account.digest,'hex')))err('AUTH');
  const token=this.#session(account.userId);this.#save();return token;
 }
 // Internal methods reached only after WebAuthn verification; never exported as HTTP actions.
 registerPasskey(email,profile,credential){
  if(this.#accounts.has(email))err('ACCOUNT_EXISTS');
  const token=this.createUser(profile);
  this.#accounts.set(email,{userId:this.#sessionUserId(token),algorithm:'webauthn-es256',credential});this.#save();return token;
 }
 passkeyRecord(email){const account=this.#accounts.get(email);if(!account||account.algorithm!=='webauthn-es256')err('AUTH');return structuredClone(account.credential)}
 loginPasskey(email,id,counter){
  const account=this.#accounts.get(email);if(!account||account.algorithm!=='webauthn-es256'||account.credential.id!==id)err('AUTH');
  account.credential.counter=counter;const token=this.#session(account.userId);this.#save();return token;
 }
 createUser(profile){
  if(!profile||typeof profile!=='object'||Array.isArray(profile))err('INVALID_PROFILE');
  const {city,diet,allergens,budget=500,address='Simulated city center',lat,lng}=profile;
  if(!Object.hasOwn(centers,city)||!diets.has(diet)||!Array.isArray(allergens)||allergens.length>32||allergens.some(a=>typeof a!=='string'||a.length>64)||typeof address!=='string'||address.length>250||!Number.isSafeInteger(budget)||budget<1||budget>100000)err('INVALID_PROFILE');
  if((lat!==undefined||lng!==undefined)&&(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180))err('INVALID_LOCATION');
  const id=randomUUID();this.#users.set(id,{profile:{city,diet,allergens:canonicalAllergens(allergens,'INVALID_PROFILE'),budget,address,coordinates:lat===undefined?centers[city]:[lat,lng]},items:new Map(),version:0});const token=this.#session(id);this.#save();return token
 }
 logout(token){this.#sessionUserId(token);this.#sessions.delete(hashToken(token));this.#save();return {ok:true}}
 orders(token){const owner=this.#sessionUserId(token);return {orders:[...this.#orders.values()].filter(x=>x.userId===owner).sort((a,b)=>b.created_at-a.created_at).map(x=>this.track(token,x.id))}}
 prune(){
  let changed=false;const now=this.#clock();
  for(const [k,v] of this.#sessions)if(v.expires<=now){this.#sessions.delete(k);changed=true}
  for(const [k,v] of this.#confirmations)if(v.expires_at<=now){this.#confirmations.delete(k);changed=true}
  const kept=new Set([...this.#sessions.values()].map(s=>s.userId));for(const a of this.#accounts.values())kept.add(a.userId);
  for(const id of this.#users.keys())if(!kept.has(id)){this.#users.delete(id);changed=true}
  for(const [id,o] of this.#orders)if(!kept.has(o.userId)){this.#orders.delete(id);changed=true}
  for(const [id,c] of this.#confirmations)if(!kept.has(c.userId)){this.#confirmations.delete(id);changed=true}
  if(changed)this.#save();
  return new Set(this.#sessions.keys())
 }
 #user(token){return this.#users.get(this.#sessionUserId(token))??err('AUTH')}
 #dish(id){return this.#dishes.get(id)??err('NOT_FOUND')}
 #restaurant(id){return this.#restaurants.get(id)??err('NOT_FOUND')}
 #safeReason(d,u,r){
  if(!r.is_open)return 'CLOSED';if(r.city!==u.profile.city)return 'CITY';if(d.allergens.some(a=>u.profile.allergens.includes(a)))return 'ALLERGEN';if(!eligibleDiet(d,u.profile.diet))return 'DIET';return null;
 }
 #safe(d,u){const r=this.#restaurant(d.restaurant_id),reason=this.#safeReason(d,u,r);if(reason)err(reason);return r}
 #intentReason(d,u,eta){
  const p=u.intent;if(!p)return null;
  if(p.excludeAllergens.some(a=>d.allergens.includes(a)))return 'INTENT_ALLERGEN';
  if(p.requiredDiet&&!eligibleDiet(d,p.requiredDiet))return 'INTENT_DIET';
  if(p.maxEta!==null&&eta>p.maxEta)return 'INTENT_ETA';
  if(d.spice_level<p.spiceMin)return 'INTENT_SPICE';
  return null;
 }
 #intentLine(d,u){if(!u.intent)return;const r=this.#safe(d,u),reason=this.#intentReason(d,u,this.#eta(d,r,u));if(reason)err(reason)}
 #validateCart(u,items=u.items){
  let total=0;for(const [id,quantity] of items)total+=this.#dish(id).price*quantity;
  if(total>u.profile.budget)err('BUDGET');
  if(u.intent&&total>u.intent.cap)err('INTENT_BUDGET (cart total exceeds active request cap)');
  for(const [id] of items){let d=this.#dish(id);this.#safe(d,u);this.#intentLine(d,u);}
 }
 setIntent(token,context){
  const u=this.#user(token),old=u.intent??{cap:u.profile.budget,excludeAllergens:[],requiredDiet:null,maxEta:null,spiceMin:0};
  let {cap=old.cap,excludeAllergens=old.excludeAllergens,requiredDiet=null,maxEta=old.maxEta,spiceMin=old.spiceMin}=context;
  if(!Number.isSafeInteger(cap)||cap<0||!Array.isArray(excludeAllergens)||excludeAllergens.some(a=>typeof a!=='string')||requiredDiet!==null&&!diets.has(requiredDiet)||maxEta!==null&&(!Number.isFinite(maxEta)||maxEta<0)||!Number.isFinite(spiceMin)||spiceMin<0||spiceMin>5)err('INVALID_INTENT');
  excludeAllergens=canonicalAllergens(excludeAllergens,'INVALID_INTENT');
  // Narrow, never silently widen an established safety/cost policy.
  if(old.requiredDiet&&requiredDiet&&old.requiredDiet!==requiredDiet)err('INTENT_DIET (conflicting request; start a fresh session/cart)');
  u.intent={cap:Math.min(old.cap,cap,u.profile.budget),excludeAllergens:[...new Set([...old.excludeAllergens,...excludeAllergens])],requiredDiet:old.requiredDiet??requiredDiet,maxEta:old.maxEta===null?maxEta:maxEta===null?old.maxEta:Math.min(old.maxEta,maxEta),spiceMin:Math.max(old.spiceMin,spiceMin)};
  u.version++;this.#save(); // reject existing conflict without deleting unrelated line; old preview invalid.
  this.#validateCart(u);return structuredClone(u.intent)
 }
 #eta(d,r,u){return d.prep_minutes+Math.ceil(distance(u.profile.coordinates,[r.lat,r.lng])*60/25)}
 #result(d,r,u,eta=this.#eta(d,r,u)){return {...d,allergens:[...d.allergens],city:r.city,restaurant_name:r.name,cuisine:r.cuisine,restaurant_rating:r.rating,eta}}
 profile(token){return structuredClone(this.#user(token).profile)}
 catalogNames(token){
  this.#user(token);
  return {dishNames:[...new Set([...this.#dishes.values()].map(d=>d.name))],restaurantNames:[...this.#restaurants.values()].map(r=>r.name),cuisineNames:[...new Set([...this.#restaurants.values()].map(r=>r.cuisine))]};
 }
 search(token,filters={}){
  const u=this.#user(token);const {maxPrice=u.profile.budget,maxEta=Infinity,minRating=0,spiceMin=0,cuisine,name,restaurantName,excludeAllergens=[],requiredDiet}=filters;
  const canonicalExcluded=canonicalAllergens(excludeAllergens,'INVALID_INTENT');
  const result=[],cap=Math.min(maxPrice,u.profile.budget,u.intent?.cap??Infinity),lowerCuisine=cuisine?.toLowerCase(),lowerName=name?.toLowerCase(),lowerRestaurant=restaurantName?.toLowerCase();
  for(const d of this.#byCity.get(u.profile.city)??[]){
   const r=this.#restaurant(d.restaurant_id);
   if(this.#safeReason(d,u,r)||d.price>cap||r.rating<minRating||d.spice_level<spiceMin||
    (lowerCuisine&&r.cuisine.toLowerCase()!==lowerCuisine)||(lowerName&&!d.name.toLowerCase().includes(lowerName))||
    (lowerRestaurant&&r.name.toLowerCase()!==lowerRestaurant)||(requiredDiet&&!eligibleDiet(d,requiredDiet))||
    d.allergens.some(a=>canonicalExcluded.includes(a)))continue;
   const eta=this.#eta(d,r,u);if(eta>maxEta||this.#intentReason(d,u,eta))continue;
   result.push(this.#result(d,r,u,eta));
  }
  return result.sort((x,y)=>y.rating-x.rating||x.eta-y.eta||x.price-y.price);
 }
 menu(token,id){const u=this.#user(token);let r=this.#restaurant(id);if(r.city!==u.profile.city||!r.is_open)return [];return this.search(token,{}).filter(d=>d.restaurant_id===id)}
 cart(token){let u=this.#user(token);const items=[...u.items].map(([id,quantity])=>{let d=this.#dish(id);return {dish_id:id,name:d.name,quantity,unit_price:d.price,line_total:d.price*quantity}});return {items,total:items.reduce((s,x)=>s+x.line_total,0),budget:u.profile.budget,version:u.version}}
 add(token,id,quantity=1){
  let u=this.#user(token),d=this.#dish(id);if(!Number.isSafeInteger(quantity)||quantity<0||quantity>1000)err('INVALID_QUANTITY');if(quantity>0)this.#safe(d,u);
  const proposed=new Map(u.items);if(quantity===0)proposed.delete(id);else proposed.set(id,quantity);
  // Decreases/removal may repair an invalid cart; preview still rejects until fully valid.
  if(quantity>0&&quantity>=(u.items.get(id)??0))this.#validateCart(u,proposed);
  if(quantity===0)u.items.delete(id);else u.items.set(id,quantity);u.version++;this.#save();return this.cart(token)
 }
 preview(token){let u=this.#user(token),snapshot=this.cart(token);if(!snapshot.items.length)err('EMPTY_CART');this.#validateCart(u);let confirmation_id=randomUUID(),expires_at=this.#clock()+300000,requires_second_confirmation=snapshot.total>2000;
  this.#confirmations.set(confirmation_id,{userId:this.#sessionUserId(token),snapshot,expires_at,requires_second_confirmation});this.#save();return {confirmation_id,expires_at,requires_second_confirmation,cart:snapshot}}
 place(token,id,secondConfirmation=false){
  let u=this.#user(token),p=this.#confirmations.get(id);
  if(!p||p.userId!==this.#sessionUserId(token)||p.expires_at<=this.#clock()||p.snapshot.version!==u.version)err('CONFIRMATION');
  if(p.requires_second_confirmation&&secondConfirmation!==true)err('SECOND_CONFIRMATION');
  let cart=this.cart(token);this.#validateCart(u);
  this.#confirmations.delete(id);const o={id:randomUUID(),userId:this.#sessionUserId(token),created_at:this.#clock(),items:cart.items,total:cart.total,cancelled:false};this.#orders.set(o.id,o);u.items.clear();delete u.intent;u.version++;this.#save();return this.track(token,o.id)
 }
 track(token,id){this.#user(token);let o=this.#orders.get(id);if(!o||o.userId!==this.#sessionUserId(token))err('NOT_FOUND');let seconds=(this.#clock()-o.created_at)/1000,status=o.cancelled?'CANCELLED':seconds<60?'PLACED':seconds<180?'ACCEPTED':seconds<600?'PREPARING':seconds<1800?'OUT_FOR_DELIVERY':'DELIVERED';return {id:o.id,created_at:o.created_at,items:structuredClone(o.items),total:o.total,status}}
 cancel(token,id){let state=this.track(token,id);if(!['PLACED','ACCEPTED','PREPARING'].includes(state.status))err('CANNOT_CANCEL');this.#orders.get(id).cancelled=true;this.#save();return this.track(token,id)}
}
