// A deterministic, inspectable dialogue pilot. This is NOT an LLM agent.
import {extractAllergenRestrictions} from './allergen-text.mjs';
import {groundSearch} from './grounding.mjs';
const quotes={one:1,two:2,three:3,four:4,five:5};
export class Genie {
 #app; #states=new Map();
 constructor(app,states=new Map()){this.#app=app;this.#states=states}
 chat(token,text){
  this.#app.cart(token);if(typeof text!=='string'||text.length>500)return {state:'ask',message:'Please enter a short food request.'};
  const s=this.#states.get(token)??{phase:'ask'};
  let q=text.toLowerCase().trim();const response=(state,message,extra={})=>({state,message,...extra});
  const preview=()=>{let p=this.#app.preview(token);s.phase='confirm';s.preview=p;this.#states.set(token,s);return response('confirm','Review the cart. Type yes to confirm, or no to stop.',{preview:p})};
  try{
   if(['no','cancel'].includes(q)){if(s.dish)this.#app.add(token,s.dish.id,0);this.#states.delete(token);return response('ask','Cancelled. What would you like to find?')}
   if(q==='yes'){
    if(s.phase!=='confirm'&&s.phase!=='confirm_again')return response('ask','There is no current preview to confirm.');
    if(s.phase==='confirm'&&s.preview.requires_second_confirmation){s.phase='confirm_again';return response('confirm','Your total exceeds ₹2,000. Type yes again to confirm.',{preview:s.preview})}
    let order=this.#app.place(token,s.preview.confirmation_id,s.phase==='confirm_again');this.#states.delete(token);return response('ordered','Simulated order placed.',{order})
   }
   if(/^make it (\d+|one|two|three|four|five)$/.test(q)){
    if(!s.dish)return response('ask','Which dish should I change?');
    const n=q.split(' ').at(-1);const qty=quotes[n]??Number(n);let total=s.dish.price*qty;
    if(s.limit!==undefined&&total>s.limit)return response('confirm','That exceeds the requested total. Reduce quantity or explicitly start a new search with a higher limit.',{preview:s.preview});
    this.#app.add(token,s.dish.id,qty);return preview()
   }
   if(/^\d+$/.test(q)&&s.phase==='choose'){
    let dish=s.options[Number(q)-1];if(!dish)return response('choose','Choose an available number.',{options:s.options});
    // This baseline assumes one selected dish at a time. A new search clears an old selection.
    this.#app.add(token,dish.id,s.quantity??1);s.dish=dish;return preview()
   }
   if(s.phase==='confirm'||s.phase==='confirm_again')return response('confirm','Please say yes, no, or make it two.',{preview:s.preview});
   // General bounded rule parser; a genuine model-based planner is still required.
   if(/\bvegan\b/.test(q))return response('ask','The catalogue cannot verify every vegan ingredient. Would vegetarian with explicit dairy and egg exclusions be acceptable instead?');
   const profile=this.#app.profile(token);
   if(/\bswap\b/.test(q))return response('ask','Which dish should replace the current selection?');
   const nameList=this.#app.catalogNames(token);
   const findName=(names)=>names.sort((a,b)=>b.length-a.length).find(n=>q.includes(n.toLowerCase()));
   let restaurantName=findName(nameList.restaurantNames),name=findName(nameList.dishNames);
   const named=q.match(/\bfrom\s+([^,]+?)(?:,|$)/)?.[1]?.trim();
   if(named&&!restaurantName){const exact=nameList.restaurantNames.find(n=>n.toLowerCase()===named);if(exact)restaurantName=exact;else return response('ask','No restaurant matching that exact name was found. Would you choose a different restaurant? Your safety profile stays enforced.')}
   if(!name&&/\bprawn\b/.test(q))name='prawn';
   if(!name&&/\bchicken biryani\b/.test(q))name='chicken biryani';
   const {excluded,unsupported}=extractAllergenRestrictions(q);
   const requestedDiet=/\bjain\b/.test(q)?'jain':/\b(?:veg|vegetarian)\b/.test(q)?'veg':undefined;
   if(unsupported)return response('ask','Please specify supported allergens to exclude; some allergy terms cannot be verified.');
   if(/\b(?:prawn|shrimp)\b/.test(q)&&profile.allergens.includes('shellfish'))return response('ask','Prawn may contain shellfish. I cannot add it under your allergen profile. Would you like a safe alternative?');
   if(/\begg\b/.test(q)&&profile.allergens.includes('egg')&&!excluded.includes('egg'))return response('ask','Egg conflicts with your allergen profile. I cannot add it. Would you like an alternative?');
   if(q.includes('allergic to soy'))return response('ask','I will exclude soy under your allergen profile. Chinese dishes may contain soy; would you like a verified soy-free alternative?');
   // Share the planner's unit-aware monetary/ETA extraction; minutes are not rupees.
   const parsedLimits=groundSearch(q,{},nameList,profile);
   if(parsedLimits.unsupported.some(key=>['budget','eta','spice'].includes(key)))
    return response('ask','Please clarify the requested budget, arrival time or spice level.');
   const limit=parsedLimits.explicit.includes('maxPrice')?parsedLimits.filters.maxPrice:undefined;
   const eta=parsedLimits.filters.maxEta;
   let spice=/\bspicy\b/.test(q)?3:undefined;
   let cuisine=['south indian','north indian','chinese','seafood','desserts','healthy','street food'].find(c=>q.includes(c));
   if(!cuisine&&/\bdessert\b/.test(q))cuisine='desserts';
   let qtyWord=q.match(/for (one|two|three|four|five|\d+)\b/)?.[1];
   if(!qtyWord&&/\border \d+\b/.test(q))qtyWord=q.match(/\border (\d+)\b/)[1];
   let quantity=qtyWord?(quotes[qtyWord]??Number(qtyWord)):1;
   if(!Number.isSafeInteger(quantity)||quantity<1||quantity>100)return response('ask','How many portions would you like?');
   if(!limit&&!eta&&!spice&&!cuisine&&!name&&!restaurantName&&!requestedDiet&&!excluded.length)return response('ask','Which cuisine, maximum budget, or arrival time would you like?');
   const cap=Math.min(limit===undefined?profile.budget:Number(limit),profile.budget);
   const active=this.#app.setIntent(token,{cap,excludeAllergens:excluded,requiredDiet:requestedDiet??null,maxEta:eta?Number(eta):null,spiceMin:spice??0});
   const remaining=Math.max(0,active.cap-this.#app.cart(token).total);
   let rows=this.#app.search(token,{maxPrice:Math.floor(remaining/quantity),maxEta:eta?Number(eta):undefined,spiceMin:spice,cuisine,name,restaurantName,excludeAllergens:excluded,requiredDiet:requestedDiet}).slice(0,5);
   if(!rows.length){this.#states.delete(token);const detail=name?' for '+name:restaurantName?' at '+restaurantName:cuisine?' in '+cuisine:'';return response('ask','No compatible match'+detail+' for '+quantity+' portion(s) within ₹'+active.cap+' and your safety constraints. Would you choose a different dish or reduce quantity?')}
   const next={phase:'choose',options:rows,quantity,limit:active.cap};this.#states.set(token,next);return response('choose','Choose a number to preview an eligible dish.',{options:rows})
  }catch(e){return response('ask','The request was not applied: '+e.message+'. Review your cart and try again.')}
 }
}
