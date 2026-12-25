import { matchScore, type Category } from './match'

export interface LegalRecord {
  category: Category
  external_id: string
  matched_name: string
  match_score: number
  title: string
  filed_on: string | null
  url: string | null
}

const MIN_SCORE = 0.5

async function getJson(url: string, headers: Record<string, string> = {}): Promise<any> {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(20_000) })
  if (res.status === 204) return []
  // Never include the URL in the error: the DOL key travels in the query string.
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

/** Federal dockets (lawsuits and bankruptcies). First page only. */
export async function searchCourts(company: string): Promise<LegalRecord[]> {
  const token = process.env.COURTLISTENER_TOKEN
  if (!token) throw new Error('COURTLISTENER_TOKEN is not set')
  const q = new URLSearchParams({ type: 'd', q: `party:"${company.replace(/"/g, '')}"`, order_by: 'dateFiled desc' })
  const data = await getJson(`https://www.courtlistener.com/api/rest/v4/search/?${q}`, { Authorization: `Token ${token}` })

  return (data.results ?? []).flatMap((r: any): LegalRecord[] => {
    const parties: string[] = r.party ?? []
    const best = parties
      .map(name => ({ name, score: matchScore(company, name) }))
      .sort((a, b) => b.score - a.score)[0]
    if (!best || best.score < MIN_SCORE) return []
    return [{
      category: /bankr/i.test(`${r.court} ${r.court_id}`) || /b$/.test(r.court_id ?? '') ? 'bankruptcy' : 'lawsuit',
      external_id: String(r.docket_id),
      matched_name: best.name,
      match_score: best.score,
      title: `${r.caseName} (${r.court}, ${r.docketNumber})`,
      filed_on: r.dateFiled ?? null,
      url: r.docket_absolute_url ? `https://www.courtlistener.com${r.docket_absolute_url}` : null,
    }]
  })
}

/** OSHA inspections. An inspection is not itself a violation; open the link to check citations. */
export async function searchOsha(company: string): Promise<LegalRecord[]> {
  const key = process.env.DOL_API_KEY
  if (!key) throw new Error('DOL_API_KEY is not set')
  const q = new URLSearchParams({
    'X-API-KEY': key,
    limit: '50',
    filter_object: JSON.stringify({ field: 'estab_name', operator: 'like', value: `%${company.toUpperCase()}%` }),
  })
  const data = await getJson(`https://apiprod.dol.gov/v4/get/OSHA/inspection/json?${q}`)
  const rows: any[] = Array.isArray(data) ? data : data.data ?? []

  return rows.flatMap((r): LegalRecord[] => {
    const score = matchScore(company, r.estab_name ?? '')
    if (score < MIN_SCORE) return []
    return [{
      category: 'osha',
      external_id: String(r.activity_nr),
      matched_name: r.estab_name,
      match_score: score,
      title: `OSHA inspection ${r.activity_nr}, ${r.site_city ?? ''} ${r.site_state ?? ''}`.trim(),
      filed_on: r.open_date?.slice(0, 10) ?? null,
      url: `https://www.osha.gov/ords/imis/establishment.inspection_detail?id=${r.activity_nr}`,
    }]
  })
}
