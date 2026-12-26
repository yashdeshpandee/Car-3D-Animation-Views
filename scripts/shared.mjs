import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const windows = process.platform === 'win32';
export const dir = (name) => path.join(root, name);
export const python = path.join(dir('config-service'), '.venv', windows ? 'Scripts/python.exe' : 'bin/python');
export const npm = (args) => (windows ? ['cmd.exe', ['/c', 'npm', ...args]] : ['npm', args]);

export function run(command, args, cwd, env = process.env) {
  console.log(`\n> ${command} ${args.join(' ')}`);
  const r = spawnSync(command, args, { cwd, stdio: 'inherit', env });
  if (r.status !== 0) {
    console.error(`\nFailed: ${command} ${args.join(' ')}`);
    process.exit(r.status || 1);
  }
}
export { fs, spawn, spawnSync };
