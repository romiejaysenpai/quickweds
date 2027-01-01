import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

// Exercise the real registry in the existing VM-based TypeScript unit harnesses.
const dependencies = Object.fromEntries(['pixaro-framer-designs', 'pixaro-canva-designs', 'editorial-cinematic-designs', 'istudio-designs', 'cinematic-world-designs'].map(name => [
  `./${name}.json`, { default: JSON.parse(fs.readFileSync(new URL(`../../src/lib/${name}.json`, import.meta.url), 'utf8')) },
]));
const immersive = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../../src/lib/immersive-invitations.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { module: immersive, exports: immersive.exports });
dependencies['./immersive-invitations'] = immersive.exports;
const loaded = { exports: {} };
const code = ts.transpileModule(fs.readFileSync(new URL('../../src/lib/cinematic-invitations.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
vm.runInNewContext(code, { module: loaded, exports: loaded.exports, require: name => {
  if (!(name in dependencies)) throw new Error(`Unexpected cinematic registry dependency: ${name}`);
  return dependencies[name];
} });
export const cinematicRegistry = loaded.exports;
