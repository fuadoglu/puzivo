const taskStatuses = new Set(['NOT_STARTED', 'IN_PROGRESS', 'BLOCKED', 'VERIFIED']);
const checkStatuses = new Set(['NOT_VERIFIED', 'BLOCKED', 'VERIFIED']);
const methods = new Set(['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace']);
const evidencePath = /^reports\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.json$/;
const checkId = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function index(items, label, errors) {
  const entries = new Map();
  for (const item of items) {
    if (!item.id || entries.has(item.id)) errors.push(`duplicate/missing ${label} ${item.id}`);
    entries.set(item.id, item);
  }
  return entries;
}

function validateGraph(entries, edge, label, errors) {
  const active = new Set();
  const done = new Set();

  function visit(id) {
    if (active.has(id)) {
      errors.push(`cycle at ${id}`);
      return;
    }
    if (done.has(id) || !entries.has(id)) return;
    active.add(id);
    const dependencies = entries.get(id)[edge];
    if (!Array.isArray(dependencies) || new Set(dependencies).size !== dependencies.length) {
      errors.push(`invalid ${label} list ${id}`);
    } else {
      for (const dependency of dependencies) {
        if (!entries.has(dependency)) errors.push(`invalid ${label} ${id}:${dependency}`);
        visit(dependency);
      }
    }
    active.delete(id);
    done.add(id);
  }

  for (const id of entries.keys()) visit(id);
}

function validGitHubActions(reference) {
  return Boolean(reference) &&
    [reference.runId, reference.jobId].every(id => Number.isSafeInteger(id) && id > 0) &&
    [reference.jobName, reference.stepName].every(name => typeof name === 'string' && name.trim());
}

function gitHubActionsMatches(job, reference, revision, outcome) {
  const expected = outcome === 'PASS' ? 'success' : 'failure';
  if (!job || !Array.isArray(job.steps)) return false;
  const steps = job.steps.filter(step => step?.name === reference.stepName);
  return job.id === reference.jobId && job.run_id === reference.runId &&
    job.head_sha === revision && job.name === reference.jobName &&
    job.status === 'completed' && job.conclusion === expected &&
    steps.length === 1 && steps[0].status === 'completed' &&
    steps[0].conclusion === expected;
}

function createEvidenceValidator(read, exists, revisionInHistory, readGitHubJob, subjects, errors) {
  const cache = new Map();

  function readEvidence(path) {
    if (cache.has(path)) return cache.get(path);
    let report;
    try {
      report = JSON.parse(read(path));
    } catch {
      errors.push(`unreadable evidence ${path}`);
      cache.set(path, []);
      return [];
    }
    const checks = report?.checks;
    if (report?.version !== 1 || !/^[a-f0-9]{40}$/.test(report.revision) ||
        !/[^0\s]/.test(report.revision) || !report.environment?.trim?.() ||
        !Array.isArray(checks) || !checks.length) {
      errors.push(`invalid evidence report ${path}`);
      cache.set(path, []);
      return [];
    }
    if (!revisionInHistory(report.revision)) {
      errors.push(`evidence revision outside checkout history ${path}:${report.revision}`);
      cache.set(path, []);
      return [];
    }
    const valid = [];
    const ids = new Set();
    for (const check of checks) {
      const id = check?.id;
      if (typeof id !== 'string' || !checkId.test(id) || ids.has(id) ||
          !check.command?.trim?.() || !check.result?.trim?.() ||
          !Array.isArray(check.subjects) || !check.subjects.length ||
          new Set(check.subjects).size !== check.subjects.length ||
          check.subjects.some(subject => !subjects.has(subject)) ||
          !['PASS', 'FAIL', 'BLOCKED', 'NOT_VERIFIED'].includes(check.outcome) ||
          (check.outcome === 'PASS' ? check.exitCode !== 0
            : check.outcome === 'FAIL' ? !Number.isInteger(check.exitCode) || check.exitCode <= 0
              : check.exitCode !== null)) {
        errors.push(`invalid evidence check ${path}:${id}`);
        continue;
      }
      ids.add(id);
      const reference = check.githubActions;
      if (reference !== undefined) {
        if (!validGitHubActions(reference) || !['PASS', 'FAIL'].includes(check.outcome)) {
          errors.push(`invalid GitHub Actions evidence ${path}:${id}`);
          continue;
        }
        if (readGitHubJob && !gitHubActionsMatches(
          readGitHubJob(reference.jobId), reference, report.revision, check.outcome,
        )) {
          errors.push(`GitHub Actions evidence mismatch or unavailable ${path}:${id}`);
          continue;
        }
      }
      valid.push(check);
    }
    cache.set(path, valid);
    return valid;
  }

  return function validateEvidence(item, statuses, namedChecksRequired = false) {
    if (!statuses.has(item.status)) errors.push(`bad status ${item.id}`);
    const required = item.requiredChecks ?? [];
    const validRequired = Array.isArray(required) && new Set(required).size === required.length &&
      required.every(id => typeof id === 'string' && checkId.test(id));
    if (!validRequired || (namedChecksRequired && !required.length)) {
      errors.push(`invalid required checks ${item.id}`);
    }
    if (!Array.isArray(item.evidence) || new Set(item.evidence).size !== item.evidence.length) {
      errors.push(`invalid evidence list ${item.id}`);
      return;
    }
    const matching = [];
    for (const path of item.evidence) {
      if (typeof path !== 'string' || !evidencePath.test(path) || !exists(path)) {
        errors.push(`invalid evidence path ${item.id}:${path}`);
        continue;
      }
      const scoped = readEvidence(path).filter(check => check.subjects.includes(item.id));
      if (!scoped.length) errors.push(`evidence scope mismatch ${item.id}:${path}`);
      matching.push(...scoped);
    }
    if (item.status !== 'VERIFIED') return;
    const passed = new Set(matching.filter(check => check.outcome === 'PASS').map(check => check.id));
    if (!passed.size) errors.push(`missing evidence ${item.id}`);
    if (validRequired) {
      for (const id of required) {
        if (!passed.has(id) || matching.some(check => check.id === id && check.outcome !== 'PASS')) {
          errors.push(`required check not passed ${item.id}:${id}`);
        }
      }
    }
  };
}

