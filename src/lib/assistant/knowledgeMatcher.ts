import type { KnowledgeEntry } from './types';
import knowledge from '../../data/assistantKnowledgeBase.json';

const MAP: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };

export function normalize(text: string): string {
  return text
    .toLocaleLowerCase('tr')
    .replace(/[çğıöşüâîû]/g, ch => MAP[ch] ?? ch)
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const STOP = new Set(['mi', 'mu', 'ne', 'bir', 'bu', 've', 'ile', 'icin', 'en', 'de', 'da', 'mı', 'midir', 'nedir', 'olur', 'nasil']);
const stem = (token: string) => (token.length > 5 ? token.slice(0, 5) : token);

function tokens(text: string): string[] {
  return normalize(text).split(' ').filter(t => t && !STOP.has(t)).map(stem);
}

export const KNOWLEDGE_BASE = knowledge as KnowledgeEntry[];

const index = KNOWLEDGE_BASE.map(entry => ({
  entry,
  norm: normalize(entry.question),
  set: new Set(tokens(entry.question)),
}));

export function findExact(query: string): KnowledgeEntry | undefined {
  const q = normalize(query);
  return index.find(row => row.norm === q)?.entry;
}

export function matchKnowledge(query: string, threshold = 0.5): { entry: KnowledgeEntry; score: number } | null {
  const q = new Set(tokens(query));
  if (q.size === 0) return null;
  let best: { entry: KnowledgeEntry; score: number } | null = null;
  for (const row of index) {
    let common = 0;
    q.forEach(token => { if (row.set.has(token)) common += 1; });
    if (common === 0) continue;
    const score = (2 * common) / (q.size + row.set.size);
    if (!best || score > best.score) best = { entry: row.entry, score };
  }
  return best && best.score >= threshold ? best : null;
}
