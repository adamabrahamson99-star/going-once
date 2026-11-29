import { parse } from 'csv-parse/sync';
import { z } from 'zod';
import type { PrismaClient } from '../generated/prisma/client.ts';

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const name = z.string().trim().min(1);
const item = z.strictObject({
  id: z.uuid().toLowerCase(),
  name,
  rating: z.number().int().min(0).max(100),
  active: z.boolean(),
});
const category = z.strictObject({ slug, name, active: z.boolean(), items: z.array(item) });
const pack = z.strictObject({ slug, name, active: z.boolean(), categories: z.array(category) });
const catalog = z.strictObject({ packs: z.array(pack) });
const normalize = (value: string) => value.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase();
export function parseCatalog(text: string, format: 'csv' | 'json') {
  if (format === 'json') return catalog.parse(JSON.parse(text));
  const header = ['pack_slug', 'category_slug', 'item_id', 'item_name', 'rating', 'active'];
  const rows: string[][] = parse(text, { bom: true, skip_empty_lines: true });
  if (JSON.stringify(rows.shift()) !== JSON.stringify(header)) throw Error('Unexpected CSV header');
  const packs = new Map<string, z.input<typeof pack>>();
  for (const [p, c, id, title, rating, active] of rows) {
    if (!p || !c || !/^\d+$/.test(rating ?? '') || !['true', 'false'].includes(active ?? ''))
      throw Error('Invalid CSV row');
    const parent = packs.get(p) ?? { slug: p, name: p, active: true, categories: [] };
    packs.set(p, parent);
    let group = parent.categories.find((g) => g.slug === c);
    if (!group) {
      group = { slug: c, name: c, active: true, items: [] };
      parent.categories.push(group);
    }
    group.items.push(item.parse({ id, name: title, rating: Number(rating), active: active === 'true' }));
  }
  return catalog.parse({ packs: [...packs.values()] });
}

export async function importCatalog(
  db: PrismaClient,
  text: string,
  format: 'csv' | 'json',
  version: string,
  dryRun = false,
) {
  name.parse(version);
  const data = parseCatalog(text, format);
  const ids = new Set<string>(),
    names = new Set<string>(),
    groups = new Set<string>(),
    parents = new Set<string>();
  function unique(set: Set<string>, key: string) {
    if (set.has(key)) throw Error('Duplicate catalog key: ' + key);
    set.add(key);
  }
  for (const p of data.packs) {
    unique(parents, p.slug);
    for (const c of p.categories) {
      unique(groups, p.slug + '/' + c.slug);
      for (const i of c.items) {
        unique(ids, i.id);
        unique(names, p.slug + '/' + c.slug + '/' + normalize(i.name));
      }
    }
  }
  const rollback = new Error('Dry run completed');
  try {
    await db.$transaction(
      async (tx) => {
        for (const p of data.packs) {
          const fields = { name: p.name, active: p.active };
          const parent =
            format === 'json'
              ? await tx.themePack.upsert({
                  where: { slug: p.slug },
                  create: { slug: p.slug, ...fields },
                  update: fields,
                })
              : await tx.themePack.findUniqueOrThrow({ where: { slug: p.slug } });
          for (const c of p.categories) {
            const where = { packId_slug: { packId: parent.id, slug: c.slug } };
            const fields = { name: c.name, active: c.active };
            const group =
              format === 'json'
                ? await tx.category.upsert({
                    where,
                    create: { packId: parent.id, slug: c.slug, ...fields },
                    update: fields,
                  })
                : await tx.category.findUniqueOrThrow({ where });
            for (const i of c.items) {
              const fields = {
                name: i.name,
                normalizedName: normalize(i.name),
                rating: i.rating,
                active: i.active,
                contentVersion: version,
              };
              const prior = await tx.item.findUnique({ where: { id: i.id }, select: { categoryId: true } });
              if (prior && prior.categoryId !== group.id) throw Error('Item ID belongs to another category');
              await tx.item.upsert({
                where: { id: i.id },
                create: { id: i.id, categoryId: group.id, ...fields },
                update: fields,
              });
            }
          }
        }
        if (dryRun) throw rollback;
      },
      { timeout: 120000, isolationLevel: 'Serializable' },
    );
  } catch (error) {
    if (error !== rollback) throw error;
  }
  return { packs: parents.size, categories: groups.size, items: ids.size, dryRun };
}
