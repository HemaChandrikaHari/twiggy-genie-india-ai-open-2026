import { randomUUID } from 'node:crypto';
// In-memory, single-process development core. Production adapter must provide ACID transactions.
const centers={Bengaluru:[12.9716,77.5946],Mumbai:[19.076,72.8777],Delhi:[28.6139,77.209],Hyderabad:[17.385,78.4867],Chennai:[13.0827,80.2707],Pune:[18.5204,73.8567]};
const diets=new Set(['veg','jain','eggetarian','nonveg']);
const err=(code)=>{throw Error(code)};
const eligibleDiet=(d,diet)=>diet==='nonveg'||(diet==='eggetarian'&&d.veg_type!=='nonveg')||(diet==='veg'&&d.veg_type==='veg')||(diet==='jain'&&d.veg_type==='veg'&&d.jain_friendly);
function distance(a,b){let [lat1,lon1]=a.map(x=>x*Math.PI/180),[lat2,lon2]=b.map(x=>x*Math.PI/180);let h=Math.sin((lat2-lat1)/2)**2+Math.cos(lat1)*Math.cos(lat2)*Math.sin((lon2-lon1)/2)**2;return 6371*2*Math.asin(Math.min(1,Math.sqrt(h)))}
export class Commerce {
 #users=new Map();#orders=new Map();#confirmations=new Map();#restaurants;#dishes;#clock;
 constructor(restaurants,dishes,clock=()=>Date.now()){this.#restaurants=new Map(restaurants.map(r=>[r.id,r]));this.#dishes=new Map(dishes.map(d=>[d.id,d]));this.#clock=clock;}
 createUser(profile){
  const {city,diet,allergens,budget=500,address='Simulated city center',lat,lng}=profile;
  if(!(city in centers)||!diets.has(diet)||!Array.isArray(allergens)||allergens.some(a=>typeof a!=='string')||!Number.isSafeInteger(budget)||budget<1||budget>100000)err('INVALID_PROFILE');
  if((lat!==undefined||lng!==undefined)&&(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180))err('INVALID_LOCATION');
  const token=randomUUID();this.#users.set(token,{profile:{city,diet,allergens:allergens.map(a=>a.toLowerCase().trim()),budget,address,coordinates:lat===undefined?centers[city]:[lat,lng]},items:new Map(),version:0});return token
 }
 #user(token){return this.#users.get(token)??err('AUTH')}
 #dish(id){return this.#dishes.get(id)??err('NOT_FOUND')}
 #restaurant(id){return this.#restaurants.get(id)??err('NOT_FOUND')}
 #safe(d,u){let r=this.#restaurant(d.restaurant_id);if(!r.is_open)err('CLOSED');if(r.city!==u.profile.city)err('CITY');if(d.allergens.some(a=>u.profile.allergens.includes(a)))err('ALLERGEN');if(!eligibleDiet(d,u.profile.diet))err('DIET');return r}
 #result(d,r,u){return {...d,allergens:[...d.allergens],city:r.city,restaurant_name:r.name,cuisine:r.cuisine,restaurant_rating:r.rating,eta:d.prep_minutes+Math.ceil(distance(u.profile.coordinates,[r.lat,r.lng])*60/25)}}
 search(token,filters={}){
  const u=this.#user(token);const {maxPrice=u.profile.budget,maxEta=Infinity,minRating=0,spiceMin=0,cuisine,name}=filters;
  return [...this.#dishes.values()].flatMap(d=>{try{let r=this.#safe(d,u);let x=this.#result(d,r,u);return x.price<=Math.min(maxPrice,u.profile.budget)&&x.eta<=maxEta&&r.rating>=minRating&&d.spice_level>=spiceMin&&(!cuisine||r.cuisine.toLowerCase()===cuisine.toLowerCase())&&(!name||d.name.toLowerCase().includes(name.toLowerCase()))?[x]:[]}catch(e){if(['CLOSED','CITY','ALLERGEN','DIET'].includes(e.message))return [];throw e}}).sort((x,y)=>y.rating-x.rating||x.eta-y.eta||x.price-y.price);
 }
 menu(token,id){const u=this.#user(token);let r=this.#restaurant(id);if(r.city!==u.profile.city||!r.is_open)return [];return this.search(token,{}).filter(d=>d.restaurant_id===id)}
 cart(token){let u=this.#user(token);const items=[...u.items].map(([id,quantity])=>{let d=this.#dish(id);return {dish_id:id,name:d.name,quantity,unit_price:d.price,line_total:d.price*quantity}});return {items,total:items.reduce((s,x)=>s+x.line_total,0),budget:u.profile.budget,version:u.version}}
 add(token,id,quantity=1){
  let u=this.#user(token),d=this.#dish(id);if(!Number.isSafeInteger(quantity)||quantity<0||quantity>1000)err('INVALID_QUANTITY');if(quantity>0)this.#safe(d,u);
  let total=this.cart(token).total-(u.items.get(id)??0)*d.price+quantity*d.price;if(total>u.profile.budget)err('BUDGET');
  if(quantity===0)u.items.delete(id);else u.items.set(id,quantity);u.version++;return this.cart(token)
 }
 preview(token){let u=this.#user(token),snapshot=this.cart(token);if(!snapshot.items.length)err('EMPTY_CART');for(let x of snapshot.items)this.#safe(this.#dish(x.dish_id),u);let confirmation_id=randomUUID(),expires_at=this.#clock()+300000,requires_second_confirmation=snapshot.total>2000;
  this.#confirmations.set(confirmation_id,{token,snapshot,expires_at,requires_second_confirmation});return {confirmation_id,expires_at,requires_second_confirmation,cart:snapshot}}
 place(token,id,secondConfirmation=false){
  let u=this.#user(token),p=this.#confirmations.get(id);
  if(!p||p.token!==token||p.expires_at<=this.#clock()||p.snapshot.version!==u.version)err('CONFIRMATION');
  if(p.requires_second_confirmation&&secondConfirmation!==true)err('SECOND_CONFIRMATION');
  let cart=this.cart(token);if(cart.total>u.profile.budget)err('BUDGET');for(let x of cart.items)this.#safe(this.#dish(x.dish_id),u);
  this.#confirmations.delete(id);const o={id:randomUUID(),token,created_at:this.#clock(),items:cart.items,total:cart.total,cancelled:false};this.#orders.set(o.id,o);u.items.clear();u.version++;return this.track(token,o.id)
 }
 track(token,id){this.#user(token);let o=this.#orders.get(id);if(!o||o.token!==token)err('NOT_FOUND');let seconds=(this.#clock()-o.created_at)/1000,status=o.cancelled?'CANCELLED':seconds<60?'PLACED':seconds<180?'ACCEPTED':seconds<600?'PREPARING':seconds<1800?'OUT_FOR_DELIVERY':'DELIVERED';return {id:o.id,created_at:o.created_at,items:structuredClone(o.items),total:o.total,status}}
 cancel(token,id){let state=this.track(token,id);if(!['PLACED','ACCEPTED','PREPARING'].includes(state.status))err('CANNOT_CANCEL');this.#orders.get(id).cancelled=true;return this.track(token,id)}
}
