import { dir, npm, python, run } from './shared.mjs';

run(...npm(['test']), dir('frontend'));
run(...npm(['test']), dir('api-server'));
run(python, ['-m', 'pytest', '-q'], dir('config-service'));
