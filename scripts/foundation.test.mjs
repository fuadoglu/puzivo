import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {validateFoundation} from './foundation-validator.mjs';
import {generate,swap,solve,joined} from '../specs/reference-engine.mjs';
const root=resolve(import.meta.dirname,'..');const read=p=>readFileSync(resolve(root,p),'utf8');const exists=p=>existsSync(resolve(root,p));
test('registry is structurally valid',()=>assert.deepEqual(validateFoundation(read,exists).errors,[]));
test('reject broken trace and cyclic graph',()=>{const bad=JSON.parse(read('tasks/registry.json'));bad.tasks[0].dependsOn=[bad.tasks[0].id];bad.tasks[0].requirements=['UNKNOWN'];const r=validateFoundation(p=>p==='tasks/registry.json'?JSON.stringify(bad):read(p),exists);assert.ok(r.errors.length>=2);});
test('reject unearned verification',()=>{const bad=JSON.parse(read('tasks/registry.json'));bad.tasks[1].status='VERIFIED';const r=validateFoundation(p=>p==='tasks/registry.json'?JSON.stringify(bad):read(p),exists);assert.ok(r.errors.some(x=>x.includes('missing evidence')));});
test('golden vectors',()=>{for(const v of JSON.parse(read('specs/generator-vectors.json')).vectors)assert.deepEqual(generate(v.n,v.seed),v.board);});
test('100k reference permutation and constructive solvability cases',()=>{const grids=[6,12,24,35,54,96];for(let i=1;i<=100000;i++){const n=grids[i%grids.length];const b=generate(n,i);assert.equal(new Set(b).size,n);assert.ok(!b.every((v,j)=>v===j));const s=solve(b);assert.ok(s.board.every((v,j)=>v===j));assert.ok(s.moves.length<n);assert.deepEqual(swap(swap(b,0,1),0,1),b);}});
test('adjacency no wrap',()=>{assert.ok(joined([0,1,2,3,4,5],2,0,1));assert.ok(!joined([0,1,2,3,4,5],2,1,2));assert.deepEqual(swap([0,1],0,3),[0,1]);});

import {groupSwap,ledgerStep,leaguePoints} from '../specs/reference-domain.mjs';
test('group swaps conserve permutation and reject overlap',()=>{const b=[0,1,4,5,2,3];assert.deepEqual(groupSwap(b,2,0,4),{board:[2,3,4,5,0,1],cost:2});assert.equal(groupSwap(b,2,0,1).cost,0);for(let i=1;i<=20000;i++){const b=generate(24,i);const r=groupSwap(b,4,i%24,(i*13+3)%24);assert.equal(new Set(r.board).size,24);assert.equal(r.board.filter((v,j)=>v!==b[j]).length,r.cost*2);}});
test('reference ad reservation invariant and reconciliation',()=>{for(let i=0;i<10000;i++){let s={budget:100,spent:0,reserved:0,decisions:{}};for(let j=0;j<20;j++){s=ledgerStep(s,{id:'d'+(j%7),type:['reserve','settle','release'][(i+j*7)%3],amount:(i+j*11)%67,eligible:true,verified:true});assert.ok(s.spent>=0&&s.reserved>=0&&s.spent+s.reserved<=s.budget);assert.equal(Object.values(s.decisions).filter(d=>d.state==='reserved').reduce((a,d)=>a+d.amount,0),s.reserved);}}});
test('integer scoring boundaries',()=>{assert.equal(leaguePoints(100,50),1000);assert.equal(leaguePoints(100,200),500);assert.equal(leaguePoints(100,300),333);assert.throws(()=>leaguePoints(0,1));});
test('all API operations reference actual product requirements',()=>{const api=JSON.parse(read('contracts/openapi.json'));const ids=new Set(JSON.parse(read('specs/requirements.json')).requirements.map(x=>x.id));for(const methods of Object.values(api.paths))for(const op of Object.values(methods)){assert.ok(op['x-requirements']?.length);assert.ok(op['x-requirements'].every(x=>ids.has(x)));}});
