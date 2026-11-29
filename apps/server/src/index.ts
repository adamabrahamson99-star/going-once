import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { z } from 'zod';
import { PrismaClient } from './generated/prisma/client.ts';
import { multiplayer } from './multiplayer.ts';

const config = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  HOST: z.string().min(1).default('127.0.0.1'),
  ALLOWED_ORIGINS: z.string().default(''),
  EMPTY_LOBBY_TTL_MS: z.coerce.number().int().positive().default(1800000),
  GAME_RECOVERY_TTL_MS: z.coerce.number().int().positive().default(86400000),
  SESSION_TTL_MS: z.coerce.number().int().positive().max(2147483647).default(86400000),
  SESSION_TOKEN_PEPPER: z.string().min(32).optional(),
  PORT: z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(1).max(65535)).default(3000),
}).safeParse(process.env);

if (!config.success) {
  const invalidKeys = config.error.issues.map((issue) => issue.path.join('.'));
  console.error('Invalid server configuration:', invalidKeys.join(', '));
  process.exit(1);
}

const { DATABASE_URL, HOST, PORT } = config.data;
const database = new PrismaClient({
  adapter: new PrismaPg({ connectionString: DATABASE_URL, connectionTimeoutMillis: 2000, query_timeout: 2000 }),
});

const network = await multiplayer(database, {
  origins: config.data.ALLOWED_ORIGINS.split(',').map(s => s.trim()).filter(Boolean),
  retention: { idleMs: config.data.EMPTY_LOBBY_TTL_MS, recoveryMs: config.data.GAME_RECOVERY_TTL_MS },
  sessionTtlMs: config.data.SESSION_TTL_MS,
  ...(config.data.SESSION_TOKEN_PEPPER && { pepper: config.data.SESSION_TOKEN_PEPPER }),
});

const server = network.server.listen(PORT, HOST, () => {
  console.info(`Going Once server listening on port ${PORT}`);
});

server.on('error', async () => {
  console.error('Going Once server could not listen');
  process.exitCode = 1;
  await database.$disconnect();
});

async function shutdown() {
  await network.close();
  await database.$disconnect();
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
