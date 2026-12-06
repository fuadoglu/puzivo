import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {validateFoundation} from './foundation-validator.mjs';
import {generate,swap,solve,joined} from '../specs/reference-engine.mjs';
const root=resolve(import.meta.dirname,'..');const read=p=>readFileSync(resolve(root,p),'utf8');const exists=p=>existsSync(resolve(root,p));
test('registry is structurally valid',()=>assert.deepEqual(validateFoundation(read,exists).errors,[]));
test('reject broken trace and cyclic graph',()=>{const bad=JSON.parse(read('tasks/registry.json'));bad.tasks[0].dependsOn=[bad.tasks[0].id];bad.tasks[0].requirements=['UNKNOWN'];const r=validateFoundation(p=>p==='tasks/registry.json'?JSON.stringify(bad):read(p),exists);assert.ok(r.errors.length>=2);});
test('reject unearned verification', () => {
  const registry = JSON.parse(read('tasks/registry.json'));
  const candidate = registry.tasks.find(task => task.id === 'P01-002');
  candidate.status = 'VERIFIED';
  candidate.evidence = [];
  const result = validateFoundation(
    path => path === 'tasks/registry.json' ? JSON.stringify(registry) : read(path),
    exists,
  );
  assert.ok(result.errors.includes('missing evidence P01-002'));
});
test('a verified task cannot leave a stale requirement status', () => {
  const catalog = JSON.parse(read('specs/requirements.json'));
  const requirement = catalog.requirements.find(item => item.id === 'PUZ-FOUND-004');
  requirement.status = 'BLOCKED';
  const result = validateFoundation(
    path => path === 'specs/requirements.json' ? JSON.stringify(catalog) : read(path),
    exists,
  );
  assert.ok(result.errors.includes('stale requirement status PUZ-FOUND-004'));
});
test('the history audit rejects a well-formed report from an unavailable revision', () => {
  const task = JSON.parse(read('tasks/registry.json')).tasks.find(item => item.id === 'P01-002');
  const path = task.evidence[0];
  const manifest = JSON.parse(read(path));
  const result = validateFoundation(read, exists, revision => revision !== manifest.revision);
  assert.ok(result.errors.includes(`evidence revision outside checkout history ${path}:${manifest.revision}`));
  assert.ok(result.errors.includes('missing evidence P01-002'));
});

test('the GitHub audit binds evidence to the job, run, revision and executed step', () => {
  const path = 'reports/verification/p11-local-photo-android-2026-12-06.json';
  const report = JSON.parse(read(path));
  const [check] = report.checks;
  const { jobId, runId, jobName, stepName } = check.githubActions;
  const step = { name: stepName, status: 'completed', conclusion: 'success' };
  const job = {
    id: jobId,
    run_id: runId,
    name: jobName,
    head_sha: report.revision,
    status: 'completed',
    conclusion: 'success',
    steps: [step],
  };
  const errorsForEvidence = metadata => validateFoundation(
    read, exists, undefined, id => id === jobId ? metadata : undefined,
  ).errors.filter(error => error.includes(path));
  assert.deepEqual(errorsForEvidence(job), []);
  const expectedError = `GitHub Actions evidence mismatch or unavailable ${path}:${check.id}`;
  for (const metadata of [
    undefined,
    { ...job, id: jobId + 1 },
    { ...job, run_id: runId + 1 },
    { ...job, name: 'ios first-play' },
    { ...job, head_sha: 'a'.repeat(40) },
    { ...job, status: 'in_progress' },
    { ...job, conclusion: 'failure' },
    { ...job, steps: [] },
    { ...job, steps: [step, step] },
    { ...job, steps: [{ ...step, conclusion: 'failure' }] },
  ]) {
    assert.ok(errorsForEvidence(metadata).includes(expectedError));
  }

  check.githubActions.jobId = String(jobId);
  const malformed = validateFoundation(
    name => name === path ? JSON.stringify(report) : read(name),
    exists,
  );
  assert.ok(malformed.errors.includes(`invalid GitHub Actions evidence ${path}:${check.id}`));
});
test('golden vectors',()=>{for(const v of JSON.parse(read('specs/generator-vectors.json')).vectors)assert.deepEqual(generate(v.n,v.seed),v.board);});
test('100k reference permutation and constructive solvability cases',()=>{const grids=[6,12,24,35,54,96];for(let i=1;i<=100000;i++){const n=grids[i%grids.length];const b=generate(n,i);assert.equal(new Set(b).size,n);assert.ok(!b.every((v,j)=>v===j));const s=solve(b);assert.ok(s.board.every((v,j)=>v===j));assert.ok(s.moves.length<n);assert.deepEqual(swap(swap(b,0,1),0,1),b);}});
test('adjacency no wrap',()=>{assert.ok(joined([0,1,2,3,4,5],2,0,1));assert.ok(!joined([0,1,2,3,4,5],2,1,2));assert.deepEqual(swap([0,1],0,3),[0,1]);});

