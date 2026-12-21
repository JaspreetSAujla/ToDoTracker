import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const srcDir = fileURLToPath(new URL('../../src/', import.meta.url));

/** Order used by Node tests that only need data modules (no DOM). */
export const CORE_SCRIPTS = [
  'js/constants.js',
  'js/validation.js',
  'js/storage.js',
  'js/store.js',
];

/**
 * Run the app's classic browser scripts in Node's global context so tests
 * exercise the same files the browser loads from index.html.
 */
export function loadTracker(scripts = CORE_SCRIPTS) {
  delete globalThis.TodoTracker;
  for (const script of scripts) {
    const file = path.join(srcDir, script);
    vm.runInThisContext(fs.readFileSync(file, 'utf8'), { filename: file });
  }
  return globalThis.TodoTracker;
}

export { srcDir };
