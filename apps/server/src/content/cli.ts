import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.ts';
import { importCatalog } from './import.ts';

const { values } = parseArgs({
  options: { file: { type: 'string' }, version: { type: 'string' }, 'dry-run': { type: 'boolean' } },
});
const format = values.file?.split('.').at(-1)?.toLowerCase();
if (!values.file || !values.version || (format !== 'csv' && format !== 'json') || !process.env.DATABASE_URL)
  throw Error('Provide DATABASE_URL, --file <csv or json> and --version <version>');
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
try {
  console.log(
    await importCatalog(db, await readFile(values.file, 'utf8'), format, values.version, values['dry-run']),
  );
} finally {
  await db.$disconnect();
}
