'use client'

import { useMemo, useState } from 'react'
import { Flag } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

// Flagging is available to ANY signed-in user (RLS: reporter_id = auth.uid()).
// The insert goes direct through the browser client — a client cannot forge a
// different reporter, and only the admin can ever read flags back.
export default function FlagButton({
  targetType,
  targetId,
  userId,
  label,
}: {
  targetType: 'comment' | 'file' | 'project'
  targetId: string
  userId: string
  label?: boolean
}) {
  const supabase = useMemo(() => createClient(), [])
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setState('busy')
    const { error } = await supabase.from('flags').insert({
      reporter_id: userId,
      target_type: targetType,
      target_id: targetId,
      reason: reason.trim() || null,
    })
    setState(error ? 'error' : 'done')
  }

  if (state === 'done') {
    return <span className="faint" style={{ fontSize: 11.5 }}>Reported to admin</span>
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        title="Flag for admin review"
        aria-label="Flag for admin review"
        style={{
          background: 'none',
          border: 'none',
          cursor: 'pointer',
          color: 'var(--text-muted)',
          display: 'inline-flex',
          alignItems: 'center',
          gap: 4,
          fontSize: 11.5,
          padding: 0,
          fontFamily: 'inherit',
        }}
      >
        <Flag size={12} />
        {label && 'Flag'}
      </button>
    )
  }

  return (
    <form onSubmit={submit} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
      <input
        className="input"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="Reason (optional)"
        maxLength={300}
        autoFocus
        style={{ fontSize: 12, padding: '4px 8px', width: 180 }}
      />
      <button type="submit" className="btn btn-sm btn-danger" disabled={state === 'busy'}>
        {state === 'busy' ? '…' : 'Flag'}
      </button>
      <button type="button" className="btn btn-sm" onClick={() => setOpen(false)}>
        Cancel
      </button>
      {state === 'error' && <span className="error-text" style={{ fontSize: 11.5 }}>Failed</span>}
    </form>
  )
}
