import {money,totals} from './domain.js';
export const suggestions=[
 ['Shift brief','What needs attention?'],
 ['COD ledger','How much COD is outstanding?'],
 ['Exceptions','What delivery exceptions are open?'],
 ['CSV help','How do I import shipments?']
];
export function classify(input){
 const s=String(input??'').normalize('NFKC').toLowerCase().trim();
 if(/^(?:please\s+)?(?:delete|dispatch|assign|deliver|reconcile|export|return|retry|mark|send|edit|change|remove|update)\b/.test(s))return 'readonly';
 if(/\b(?:import|csv|template|upload)\b|आयात|अपलोड/.test(s))return 'import';
 if(/\b(?:cod|cash|outstanding|ledger|paisa|paise)\b|रोख|रोकड|पैस[ेा]/.test(s))return 'cash';
 if(/\b(?:exception|exceptions|failed|failure|retry|returned|returns|return)\b|अयशस्वी|परत/.test(s))return 'exceptions';
 if(/\b(?:queue|queued|dispatch|assigned|delivery|shipments|delivered|rider|riders)\b|पार्सल|डिलिव्हरी/.test(s))return 'dispatch';
 if(/\b(?:brief|overview|today|attention|summary|status|urgent|priority|shift)\b|आढावा|आज|स्थिती/.test(s))return 'overview';
 return 'unknown';
}
const lead={
 overview:{link:'overview',title:'Dispatch overview'},
 cash:{link:'cash',title:'COD ledger'},
 exceptions:{link:'exceptions',title:'Exceptions queue'},
 dispatch:{link:'shipments',title:'Shipment manifest'},
 import:{link:'shipments',title:'Shipment manifest'}
};
export function answer(input,rows){
 const topic=classify(input),t=totals(rows);
 const plural=(n,a)=>n+' '+a+(n===1?'':'s');
 const hasCash=t.unreconciled>0, hasExceptions=t.exceptions>0;
 let text, hint;
 switch(topic){
 case 'overview':
  text=plural(t.queued,'shipment')+' queued, '+t.out+' out for delivery, and '+plural(t.exceptions,'open exception')+'. Delivered COD awaiting reconciliation: '+money(t.unreconciled)+'.';
  hint=hasExceptions?'exceptions':hasCash?'cash':t.queued?'dispatch':null;break;
 case 'cash': {
  const n=rows.filter(x=>x.state==='Delivered'&&x.payment==='COD'&&!x.reconciled_at).length;
  text=money(t.unreconciled)+' is awaiting reconciliation across '+plural(n,'delivered COD shipment')+'. '+money(t.reconciled)+' is already reconciled. Queued and failed deliveries are not included.';
  hint=hasCash?'cash':null;break;}
 case 'exceptions':
  text=t.exceptions?plural(t.exceptions,'shipment')+' need an exception decision. Retry only after the blocker is resolved; otherwise record a return if appropriate.': 'There are no unresolved delivery exceptions in this workspace.';
  hint=hasExceptions?'exceptions':null;break;
 case 'dispatch':
  text=plural(t.queued,'shipment')+' queued, '+t.out+' out for delivery, and '+t.delivered+' delivered. Open the manifest to review the next assignment.';
  hint=t.queued?'dispatch':null;break;
 case 'import':
  text='Open Import CSV and download the template. It needs reference, recipient, zone, payment, and cod_amount. Use PREPAID with zero or COD with a positive amount. A failed row rejects the whole batch in private workspaces.';
  hint='import';break;
 case 'readonly':
  text='I can explain the workflow, but I can’t change shipments, contact customers, or settle cash. Use the workspace controls for those actions.';break;
 default:
  text='I can help with a shift brief, COD balances, delivery exceptions, dispatch status, or CSV imports. Try one of the suggested questions.';
 }
 return {topic,text,hint:hint??null,...(lead[topic]??{})};
}
// AI can word a generic tip. Business figures and user input stay in the app.
export const COACH_TOPICS=Object.freeze({
 exceptions:'A dispatcher should review why a delivery failed before deciding whether to retry or return it.',
 cash:'A depot owner should match the physical handover to recorded delivered COD before marking it reconciled.',
 dispatch:'A dispatcher should review queued shipments before assigning them to a rider.',
 import:'A dispatcher should check the CSV template and correct invalid fields before importing a manifest.'
});
export function coachPrompt(topic){
 if(!Object.hasOwn(COACH_TOPICS,topic))throw Error('Unsupported coaching topic');
 return 'Write one practical next-step sentence for a courier operations app. Do not add numbers, names, links, dates, outside information or promises. Use only this workflow guidance: '+COACH_TOPICS[topic];
}
export const cleanTip=v=>{
 const s=String(v??'').trim().replace(/\s+/g,' ');
 return !s||s.length>220||/\d|https?:|[<>]/i.test(s)?'':s;
};
