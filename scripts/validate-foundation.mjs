import { spawnSync } from 'node:child_process';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { validateFoundation } from './foundation-validator.mjs';

const root = realpathSync(resolve(import.meta.dirname, '..'));
function isRepositoryFile(path) {
  if (typeof path !== 'string' || isAbsolute(path) || path.split('/').includes('..')) return false;
  try {
    const resolved = realpathSync(resolve(root, path));
    const source = relative(root, resolved);
    return source !== '..' && !source.startsWith(`..${sep}`) && statSync(resolved).isFile();
  } catch {
    return false;
  }
}

const checkedRevisions = new Map();
function revisionInHistory(revision) {
  if (!checkedRevisions.has(revision)) {
    const check = spawnSync('git', ['merge-base', '--is-ancestor', revision, 'HEAD'], {
      cwd: root,
      stdio: 'ignore',
    });
    checkedRevisions.set(revision, check.status === 0);
  }
  return checkedRevisions.get(revision);
}

const checkHistory = process.argv.includes('--verify-evidence-history');
const checkGitHub = process.argv.includes('--verify-github-evidence');
const checkedGitHubJobs = new Map();
function readGitHubJob(jobId) {
  if (!checkedGitHubJobs.has(jobId)) {
    const check = spawnSync('gh', [
      'api', '--hostname', 'github.com', `repos/fuadoglu/puzivo/actions/jobs/${jobId}`,
    ], {
      encoding: 'utf8',
      env: { ...process.env, GH_PROMPT_DISABLED: '1' },
      timeout: 10_000,
    });
    let job;
    if (check.status === 0) {
      try {
        job = JSON.parse(check.stdout);
      } catch {
        // A non-JSON response is unavailable evidence.
      }
    }
    checkedGitHubJobs.set(jobId, job);
  }
  return checkedGitHubJobs.get(jobId);
}

const result = validateFoundation(
  path => readFileSync(resolve(root, path), 'utf8'),
  isRepositoryFile,
  checkHistory ? revisionInHistory : undefined,
  checkGitHub ? readGitHubJob : undefined,
);
if (checkHistory) result.checkedEvidenceRevisions = checkedRevisions.size;
if (checkGitHub) result.checkedGitHubJobs = checkedGitHubJobs.size;
console.log(JSON.stringify(result, null, 2));
if (result.errors.length) process.exitCode = 1;
