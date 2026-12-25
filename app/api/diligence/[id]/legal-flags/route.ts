import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { dbError } from '@/lib/api-error'
import { searchCourts, searchOsha } from '@/lib/diligence/legal/sources'
import { findContradiction, type Claim } from '@/lib/diligence/legal/match'

// Every query uses the signed-in user's client, so row level security decides access.
type Props = { params: Promise<{ id: string }> }

async function load(props: Props) {
  const { id } = await props.params
  const db = (await createClient()) as any
  const { data: { user } } = await db.auth.getUser()
  if (!user) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  const { data: deal } = await db.from('diligence_deals').select('id, fund_id, name').eq('id', id).maybeSingle()
  if (!deal) return { error: NextResponse.json({ error: 'Not found' }, { status: 404 }) }
  return { db, deal }
}

export async function GET(_req: NextRequest, props: Props) {
  const ctx = await load(props)
  if ('error' in ctx) return ctx.error
  const { data, error } = await ctx.db.from('diligence_legal_flags').select('*')
    .eq('deal_id', ctx.deal.id).order('filed_on', { ascending: false })
  if (error) return dbError(error, 'legal-flags-list')
  return NextResponse.json(data)
}

/** Run the check. Existing rows are left alone, so a reviewer's decision survives a re-run. */
export async function POST(_req: NextRequest, props: Props) {
  const ctx = await load(props)
  if ('error' in ctx) return ctx.error
  const { db, deal } = ctx

  const { data: draft } = await db.from('diligence_memo_drafts').select('ingestion_output')
    .eq('deal_id', deal.id).order('created_at', { ascending: false }).limit(1).maybeSingle()
  const claims: Claim[] = (draft?.ingestion_output?.documents ?? []).flatMap((d: any) => d.claims ?? [])

  const results = await Promise.allSettled([searchCourts(deal.name), searchOsha(deal.name)])
  const warnings = results.flatMap((r, i) =>
    r.status === 'rejected' ? [`${['Court', 'OSHA'][i]} search failed: ${r.reason?.message}`] : [])
  const rows = results.flatMap(r => (r.status === 'fulfilled' ? r.value : [])).map(record => ({
    ...record,
    deal_id: deal.id,
    fund_id: deal.fund_id,
    contradicts: findContradiction(record.category, claims),
  }))

  if (rows.length) {
    const { error } = await db.from('diligence_legal_flags')
      .upsert(rows, { onConflict: 'deal_id,category,external_id', ignoreDuplicates: true })
    if (error) return dbError(error, 'legal-flags-save')
  }
  return NextResponse.json({ found: rows.length, warnings })
}

export async function PATCH(req: NextRequest, props: Props) {
  const ctx = await load(props)
  if ('error' in ctx) return ctx.error
  const { flagId, status } = await req.json().catch(() => ({}))
  if (!['open', 'confirmed', 'false_match'].includes(status)) {
    return NextResponse.json({ error: 'Invalid status' }, { status: 400 })
  }
  const { data, error } = await ctx.db.from('diligence_legal_flags').update({ status })
    .eq('id', flagId).eq('deal_id', ctx.deal.id).select('id')
  if (error) return dbError(error, 'legal-flags-update')
  if (!data?.length) return NextResponse.json({ error: 'Not found or no access' }, { status: 404 })
  return NextResponse.json({ ok: true })
}
