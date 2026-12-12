export const hub={x:45,y:48,zone:'Depot'};
export const riders=['Asha','Kabir','Neel'];
export const zones=[{zone:'Market',x:60,y:40},{zone:'MIDC',x:76,y:67},{zone:'Station',x:35,y:66},{zone:'Kasba',x:29,y:36},{zone:'Canal',x:66,y:22},{zone:'West End',x:15,y:53}];
export function sample(){
 return Array.from({length:30},(_,i)=>{
  const z=zones[i%6], round=Math.floor(i/6);
  return {id:201+i,zone:z.zone,x:z.x+((round*7+i%6)%13)-6,y:z.y+((round*4+(i%6)*3)%11)-5,cod:i%3!==0,fee:55+(i%4)*10,priority:i%7===0,status:'queued',rider:null,attempts:0};
 });
}
export function distance(a,b){return Math.hypot(a.x-b.x,a.y-b.y)*.12}
export function route(parcels){
 const pool=parcels.filter(p=>p.status==='out');let prev=hub;const stops=[];
 while(pool.length){pool.sort((a,b)=>distance(prev,a)-distance(prev,b)||a.id-b.id);prev=pool.shift();stops.push(prev)}
 return stops;
}
export function routeKm(stops){
 return stops.reduce((s,p,i)=>s+distance(i?stops[i-1]:hub,p),0)+(stops.length?distance(stops.at(-1),hub):0);
}
export function dispatch(parcels){
 const next=parcels.map(p=>({...p}));
 const loads=Object.fromEntries(riders.map(r=>[r,next.filter(p=>p.rider===r&&p.status==='out')]));
 next.filter(p=>p.status==='queued'||p.status==='failed').sort((a,b)=>Number(b.priority)-Number(a.priority)||distance(hub,b)-distance(hub,a)).forEach(p=>{
  const r=[...riders].sort((a,b)=>score(a)-score(b)||riders.indexOf(a)-riders.indexOf(b))[0];
  function score(r){const stops=loads[r];return stops.length*.75+Math.min(...[hub,...stops].map(s=>distance(s,p)))}
  p.status='out';p.rider=r;loads[r].push(p);
 });
 return next;
}
export function resolve(parcels,id,success){
 return parcels.map(p=>p.id===id&&p.status==='out'?{...p,status:success?'delivered':'failed',attempts:p.attempts+1}:p);
}
export function metrics(parcels,{fuel=7,handling=12}={}){
 const active=Object.fromEntries(riders.map(r=>[r,route(parcels.filter(p=>p.rider===r))]));
 const km=Object.values(active).reduce((s,stops)=>s+routeKm(stops),0);
 const delivered=parcels.filter(p=>p.status==='delivered');
 const revenue=delivered.reduce((s,p)=>s+p.fee,0);
 const attempts=parcels.reduce((s,p)=>s+p.attempts,0);
 const costs=attempts*handling;
 return {active,km,revenue,costs,margin:revenue-costs,forecastFuel:km*fuel,delivered:delivered.length,attempts};
}

export function manifestCSV(parcels){
 const rows=[['parcel','zone','payment','rider','status','attempts','fee_inr']];
 for(const p of parcels){
  rows.push(['RD-'+p.id,p.zone,p.cod?'COD':'Prepaid',p.rider??'',p.status,p.attempts,p.fee]);
 }
 const quote=value=>'"'+String(value).replaceAll('"','""')+'"';
 return rows.map(row=>row.map(quote).join(',')).join('\r\n')+'\r\n';
}
