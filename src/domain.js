export const STATES=['Queued','Out for delivery','Exception','Delivered','Returned'];
export const ridership=['Unassigned','Asha Jadhav','Kabir Patil','Neel Shah'];
export const reasons=['Customer unavailable','Address incomplete','Payment issue','Refused delivery','Other'];
export const money=n=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:n%100?2:0,maximumFractionDigits:2}).format(n/100);
export const csvQuote=x=>{let v=String(x??'');if(/^[\s]*[=+\-@]/.test(v)||/^[\t\r\n]/.test(v))v="'"+v;return '"'+v.replaceAll('"','""')+'"';};
export const dateLabel=d=>new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'}).format(new Date(d));
export function parseCSV(raw){
 if(raw.length>256000)throw Error('CSV is too large. Maximum: 256 KB.');
 const text=raw.replace(/^\uFEFF/,'');const rows=[];let cells=[],s='',quoted=false,closed=false;
 const push=()=>{cells.push(s);s='';closed=false;};
 const line=()=>{push();if(cells.some(x=>x.trim()))rows.push(cells);cells=[];if(rows.length>201)throw Error('Maximum 200 shipments per import.');};
 for(let i=0;i<text.length;i++){
 const c=text[i];if(quoted){if(c==='"'&&text[i+1]==='"'){s+='"';i++;}else if(c==='"'){quoted=false;closed=true;}else s+=c;continue;}
 if(c===','){push();continue;}if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;line();continue;}
 if(c==='"'&&!s&&!closed){quoted=true;continue;}if(c==='"'||closed)throw Error('Unexpected character after a quoted field.');s+=c;
 }if(quoted)throw Error('CSV contains an unclosed quote.');if(cells.length||s||closed)line();
 const required=['reference','recipient','zone','payment','cod_amount'];let headers=rows.shift()?.map(x=>x.trim().toLowerCase())??[];
 if(!required.every(x=>headers.includes(x))||new Set(headers).size!==headers.length)throw Error('Required columns: '+required.join(', ')+'.');
 if(!rows.length)throw Error('No shipments found in this file.');
 const seen=new Set();return rows.map((row,i)=>{try{if(row.length!==headers.length)throw Error('Wrong number of columns.');const x=Object.fromEntries(headers.map((h,j)=>[h,row[j]]));const y=validateDraft(x);if(seen.has(y.reference))throw Error('Duplicate reference '+y.reference+'.');seen.add(y.reference);return y;}catch(e){throw Error('CSV data row '+(i+1)+': '+e.message);}});
}
export function validateDraft(x){
 const reference=String(x.reference??'').trim().toUpperCase(),recipient=String(x.recipient??'').trim(),zone=String(x.zone??'').trim(),payment=String(x.payment??'').trim().toUpperCase(), amount=String(x.cod_amount??'').trim()||'0';
 if(!/^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(reference))throw Error('Reference must be 3–32 letters, numbers, dashes or underscores.');
 if(!recipient||recipient.length>80||!zone||zone.length>50)throw Error('Provide a recipient label and zone (80 and 50 characters max).');
 if(!['COD','PREPAID'].includes(payment))throw Error('Payment must be COD or PREPAID.');
 if(!/^\d{1,6}(?:\.\d{1,2})?$/.test(amount))throw Error('Enter a valid INR amount (up to two decimal places).');
 const [r,p='']=amount.split('.');const cod_minor=Number(r)*100+Number(p.padEnd(2,'0'));
 if(payment==='COD'?cod_minor===0:cod_minor!==0)throw Error('COD must be positive; prepaid must be zero.');
 return {reference,recipient,zone,payment,cod_minor};
}
export function change(s,action,value=''){
 let patch={};switch(action){
 case 'assign':if(!['Queued','Out for delivery'].includes(s.state)||!value.trim()||value.length>60)throw Error('Assign an open shipment to a rider.');patch={state:'Out for delivery',rider:value.trim()};break;
 case 'exception':if(s.state!=='Out for delivery'||!reasons.includes(value))throw Error('Choose an exception reason for an out-for-delivery shipment.');patch={state:'Exception',exception_reason:value};break;
 case 'retry':if(s.state!=='Exception')throw Error('Only an exception can be queued again.');patch={state:'Queued',rider:null,exception_reason:null};break;
 case 'return':if(s.state!=='Exception')throw Error('Only an exception can be returned.');patch={state:'Returned'};break;
 case 'deliver':if(s.state!=='Out for delivery')throw Error('Dispatch before confirming delivery.');patch={state:'Delivered'};break;
 case 'reconcile':if(s.state!=='Delivered'||s.payment!=='COD'||s.reconciled_at)throw Error('This shipment is not awaiting cash reconciliation.');patch={reconciled_at:new Date().toISOString()};break;
 default:throw Error('Unknown action.');
 }return {...s,...patch,version:s.version+1,updated_at:new Date().toISOString()};
}
export function totals(rows){
 const m={total:rows.length,queued:0,out:0,exceptions:0,delivered:0,returned:0,unreconciled:0,reconciled:0};
 for(const s of rows){m[({'Queued':'queued','Out for delivery':'out','Exception':'exceptions','Delivered':'delivered','Returned':'returned'})[s.state]]++;
 if(s.state==='Delivered'&&s.payment==='COD')m[s.reconciled_at?'reconciled':'unreconciled']+=s.cod_minor;
 }return m;
}
export function brief(rows){const m=totals(rows);let results=[];
 if(m.exceptions)results.push({tone:'amber',title:m.exceptions+' delivery exception'+(m.exceptions===1?'':'s'),detail:'Review failed stops and explicitly choose retry or return.'});
 if(m.unreconciled)results.push({tone:'purple',title:money(m.unreconciled)+' cash outstanding',detail:'Match recorded COD against the rider’s handover before reconciling.'});
 if(m.queued)results.push({tone:'blue',title:m.queued+' ready for dispatch',detail:'Assign queued shipments to a rider to move them out for delivery.'});
 if(!results.length)results.push({tone:'green',title:'No action required',detail:'Import shipments to start the next dispatch cycle.'});return results;
}
export const csvTemplate='reference,recipient,zone,payment,cod_amount\r\nRD-2027,Example recipient,Market,COD,649\r\nRD-2028,Sample pickup,Station,PREPAID,0\r\n';
