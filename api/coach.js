import {COACH_TOPICS,coachPrompt,cleanTip} from '../src/assistant-core.js';
function send(res,code,data){
 res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json; charset=utf-8');res.statusCode=code;res.end(JSON.stringify(data));
}
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const jwt=/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
export function createCoachHandler({env=process.env,upstream=fetch}={}){
 return async function handler(req,res){
  if(req.method!=='POST'){res.setHeader('Allow','POST');return send(res,405,{error:'Use POST.'});}
  const {RD_SUPABASE_URL:url,RD_SUPABASE_PUBLISHABLE_KEY:publicKey,RD_GEMINI_API_KEY:key,RD_GEMINI_MODEL:model}=env;
  if(env.RD_GEMINI_ENABLED!=='true'||!key||!/^gemini-[a-z0-9.-]{2,60}$/.test(model??'')||!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url??'')||!String(publicKey??'').startsWith('sb_publishable_'))return send(res,503,{error:'Hosted Gemini is not enabled for this pilot.'});
  const origin=req.headers.origin;if(origin){try{const o=new URL(origin);if(o.protocol!=='https:'||o.host!==req.headers.host)return send(res,403,{error:'Use the app to request a tip.'});}catch{return send(res,403,{error:'Use the app to request a tip.'});}}
  const auth=req.headers.authorization;if(typeof auth!=='string'||auth.length>8192||!jwt.test(auth))return send(res,401,{error:'Sign in to your workspace first.'});
  if(Number(req.headers['content-length'])>400)return send(res,413,{error:'Request too large.'});
  let body;
  try{body=typeof req.body==='string'?JSON.parse(req.body):req.body;}catch{return send(res,400,{error:'Invalid request.'});}
  if(!body||Array.isArray(body)||typeof body!=='object'||Object.keys(body).length!==2||typeof body.workspace!=='string'||!uuid.test(body.workspace)||typeof body.topic!=='string'||!Object.hasOwn(COACH_TOPICS,body.topic))return send(res,400,{error:'Choose a supported workflow topic.'});
  try{
   const permit=await upstream(url+'/rest/v1/rpc/rd_claim_coach',{method:'POST',signal:AbortSignal.timeout(3000),headers:{apikey:publicKey,Authorization:auth,'Content-Type':'application/json'},body:JSON.stringify({p_workspace:body.workspace})});
   if(permit.status===401||permit.status===403)return send(res,403,{error:'Private workspace access is required.'});
   if(!permit.ok)return send(res,503,{error:'Workspace verification is unavailable.'});
   if(await permit.json()!==true)return send(res,429,{error:'The pilot tip limit has been reached.'});
   const ai=await upstream('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{method:'POST',signal:AbortSignal.timeout(7000),headers:{'x-goog-api-key':key,'Content-Type':'application/json'},body:JSON.stringify({contents:[{parts:[{text:coachPrompt(body.topic)}]}],generationConfig:{temperature:0.15,maxOutputTokens:100}})});
   if(!ai.ok)return send(res,503,{error:'The hosted model is unavailable or has reached its quota.'});
   const json=await ai.json();const tip=cleanTip(json.candidates?.[0]?.content?.parts?.find(x=>!x.thought&&typeof x.text==='string')?.text);
   if(!tip)return send(res,502,{error:'The model did not return a usable tip.'});
   return send(res,200,{tip});
  }catch{return send(res,503,{error:'The hosted model did not respond in time.'});}
 };
}
export default createCoachHandler();
