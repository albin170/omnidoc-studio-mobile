import { execFileSync } from 'node:child_process';
import path from 'node:path';

const scriptPath = path.resolve(process.cwd(), 'scripts', 'generate-auron-icons.py');
execFileSync('python', [scriptPath], { stdio: 'inherit' });
