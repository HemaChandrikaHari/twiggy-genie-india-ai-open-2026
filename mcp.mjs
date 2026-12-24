import {makeMcp} from './mcp-tools.mjs';
import {StreamableHTTPServerTransport} from '@modelcontextprotocol/sdk/server/streamableHttp.js';
export async function serveMcp(req,res,app,token){
 const server=makeMcp(app,token);
 const transport=new StreamableHTTPServerTransport({sessionIdGenerator:undefined,enableJsonResponse:true});
 await server.connect(transport);res.on('close',()=>{void server.close()});await transport.handleRequest(req,res);
}
