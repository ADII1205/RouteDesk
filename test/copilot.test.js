import test from 'node:test';
import assert from 'node:assert/strict';
import {answer,coachPrompt,cleanTip} from '../src/assistant-core.js';
import {createCoachHandler} from '../api/coach.js';
const privateRows=[{reference:'SECRET-123',recipient:'Private Customer',zone:'Private Zone',state:'Delivered',payment:'COD',cod_minor:64909,reconciled_at:null},{state:'Exception',payment:'COD',cod_minor:15000}];
test('local assistant answers with exact totals and no customer fields',()=>{
 const a=answer('How much COD is outstanding?',privateRows);
 assert.match(a.text,/₹649\.09/);assert.doesNotMatch(a.text,/SECRET|Private Customer|₹150/);
 assert.equal(a.hint,'cash');assert.match(answer('What needs attention?',privateRows).text,/1 open exception/);
 assert.equal(answer('Reconcile the COD',privateRows).topic,'readonly');
 assert.equal(answer('What delivery exceptions are open?',privateRows).topic,'exceptions');
 assert.equal(answer('बाकी रोख किती',privateRows).topic,'cash');assert.throws(()=>coachPrompt('arbitrary'));
 assert.equal(cleanTip('<script>bad</script>'),'');
});
function exchange(body={workspace:'00000000-0000-4000-8000-000000000001',topic:'cash'},extra={}){
 const req={method:'POST',headers:{host:'app.example',origin:'https://app.example',authorization:'Bearer aaa.bbb.ccc'},body,...extra};
 let output;
 const res={setHeader(){},end(value){output=JSON.parse(value);}};
 return {req,res,data:()=>[res.statusCode,output]};
}
const env={RD_GEMINI_ENABLED:'true',RD_GEMINI_API_KEY:'fake-test-key',RD_GEMINI_MODEL:'gemini-test-model',RD_SUPABASE_URL:'https://mock.supabase.co',RD_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_not-real'};
test('hosted fallback is disabled without configuration and rejects unauthenticated or extra input',async()=>{
 let c=0;const upstream=async()=>{c++;throw Error('unexpected');};
 let a=exchange();await createCoachHandler({env:{},upstream})(a.req,a.res);assert.equal(a.data()[0],503);
 a=exchange(undefined,{headers:{host:'app.example',origin:'https://another.example'}});await createCoachHandler({env,upstream})(a.req,a.res);assert.equal(a.data()[0],403);
 a=exchange(undefined,{headers:{host:'app.example',origin:'https://app.example'}});await createCoachHandler({env,upstream})(a.req,a.res);assert.equal(a.data()[0],401);
 a=exchange({workspace:'00000000-0000-4000-8000-000000000001',topic:'cash',name:'private'});await createCoachHandler({env,upstream})(a.req,a.res);assert.equal(a.data()[0],400);assert.equal(c,0);
});
test('provider receives only canned workflow guidance after permission and quota',async()=>{
 const calls=[];const h=createCoachHandler({env,upstream:async(url,opts)=>{calls.push({url,opts});return calls.length===1?Response.json(true):Response.json({candidates:[{content:{parts:[{text:'Match the cash handover to the ledger before confirming.'}]}}]});}});
 const a=exchange();await h(a.req,a.res);assert.equal(a.data()[0],200);assert.equal(calls.length,2);
 assert.match(calls[1].opts.body,/physical handover/);assert.doesNotMatch(calls[1].opts.body,/00000000|aaa.bbb.ccc|649/);assert.ok(!calls[1].opts.headers.Authorization);
 const denied=exchange();const limited=createCoachHandler({env,upstream:async()=>Response.json(false)});await limited(denied.req,denied.res);assert.equal(denied.data()[0],429);
});
