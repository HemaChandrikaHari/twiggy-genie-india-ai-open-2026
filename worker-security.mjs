import {createHash} from 'node:crypto';
const hash=x=>createHash('sha256').update(x).digest('hex');
// Fixed one-minute windows; D1 serializes the atomic conditional increment.
export async function rateLimit(db,request,kind){
 const now=Math.floor(Date.now()/60000),ip=request.headers.get('CF-Connecting-IP')??'local';
 const limits=kind==='login'?[8,120]:kind==='signup'?[8,120]:kind==='eval'?[60,240]:[180,1800];
 await db.prepare('DELETE FROM rate_limits WHERE window<?').bind(now-1).run();
 // Check global capacity before admitting a new source row, then charge source first.
 // Repeated source-blocked requests must never starve other users' global quota.
 const global=await db.prepare('SELECT count FROM rate_limits WHERE bucket=? AND window=?').bind(kind+':global',now).first();
 if(global?.count>=limits[1])return false;
 for(const [key,cap] of [[kind+':'+hash(ip),limits[0]],[kind+':global',limits[1]]]){
  const r=await db.prepare('INSERT INTO rate_limits(bucket,window,count) VALUES(?,?,1) ON CONFLICT(bucket) DO UPDATE SET window=excluded.window,count=CASE WHEN rate_limits.window=excluded.window THEN rate_limits.count+1 ELSE 1 END WHERE rate_limits.window<>excluded.window OR rate_limits.count<?').bind(key,now,cap).run();
  if(r.meta.changes!==1)return false;
 }
 return true;
}
export async function boundedBody(request,limit=16384){
 if(Number(request.headers.get('Content-Length'))>limit)throw Error('BODY_TOO_LARGE');
 if(!request.body)return '';
 const reader=request.body.getReader(),chunks=[];let count=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;count+=value.byteLength;if(count>limit){await reader.cancel();throw Error('BODY_TOO_LARGE')}chunks.push(value)}}finally{reader.releaseLock()}
 const bytes=new Uint8Array(count);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.byteLength}
 return new TextDecoder().decode(bytes);
}
const known=new Set(['AUTH','INVALID_PROFILE','INVALID_LOCATION','INVALID_CREDENTIALS','ACCOUNT_EXISTS','BODY_TOO_LARGE','INVALID_JSON','INVALID_BODY','RETRY_CONFLICT','STATE_CAPACITY','CLOSED','CITY','ALLERGEN','DIET','BUDGET','INTENT_ALLERGEN','INTENT_DIET','INTENT_ETA','INTENT_SPICE','INVALID_INTENT','INVALID_QUANTITY','EMPTY_CART','CONFIRMATION','SECOND_CONFIRMATION','NOT_FOUND','CANNOT_CANCEL','INTENT_BUDGET (cart total exceeds active request cap)','INTENT_DIET (conflicting request; start a fresh session/cart)']);
export function publicError(e){const msg=e instanceof SyntaxError?'INVALID_JSON':e?.message;return known.has(msg)?msg:'UNAVAILABLE'}
// One global UTC-day reservation per actual model call. Disabled without explicit bounded config.
// The free-plan platform quota is authoritative; this cap is an additional call bound, not a neuron meter.
export async function reserveModelCall(db,configured){
 const cap=Number(configured);
 if(!Number.isSafeInteger(cap)||cap<1||cap>40)return false;
 const day=Math.floor(Date.now()/86400000);
 const r=await db.prepare('INSERT INTO model_quota(id,utc_day,count) VALUES(1,?,1) ON CONFLICT(id) DO UPDATE SET utc_day=excluded.utc_day,count=CASE WHEN model_quota.utc_day=excluded.utc_day THEN model_quota.count+1 ELSE 1 END WHERE model_quota.utc_day<>excluded.utc_day OR model_quota.count<?').bind(day,cap).run();
 return r.meta.changes===1;
}
