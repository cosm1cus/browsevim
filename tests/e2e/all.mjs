// Runs both Chromium suites side by side, each in its own browser and profile.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const run = (file) =>
  new Promise((resolve) => {
    let out = '';
    const p = spawn(process.execPath, [fileURLToPath(new URL(file, import.meta.url)), ...process.argv.slice(2)]);
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (out += d));
    p.on('close', (code) => {
      console.log(`── ${file}\n${out}`);
      resolve(code);
    });
  });

const codes = await Promise.all([run('run.mjs'), run('features.mjs')]);
process.exitCode = codes.some(Boolean) ? 1 : 0;
