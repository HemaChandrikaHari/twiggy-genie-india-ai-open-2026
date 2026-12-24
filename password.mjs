// OWASP PBKDF2-HMAC-SHA256 600k minimum; never lower to meet host CPU cap.
export const iterations=600000;
export async function derivePassword(password,salt){
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
 const result=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:Buffer.from(salt,'hex'),iterations},key,256);
 return Buffer.from(result);
}
