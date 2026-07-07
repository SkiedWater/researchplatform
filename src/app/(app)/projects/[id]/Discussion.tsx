'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import FlagButton from '@/components/FlagButton'
import { triggerMentionNotifications } from './notify-actions'

type Comment = {
  id: string
  body: string
  author_id: string | null
  created_at: string
}

export default function Discussion({
  projectId,
  userId,
  canComment,
  isAdmin,
  initialComments,
  initialNames,
}: {
  projectId: string
  userId: string
  canComment: boolean
  isAdmin: boolean
  initialComments: Comment[]
  initialNames: Record<string, string>
}) {
  const supabase = useMemo(() => createClient(), [])
  const [comments, setComments] = useState<Comment[]>(initialComments)
  const [names, setNames] = useState<Record<string, string>>(initialNames)
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    // Realtime respects RLS: subscribers only receive rows they can SELECT.
    // The filter narrows traffic; the database enforces access.
    const channel = supabase
      .channel(`project-comments-${projectId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'project_comments',
          filter: `project_id=eq.${projectId}`,
        },
        (payload) => {
          const c = payload.new as Comment
          setComments((prev) => (prev.some((x) => x.id === c.id) ? prev : [...prev, c]))
          if (c.author_id) resolveName(c.author_id)
        }
      )
      .on(
        'postgres_changes',
        // DELETE events only carry the old primary key — no project filter
        // possible; we just drop the id if we happen to be showing it.
        { event: 'DELETE', schema: 'public', table: 'project_comments' },
        (payload) => {
          const oldId = (payload.old as { id?: string }).id
          if (oldId) setComments((prev) => prev.filter((x) => x.id !== oldId))
        }
      )
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId])

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight })
  }, [comments.length])

  async function resolveName(authorId: string) {
    setNames((m) => {
      if (m[authorId]) return m
      supabase
        .from('profiles')
        .select('display_name')
        .eq('id', authorId)
        .single()
        .then(({ data }) => {
          if (data) setNames((prev) => ({ ...prev, [authorId]: data.display_name }))
        })
      return m
    })
  }

  async function post(e: React.FormEvent) {
    e.preventDefault()
    const text = body.trim()
    if (!text) return
    setBusy(true)
    setError(null)
    const { data, error } = await supabase
      .from('project_comments')
      .insert({ project_id: projectId, author_id: userId, body: text })
      .select('id, body, author_id, created_at')
      .single()
    setBusy(false)
    if (error) {
      setError('Could not post — your role may not allow commenting.')
      return
    }
    setComments((prev) => (prev.some((x) => x.id === data.id) ? prev : [...prev, data]))
    setBody('')
    // Fire-and-forget: server re-reads the comment and notifies @mentioned members.
    triggerMentionNotifications(data.id).catch(() => {})
  }

  async function remove(id: string) {
    const { error } = await supabase.from('project_comments').delete().eq('id', id)
    if (!error) setComments((prev) => prev.filter((x) => x.id !== id))
  }

  return (
    <section style={{ marginBottom: 32 }}>
      <p className="section-label">Discussion</p>
      <div className="card" style={{ padding: 0 }}>
        <div ref={listRef} style={{ maxHeight: 380, overflowY: 'auto', padding: '14px 18px' }}>
          {comments.length === 0 && (
            <p className="faint" style={{ fontSize: 13 }}>No messages yet. Start the thread.</p>
          )}
          {comments.map((c) => (
            <div key={c.id} style={{ marginBottom: 14 }}>
              <p style={{ fontSize: 12.5, marginBottom: 2 }}>
                <span style={{ fontWeight: 500 }}>
                  {c.author_id ? (names[c.author_id] ?? '…') : 'Removed user'}
                </span>{' '}
                <span className="faint">
                  {new Date(c.created_at).toLocaleString([], {
                    dateStyle: 'short',
                    timeStyle: 'short',
                  })}
                </span>
                {(c.author_id === userId || isAdmin) && (
                  <button
                    onClick={() => remove(c.id)}
                    className="faint"
                    style={{
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: 11.5,
                      marginLeft: 8,
                      padding: 0,
                      color: 'var(--danger)',
                    }}
                  >
                    delete
                  </button>
                )}
                <span style={{ marginLeft: 8, display: 'inline-flex' }}>
                  <FlagButton targetType="comment" targetId={c.id} userId={userId} />
                </span>
              </p>
              <p style={{ fontSize: 13.5, whiteSpace: 'pre-wrap' }}>{c.body}</p>
            </div>
          ))}
        </div>

        {canComment ? (
          <form
            onSubmit={post}
            style={{ display: 'flex', gap: 8, padding: '12px 18px', borderTop: '1px solid var(--border)' }}
          >
            <input
              className="input"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              maxLength={2000}
              placeholder="Write a message… use @name to mention"
              style={{ flex: 1 }}
            />
            <button type="submit" className="btn btn-primary" disabled={busy || !body.trim()}>
              {busy ? 'Sending…' : 'Send'}
            </button>
          </form>
        ) : (
          <p className="faint" style={{ fontSize: 12.5, padding: '12px 18px', borderTop: '1px solid var(--border)' }}>
            Your role (viewer) can read the discussion but not post.
          </p>
        )}
        {error && <p className="error-text" style={{ padding: '0 18px 12px' }}>{error}</p>}
      </div>
    </section>
  )
}
