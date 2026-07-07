import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { disableUser, removeContent, resolveFlag } from './actions'

type Flag = {
  id: string
  target_type: string
  target_id: string
  reason: string | null
  created_at: string
  reporter_id: string | null
}

// Resolved view of one flagged item for the admin to judge.
type FlagView = Flag & {
  preview: string
  gone: boolean
  authorId: string | null
  authorName: string | null
  reporterName: string | null
}

export default async function ModerationPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string }>
}) {
  const { ok, error } = await searchParams

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: me } = await supabase
    .from('profiles')
    .select('role, disabled')
    .eq('id', user.id)
    .single()
  if (!me || me.role !== 'admin' || me.disabled) redirect('/')

  // Service role: resolve flagged content and names across all projects.
  const admin = createAdminClient()
  const { data: flags } = await admin
    .from('flags')
    .select('id, target_type, target_id, reason, created_at, reporter_id')
    .eq('status', 'open')
    .order('created_at', { ascending: false })
    .overrideTypes<Flag[]>()

  const nameCache = new Map<string, string>()
  async function nameOf(id: string | null): Promise<string | null> {
    if (!id) return null
    if (nameCache.has(id)) return nameCache.get(id)!
    const { data } = await admin.from('profiles').select('display_name').eq('id', id).maybeSingle()
    const n = data?.display_name ?? 'Unknown'
    nameCache.set(id, n)
    return n
  }

  const views: FlagView[] = []
  for (const f of flags ?? []) {
    let preview = ''
    let gone = false
    let authorId: string | null = null
    if (f.target_type === 'comment') {
      const { data } = await admin.from('project_comments').select('body, author_id').eq('id', f.target_id).maybeSingle()
      if (data) { preview = data.body; authorId = data.author_id } else gone = true
    } else if (f.target_type === 'file') {
      const { data } = await admin.from('project_files').select('file_name, uploaded_by').eq('id', f.target_id).maybeSingle()
      if (data) { preview = data.file_name; authorId = data.uploaded_by } else gone = true
    } else if (f.target_type === 'project') {
      const { data } = await admin.from('projects').select('title, created_by').eq('id', f.target_id).maybeSingle()
      if (data) { preview = data.title; authorId = data.created_by } else gone = true
    }
    views.push({
      ...f,
      preview,
      gone,
      authorId,
      authorName: await nameOf(authorId),
      reporterName: await nameOf(f.reporter_id),
    })
  }

  return (
    <div style={{ maxWidth: 680 }}>
      <h1 className="page-title" style={{ marginBottom: 6 }}>Moderation</h1>
      <p className="muted" style={{ marginBottom: 24 }}>
        Open flags from any user. Remove content, disable the author, or dismiss.
      </p>

      {ok && <p className="success-text" style={{ marginBottom: 12 }}>{ok}</p>}
      {error && <p className="error-text" style={{ marginBottom: 12 }}>{error}</p>}

      {views.length === 0 && <p className="faint" style={{ fontSize: 13 }}>No open flags. All clear.</p>}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {views.map((f) => (
          <div key={f.id} className="card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <span className="pill pill-gray">{f.target_type}</span>
              <span className="faint" style={{ fontSize: 12 }}>
                flagged by {f.reporterName ?? 'unknown'} · {new Date(f.created_at).toLocaleDateString()}
              </span>
            </div>

            <p style={{ fontSize: 13.5, marginBottom: 6 }}>
              {f.gone ? (
                <span className="faint">— content already deleted —</span>
              ) : (
                <>
                  <span className="faint">{f.target_type === 'file' ? 'File: ' : f.target_type === 'project' ? 'Project: ' : ''}</span>
                  “{f.preview.length > 200 ? f.preview.slice(0, 200) + '…' : f.preview}”
                  {f.authorName && <span className="faint"> — by {f.authorName}</span>}
                </>
              )}
            </p>
            {f.reason && (
              <p className="muted" style={{ fontSize: 12.5, marginBottom: 10 }}>Reason: {f.reason}</p>
            )}

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {!f.gone && (
                <form action={removeContent.bind(null, f.id)}>
                  <button type="submit" className="btn btn-sm btn-danger">Remove content</button>
                </form>
              )}
              {f.authorId && (
                <form action={disableUser.bind(null, f.authorId)}>
                  <button type="submit" className="btn btn-sm btn-danger">Disable author</button>
                </form>
              )}
              <form action={resolveFlag.bind(null, f.id)}>
                <button type="submit" className="btn btn-sm">Dismiss flag</button>
              </form>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
