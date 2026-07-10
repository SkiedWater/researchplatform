import { Activity, Flag, ListTodo } from 'lucide-react'
import {
  createMilestone,
  createTask,
  deleteMilestone,
  deleteTask,
  setTaskStatus,
  toggleMilestone,
} from './timeline/actions'

export type Task = {
  id: string
  title: string
  status: string
  due_date: string | null
  assignee_id: string | null
  created_at: string
  created_by: string | null
}

export type Milestone = {
  id: string
  title: string
  due_date: string | null
  done: boolean
  created_at: string
}

export type ActivityEvent = { at: string; text: string }

const taskPill: Record<string, string> = {
  todo: 'pill pill-gray',
  doing: 'pill pill-amber',
  done: 'pill pill-green',
}

const taskLabel: Record<string, string> = {
  todo: 'To do',
  doing: 'In progress',
  done: 'Done',
}

function fmtDate(d: string | null) {
  if (!d) return 'No date'
  return new Date(d + 'T00:00:00').toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export default function TimelineSection({
  projectId,
  tasks,
  milestones,
  members,
  names,
  canEdit,
  feed,
}: {
  projectId: string
  tasks: Task[]
  milestones: Milestone[]
  members: { user_id: string }[]
  names: Record<string, string>
  canEdit: boolean
  feed: ActivityEvent[]
}) {
  // No milestone_id on tasks (schema is canonical): nest by date — a task goes
  // under the first milestone due on/after the task's due date.
  const buckets = new Map<string, Task[]>()
  const later: Task[] = []
  for (const t of tasks) {
    const home = t.due_date
      ? milestones.find((m) => m.due_date && m.due_date >= t.due_date!)
      : undefined
    if (home) {
      buckets.set(home.id, [...(buckets.get(home.id) ?? []), t])
    } else {
      later.push(t)
    }
  }

  const renderTask = (t: Task) => (
    <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 0' }}>
      <span className={taskPill[t.status] ?? 'pill pill-gray'}>{taskLabel[t.status] ?? t.status}</span>
      <span
        style={{
          flex: 1,
          fontSize: 13.5,
          textDecoration: t.status === 'done' ? 'line-through' : 'none',
          color: t.status === 'done' ? 'var(--text-muted)' : 'inherit',
        }}
      >
        {t.title}
      </span>
      <span className="faint" style={{ fontSize: 12 }}>
        {t.assignee_id ? (names[t.assignee_id] ?? '?') : 'Unassigned'} · {fmtDate(t.due_date)}
      </span>
      {canEdit && (
        <span style={{ display: 'flex', gap: 6 }}>
          <form action={setTaskStatus.bind(null, projectId, t.id)} style={{ display: 'flex', gap: 4 }}>
            <select className="select" name="status" defaultValue={t.status} style={{ width: 108, padding: '3px 6px', fontSize: 12 }}>
              <option value="todo">To do</option>
              <option value="doing">In progress</option>
              <option value="done">Done</option>
            </select>
            <button type="submit" className="btn btn-sm">Set</button>
          </form>
          <form action={deleteTask.bind(null, projectId, t.id)}>
            <button type="submit" className="btn btn-sm btn-danger" aria-label="Delete task">✕</button>
          </form>
        </span>
      )}
    </div>
  )

  return (
    <div>
      <section className="card" style={{ marginBottom: 20, padding: '22px 24px' }}>
        {milestones.length === 0 && (
          <p className="faint" style={{ fontSize: 13, marginBottom: 12 }}>
            No milestones yet{canEdit ? '. Add the first one below' : ''}.
          </p>
        )}
        <div className="timeline-rail">
          {milestones.map((m) => (
            <div key={m.id} style={{ position: 'relative', marginBottom: 22 }}>
              <span className={`timeline-node${m.done ? ' done' : ''}`} />
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span className="faint" style={{ fontSize: 12 }}>{fmtDate(m.due_date)}</span>
                <span style={{ fontWeight: 600, fontSize: 14.5, letterSpacing: '-0.01em', textDecoration: m.done ? 'line-through' : 'none' }}>
                  {m.title}
                </span>
                {m.done && <span className="pill pill-green">Done</span>}
                {canEdit && (
                  <span style={{ display: 'flex', gap: 6, marginLeft: 'auto' }}>
                    <form action={toggleMilestone.bind(null, projectId, m.id, !m.done)}>
                      <button type="submit" className="btn btn-sm">
                        {m.done ? 'Reopen' : 'Complete'}
                      </button>
                    </form>
                    <form action={deleteMilestone.bind(null, projectId, m.id)}>
                      <button type="submit" className="btn btn-sm btn-danger" aria-label="Delete milestone">✕</button>
                    </form>
                  </span>
                )}
              </div>
              <div style={{ marginLeft: 4 }}>{(buckets.get(m.id) ?? []).map(renderTask)}</div>
            </div>
          ))}
        </div>

        {(later.length > 0 || milestones.length === 0) && (
          <div style={{ marginTop: 8 }}>
            <p className="section-label">{milestones.length === 0 ? 'Tasks' : 'Unscheduled / later'}</p>
            {later.map(renderTask)}
            {later.length === 0 && tasks.length === 0 && (
              <p className="faint" style={{ fontSize: 13 }}>No tasks yet.</p>
            )}
          </div>
        )}
      </section>

      {canEdit && (
        <section style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 20 }}>
          <div className="panel">
            <div className="panel-head">
              <span className="panel-title"><Flag size={14} /> New Milestone</span>
            </div>
            <form action={createMilestone.bind(null, projectId)} className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <input className="input" type="text" name="title" required maxLength={200} placeholder="Milestone title" />
              <input className="input" type="date" name="due_date" />
              <div><button type="submit" className="btn btn-primary btn-sm">Add Milestone</button></div>
            </form>
          </div>

          <div className="panel">
            <div className="panel-head">
              <span className="panel-title"><ListTodo size={14} /> New Task</span>
            </div>
            <form action={createTask.bind(null, projectId)} className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <input className="input" type="text" name="title" required maxLength={200} placeholder="Task title" />
              <select className="select" name="assignee_id" defaultValue="">
                <option value="">Unassigned</option>
                {members.map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {names[m.user_id] ?? m.user_id}
                  </option>
                ))}
              </select>
              <input className="input" type="date" name="due_date" />
              <div><button type="submit" className="btn btn-primary btn-sm">Add Task</button></div>
            </form>
          </div>
        </section>
      )}

      <section>
        <div className="panel">
          <div className="panel-head">
            <span className="panel-title"><Activity size={14} /> Recent Activity</span>
          </div>
          {feed.length === 0 && <p className="empty">No activity yet.</p>}
          {feed.map((e, i) => (
            <p key={i} className="panel-row" style={{ fontSize: 13, display: 'flex', gap: 10 }}>
              <span className="faint" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
                {new Date(e.at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
              </span>
              <span>{e.text}</span>
            </p>
          ))}
        </div>
      </section>
    </div>
  )
}