import {groupSwap,ledgerStep,leaguePoints} from '../specs/reference-domain.mjs';
test('group swaps conserve permutation and reject overlap',()=>{const b=[0,1,4,5,2,3];assert.deepEqual(groupSwap(b,2,0,4),{board:[2,3,4,5,0,1],cost:2});assert.equal(groupSwap(b,2,0,1).cost,0);for(let i=1;i<=20000;i++){const b=generate(24,i);const r=groupSwap(b,4,i%24,(i*13+3)%24);assert.equal(new Set(r.board).size,24);assert.equal(r.board.filter((v,j)=>v!==b[j]).length,r.cost*2);}});
test('reference ad reservation invariant and reconciliation',()=>{for(let i=0;i<10000;i++){let s={budget:100,spent:0,reserved:0,decisions:{}};for(let j=0;j<20;j++){s=ledgerStep(s,{id:'d'+(j%7),type:['reserve','settle','release'][(i+j*7)%3],amount:(i+j*11)%67,eligible:true,verified:true});assert.ok(s.spent>=0&&s.reserved>=0&&s.spent+s.reserved<=s.budget);assert.equal(Object.values(s.decisions).filter(d=>d.state==='reserved').reduce((a,d)=>a+d.amount,0),s.reserved);}}});
test('integer scoring boundaries',()=>{assert.equal(leaguePoints(100,50),1000);assert.equal(leaguePoints(100,200),500);assert.equal(leaguePoints(100,300),333);assert.throws(()=>leaguePoints(0,1));});
test('all API operations reference actual product requirements',()=>{const api=JSON.parse(read('contracts/openapi.json'));const ids=new Set(JSON.parse(read('specs/requirements.json')).requirements.map(x=>x.id));for(const methods of Object.values(api.paths))for(const op of Object.values(methods)){assert.ok(op['x-requirements']?.length);assert.ok(op['x-requirements'].every(x=>ids.has(x)));}});

test('verification requires scoped passing evidence for every named check', () => {
  const catalog = JSON.parse(read('quality/acceptance-tests.json'));
  const acceptance = catalog.tests.find(item => item.id === 'AT-FOUND-004');
  const path = 'reports/test/native.json';
  acceptance.status = 'VERIFIED';
  acceptance.evidence = [path];
  const manifest = {
    version: 1,
    revision: 'a'.repeat(40),
    environment: 'synthetic validator fixture',
    checks: [
      { id: 'ios-dev-build', command: 'build iOS', result: 'ok', outcome: 'PASS', exitCode: 0, subjects: [acceptance.id] },
      { id: 'android-dev-build', command: 'build Android', result: 'blocked', outcome: 'BLOCKED', exitCode: null, subjects: [acceptance.id] },
    ],
  };
  const validate = () => validateFoundation(file => ({
    'quality/acceptance-tests.json': JSON.stringify(catalog),
    [path]: JSON.stringify(manifest),
  })[file] ?? read(file), file => file === path || exists(file)).errors;
  assert.ok(validate().includes('required check not passed AT-FOUND-004:android-dev-build'));
  manifest.checks[1].outcome = 'PASS';
  manifest.checks[1].exitCode = 0;
  manifest.checks[1].subjects = ['G1'];
  assert.ok(validate().includes('required check not passed AT-FOUND-004:android-dev-build'));
  manifest.checks[1].subjects = [acceptance.id];
  assert.deepEqual(validate(), []);
  acceptance.evidence = ['docs/INDEX.md'];
  assert.ok(validate().some(error => error.startsWith('invalid evidence path')));
});

