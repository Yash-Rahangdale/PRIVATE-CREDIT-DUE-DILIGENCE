const SUFFIXES = /\b(incorporated|inc|llc|llp|lp|ltd|limited|corporation|corp|company|co|plc)\b/g

export function normalizeName(name: string): string {
  return name.toLowerCase().replace(/[.']/g, '').replace(/[^a-z0-9]+/g, ' ').replace(SUFFIXES, '').replace(/\s+/g, ' ').trim()
}

/** Token overlap (Jaccard) between two company names, from 0 to 1. */
export function matchScore(a: string, b: string): number {
  const x = new Set(normalizeName(a).split(' ').filter(Boolean))
  const y = new Set(normalizeName(b).split(' ').filter(Boolean))
  if (!x.size || !y.size) return 0
  const shared = [...x].filter(t => y.has(t)).length
  return shared / (x.size + y.size - shared)
}

export type Category = 'bankruptcy' | 'lawsuit' | 'osha'
export interface Claim { field: string; value: string; context: string }

const TOPIC: Record<Category, RegExp> = {
  bankruptcy: /bankrupt|insolven/i,
  lawsuit: /litigation|lawsuit|legal (proceeding|action)/i,
  osha: /osha|safety (violation|citation)/i,
}
const DENIAL = /\b(no|none|never|not been|without|free of)\b/i

/** The company's own denial that a public record appears to contradict. A lead to check, not proof. */
export function findContradiction(category: Category, claims: Claim[]): string | null {
  for (const c of claims) {
    const sentences = `${c.field}: ${c.value}. ${c.context}`.split(/(?<=[.!?])\s+/)
    const hit = sentences.find(s => TOPIC[category].test(s) && DENIAL.test(s))
    if (hit) return hit.trim()
  }
  return null
}
