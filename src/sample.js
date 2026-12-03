import {change, ridership} from './domain.js';
const names=['Market counter','Station pickup','Canal lane','MIDC office','West end shop','Kasba desk','Silver Court','Blue Orchid','North Arcade','Green House','Sunrise corner','Lotus kiosk','Jasmine Court','Cedar Point','Maple Square','Elm counter'];
const zones=['Market','Station','Kasba','MIDC','Canal','West End'];
const sample=()=>names.map((recipient,i)=>{
 const created_at=new Date(Date.now()-(i+1)*1680000).toISOString();
 let x={id:'demo-'+i,reference:'RD-'+(4101+i),recipient,zone:zones[i%6],payment:i%3?'COD':'PREPAID',cod_minor:i%3?(449+(i%6)*100)*100:0,state:'Queued',rider:null,reconciled_at:null,exception_reason:null,version:0,created_at,updated_at:created_at};
 if(i<13)x=change(x,'assign',ridership[1+i%3]);if(i<6)x=change(x,'deliver');if(i===1||i===4)x=change(x,'reconcile');if(i===8||i===10)x=change(x,'exception',i===8?'Address incomplete':'Customer unavailable');return x;
});
const KEY='routedesk-pilot-sample-v2';
export const demoStore={
 async list(){try{const x=JSON.parse(localStorage.getItem(KEY));if(x?.rows&&Array.isArray(x.rows)&&Array.isArray(x.events))return x;}catch{}return {rows:sample(),events:[]};},
 save(data){try{localStorage.setItem(KEY,JSON.stringify(data));}catch{throw Error('This browser did not allow local demo storage. No changes were saved.');}},
 async mutate(id,version,kind,value){
 const data=await this.list(),i=data.rows.findIndex(x=>x.id===id),before=data.rows[i];if(!before||before.version!==version)throw Error('Shipment changed. Reload and try again.');const after=change(before,kind,value);data.rows[i]=after;data.events.unshift({id:crypto.randomUUID(),reference:after.reference,action:kind,detail:value||'',created_at:new Date().toISOString()});data.events=data.events.slice(0,100);this.save(data);return data;
 },
 async import(drafts){const data=await this.list(),seen=new Set(data.rows.map(x=>x.reference));if(data.rows.length+drafts.length>400)throw Error('Demo capacity is 400 shipments.');
 for(const draft of drafts){if(seen.has(draft.reference))throw Error('Reference already exists: '+draft.reference);seen.add(draft.reference);}
 const now=new Date().toISOString();data.rows.unshift(...drafts.map(d=>({...d,id:crypto.randomUUID(),state:'Queued',rider:null,exception_reason:null,reconciled_at:null,version:0,created_at:now,updated_at:now})));data.events.unshift({id:crypto.randomUUID(),reference:'Batch',action:'import',detail:drafts.length+' shipment(s)',created_at:now});data.events=data.events.slice(0,100);this.save(data);return data;
 },
 reset(){localStorage.removeItem(KEY);}
};
