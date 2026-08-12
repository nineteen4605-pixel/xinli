import { spawn } from 'child_process';

const child = spawn('npx', ['tsx', 'server.ts']);

child.stdout.on('data', data => console.log('STDOUT:', data.toString()));
child.stderr.on('data', data => console.log('STDERR:', data.toString()));

setTimeout(() => {
  child.kill();
  console.log('Done after 4s');
  process.exit(0);
}, 4000);