function validateApi(api, requirements, errors) {
  const operations = new Set();
  for (const [path, item] of Object.entries(api.paths)) {
    for (const [method, operation] of Object.entries(item)) {
      if (!methods.has(method)) continue;
      const id = operation.operationId;
      if (!id || operations.has(id)) errors.push(`duplicate/missing operation ${path}:${method}`);
      operations.add(id);
      const trace = operation['x-requirements'];
      if (!Array.isArray(trace) || !trace.length || new Set(trace).size !== trace.length ||
          trace.some(requirement => !requirements.has(requirement))) {
        errors.push(`invalid operation requirements ${id}`);
      }
      if (!Object.keys(operation.responses ?? {}).some(code => /^2\d\d$/.test(code))) {
        errors.push(`missing success response ${id}`);
      }
      const parameters = [...(item.parameters ?? []), ...(operation.parameters ?? [])];
      for (const [, name] of path.matchAll(/\{([^}]+)\}/g)) {
        if (!parameters.some(p => p.in === 'path' && p.name === name && p.required)) {
          errors.push(`missing path parameter ${id}:${name}`);
        }
      }
      if (['post', 'put', 'patch', 'delete'].includes(method) &&
          !parameters.some(p => p.in === 'header' && p.name === 'Idempotency-Key' && p.required)) {
        errors.push(`missing idempotency key ${id}`);
      }
    }
  }

  function verifyRefs(node) {
    if (!node || typeof node !== 'object') return;
    if (Object.hasOwn(node, '$ref')) {
      const ref = node.$ref;
      const segments = typeof ref === 'string' && ref.startsWith('#/') ? ref.slice(2).split('/') : [];
      const target = segments.reduce((value, segment) => {
        const key = segment.replace(/~1/g, '/').replace(/~0/g, '~');
        return value && Object.hasOwn(value, key) ? value[key] : undefined;
      }, api);
      if (!segments.length || target === undefined) errors.push(`unresolved ref ${ref}`);
    }
    for (const value of Object.values(node)) verifyRefs(value);
  }
  verifyRefs(api);
  return operations.size;
}

