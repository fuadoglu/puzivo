import {readFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {validateFoundation} from './foundation-validator.mjs';
const root=resolve(import.meta.dirname,'..');
const result=validateFoundation(p=>readFileSync(resolve(root,p),'utf8'),p=>!p.startsWith('/')&&!p.split('/').includes('..')&&existsSync(resolve(root,p)));
console.log(JSON.stringify(result,null,2));
if(result.errors.length)process.exitCode=1;
