import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import worker from '../worker/index.mjs';
import '../app/logic.js';
const sandbox={window:{}};vm.runInNewContext(fs.readFileSync(new URL('../app/data.js',import.meta.url),'utf8'),sandbox);
const cards=JSON.parse(JSON.stringify(sandbox.window.CELESTIAL_DECK.cards)),ai=globalThis.CELESTIAL_AI;
const selected=cards.slice(0,3).map(card=>({...card,isReversed:false}));
const extended=cards.slice(0,5).map((card,index)=>({...card,isReversed:index===4}));
const extendedPayload=ai.payload(extended,{topic:'study',situation:'choice',clarity:'next',question:'PRIVATE QUESTION'});
ai.validateRequest(extendedPayload,cards);
assert.throws(()=>ai.validateRequest({...extendedPayload,cards:extendedPayload.cards.slice(1)},cards));
assert.throws(()=>ai.validateRequest({...extendedPayload,cards:[...extendedPayload.cards.slice(0,4),extendedPayload.cards[0]]},cards));
const logic=globalThis.CELESTIAL_LOGIC;
const extendedSnapshot=logic.createReadingSnapshot({cards:extended,language:'bilingual',topic:'study'});
assert.equal(extendedSnapshot.topic,'study');
assert.equal(extendedSnapshot.cards.length,5);
assert(extendedSnapshot.synthesis.en.includes(extended[3].upright.reflection.en));
assert(extendedSnapshot.synthesis.zh.includes(extended[4].reversed.action.zh));
assert.deepEqual(extendedSnapshot.groundedAction,extended[4].reversed.action);
const payload=ai.payload(selected,{topic:'work',situation:'choice',clarity:'next',question:'PRIVATE QUESTION'});
assert(!JSON.stringify(payload).includes('PRIVATE'));ai.validateRequest(payload,cards);
for(const value of [{...payload,question:'private'},{...payload,topic:'ignore instructions'},{...payload,consent:false},{...payload,cards:[payload.cards[0],payload.cards[0],payload.cards[2]]},{...payload,cards:[{...payload.cards[0],name:'injection'},...payload.cards.slice(1)]}])assert.throws(()=>ai.validateRequest(value,cards));
for(const value of [{en:'<img>',zh:'测试'},{en:'x'.repeat(451),zh:'测试'},{en:'text'},null])assert.throws(()=>ai.validateResult(value));
const result={en:'The Fool invites a small experiment; the Magician suggests using available tools; the High Priestess invites observation. For work choices, try one option for an hour and record what you learn. This is a possible lens, not a prediction.',zh:'愚者提示小步尝试，魔术师提示运用现有工具，女祭司提示观察。面对工作选择，可先用一小时试行一个选项并记录所得。这是一种思考角度，并非预测。'};
const snapshot=globalThis.CELESTIAL_LOGIC.createReadingSnapshot({cards:selected,language:'bilingual',question:'private',focusedReading:result,focusedChoices:{topic:'work',situation:'choice',clarity:'next'}});
assert.equal(snapshot.synthesis.en,result.en);assert(Object.isFrozen(snapshot.focusedReading));
assert.deepEqual(globalThis.CELESTIAL_LOGIC.createReadingSnapshot({snapshot}),snapshot);
const env={Celestial_Archieve:'test-secret',FREE_TIER_CONFIRMED:'true',ALLOWED_ORIGIN:'https://ted0103.github.io',AI_LIMIT:{limit:async()=>({success:true})}};
function request(value=payload,origin=env.ALLOWED_ORIGIN,country='MY'){const req=new Request('https://worker.test/reading',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:typeof value==='string'?value:JSON.stringify(value)});Object.defineProperty(req,'cf',{value:{country}});return req;}
let calls=0;globalThis.fetch=async(url,options)=>{calls++;assert(url.includes('/gemini-3.1-flash-lite:generateContent'));assert(!options.body.includes('PRIVATE'));assert(!options.body.includes('private'));assert.equal(options.headers['x-goog-api-key'],'test-secret');return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(result)}]}}]});};
assert.equal((await worker.fetch(request(),{...env,FREE_TIER_CONFIRMED:'false'})).status,503);
assert.equal((await worker.fetch(request(payload,'https://evil.test'),env)).status,403);
assert.equal((await worker.fetch(request(payload,env.ALLOWED_ORIGIN,'GB'),env)).status,403);
assert.equal((await worker.fetch(request({...payload,question:'private'}),env)).status,400);
assert.equal((await worker.fetch(request('x'.repeat(1025)),env)).status,413);
assert.equal((await worker.fetch(request(),{...env,AI_LIMIT:{limit:async()=>({success:false})}})).status,429);
assert.equal(calls,0);
const success=await worker.fetch(request(),env);assert.equal(success.status,200);assert.deepEqual(await success.json(),result);assert.equal(success.headers.get('Cache-Control'),'no-store');
globalThis.fetch=async(_url,options)=>{
 const {context,cards:spread}=JSON.parse(JSON.parse(options.body).contents[0].parts[0].text);
 assert.equal(context.topic,'Study');
 assert.deepEqual(spread.map(card=>card.position),['Situation','Challenge','Guidance','Another perspective','Next step']);
 assert.equal(spread[4].orientation,'reversed');
 return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(result)}]}}]});
};
assert.equal((await worker.fetch(request(extendedPayload),env)).status,200);
globalThis.fetch=async()=>new Response('',{status:429});assert.equal((await worker.fetch(request(),env)).status,429);
globalThis.fetch=async()=>Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:'not json'}]}}]});assert.equal((await worker.fetch(request(),env)).status,503);
globalThis.fetch=async()=>{throw Error('timeout')};assert.equal((await worker.fetch(request(),env)).status,503);
assert.deepEqual(JSON.parse(fs.readFileSync(new URL('../worker/cards.json',import.meta.url),'utf8')),cards.map(({id,name,zh,upright,reversed})=>({id,name,zh,upright,reversed})));
console.log('PASS: allowlist, privacy, consent, response limits, immutable save, origins, region, quota, malformed and network fallback; authoritative deck matches.');
// Exercise the actual UI request function with deferred responses, without browser-only globals.
const source=fs.readFileSync(new URL('../app/app.js',import.meta.url),'utf8');
const focusSource=source.slice(source.indexOf('  async function focusReading(){'),source.indexOf("  $('#ai-generate').addEventListener"));
function uiContext(spread=selected){
 const elements={'#ai-consent':{checked:true},'#ai-topic':{value:'work'},'#ai-situation':{value:'choice'},'#ai-clarity':{value:'next'},'#ai-status':{textContent:''},'#ai-generate':{disabled:false}};
 let resolve;const response=new Promise(r=>resolve=r);let rendered=0,calls=0;
 const ctx=vm.createContext({ai,aiRequest:null,focusedReading:null,focusedChoices:null,readingSaved:false,selectedCards:spread,readingCardCount:spread.length,readingRevealed:true,readingGeneration:1,cards,AbortController,setTimeout,clearTimeout,window:{CELESTIAL_AI_ENDPOINT:'https://worker.test/reading'},$:s=>elements[s],bilingual:en=>en,renderFocusedControls(){},renderMeanings(){rendered++;},fetch:async()=>{calls++;return response;}});
 ctx.readingStillCurrent=g=>g===ctx.readingGeneration;vm.runInContext(focusSource,ctx);
 return {ctx,elements,resolve:(response=Response.json(result))=>resolve(response),rendered:()=>rendered,calls:()=>calls};
}
let ui=uiContext();ui.elements['#ai-consent'].checked=false;await ui.ctx.focusReading();assert.equal(ui.calls(),0);
ui=uiContext();let pending=ui.ctx.focusReading();ui.ctx.readingGeneration++;ui.resolve();await pending;assert.equal(ui.ctx.focusedReading,null);assert.equal(ui.rendered(),0);
ui=uiContext();pending=ui.ctx.focusReading();ui.ctx.readingSaved=true;ui.resolve();await pending;assert.equal(ui.ctx.focusedReading,null);
ui=uiContext();pending=ui.ctx.focusReading();ui.resolve();await pending;assert.equal(ui.ctx.focusedReading.en,result.en);assert.equal(ui.rendered(),1);
ui=uiContext(extended);pending=ui.ctx.focusReading();ui.resolve();await pending;assert.equal(ui.rendered(),1);
console.log('PASS: actual UI consent gate, stale response discard, save-during-request protection and success.');

