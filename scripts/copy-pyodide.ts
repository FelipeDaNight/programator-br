/**
 * Copia os arquivos do Pyodide (Python em WebAssembly) de node_modules para
 * public/pyodide, de onde o jogo os serve. Roda no `postinstall` e no
 * `prebuild`; a pasta não vai para o git.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const source = join(root, 'node_modules/pyodide');
const target = join(root, 'public/pyodide');
const FILES = [
  'pyodide.mjs',
  'pyodide.asm.mjs',
  'pyodide.asm.wasm',
  'python_stdlib.zip',
  'pyodide-lock.json',
];

const { version } = JSON.parse(readFileSync(join(source, 'package.json'), 'utf8')) as {
  version: string;
};
const stamp = join(target, 'VERSION');
if (existsSync(stamp) && readFileSync(stamp, 'utf8') === version) {
  console.log(`✔ Pyodide ${version} já está em public/pyodide.`);
} else {
  mkdirSync(target, { recursive: true });
  for (const file of FILES) copyFileSync(join(source, file), join(target, file));
  writeFileSync(stamp, version);
  console.log(`✔ Pyodide ${version} copiado para public/pyodide.`);
}
