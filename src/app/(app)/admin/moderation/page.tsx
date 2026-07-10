import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { disableUser, removeContent, resolveFlag } from './actions'
import AdminTabs from '../AdminTabs'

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

  const typeLabel: Record<string, string> = {
    comment: 'Comment',
    file: 'File',
    project: 'Project',
  }
  const byType = (t: string) => views.filter((v) => v.target_type === t).length

  return (
    <div className="main-narrow">
      <div className="page-head" style={{ marginBottom: 16 }}>
        <h1 className="page-title">Admin Console</h1>
        <p className="page-desc">
          Content flagged by any user appears here. You can remove the content, disable the author, or dismiss the flag.
        </p>
      </div>

      <AdminTabs />

      <div className="stat-grid">
        <div className="stat-tile">
          <p className="stat-value" style={{ color: views.length > 0 ? 'var(--danger)' : 'var(--success)' }}>
            {views.length}
          </p>
          <p className="stat-label">Open flags</p>
        </div>
        <div className="stat-tile">
          <p className="stat-value">{byType('comment')}</p>
          <p className="stat-label">Comments</p>
        </div>
        <div className="stat-tile">
          <p className="stat-value">{byType('file')}</p>
          <p className="stat-label">Files</p>
        </div>
        <div className="stat-tile">
          <p className="stat-value">{byType('project')}</p>
          <p className="stat-label">Projects</p>
        </div>
      </div>

      {ok && <p className="alert alert-success">{ok}</p>}
      {error && <p className="alert alert-error">{error}</p>}

      {views.length === 0 && (
        <div className="card empty" style={{ padding: '40px 18px' }}>
          No open flags. Everything is clear.
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {views.map((f) => (
          <div key={f.id} className="panel">
            <div className="panel-head">
              <span className="pill pill-amber">{typeLabel[f.target_type] ?? f.target_type}</span>
              <span className="faint" style={{ fontSize: 12 }}>
                Flagged by {f.reporterName ?? 'Unknown'} · {new Date(f.created_at).toLocaleDateString()}
              </span>
            </div>

            <div className="panel-body">
              <p style={{ fontSize: 13.5, marginBottom: f.reason ? 6 : 0 }}>
                {f.gone ? (
                  <span className="faint">This content has already been deleted.</span>
                ) : (
                  <>
                    “{f.preview.length > 200 ? f.preview.slice(0, 200) + '…' : f.preview}”
                    {f.authorName && <span className="faint"> — by {f.authorName}</span>}
                  </>
                )}
              </p>
              {f.reason && (
                <p className="muted" style={{ fontSize: 12.5 }}>Reason given: {f.reason}</p>
              )}
            </div>

            <div className="panel-foot" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {!f.gone && (
                <form action={removeContent.bind(null, f.id)}>
                  <button type="submit" className="btn btn-sm btn-danger">Remove Content</button>
                </form>
              )}
              {f.authorId && (
                <form action={disableUser.bind(null, f.authorId)}>
                  <button type="submit" className="btn btn-sm btn-danger">Disable Author</button>
                </form>
              )}
              <form action={resolveFlag.bind(null, f.id)} style={{ marginLeft: 'auto' }}>
                <button type="submit" className="btn btn-sm">Dismiss Flag</button>
              </form>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
