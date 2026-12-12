import test from 'node:test';
import assert from 'node:assert/strict';
import {manifestCSV,sample,dispatch,resolve,metrics,riders,routeKm} from './engine.mjs';
test('manifest contains 30 synthetic parcels with unique IDs',()=>assert.equal(new Set(sample().map(p=>p.id)).size,30));
test('map exposes 30 visible parcel positions',()=>assert.equal(new Set(sample().map(p=>p.x+','+p.y)).size,30));
test('dispatch is deterministic, complete and immutable',()=>{
 const input=sample(), out=dispatch(input);
 assert.deepEqual(dispatch(input),out);
 assert.ok(input.every(p=>p.status==='queued'));
 assert.ok(out.every(p=>p.status==='out'&&riders.includes(p.rider)));
 assert.ok(riders.every(r=>out.some(p=>p.rider===r)));
});
test('failure removes active stop; re-dispatch preserves its attempt',()=>{
 let p=dispatch(sample());
 p=resolve(p,201,false);
 assert.equal(Object.values(metrics(p).active).flat().length,29);
 p=dispatch(p);
 assert.equal(p[0].attempts,1);
 assert.equal(p[0].status,'out');
});
test('actual handling costs count repeat attempts; revenue counts delivery once',()=>{
 let p=resolve(dispatch(sample()),201,false);
 p=resolve(dispatch(p),201,true);
 p=resolve(p,201,true);
 const m=metrics(p,{fuel:7,handling:12});
 assert.equal(m.delivered,1);
 assert.equal(m.revenue,55);
 assert.equal(m.costs,24);
 assert.equal(m.margin,31);
 assert.ok(m.km>0);
 assert.equal(routeKm([]),0);
});

test('manifest CSV preserves a filtered retry and escapes zone names',()=>{
 const [stop]=resolve(dispatch(sample()),201,false);
 const rows=manifestCSV([{...stop,zone:'West, "A"'}]).trim().split('\r\n');
 assert.equal(rows.length,2);
 assert.equal(rows[1],'"RD-201","West, ""A""","Prepaid","'+stop.rider+'","failed","1","55"');
});