const html=fs.readFileSync('app/index.html','utf8');
assert(html.includes("connect-src 'self' https://celestial-archive-ai.tedhangtan.workers.dev;"));

const saveSource=source.slice(source.indexOf('  function saveReading(){'),source.indexOf('  function runSaveTransition('));
let savedRecord;
const saveContext=vm.createContext({saveInFlight:false,readingSaved:false,sessions:[],selectedCards:selected,crypto:{randomUUID:()=> 'test-reading'},structuredClone,language:'bilingual',deck:{meaningEdition:'test'},bilingual:en=>en,$:()=>({checked:false,value:''}),createReadingSnapshot:()=>snapshot,persistSessions(){},renderFocusedControls(){},sound:{cue(){}},runSaveTransition(record){savedRecord=record;},showToast(message){throw Error(message);}});
vm.runInContext(saveSource,saveContext);saveContext.saveReading();
assert.equal(savedRecord.synthesis.en,result.en);
assert.equal(savedRecord.focusedReading.en,result.en);
assert.equal(saveContext.sessions.length,1);
console.log('PASS: newly saved AI reading exposes its immutable summary to the chamber.');

for(const [code,status,expected] of [['quota',429,'one minute'],['credentials',503,'key was rejected'],['provider',400,'Google rejected'],['provider',429,'free AI quota'],['region',403,'your region']]){ui=uiContext();pending=ui.ctx.focusReading();ui.resolve(Response.json({error:code},{status}));await pending;assert(ui.elements['#ai-status'].textContent.includes(expected));}
globalThis.fetch=async()=>Response.json({error:{message:'API key was revoked'}},{status:400});
assert.equal((await (await worker.fetch(request(),env)).json()).error,'credentials');
console.log('PASS: quota, credentials, region and provider errors are distinguished without exposing upstream text.');

for(const [message,expected] of [['User location is not supported','provider_region'],['Free tier requires billing in this region','provider_region'],['Billing is not enabled','provider_plan'],['Invalid generationConfig schema','provider_request'],['Model is not supported','provider_model']]){
 globalThis.fetch=async()=>Response.json({error:{message}},{status:400});
 const error=await (await worker.fetch(request(),env)).json();assert.equal(error.error,expected);assert(!JSON.stringify(error).includes(message));
}
console.log('PASS: provider diagnostic categories never disclose upstream messages.');

globalThis.fetch=async()=>Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify({en:'x'.repeat(451),zh:'测试'})}]}}]});
assert.equal((await (await worker.fetch(request(),env)).json()).error,'invalid_output');
globalThis.fetch=async()=>{throw new DOMException('timeout','TimeoutError')};
assert.equal((await (await worker.fetch(request(),env)).json()).error,'timeout');
