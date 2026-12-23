import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';

const require = createRequire(import.meta.url);
export const { NextRequest } = require('next/server');

export function load(path, mocks = {}) {
    const { outputText } = ts.transpileModule(readFileSync(path, 'utf8'), {
        compilerOptions: { esModuleInterop: true, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    });
    const mod = { exports: {} };
    vm.runInNewContext(outputText, {
        module: mod, exports: mod.exports, Buffer, File, console, URL, Response, setInterval,
        process: { env: { PHOTO_UPLOAD_SECRET: 'synthetic-upload-test' } },
        require(name) {
            if (name === 'server-only') return {};
            if (name in mocks) return mocks[name];
            if (name.startsWith('./') || name.startsWith('@/lib/')) {
                const file = name.startsWith('./') ? join(dirname(path), name) : name.replace('@/', 'src/');
                if (file.endsWith('.json')) return JSON.parse(readFileSync(file, 'utf8'));
                return load(file + '.ts', mocks);
            }
            return require(name);
        },
    });
    return mod.exports;
}
