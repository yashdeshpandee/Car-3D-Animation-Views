/** Runs all three services with reload. Usage: npm run dev */
import { dir, fs, python, root, spawn } from './shared.mjs';

if (!fs.existsSync(python) || !fs.existsSync(`${dir('frontend')}/node_modules`)) {
  console.error('Run "npm run setup" first.');
  process.exit(1);
}
if (fs.existsSync(`${root}/.env`)) process.loadEnvFile(`${root}/.env`);
const pyPort = new URL(process.env.CONFIG_SERVICE_URL || 'http://127.0.0.1:8000').port || '8000';

const services = [
  ['python', 35, python, ['-m', 'uvicorn', 'app.main:app', '--reload', '--port', pyPort], 'config-service'],
  ['api', 36, process.execPath, ['--watch', 'src/server.js'], 'api-server'],
  ['web', 34, process.execPath, ['node_modules/vite/bin/vite.js'], 'frontend'],
];
const env = { ...process.env, API_PROXY_TARGET: process.env.API_PROXY_TARGET || `http://127.0.0.1:${process.env.PORT || 4000}` };
let stopping = false;
const children = services.map(([name, color, command, args, folder]) => {
  const child = spawn(command, args, { cwd: dir(folder), env, stdio: ['ignore', 'pipe', 'pipe'] });
  const print = (chunk) => {
    for (const line of String(chunk).split('\n')) if (line.trim()) console.log(`\x1b[${color}m${name.padEnd(6)}\x1b[0m ${line}`);
  };
  child.stdout.on('data', print);
  child.stderr.on('data', print);
  child.on('exit', (code) => {
    if (stopping) return;
    console.error(`${name} stopped (exit code ${code}). Shutting down the others.`);
    stop(1);
  });
  return child;
});
function stop(code) {
  if (stopping) return;
  stopping = true;
  for (const c of children) c.kill();
  setTimeout(() => process.exit(code), 500);
}
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
