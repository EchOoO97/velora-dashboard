import {test} from 'node:test';
import assert from 'node:assert/strict';
import {simulateReturns} from '../extensions/retention/simulation.mjs';
function fixture(){
 const day=86400000;
 let clock=Date.UTC(2026,11,22,10);
 const member={store:'alpha',id:'one',active:true,optIn:true};
 const sale={store:'alpha',member:'one',id:'visit',at:clock-21*day,status:'completed',voided:false};
 const draft={store:'alpha',revision:'r1',days:21,minute:720,active:true,members:[member],visits:[sale]};
 return {draft,sale,member,clock,day,move:ms=>{clock+=ms},runner:simulateReturns('alpha',()=>draft,()=>clock)};
}
test('day 20/21 and 21:00 cutoff use Cairo dates, not elapsed hours',()=>{
 const {runner,move,day}=fixture();
 move(-day);assert.equal(runner.counts().eligible,0);
 move(day-60000);assert.equal(runner.counts().eligible,0);
 move(60000);assert.equal(runner.counts().eligible,1);
 move(9*3600000);assert.equal(runner.counts().eligible,0);
 move(12*3600000);assert.equal(runner.counts().eligible,0);
 move(3*3600000);assert.equal(runner.counts().eligible,1);
});
test('overlapping proposals cannot duplicate the same visit even after edits',()=>{
 const {runner,draft}=fixture();
 const first=runner.prepare(),second=runner.prepare();
 assert.equal(first(),1);assert.equal(second(),0);assert.equal(first(),0);
 draft.revision='r2';assert.equal(runner.prepare()(),0);
});
test('recheck permission, active state, draft and receipt immediately before proposing',()=>{
 for(const change of [f=>f.member.optIn=false,f=>f.member.active=false,f=>f.draft.active=false,
  f=>f.sale.voided=true,f=>f.sale.status='cancelled',f=>f.draft.revision='edited',f=>f.move(10*3600000)]){
  const f=fixture(),run=f.runner.prepare();change(f);assert.equal(run(),0);
 }
});
test('new visit resets the interval, cancellation restores history, next cycle can run',()=>{
 const f=fixture(),run=f.runner.prepare(),today={...f.sale,id:'second',at:f.clock};
 f.draft.visits.push(today);assert.equal(run(),0);assert.equal(f.runner.counts().returning,1);
 today.voided=true;assert.equal(f.runner.counts().returning,0);assert.equal(f.runner.prepare()(),1);
 today.voided=false;f.move(21*f.day);assert.equal(f.runner.prepare()(),1);
});
test('foreign rows excluded, mixed snapshots and ambiguous memberships fail closed',()=>{
 const f=fixture();f.draft.members.push({...f.member,store:'beta'});
 f.draft.visits.push({...f.sale,store:'beta',at:f.clock});
 assert.equal(f.runner.counts().eligible,1);assert.equal(f.runner.counts().returning,0);
 f.draft.store='beta';assert.throws(()=>f.runner.prepare());
 f.draft.store='alpha';f.draft.members.push({...f.member});assert.throws(()=>f.runner.prepare());
});
test('unknown consent and void status cannot authorize proposals',()=>{
 const f=fixture();delete f.member.optIn;assert.equal(f.runner.prepare()(),0);
 f.member.optIn=true;delete f.sale.voided;assert.equal(f.runner.prepare()(),0);
 f.draft.minute=539;assert.throws(()=>f.runner.prepare());
});
