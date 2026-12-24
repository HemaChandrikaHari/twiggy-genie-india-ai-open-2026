import {generateKeyPairSync,randomBytes,createHash,sign} from 'node:crypto';
// Minimal CBOR fixture encoder only for synthetic tests (production uses verified package).
const cborHeader=(base,n)=>n<24?Buffer.from([base+n]):n<256?Buffer.from([base+24,n]):Buffer.from([base+25,n>>8,n&255]);
function cbor(v){if(Buffer.isBuffer(v))return Buffer.concat([cborHeader(0x40,v.length),v]);if(typeof v==='string'){const b=Buffer.from(v);return Buffer.concat([cborHeader(0x60,b.length),b])}if(typeof v==='number')return cborHeader(v>=0?0:0x20,v>=0?v:-1-v);const kv=v instanceof Map?[...v]:Object.entries(v);return Buffer.concat([cborHeader(0xa0,kv.length),...kv.flatMap(([k,x])=>[cbor(k),cbor(x)])])}
export const enc=x=>Buffer.from(x).toString('base64url'),sha=x=>createHash('sha256').update(x).digest();
export function authenticator(origin='http://localhost'){
 const key=generateKeyPairSync('ec',{namedCurve:'prime256v1'}),jwk=key.publicKey.export({format:'jwk'}),id=randomBytes(32);
 const cose=cbor(new Map([[1,2],[3,-7],[-1,1],[-2,Buffer.from(jwk.x,'base64url')],[-3,Buffer.from(jwk.y,'base64url')]]));
 const rp=sha(new URL(origin).hostname);const idLength=Buffer.alloc(2);idLength.writeUInt16BE(id.length);
 const counter=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b};
 function common(type,challenge,overrideOrigin=origin){return Buffer.from(JSON.stringify({type,challenge,origin:overrideOrigin,crossOrigin:false}))}
 return {register(options){const client=common('webauthn.create',options.challenge);const authData=Buffer.concat([rp,Buffer.from([0x45]),counter(0),Buffer.alloc(16),idLength,id,cose]);return {id:enc(id),rawId:enc(id),type:'public-key',response:{clientDataJSON:enc(client),attestationObject:enc(cbor({fmt:'none',attStmt:{},authData})),transports:['internal']},clientExtensionResults:{},authenticatorAttachment:'platform'}},assertion(options,n=1,otherOrigin=origin){const client=common('webauthn.get',options.challenge,otherOrigin),authData=Buffer.concat([rp,Buffer.from([0x05]),counter(n)]);return {id:enc(id),rawId:enc(id),type:'public-key',response:{clientDataJSON:enc(client),authenticatorData:enc(authData),signature:enc(sign('sha256',Buffer.concat([authData,sha(client)]),key.privateKey))},clientExtensionResults:{},authenticatorAttachment:'platform'}}}
}
