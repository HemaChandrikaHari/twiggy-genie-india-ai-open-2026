import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js';
import {z} from 'zod';
const item=z.object({dish_id:z.string(),name:z.string(),quantity:z.number().int(),unit_price:z.number(),line_total:z.number()});
const cart={items:z.array(item),total:z.number(),budget:z.number(),version:z.number().int()};
const order={id:z.string(),created_at:z.number(),items:z.array(item),total:z.number(),status:z.enum(['PLACED','ACCEPTED','PREPARING','OUT_FOR_DELIVERY','DELIVERED','CANCELLED'])};
const dish=z.object({id:z.string(),restaurant_id:z.string(),name:z.string(),veg_type:z.string(),jain_friendly:z.boolean(),spice_level:z.number(),allergens:z.array(z.string()),price:z.number(),prep_minutes:z.number(),rating:z.number(),city:z.string(),restaurant_name:z.string(),cuisine:z.string(),restaurant_rating:z.number(),eta:z.number()});
const amount=z.number().finite().nonnegative();
export function makeMcp(app,token){
 const server=new McpServer({name:'Twiggy Genie local demo',version:'0.1.0'});
 function add(name,description,inputSchema,outputSchema,fn){
   server.registerTool(name,{description,inputSchema,outputSchema},async(args)=>{
    try{const data=await fn(args);return {content:[{type:'text',text:JSON.stringify(data)}],structuredContent:data}}
    catch(e){return {isError:true,content:[{type:'text',text:JSON.stringify({error:e.message})}]}}
   });
 }
 add('search_restaurants','Search eligible dishes from open restaurants in your city, filtered by protected profile and optional criteria. restaurant_name is an exact catalogue name; unknown names return no results.',
  {max_price:amount.optional(),max_total:amount.optional(),exclude_allergens:z.array(z.string().max(64)).max(32).optional(),required_diet:z.enum(['veg','jain','eggetarian','nonveg']).optional(),max_eta:amount.optional(),min_rating:amount.max(5).optional(),spice_min:amount.max(5).optional(),cuisine:z.string().optional(),name:z.string().optional(),restaurant_name:z.string().trim().min(1).max(100).optional()}, {dishes:z.array(dish)},
  b=>{if([b.max_total,b.max_price,b.exclude_allergens,b.required_diet,b.max_eta,b.spice_min].some(x=>x!==undefined))app.setIntent(token,{...(b.max_total!==undefined||b.max_price!==undefined?{cap:Math.floor(b.max_total??b.max_price)}:{}),excludeAllergens:b.exclude_allergens,requiredDiet:b.required_diet,maxEta:b.max_eta,spiceMin:b.spice_min});return {dishes:app.search(token,{maxPrice:b.max_price,maxEta:b.max_eta,minRating:b.min_rating,spiceMin:b.spice_min,cuisine:b.cuisine,name:b.name,restaurantName:b.restaurant_name}).slice(0,30)}});
 add('get_menu','See compatible dishes for a restaurant.',{restaurant_id:z.string()},{dishes:z.array(dish)},b=>({dishes:app.menu(token,b.restaurant_id)}));
 add('add_to_cart','Set quantity for a dish; zero removes it. Diet, allergens, location, budget and opening status are checked server-side.',{dish_id:z.string(),quantity:z.number().int().min(0).max(1000).default(1)},cart,b=>app.add(token,b.dish_id,b.quantity));
 add('view_cart','Inspect the authenticated cart.',{},cart,()=>app.cart(token));
 add('preview_order','Create a five-minute, single-use confirmation ID for the current cart. Show this preview to the person and wait for explicit yes.',{},{confirmation_id:z.string(),expires_at:z.number(),requires_second_confirmation:z.boolean(),cart:z.object(cart)},()=>app.preview(token));
 add('place_order','Only call after the user explicitly confirms the displayed preview; if requires_second_confirmation is true, ask again before passing second_confirmation true.',{confirmation_id:z.string(),second_confirmation:z.boolean().optional()},order,b=>app.place(token,b.confirmation_id,b.second_confirmation));
 add('track_order','Retrieve current simulated stage for your own order.',{order_id:z.string()},order,b=>app.track(token,b.order_id));
 add('cancel_order','Cancel an eligible order you own.',{order_id:z.string()},order,b=>app.cancel(token,b.order_id));
 return server;
}
