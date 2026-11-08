import { build } from 'esbuild';

build({
  entryPoints: ['server.ts'],
  outfile: 'dist/server.cjs',
  platform: 'node',
  format: 'cjs',
  target: 'node18',
  bundle: true,
  packages: 'external',
  external: [
    'vite',
    'express',
    '@prisma/client',
    'bcryptjs',
    'jsonwebtoken',
    'cors',
    'dotenv',
    'multer',
    '@google/genai'
  ],
  sourcemap: true,
}).catch((err) => {
  console.error('esbuild failed:', err);
  process.exit(1);
});

