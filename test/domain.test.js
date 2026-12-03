import test from 'node:test';
import assert from 'node:assert/strict';
import {parseCSV,validateDraft,change,totals,brief,csvQuote,csvTemplate} from '../src/domain.js';
const parcel={id:'1',recipient:'Sample',zone:'Market',reference:'RD-100',payment:'COD',cod_minor:64900,state:'Queued',version:0,reconciled_at:null};
test('CSV preview parses quoting and exact minor units',()=>{
 const [r]=parseCSV('\uFEFFreference,recipient,zone,payment,cod_amount\r\nRD-123,"Desk ""East"", counter",Market,COD,649.09\r\n');
 assert.equal(r.recipient,'Desk "East", counter');assert.equal(r.cod_minor,64909);
 assert.equal(parseCSV(csvTemplate).length,2);
});
test('CSV fails closed on duplicate, malformed quote, bad header and invalid amount',()=>{
 assert.throws(()=>parseCSV(csvTemplate+'RD-2027,Dup,Market,COD,5'),/Duplicate/);
 assert.throws(()=>parseCSV(csvTemplate+'RD-2029,"broken,Market,COD,5'),/unclosed/);
 assert.throws(()=>parseCSV('id,name\n1,Sample'),/Required columns/);
 assert.throws(()=>validateDraft({...parcel,cod_amount:'6e2'}),/valid INR/);
 assert.throws(()=>validateDraft({...parcel,payment:'PREPAID',cod_amount:'2'}),/zero/);
});
test('dispatch, exception, retry, deliver and reconcile are distinct',()=>{
 let s=change(parcel,'assign','Rider');
 s=change(s,'exception','Address incomplete');assert.equal(s.state,'Exception');
 s=change(s,'retry');assert.equal(s.rider,null);assert.equal(s.exception_reason,null);
 s=change(change(s,'assign','Rider'),'deliver');assert.equal(totals([s]).unreconciled,64900);
 s=change(s,'reconcile');assert.equal(totals([s]).reconciled,64900);assert.equal(s.version,6);
 assert.throws(()=>change(s,'reconcile'),/not awaiting/);assert.throws(()=>change(parcel,'deliver'),/Dispatch first|Dispatch before/);
});
test('formula-safe exports and transparent shift brief',()=>{
 assert.equal(csvQuote('=HYPERLINK(1)'),'"\'=HYPERLINK(1)"');
 assert.match(brief([parcel])[0].title,/ready for dispatch/);
});
