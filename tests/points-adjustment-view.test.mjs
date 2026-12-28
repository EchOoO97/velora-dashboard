import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {hardenPointsAdjustment} from '../scripts/store-points-adjustment.mjs';
const source=readFileSync(new URL('../store-dashboard.html',import.meta.url),'utf8');
const start=' async points(host,call){',end=' async rewards(';
test('points compiler preserves every byte outside the original points view',()=>{
 const a=source.indexOf(start),b=source.indexOf(end,a),out=hardenPointsAdjustment(source);
 assert.equal(out.slice(0,a),source.slice(0,a));assert.equal(out.slice(out.indexOf(end)),source.slice(b));
 assert.ok(out.includes("call('manage-points-adjustment'"));assert.ok(!out.includes('call("adjust-customer-points"'));
 for(const s of out.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))if(s[1].trim())assert.doesNotThrow(()=>new Function(s[1]));
});
test('points compiler rejects missing, duplicate and already compiled boundaries',()=>{
 assert.throws(()=>hardenPointsAdjustment(source.replace(start,' async removedPoints(host,call){')),/boundary/);
 assert.throws(()=>hardenPointsAdjustment(source+start),/boundary/);
 assert.throws(()=>hardenPointsAdjustment(hardenPointsAdjustment(source)),/boundary/);
});
test('unexpected legacy adjustment endpoint fails closed instead of silently replacing it',()=>{
 assert.throws(()=>hardenPointsAdjustment(source.replace('call("adjust-customer-points"','call("different-adjustment"')),/boundary/);
});
