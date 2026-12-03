import {answer,suggestions,coachPrompt,cleanTip} from './assistant-core.js';
export function mountAssistant(getContext){
 const shell=document.createElement('div');
 shell.innerHTML='<button class="rd-copilot-trigger" type="button" aria-label="Open RouteDesk Copilot"><span aria-hidden="true">✦</span><span>Copilot</span></button><dialog class="rd-copilot" aria-labelledby="rd-copilot-title"><header class="rd-copilot-head"><div class="rd-copilot-mark" aria-hidden="true">✦</div><div><h2 id="rd-copilot-title">RouteDesk Copilot</h2><p>Read-only workspace assistant</p></div><button type="button" class="rd-copilot-close" aria-label="Close Copilot">×</button></header><div class="rd-copilot-chips" aria-label="Suggested questions"></div><div class="rd-copilot-log" role="log" aria-label="Conversation" aria-live="polite"></div><div class="rd-copilot-footer"><form class="rd-copilot-form"><label class="rd-copilot-sr" for="rd-copilot-question">Ask about this workspace</label><input id="rd-copilot-question" required maxlength="240" autocomplete="off" placeholder="Ask about this workspace…"><button type="submit">Send</button></form><div class="rd-copilot-voice"><button type="button" class="rd-copilot-mic" aria-pressed="false">🎙 Use mic</button><label><span class="rd-copilot-sr">Microphone language</span><select class="rd-copilot-language"><option value="en-IN">English</option><option value="hi-IN">हिन्दी</option><option value="mr-IN">मराठी</option></select></label><label class="rd-copilot-check"><input type="checkbox" class="rd-copilot-auto"> Read replies</label></div><details class="rd-copilot-settings"><summary>Privacy and AI options</summary><p>Chat is not saved. Mic dictation may use your browser’s speech service. Review the text before sending and leave out customer details.</p><label>Optional workflow tips<select class="rd-copilot-engine"><option value="rules">Workspace rules (default)</option><option value="device">On-device AI (supported Chrome)</option><option value="cloud">Gemini API (admin setup)</option></select></label><p>Optional models receive a canned workflow prompt only. Names, chat text, shipment records and COD values are never sent.</p><button type="button" class="rd-copilot-clear">Clear chat</button> <button type="button" class="rd-copilot-clear rd-copilot-setup" hidden>Set up on-device AI</button></details><p class="rd-copilot-status" role="status"></p></div></dialog>';
 document.body.append(shell);
 const q=s=>shell.querySelector(s), dialog=q('dialog'), trigger=q('.rd-copilot-trigger'), log=q('.rd-copilot-log'), input=q('#rd-copilot-question'), chips=q('.rd-copilot-chips'), form=q('form'), status=q('.rd-copilot-status'), mic=q('.rd-copilot-mic'), engine=q('.rd-copilot-engine'), speakOn=q('.rd-copilot-auto'), locale=q('.rd-copilot-language');
 const Recognition=globalThis.SpeechRecognition||globalThis.webkitSpeechRecognition;
 let rec=null,scope=null,epoch=0,active=false,voiceNotice=false;
 function statusText(t){status.textContent=t;}
 function append(role,value){
  const item=document.createElement('div');item.className='rd-copilot-bubble '+role;const p=document.createElement('p');p.textContent=value;item.append(p);log.append(item);while(log.children.length>24)log.firstElementChild.remove();log.scrollTop=log.scrollHeight;return item;
 }
 function speak(text){if(!globalThis.speechSynthesis||!globalThis.SpeechSynthesisUtterance)return statusText('Read aloud is not supported by this browser.');try{globalThis.speechSynthesis.cancel();const s=new SpeechSynthesisUtterance(text);s.lang='en-IN';s.rate=.95;s.onstart=()=>statusText('Reading reply…');s.onend=()=>statusText('');s.onerror=()=>statusText('The browser could not play this reply.');globalThis.speechSynthesis.speak(s);}catch{statusText('This browser could not play the reply.');}}
 function clear(){epoch++;active=false;form.querySelector('button').disabled=false;log.replaceChildren();append('assistant','Ask for a shift brief, COD balances, delivery exceptions, or help importing shipments. I can’t make changes for you.');statusText('');}
 function ensureScope(){const next=getContext().scope;if(scope!==next){scope=next;engine.value='rules';clear();}}
 function link(topic,label){const a=document.createElement('a');a.href='#'+topic;a.textContent='Open '+label+' →';a.addEventListener('click',()=>dialog.close());return a;}
 function attachVoice(item,text){const b=document.createElement('button');b.type='button';b.className='rd-copilot-read';b.textContent='Read aloud';b.addEventListener('click',()=>speak(text));item.append(b);}
 async function onDevice(topic){
  const api=globalThis.LanguageModel;
  if(!api?.availability||await api.availability()!=='available')throw Error('The on-device model is not available on this browser.');
  const session=await api.create();
  try{return cleanTip(await session.prompt(coachPrompt(topic),{signal:AbortSignal.timeout(8000)}));}
  finally{session.destroy?.();}
 }
 async function viaCloud(topic,context){
  if(!context.workspaceId||!context.token)throw Error('Gemini tips require an active private workspace.');
  const token=await context.token();
  if(!token)throw Error('Sign in again to use the hosted model.');
  const r=await fetch('/api/coach',{method:'POST',signal:AbortSignal.timeout(10000),headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify({workspace:context.workspaceId,topic})});
  const result=await r.json().catch(()=>({}));
  if(!r.ok)throw Error(result.error||'Hosted tips are unavailable.');return cleanTip(result.tip);
 }
 async function send(raw){
  ensureScope();if(active)return;const prompt=String(raw??'').trim().slice(0,240);if(!prompt)return;
  input.value='';statusText('');append('user',prompt);
  const context=getContext(),response=answer(prompt,context.rows);const item=append('assistant',response.text);if(response.link)item.append(link(response.link,response.title));attachVoice(item,response.text);if(speakOn.checked)speak(response.text);
  const mode=engine.value;if(mode==='rules'||!response.hint)return;
  active=true;form.querySelector('button').disabled=true;const own=epoch;statusText('Preparing an optional workflow tip…');
  try{
   const tip=mode==='device'?await onDevice(response.hint):await viaCloud(response.hint,context);
   if(own!==epoch||getContext().scope!==context.scope)return;
   if(!tip)throw Error('The model did not return a usable tip.');
   const extra=append('assistant','Optional '+(mode==='device'?'on-device':'Gemini')+' tip: '+tip);attachVoice(extra,tip);statusText('');
  }catch(e){if(own===epoch)statusText((e.message||'AI not available')+' The workspace answer is still shown.');}
  finally{if(own===epoch){active=false;form.querySelector('button').disabled=false;}}
 }
 for(const [label,text] of suggestions){const b=document.createElement('button');b.type='button';b.textContent=label;b.addEventListener('click',()=>send(text));chips.append(b);}
 trigger.addEventListener('click',()=>{ensureScope();dialog.showModal();input.focus();});
 q('.rd-copilot-close').onclick=()=>dialog.close();
 q('.rd-copilot-clear').onclick=()=>clear();
 const setup=q('.rd-copilot-setup');
 setup.hidden=!globalThis.LanguageModel?.create;
 setup.onclick=async()=>{
  setup.disabled=true;
  try{
   const api=globalThis.LanguageModel;const a=await api.availability();
   if(a==='unavailable')throw Error('The on-device model is unavailable on this device.');
   statusText(a==='available'?'Checking the on-device model…':'Chrome may need to download its on-device model…');
   const model=await api.create({monitor(m){m.addEventListener('downloadprogress',e=>statusText('Setting up Chrome AI: '+Math.round(e.loaded*100)+'%'));}});
   model.destroy?.();engine.value='device';statusText('On-device tips are enabled for this chat.');
  }catch(e){statusText((e.message||'On-device AI setup unavailable.')+' Workspace rules still work.');}
  finally{setup.disabled=false;}
 };
 dialog.addEventListener('close',()=>{if(rec){rec.abort();rec=null;}globalThis.speechSynthesis?.cancel();if(trigger.isConnected)trigger.focus();});
 form.addEventListener('submit',e=>{e.preventDefault();send(input.value);});
 if(!Recognition){mic.disabled=true;mic.title='Microphone dictation is not available in this browser';}
 mic.addEventListener('click',()=>{
  if(rec){rec.stop();return;}
  if(!voiceNotice){voiceNotice=true;statusText('Your browser may process audio online. Leave out customer details. Tap Start listening to continue.');mic.textContent='Start listening';return;}
  const next=new Recognition();rec=next;next.continuous=false;next.interimResults=false;next.lang=locale.value;
  let heard=false,failed=false;
  next.onstart=()=>{mic.textContent='Stop listening';mic.setAttribute('aria-pressed','true');statusText('Listening…');};
  next.onresult=e=>{if(rec!==next)return;heard=true;input.value=String(e.results[0][0].transcript||'').slice(0,240);statusText('Review the transcript, then tap Send.');input.focus();};
  next.onerror=e=>{if(rec!==next)return;failed=true;statusText(e.error==='not-allowed'?'Microphone permission was not granted. You can still type.':'Dictation unavailable ('+e.error+'). You can still type.');};
  next.onend=()=>{if(rec===next)rec=null;mic.textContent='Use mic';mic.setAttribute('aria-pressed','false');if(!heard&&!failed&&dialog.open)statusText('No speech captured. Try again or type your question.');};
  try{next.start();}catch{rec=null;mic.textContent='Use mic';statusText('Dictation could not start. You can still type.');}
 });
 return {sync:ensureScope};
}
