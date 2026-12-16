import { useEffect, useMemo, useState } from "react";
import { ensureScriptConverter, scriptQueryVariants } from "../locale/scriptMode.js";
import { getAllFigures, getCoreBundle } from "../xuanshi/dataService";
import { fetchDianjiCatalog } from "./dianjiClient";
import {
  buildEntityMatcher,
  entitySurfaces,
  listUserTerms,
  mutedWords,
  subscribeUserTerms,
  type DianjiEntityMatcher,
  type DianjiEntitySourceBook,
  type DianjiEntitySourceFigure,
  type DianjiEntitySourceTerm,
  type DianjiUserTerm,
} from "./dianjiEntities";

export interface DianjiEntitySources {
  books: DianjiEntitySourceBook[];
  figures: DianjiEntitySourceFigure[];
  terms: DianjiEntitySourceTerm[];
}

export interface DianjiEntityIndexState {
  matcher: DianjiEntityMatcher | null;
  books: DianjiEntitySourceBook[];
  user: DianjiUserTerm[];
  ready: boolean;
}

const FIGURE_CAP = 500;
let sourcesPromise: Promise<DianjiEntitySources> | null = null;

async function soft<T>(fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn();
  } catch {
    return null;
  }
}

function loadEntitySources(): Promise<DianjiEntitySources> {
  if (!sourcesPromise) {
    sourcesPromise = Promise.all([
      soft(() => fetchDianjiCatalog()),
      soft(() => getAllFigures()),
      soft(() => getCoreBundle()),
      soft(() => ensureScriptConverter()),
    ]).then(([cat, figs, core]) => {
      const books: DianjiEntitySourceBook[] = Array.isArray(cat?.books)
        ? cat.books.map((b) => ({ id: b.id, title: b.title, dynasty: b.dynasty, author: b.author }))
        : [];
      const rawFigures = Array.isArray(figs) && figs.length
        ? figs
        : Array.isArray(core?.top_figures)
          ? core.top_figures
          : [];
      const figures: DianjiEntitySourceFigure[] = rawFigures.slice(0, FIGURE_CAP).map((f) => ({
        slug: f.slug,
        name: f.name,
        alt_names: f.alt_names,
        dynasty: f.dynasty,
        one_liner: f.one_liner,
      }));
      const techTerms: DianjiEntitySourceTerm[] = (core?.techniques || []).map((t) => ({
        slug: t.slug,
        name: t.name,
        alt: t.alt_names,
        group: `术数${t.category ? ` · ${t.category}` : ""}`,
        note: t.one_liner || "",
      }));
      const celTerms: DianjiEntitySourceTerm[] = (core?.celestial_terms || []).map((t) => ({
        slug: t.slug,
        name: t.name,
        alt: t.alt_names,
        group: "天象",
        note: t.one_liner || "",
      }));
      const out: DianjiEntitySources = {
        books,
        figures,
        terms: [...techTerms, ...celTerms],
      };
      if (!cat || !figs || !core) {
        sourcesPromise = null;
      }
      return out;
    });
  }
  return sourcesPromise;
}

export function __resetEntitySourcesForTests(): void {
  sourcesPromise = null;
}

function variantsOf(word: string): string[] {
  try {
    const vs = scriptQueryVariants(word, { anyScript: true });
    return Array.isArray(vs) && vs.length ? [word, ...vs] : [word];
  } catch {
    return [word];
  }
}

export function useEntityIndex(enabled: boolean): DianjiEntityIndexState {
  const [sources, setSources] = useState<DianjiEntitySources | null>(null);
  const [user, setUser] = useState<DianjiUserTerm[]>(() => listUserTerms());

  useEffect(() => subscribeUserTerms(() => setUser(listUserTerms())), []);

  useEffect(() => {
    if (!enabled || sources) return undefined;
    let dead = false;
    void loadEntitySources()
      .then((loaded) => {
        if (!dead) setSources(loaded);
      })
      .catch(() => {});
    return () => {
      dead = true;
    };
  }, [enabled, sources]);

  return useMemo(() => {
    if (!enabled) {
      return { matcher: null, books: [], user, ready: false };
    }
    const s = sources ?? { books: [], figures: [], terms: [] };
    const surfaces = entitySurfaces({
      figures: s.figures,
      terms: s.terms,
      books: s.books,
      user,
      variantsOf,
    });
    return {
      matcher: buildEntityMatcher(surfaces, mutedWords(user, variantsOf)),
      books: s.books,
      user,
      ready: sources !== null,
    };
  }, [enabled, sources, user]);
}
