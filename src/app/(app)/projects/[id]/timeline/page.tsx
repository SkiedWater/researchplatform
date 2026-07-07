import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import {
  createMilestone,
  createTask,
  deleteMilestone,
  deleteTask,
  setTaskStatus,
  toggleMilestone,
} from './actions'

type Task = {
  id: string
  title: string
  status: string
  due_date: string | null
  assignee_id: string | null
  created_at: string
  created_by: string | null
}

type Milestone = {
  id: string
  title: string
  due_date: string | null
  done: boolean
  created_at: string
}

type MemberRow = {
  user_id: string
  role: string
  added_at: string
  profiles: { display_name: string } | null
}

const taskPill: Record<string, string> = {
  todo: 'pill pill-gray',
  doing: 'pill pill-amber',
  done: 'pill pill-green',
}

function fmtDate(d: string | null) {
  if (!d) return 'no date'
  return new Date(d + 'T00:00:00').toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export default async function TimelinePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ ok?: string; error?: string }>
}) {
  const { id } = await params
  const { ok, error } = await searchParams

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: project } = await supabase
    .from('projects')
    .select('id, title, status')
    .eq('id', id)
    .maybeSingle()
  if (!project) notFound()

  const [
    { data: members },
    { data: tasks },
    { data: milestones },
    { data: myProfile },
    { data: comments },
    { data: files },
    { data: links },
  ] = await Promise.all([
    supabase
      .from('project_members')
      .select('user_id, role, added_at, profiles!project_members_user_id_fkey(display_name)')
      .eq('project_id', id)
      .overrideTypes<MemberRow[]>(),
    supabase
      .from('tasks')
      .select('id, title, status, due_date, assignee_id, created_at, created_by')
      .eq('project_id', id)
      .order('due_date', { ascending: true, nullsFirst: false })
      .overrideTypes<Task[]>(),
    supabase
      .from('milestones')
      .select('id, title, due_date, done, created_at')
      .eq('project_id', id)
      .order('due_date', { ascending: true, nullsFirst: false })
      .overrideTypes<Milestone[]>(),
    supabase.from('profiles').select('role').eq('id', user.id).single(),
    supabase
      .from('project_comments')
      .select('author_id, created_at')
      .eq('project_id', id)
      .order('created_at', { ascending: false })
      .limit(30),
    supabase
      .from('project_files')
      .select('uploaded_by, file_name, created_at')
      .eq('project_id', id)
      .order('created_at', { ascending: false })
      .limit(30),
    supabase
      .from('resource_links')
      .select('added_by, title, url, created_at')
      .eq('project_id', id)
      .order('created_at', { ascending: false })
      .limit(30),
  ])

  const myRole = (members ?? []).find((m) => m.user_id === user.id)?.role
  const isAdmin = myProfile?.role === 'admin'
  const canEdit = myRole === 'lead' || myRole === 'editor' || isAdmin

  const names: Record<string, string> = {}
  for (const m of members ?? []) names[m.user_id] = m.profiles?.display_name ?? '?'

  // No milestone_id on tasks (schema is canonical): nest by date — a task goes
  // under the first milestone due on/after the task's due date.
  const sortedMilestones = milestones ?? []
  const buckets = new Map<string, Task[]>()
  const later: Task[] = []
  for (const t of tasks ?? []) {
    const home = t.due_date
      ? sortedMilestones.find((m) => m.due_date && m.due_date >= t.due_date!)
      : undefined
    if (home) {
      buckets.set(home.id, [...(buckets.get(home.id) ?? []), t])
    } else {
      later.push(t)
    }
  }

  // Activity feed derived from timestamps across everything in the project.
  type Event = { at: string; text: string }
  const events: Event[] = []
  for (const c of comments ?? [])
    events.push({ at: c.created_at, text: `${c.author_id ? (names[c.author_id] ?? 'Someone') : 'Someone'} commented` })
  for (const f of files ?? [])
    events.push({ at: f.created_at, text: `${f.uploaded_by ? (names[f.uploaded_by] ?? 'Someone') : 'Someone'} uploaded ${f.file_name}` })
  for (const l of links ?? [])
    events.push({ at: l.created_at, text: `${l.added_by ? (names[l.added_by] ?? 'Someone') : 'Someone'} added a link${l.title ? `: ${l.title}` : ''}` })
  for (const t of tasks ?? [])
    events.push({ at: t.created_at, text: `${t.created_by ? (names[t.created_by] ?? 'Someone') : 'Someone'} created task “${t.title}”` })
  for (const m of sortedMilestones)
    events.push({ at: m.created_at, text: `Milestone “${m.title}” added` })
  for (const m of members ?? [])
    events.push({ at: m.added_at, text: `${names[m.user_id] ?? 'Someone'} joined the project` })
  events.sort((a, b) => (a.at < b.at ? 1 : -1))
  const feed = events.slice(0, 15)

  const renderTask = (t: Task) => (
    <div
      key={t.id}
      style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 0' }}
    >
      <span className={taskPill[t.status] ?? 'pill pill-gray'}>{t.status}</span>
      <span style={{ flex: 1, fontSize: 13.5, textDecoration: t.status === 'done' ? 'line-through' : 'none' }}>
        {t.title}
      </span>
      <span className="faint" style={{ fontSize: 12 }}>
        {t.assignee_id ? (names[t.assignee_id] ?? '?') : 'unassigned'} · {fmtDate(t.due_date)}
      </span>
      {canEdit && (
        <span style={{ display: 'flex', gap: 6 }}>
          <form action={setTaskStatus.bind(null, project.id, t.id)} style={{ display: 'flex', gap: 4 }}>
            <select className="select" name="status" defaultValue={t.status} style={{ width: 84, padding: '3px 6px', fontSize: 12 }}>
              <option value="todo">todo</option>
              <option value="doing">doing</option>
              <option value="done">done</option>
            </select>
            <button type="submit" className="btn btn-sm">Set</button>
          </form>
          <form action={deleteTask.bind(null, project.id, t.id)}>
            <button type="submit" className="btn btn-sm btn-danger">✕</button>
          </form>
        </span>
      )}
    </div>
  )

  return (
    <div>
      <p style={{ marginBottom: 16 }}>
        <Link href={`/projects/${project.id}`} style={{ color: 'var(--accent)', fontSize: 13 }}>
          ← {project.title}
        </Link>
      </p>
      <h1 className="page-title" style={{ marginBottom: 4 }}>Timeline</h1>
      <p className="muted" style={{ marginBottom: 24 }}>
        Milestones with their tasks, grouped by due date.
      </p>

      {ok && <p className="success-text" style={{ marginBottom: 12 }}>{ok}</p>}
      {error && <p className="error-text" style={{ marginBottom: 12 }}>{error}</p>}

      <section style={{ marginBottom: 32 }}>
        {sortedMilestones.length === 0 && (
          <p className="faint" style={{ fontSize: 13, marginBottom: 12 }}>
            No milestones yet{canEdit ? ' — add the first one below' : ''}.
          </p>
        )}
        <div style={{ borderLeft: '2px solid var(--border-strong)', paddingLeft: 20 }}>
          {sortedMilestones.map((m) => (
            <div key={m.id} style={{ position: 'relative', marginBottom: 22 }}>
              <span
                style={{
                  position: 'absolute',
                  left: -27,
                  top: 4,
                  width: 12,
                  height: 12,
                  borderRadius: '50%',
                  background: m.done ? 'var(--success)' : 'var(--surface)',
                  border: '2px solid ' + (m.done ? 'var(--success)' : 'var(--border-strong)'),
                }}
              />
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span className="faint" style={{ fontSize: 12 }}>{fmtDate(m.due_date)}</span>
                <span style={{ fontWeight: 500, fontSize: 14.5, textDecoration: m.done ? 'line-through' : 'none' }}>
                  {m.title}
                </span>
                {m.done && <span className="pill pill-green">done</span>}
                {canEdit && (
                  <span style={{ display: 'flex', gap: 6, marginLeft: 'auto' }}>
                    <form action={toggleMilestone.bind(null, project.id, m.id, !m.done)}>
                      <button type="submit" className="btn btn-sm">
                        {m.done ? 'Reopen' : 'Complete'}
                      </button>
                    </form>
                    <form action={deleteMilestone.bind(null, project.id, m.id)}>
                      <button type="submit" className="btn btn-sm btn-danger">✕</button>
                    </form>
                  </span>
                )}
              </div>
              <div style={{ marginLeft: 4 }}>{(buckets.get(m.id) ?? []).map(renderTask)}</div>
            </div>
          ))}
        </div>

        {(later.length > 0 || sortedMilestones.length === 0) && (
          <div style={{ marginTop: 8 }}>
            <p className="section-label">{sortedMilestones.length === 0 ? 'Tasks' : 'Unscheduled / later'}</p>
            {later.map(renderTask)}
            {later.length === 0 && (tasks ?? []).length === 0 && (
              <p className="faint" style={{ fontSize: 13 }}>No tasks yet.</p>
            )}
          </div>
        )}
      </section>

      {canEdit && (
        <section style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 32 }}>
          <form action={createMilestone.bind(null, project.id)} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <p style={{ fontSize: 13.5, fontWeight: 500 }}>New milestone</p>
            <input className="input" type="text" name="title" required maxLength={200} placeholder="Milestone title" />
            <input className="input" type="date" name="due_date" />
            <div><button type="submit" className="btn btn-primary btn-sm">Add milestone</button></div>
          </form>

          <form action={createTask.bind(null, project.id)} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <p style={{ fontSize: 13.5, fontWeight: 500 }}>New task</p>
            <input className="input" type="text" name="title" required maxLength={200} placeholder="Task title" />
            <select className="select" name="assignee_id" defaultValue="">
              <option value="">Unassigned</option>
              {(members ?? []).map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {m.profiles?.display_name ?? m.user_id}
                </option>
              ))}
            </select>
            <input className="input" type="date" name="due_date" />
            <div><button type="submit" className="btn btn-primary btn-sm">Add task</button></div>
          </form>
        </section>
      )}

      <section>
        <p className="section-label">Recent activity</p>
        <div className="card">
          {feed.length === 0 && <p className="faint" style={{ fontSize: 13 }}>Nothing yet.</p>}
          {feed.map((e, i) => (
            <p key={i} style={{ fontSize: 13, padding: '5px 0', borderBottom: i < feed.length - 1 ? '1px solid var(--border)' : 'none' }}>
              <span className="faint" style={{ fontSize: 12 }}>
                {new Date(e.at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
              </span>{' '}
              — {e.text}
            </p>
          ))}
        </div>
      </section>
    </div>
  )
}
