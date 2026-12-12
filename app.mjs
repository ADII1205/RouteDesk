import {manifestCSV,hub,riders,zones,sample,dispatch,resolve,routeKm,metrics} from './engine.mjs';
const $=id=>document.getElementById(id);
$('rider').innerHTML='<option value="all">All riders</option>'+riders.map(name=>'<option>'+name+'</option>').join('');
$('rider').value='all';
const status={queued:'Queued',out:'Out for delivery',failed:'Failed',delivered:'Delivered'};
const colors={Asha:'#9ff4c2',Kabir:'#80bfff',Neel:'#ffb982'};
const money=n=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format(n);
let manifest=sample(), selected=201;
function say(s){$('feedback').textContent=s}
function point(p){return p.x+','+p.y}
function costs(){return {fuel:Math.max(0,Math.min(999,Number($('fuel').value)||0)),handling:Math.max(0,Math.min(999,Number($('handling').value)||0))}}
function paint(){
 const filter=$('filter').value;
 const rider=$('rider').value;
 const visible=manifest.filter(x=>(filter==='all'||x.status===filter) && (rider==='all'||x.rider===rider));
 $('export').disabled=!visible.length;
 $('export').onclick=()=>{
  const url=URL.createObjectURL(new Blob([manifestCSV(visible)],{type:'text/csv;charset=utf-8'}));
  const link=document.createElement('a');
  link.href=url;
  link.download='routedesk-manifest.csv';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 if(visible.length && !visible.some(x=>x.id===selected)) selected=visible[0].id;
 const m=metrics(manifest,costs()), p=manifest.find(x=>x.id===selected);
 const queue=manifest.filter(x=>x.status==='queued'||x.status==='failed').length;
 $('dispatch').disabled=queue===0;
 $('dispatch').textContent=manifest.some(x=>x.status!=='queued')?'Assign pending':'Assign routes';
 $('metrics').innerHTML=[
 ['Delivered',m.delivered+' / '+manifest.length,m.attempts+' recorded attempts'],
 ['Pending dispatch',queue,manifest.filter(x=>x.status==='failed').length+' failed and awaiting retry'],
 ['Planned distance',m.km.toFixed(1)+' km',money(m.forecastFuel)+' estimated fuel'],
 ['Handling margin',money(m.margin),money(m.revenue)+' fees · '+money(m.costs)+' handling']
 ].map(([label,val,hint])=>'<article class="metric"><div class="kicker">'+label+'</div><strong>'+val+'</strong><small class="muted">'+hint+'</small></article>').join('');
 const terrain='<defs><pattern id="grid" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M5 0H0V5" fill="none" stroke="#243846" stroke-width=".13"/></pattern></defs><rect width="100" height="82" fill="url(#grid)"/><path d="M0 13 Q44 7 61 13 T100 8 M2 72 Q35 70 51 76 T100 74" fill="none" stroke="#214758" stroke-width="1.4"/><path d="M0 54L100 38 M24 0L78 82 M72 0L33 82 M0 35L100 66" fill="none" stroke="#304655" stroke-width=".6"/><path d="M92 12L94 7L96 12" fill="none" stroke="#9baeba" stroke-width=".35"/><text x="94" y="5" text-anchor="middle" fill="#9baeba" font-size="2.2">N</text>';
 const labels=zones.map(z=>'<text x="'+z.x+'" y="'+(z.y-8)+'" fill="#8faaba" text-anchor="middle" font-size="2.2" font-family="system-ui">'+z.zone.toUpperCase()+'</text>').join('');
 const paths=riders.filter(r=>m.active[r].length).map((r,i)=>'<polyline points="'+[hub,...m.active[r],hub].map(point).join(' ')+'" stroke="'+colors[r]+'" stroke-dasharray="'+['none','1.1 .4','.45 .45'][i]+'" stroke-width=".43" stroke-linejoin="round" fill="none" opacity=".82"/>').join('');
 const stops=manifest.map(x=>'<circle cx="'+x.x+'" cy="'+x.y+'" r="'+(visible.length&&x.id===selected?1.65:1.03)+'" stroke="'+(visible.length&&x.id===selected?'#fff':'#142632')+'" stroke-width=".35" fill="'+(x.status==='failed'?'#ff769b':x.status==='delivered'?'#6e8d80':colors[x.rider]||'#7c99ad')+'"><title>RD-'+x.id+' · '+status[x.status]+'</title></circle>').join('');
 $('map').innerHTML=terrain+labels+paths+stops+'<rect x="43.6" y="46.6" width="2.8" height="2.8" rx=".4" fill="#f3faee"/><text x="47.7" y="49" fill="#e1f2e7" font-size="2.2" font-family="system-ui">DEPOT</text>';
 $('legend').innerHTML=riders.map(r=>'<span><i style="--swatch:'+colors[r]+'"></i>'+r+' · '+m.active[r].length+' stops / '+routeKm(m.active[r]).toFixed(1)+' km</span>').join('');
 if(!visible.length){
  $('detail').innerHTML='<p>No matching parcels. Change the rider or status filter to select a parcel.</p>';
 }else{
 $('detail').innerHTML='<div class="kicker">'+p.zone+(p.priority?' · PRIORITY':'')+'</div><h3>RD-'+p.id+'</h3><div class="facts">'+[['Status',status[p.status]],['Rider',p.rider||'Unassigned'],['Fee',money(p.fee)],['Attempts',p.attempts]].map(([k,v])=>'<div><small class="muted">'+k+'</small><b>'+v+'</b></div>').join('')+'</div><div class="actions"><button id="deliver" '+(p.status!=='out'?'disabled':'')+'>Mark delivered</button><button id="fail" class="failure" '+(p.status!=='out'?'disabled':'')+'>Simulate failure</button></div>';
 $('deliver').onclick=()=>outcome(true);
 $('fail').onclick=()=>outcome(false);
 }
 $('rows').innerHTML=visible.map(x=>'<tr class="'+(x.id===selected?'selected':'')+'"><td><button class="parcel-link" data-id="'+x.id+'" aria-pressed="'+(x.id===selected)+'">RD-'+x.id+'</button></td><td>'+x.zone+(x.priority?' · Priority':'')+'</td><td>'+(x.cod?'COD':'Prepaid')+'</td><td>'+(x.rider||'Unassigned')+'</td><td><span class="badge" data-status="'+x.status+'">'+status[x.status]+'</span></td><td>'+money(x.fee)+'</td></tr>').join('')||'<tr><td colspan="6">No parcels with this status.</td></tr>';
}
function outcome(ok){
 const id=selected;
 manifest=resolve(manifest,id,ok);paint();
 say(ok?'RD-'+id+' delivered. Fee and handling recorded.':'RD-'+id+' failed and is off the route. Assign pending to retry it.');
 const selectedRow=$('rows').querySelector?.('button[aria-pressed="true"]');
 const target=$('dispatch').disabled ? (selectedRow || $('filter')) : $('dispatch');
 target.focus();
}
$('rows').addEventListener('click',e=>{
 const button=e.target.closest('button[data-id]');
 if(!button)return;
 selected=Number(button.dataset.id);paint();
 $('rows').querySelector('[data-id="'+selected+'"]')?.focus({preventScroll:true});
 say('Selected RD-'+selected+'.');
});
$('dispatch').onclick=()=>{
 const n=manifest.filter(p=>p.status==='queued'||p.status==='failed').length;
 manifest=dispatch(manifest);paint();
 say('Assigned '+n+' '+(n===1?'parcel':'parcels')+'. Select a stop to record an outcome.');
 if($('dispatch').disabled){
  const deliver=$('deliver');
  const target=deliver && !deliver.disabled ? deliver : $('filter');
  target.focus({preventScroll:true});
 }
};
$('reset').onclick=()=>{
 manifest=sample();selected=201;
 $('rider').value='all';$('filter').value='all';$('fuel').value='7';$('handling').value='12';paint();say('Shift reset to thirty queued parcels.');
};
$('rider').onchange=paint;
$('filter').onchange=paint;
for(const key of ['fuel','handling']){
 const field=$(key);
 field.oninput=paint;
 field.onchange=()=>{
  field.value=String(costs()[key]);
  paint();
 };
}
paint();
