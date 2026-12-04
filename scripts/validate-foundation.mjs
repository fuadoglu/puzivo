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

const result = validateFoundation(path => readFileSync(resolve(root, path), 'utf8'), isRepositoryFile);
console.log(JSON.stringify(result, null, 2));
if (result.errors.length) process.exitCode = 1;
