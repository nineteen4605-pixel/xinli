import { build } from 'esbuild';

build({
  entryPoints: ['server.ts'],
  outfile: 'dist/server.cjs',
  platform: 'node',
  format: 'cjs',
  target: 'node18',
  bundle: true,
  external: ['express', 'better-sqlite3', 'bcryptjs', 'jsonwebtoken', 'cors', '@prisma/client', 'multer'],
}).catch(() => process.exit(1));
