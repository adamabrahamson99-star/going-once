import 'dotenv/config';
import { defineConfig } from 'prisma/config';

// Schema validation and client generation can run without a database URL.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
