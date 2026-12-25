'use client'

import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'

interface Flag {
  id: string; category: string; title: string; matched_name: string; match_score: number
  filed_on: string | null; url: string | null; contradicts: string | null; status: string
}

export function LegalFlagsPanel({ dealId }: { dealId: string }) {
  const api = `/api/diligence/${dealId}/legal-flags`
  const [flags, setFlags] = useState<Flag[]>([])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  const load = useCallback(async () => {
    const res = await fetch(api)
    if (res.ok) setFlags(await res.json())
    else setMessage('Could not load legal flags.')
  }, [api])
  useEffect(() => { load() }, [load])

  async function run() {
    setBusy(true)
    setMessage('')
    try {
      const res = await fetch(api, { method: 'POST' })
      const body = await res.json()
      if (!res.ok) setMessage(body.error ?? 'Check failed.')
      else setMessage([`${body.found} possible matches.`, ...body.warnings].join(' '))
      await load()
    } catch {
      setMessage('Check failed.')
    } finally {
      setBusy(false)
    }
  }

  async function review(flagId: string, status: string) {
    const res = await fetch(api, { method: 'PATCH', body: JSON.stringify({ flagId, status }) })
    if (!res.ok) setMessage('Could not save your decision.')
    await load()
  }

  return (
    <div className="mb-3 rounded-md border p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium">Legal record flags</span>
        <Button size="sm" variant="outline" onClick={run} disabled={busy}>{busy ? 'Checking…' : 'Run check'}</Button>
      </div>
      <p className="text-xs text-muted-foreground">US federal courts and OSHA only. No match does not mean a clean record.</p>
      {message && <p className="mt-2 text-xs">{message}</p>}
      {flags.map(f => (
        <div key={f.id} className="mt-2 border-t pt-2 text-sm">
          <div className="font-medium">
            {f.url ? <a href={f.url} target="_blank" rel="noreferrer" className="underline">{f.title}</a> : f.title}
          </div>
          <div className="text-xs text-muted-foreground">
            {f.category} · {f.filed_on ?? 'date unknown'} · matched “{f.matched_name}” ({Math.round(f.match_score * 100)}%) · {f.status.replace('_', ' ')}
          </div>
          {f.contradicts && <div className="text-xs text-destructive">Company states: “{f.contradicts}”</div>}
          <div className="mt-1 flex gap-2">
            <Button size="sm" variant="ghost" onClick={() => review(f.id, 'confirmed')}>Confirm</Button>
            <Button size="sm" variant="ghost" onClick={() => review(f.id, 'false_match')}>False match</Button>
          </div>
        </div>
      ))}
    </div>
  )
}