export function validateFoundation(read, exists, revisionInHistory = () => true, readGitHubJob) {
  const errors = [];
  const requirements = index(JSON.parse(read('specs/requirements.json')).requirements, 'requirement', errors);
  const tasks = index(JSON.parse(read('tasks/registry.json')).tasks, 'task', errors);
  const tests = index(JSON.parse(read('quality/acceptance-tests.json')).tests, 'test', errors);
  const gates = index(JSON.parse(read('quality/gates.json')).gates, 'gate', errors);
  const evidence = createEvidenceValidator(
    read, exists, revisionInHistory, readGitHubJob,
    new Set([...tasks.keys(), ...tests.keys(), ...gates.keys()]), errors,
  );

  validateGraph(tasks, 'dependsOn', 'dependency', errors);
  validateGraph(gates, 'dependsOn', 'gate prerequisite', errors);

  for (const r of requirements.values()) {
    if (!taskStatuses.has(r.status)) errors.push(`bad status ${r.id}`);
    if (!r.shall || !r.acceptance || !exists(r.spec)) errors.push(`incomplete requirement ${r.id}`);
    const t = tasks.get(r.task);
    const a = tests.get(r.test);
    if (!t?.requirements?.includes(r.id) || !t.acceptanceTests?.includes(r.test) || a?.requirement !== r.id) {
      errors.push(`broken trace ${r.id}`);
    }
    if (t?.status === 'VERIFIED' && r.status !== 'VERIFIED') {
      errors.push(`stale requirement status ${r.id}`);
    }
    if (r.status === 'VERIFIED' && (t?.status !== 'VERIFIED' || a?.status !== 'VERIFIED')) {
      errors.push(`unverified trace ${r.id}`);
    }
  }
  for (const t of tasks.values()) {
    evidence(t, taskStatuses);
    if (!t.requirements?.length || !t.acceptanceTests?.length || !exists(t.spec)) errors.push(`incomplete task ${t.id}`);
    for (const r of t.requirements ?? []) {
      if (requirements.get(r)?.task !== t.id) errors.push(`bad task requirement ${t.id}:${r}`);
    }
    for (const a of t.acceptanceTests ?? []) {
      if (!tests.has(a) || !t.requirements?.includes(tests.get(a).requirement)) errors.push(`bad task test ${t.id}:${a}`);
      if (t.status === 'VERIFIED' && tests.get(a)?.status !== 'VERIFIED') errors.push(`acceptance not verified ${t.id}:${a}`);
    }
    for (const dependency of t.dependsOn ?? []) {
      if (t.status === 'VERIFIED' && tasks.get(dependency)?.status !== 'VERIFIED') {
        errors.push(`dependency not verified ${t.id}:${dependency}`);
      }
    }
    for (const gate of t.requiredGates ?? []) {
      if (!gates.has(gate) || (t.status === 'VERIFIED' && gates.get(gate).status !== 'VERIFIED')) {
        errors.push(`required gate not verified ${t.id}:${gate}`);
      }
    }
  }
  for (const a of tests.values()) {
    evidence(a, checkStatuses);
    if (requirements.get(a.requirement)?.test !== a.id || !a.criteria) errors.push(`orphan test ${a.id}`);
  }

  const expectedGates = Array.from({ length: 9 }, (_, i) => `G${i}`);
  if (gates.size !== expectedGates.length || expectedGates.some(id => !gates.has(id))) errors.push('expected G0 through G8');
  for (const g of gates.values()) {
    evidence(g, checkStatuses, true);
    if (!g.criteria?.length) errors.push(`empty gate ${g.id}`);
    for (const d of g.dependsOn ?? []) {
      if (g.status === 'VERIFIED' && gates.get(d)?.status !== 'VERIFIED') errors.push(`gate prerequisite not verified ${g.id}:${d}`);
    }
    for (const phase of g.phases ?? []) {
      const phaseTasks = [...tasks.values()].filter(t => t.phase === phase);
      if (!phaseTasks.length) errors.push(`unknown gate phase ${phase}`);
      const requiredTasks = phaseTasks.filter(t => g.id !== 'G8' || t.id !== 'P15-002');
      if (g.status === 'VERIFIED' && requiredTasks.some(t => t.status !== 'VERIFIED')) {
        errors.push(`gate dependency ${g.id}:${phase}`);
      }
    }
  }

  const operations = validateApi(JSON.parse(read('contracts/openapi.json')), requirements, errors);
  return { errors, requirements: requirements.size, tasks: tasks.size, tests: tests.size, gates: gates.size, operations };
}
