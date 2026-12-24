// Parse explicit allergy exclusions conservatively. Unknown coordinated labels
// cause clarification rather than silently disappearing from a food request.
import {canonicalAllergens} from './core.mjs';
const label=/^(tree[ _-]nuts?|peanuts?|nuts?|dairy|milk|eggs?|gluten|shellfish|soya?)(?![a-z_])/i;
const separate=/^\s*(?:,|\band\b|\bor\b|\+|\/)\s*/i;
const newClause=/^(?:i\b|i'm\b|we\b|my\b|under\b|below\b|within\b|in\b|with\b|for\b|please\b|it\b|that\b|which\b|arriv\w*\b|budget\b)/i;
export function extractAllergenRestrictions(q){
 const found=[];let unsupported=false;
 for(const m of q.matchAll(/\b(?:no|without|avoid|allergic\s+to)\s+/gi)){
  let tail=q.slice(m.index+m[0].length);let first=true;
  for(;;){
   if(!first&&newClause.test(tail))break;
   const v=tail.match(label);
   if(!v){unsupported=true;break}
   found.push(v[1]);tail=tail.slice(v[0].length);first=false;
   const sep=tail.match(separate);if(!sep)break;
   tail=tail.slice(sep[0].length);if(!tail)break;
  }
 }
 for(const m of q.matchAll(/\b(tree[ _-]nuts?|peanuts?|nuts?|dairy|milk|eggs?|gluten|shellfish|soya?)[ -]free\b/gi))found.push(m[1]);
 if(/\b(?:allerg(?:y|ic)|without|avoid|no)\b/i.test(q)&&!found.length)unsupported=true;
 return {excluded:canonicalAllergens(found,'INVALID_INTENT'),unsupported};
}