test('G1 blocks on native evidence and G8 depends on pre-release gates', () => {
  const gateCatalog = JSON.parse(read('quality/gates.json'));
  const taskCatalog = JSON.parse(read('tasks/registry.json'));
  const verification = gateCatalog.gates.find(item => item.id === 'G1');
  const release = gateCatalog.gates.find(item => item.id === 'G8');
  const reportPath = 'reports/test/g1.json';
  const nativeChecks = ['ios-dev-build', 'android-dev-build'];

  verification.status = 'VERIFIED';
  verification.evidence = [reportPath];
  release.status = 'VERIFIED';
  gateCatalog.gates.find(item => item.id === 'G7').status = 'NOT_VERIFIED';
  taskCatalog.tasks.find(item => item.id === 'P01-003').status = 'BLOCKED';
  const manifest = {
    version: 1,
    revision: 'a'.repeat(40),
    environment: 'synthetic G1 validator fixture',
    checks: verification.requiredChecks.map(id => ({
      id,
      command: 'run fixture check',
      result: 'fixture status',
      outcome: nativeChecks.includes(id) ? 'BLOCKED' : 'PASS',
      exitCode: nativeChecks.includes(id) ? null : 0,
      subjects: ['G1'],
    })),
  };
  const validate = () => validateFoundation(file => ({
    'quality/gates.json': JSON.stringify(gateCatalog),
    'tasks/registry.json': JSON.stringify(taskCatalog),
    [reportPath]: JSON.stringify(manifest),
  })[file] ?? read(file), file => file === reportPath || exists(file)).errors;

  const errors = validate();
  for (const id of nativeChecks) {
    assert.ok(verification.requiredChecks.includes(id));
    assert.ok(errors.includes(`required check not passed G1:${id}`));
  }
  assert.ok(errors.includes('gate dependency G1:P01'));
  assert.ok(errors.includes('gate prerequisite not verified G8:G7'));
  assert.equal(release.dependsOn.length, 8);
  for (const check of manifest.checks) {
    check.outcome = 'PASS';
    check.exitCode = 0;
  }
  const withNativeEvidence = validate();
  assert.ok(withNativeEvidence.includes('gate dependency G1:P01'));
  assert.ok(!withNativeEvidence.some(error => error.startsWith('required check not passed G1:')));
  assert.deepEqual(taskCatalog.tasks.find(item => item.id === 'P02-001').dependsOn, ['P01-001']);
  assert.deepEqual(taskCatalog.tasks.find(item => item.id === 'P15-002').requiredGates, ['G8']);
});

test('OpenAPI requires actual requirement references and mutation idempotency', () => {
  const api = JSON.parse(read('contracts/openapi.json'));
  const write = api.paths['/ads/events'].post;
  write['x-requirements'] = ['UNKNOWN'];
  write.parameters = [];
  const result = validateFoundation(file => file === 'contracts/openapi.json' ? JSON.stringify(api) : read(file), exists);
  assert.ok(result.errors.includes('invalid operation requirements recordAdEvent'));
  assert.ok(result.errors.includes('missing idempotency key recordAdEvent'));
});
