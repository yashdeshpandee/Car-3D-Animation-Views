/** Installs all three services. Usage: npm run setup */
import crypto from 'node:crypto';
import { dir, fs, npm, python, root, run, spawnSync, windows } from './shared.mjs';

const env = `${root}/.env`;
if (!fs.existsSync(env)) {
  const template = fs.readFileSync(`${root}/.env.example`, 'utf8');
  fs.writeFileSync(env, template.replace('change-me', crypto.randomBytes(24).toString('hex')));
  console.log('Created .env with a random INTERNAL_API_KEY');
}
run(...npm(['ci']), dir('frontend'));
run(...npm(['ci']), dir('api-server'));

if (!fs.existsSync(python)) {
  const candidates = windows ? [['py', ['-3']], ['python', []]] : [['python3', []], ['python', []]];
  const found = candidates.find(([c, a]) => spawnSync(c, [...a, '-c', 'import sys; sys.exit(sys.version_info < (3, 10))']).status === 0);
  if (!found) {
    console.error('\nPython 3.10 or newer is required: https://www.python.org/downloads/');
    process.exit(1);
  }
  run(found[0], [...found[1], '-m', 'venv', '.venv'], dir('config-service'));
}
run(python, ['-m', 'pip', 'install', '-q', '-r', 'requirements-dev.txt'], dir('config-service'));
console.log('\nReady. Start everything with: npm run dev');
