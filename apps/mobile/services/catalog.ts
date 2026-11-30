import { useEffect, useState } from 'react';
import { catalogSchema, type Catalog } from '@going-once/shared';

let cached: Catalog | null = null;

/** Theme packs and category names for the lobby picker. Names only; the server never sends items here. */
export function useCatalog(api: string) {
  const [catalog, setCatalog] = useState<Catalog | null>(cached);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (cached || !api) return;
    let live = true;
    fetch(api.replace(/\/$/, '') + '/catalog/packs')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((body) => {
        cached = catalogSchema.parse(body);
        if (live) setCatalog(cached);
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [api]);
  return { catalog, failed };
}

/** A readable name for a pack slug when the catalog has not loaded. */
export function packLabel(slug: string, catalog: Catalog | null) {
  return (
    catalog?.packs.find((p) => p.slug === slug)?.name ??
    slug.replace(/-/g, ' & ').replace(/\b\w/g, (c) => c.toUpperCase())
  );
}
