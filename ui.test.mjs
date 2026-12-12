import test from 'node:test';
import assert from 'node:assert/strict';
test('UI wiring renders dispatch, retry, delivery and reset from app entrypoint',async()=>{
 const fake=()=>({value:'',html:'',textContent:'',disabled:false,onclick:null,focus(){},addEventListener(){},set innerHTML(v){this.html=v},get innerHTML(){return this.html}});
 const dom=new Map();
 const getElementById=id=>{if(!dom.has(id))dom.set(id,fake());return dom.get(id)};
 globalThis.document={getElementById};
 const get=getElementById;
 get('filter').value='all';get('fuel').value='7';get('handling').value='12';
 try{
  await import('./app.mjs');
  assert.equal(get('rows').html.match(/<tr /g).length,30);
  get('dispatch').onclick();
  assert.equal(get('map').html.match(/<polyline /g).length,3);
  get('fail').onclick();
  assert.match(get('detail').html,/<b>Failed<\/b>/);
  get('dispatch').onclick();get('deliver').onclick();
  assert.match(get('detail').html,/<b>Delivered<\/b>/);
  assert.match(get('metrics').html,/₹31/);
  get('filter').value='delivered';get('filter').onchange();
  assert.equal(get('rows').html.match(/<tr /g).length,1);
  get('filter').value='out';get('filter').onchange();
  assert.match(get('detail').html,/RD-202/);
  get('deliver').onclick();
  assert.match(get('detail').html,/RD-203/);
  get('filter').value='failed';get('filter').onchange();
  assert.match(get('detail').html,/No matching parcels/);
  assert.doesNotMatch(get('detail').html,/Mark delivered/);
  get('handling').value='1200';get('handling').onchange();
  assert.equal(get('handling').value,'999');
  assert.match(get('metrics').html,/2,997/);
  get('fuel').value='-1';get('fuel').onchange();
  assert.equal(get('fuel').value,'0');
  get('reset').onclick();
  assert.equal(get('handling').value,'12');
  assert.equal(get('rows').html.match(/<tr /g).length,30);
  assert.ok(!get('map').html.includes('<polyline '));
 }finally{delete globalThis.document}
});
