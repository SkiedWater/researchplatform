import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import {
  CalendarClock,
  CalendarRange,
  ChevronLeft,
  FolderOpen,
  Link2,
  Megaphone,
  MessageSquare,
  Users,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import {
  addProjectMember,
  addResourceLink,
  deleteAnnouncement,
  deleteResourceLink,
  postAnnouncement,
  removeProjectMember,
  updateProjectMemberRole,
  updateProjectStatus,
} from '../actions'
import Discussion from './Discussion'
import FilesPanel from './FilesPanel'
import TimelineSection, { type ActivityEvent, type Milestone, type Task } from './TimelineSection'
import FlagButton from '@/components/FlagButton'

type MemberRow = {
  user_id: string
  role: string
  added_at: string
  profiles: { display_name: string } | null
}

type TeamMemberRow = {
  user_id: string
  profiles: { display_name: string } | null
}

type Announcement = {
  id: string
  body: string
  author_id: string | null
  created_at: string
}

const statusPill: Record<string, string> = {
  active: 'pill pill-green',
  done: 'pill pill-blue',
  archived: 'pill pill-gray',
}

const statusLabel: Record<string, string> = {
  active: 'Active',
  done: 'Complete',
  archived: 'Archived',
}

const ROLE_OPTIONS = [
  ['lead', 'Lead'],
  ['editor', 'Editor'],
  ['commenter', 'Commenter'],
  ['viewer', 'Viewer'],
] as const

const TABS = [
  ['chat', 'Discussion', MessageSquare],
  ['files', 'Files', FolderOpen],
  ['resources', 'Resources', Link2],
  ['timeline', 'Timeline', CalendarRange],
  ['people', 'People', Users],
] as const

type TabId = (typeof TABS)[number][0]

export default async function ProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ ok?: string; error?: string; tab?: string }>
}) {
  const { id } = await params
  const { ok, error, tab: rawTab } = await searchParams
  const tab: TabId = (TABS.some(([t]) => t === rawTab) ? rawTab : 'chat') as TabId

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  // RLS: non-members get nothing back — the project simply doesn't exist for them.
  const { data: project } = await supabase
    .from('projects')
    .select('id, team_id, title, description, overview, status, created_at')
    .eq('id', id)
    .maybeSingle()
  if (!project) notFound()

  const [
    { data: members },
    { data: myProfile },
    { data: team },
    { data: comments },
    { data: files },
    { data: links },
    { data: tasks },
    { data: milestones },
    { data: announcements },
  ] = await Promise.all([
    supabase
      .from('project_members')
      // project_members has TWO FKs to profiles (user_id, added_by) — the
      // embed must name which one, or PostgREST rejects it as ambiguous.
      .select('user_id, role, added_at, profiles!project_members_user_id_fkey(display_name)')
      .eq('project_id', id)
      .order('added_at', { ascending: true })
      .overrideTypes<MemberRow[]>(),
    supabase.from('profiles').select('role').eq('id', user.id).single(),
    supabase.from('teams').select('id, name').eq('id', project.team_id).maybeSingle(),
    supabase
      .from('project_comments')
      .select('id, body, author_id, created_at')
      .eq('project_id', id)
      .order('created_at', { ascending: true })
      .limit(200),
    supabase
      .from('project_files')
      .select('id, file_name, size_bytes, storage_path, uploaded_by, created_at')
      .eq('project_id', id)
      .order('created_at', { ascending: false }),
    supabase
      .from('resource_links')
      .select('id, url, title, added_by, created_at')
      .eq('project_id', id)
      .order('created_at', { ascending: false }),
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
    // Tolerates the table not existing yet (returns null until the SQL is run).
    supabase
      .from('announcements')
      .select('id, body, author_id, created_at')
      .eq('project_id', id)
      .order('created_at', { ascending: false })
      .limit(10)
      .overrideTypes<Announcement[]>(),
  ])

  const myRole = (members ?? []).find((m) => m.user_id === user.id)?.role
  const isAdmin = myProfile?.role === 'admin'
  const isLead = myRole === 'lead' || isAdmin
  const canEdit = myRole === 'lead' || myRole === 'editor' || isAdmin
  const canComment = canEdit || myRole === 'commenter'

  // One display-name map for every author/uploader/adder on the page —
  // includes people later removed from the project (names stay attributed).
  const nameIds = new Set<string>()
  for (const m of members ?? []) nameIds.add(m.user_id)
  for (const c of comments ?? []) if (c.author_id) nameIds.add(c.author_id)
  for (const f of files ?? []) if (f.uploaded_by) nameIds.add(f.uploaded_by)
  for (const l of links ?? []) if (l.added_by) nameIds.add(l.added_by)
  for (const a of announcements ?? []) if (a.author_id) nameIds.add(a.author_id)
  const { data: nameRows } = await supabase
    .from('profiles')
    .select('id, display_name')
    .in('id', [...nameIds])
  const names: Record<string, string> = {}
  for (const r of nameRows ?? []) names[r.id] = r.display_name

  // Picker: team members not already on the project. Team roster visibility is
  // fine — the viewer is on this team (or is admin). No cross-team discovery.
  let candidates: TeamMemberRow[] = []
  if (isLead) {
    const { data: teamRoster } = await supabase
      .from('team_members')
      .select('user_id, profiles(display_name)')
      .eq('team_id', project.team_id)
      .overrideTypes<TeamMemberRow[]>()
    const memberIds = new Set((members ?? []).map((m) => m.user_id))
    candidates = (teamRoster ?? []).filter((t) => !memberIds.has(t.user_id))
  }

  // Right-rail deadlines: everything open with a due date, soonest first.
  const today = new Date().toISOString().slice(0, 10)
  const deadlines = [
    ...(milestones ?? [])
      .filter((m) => !m.done && m.due_date)
      .map((m) => ({ date: m.due_date!, title: m.title, kind: 'Milestone' as const })),
    ...(tasks ?? [])
      .filter((t) => t.status !== 'done' && t.due_date)
      .map((t) => ({
        date: t.due_date!,
        title: t.title,
        kind: 'Task' as const,
        who: t.assignee_id ? (names[t.assignee_id] ?? undefined) : undefined,
      })),
  ]
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .slice(0, 8)

  // Activity feed for the timeline tab.
  const events: ActivityEvent[] = []
  for (const c of (comments ?? []).slice(-30))
    events.push({ at: c.created_at, text: `${c.author_id ? (names[c.author_id] ?? 'Someone') : 'Someone'} commented` })
  for (const f of (files ?? []).slice(0, 30))
    events.push({ at: f.created_at, text: `${f.uploaded_by ? (names[f.uploaded_by] ?? 'Someone') : 'Someone'} uploaded ${f.file_name}` })
  for (const l of (links ?? []).slice(0, 30))
    events.push({ at: l.created_at, text: `${l.added_by ? (names[l.added_by] ?? 'Someone') : 'Someone'} added a link${l.title ? `: ${l.title}` : ''}` })
  for (const t of tasks ?? [])
    events.push({ at: t.created_at, text: `${t.created_by ? (names[t.created_by] ?? 'Someone') : 'Someone'} created the task “${t.title}”` })
  for (const m of milestones ?? [])
    events.push({ at: m.created_at, text: `Milestone “${m.title}” was added` })
  for (const m of members ?? [])
    events.push({ at: m.added_at, text: `${names[m.user_id] ?? 'Someone'} joined the project` })
  events.sort((a, b) => (a.at < b.at ? 1 : -1))
  const feed = events.slice(0, 15)

  const fmtDeadline = (d: string) =>
    new Date(d + 'T00:00:00').toLocaleDateString([], { month: 'short', day: 'numeric' })

  return (
    <div>
      <p style={{ marginBottom: 12 }}>
        {team?.name === 'Personal workspace' ? (
          <Link href="/" className="breadcrumb">
            <ChevronLeft size={14} /> Overview
          </Link>
        ) : (
          <Link href={`/teams/${project.team_id}`} className="breadcrumb">
            <ChevronLeft size={14} /> {team?.name ?? 'Team'}
          </Link>
        )}
      </p>

      <div style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <h1 className="page-title">{project.title}</h1>
          <span className={statusPill[project.status] ?? 'pill pill-gray'}>
            {statusLabel[project.status] ?? project.status}
          </span>
          {isLead && (
            <form
              action={updateProjectStatus.bind(null, project.id)}
              style={{ display: 'flex', gap: 6, alignItems: 'center' }}
            >
              <select
                className="select"
                name="status"
                defaultValue={project.status}
                style={{ width: 118, padding: '4px 8px', fontSize: 12.5 }}
                aria-label="Project status"
              >
                <option value="active">Active</option>
                <option value="done">Complete</option>
                <option value="archived">Archived</option>
              </select>
              <button type="submit" className="btn btn-sm">Set</button>
            </form>
          )}
          <span style={{ marginLeft: 'auto' }}>
            <FlagButton targetType="project" targetId={project.id} userId={user.id} label />
          </span>
        </div>
        {project.description && <p className="page-desc">{project.description}</p>}
      </div>

      <nav className="tab-bar" aria-label="Project sections">
        {TABS.map(([tabId, label, Icon]) => (
          <Link
            key={tabId}
            href={`/projects/${project.id}${tabId === 'chat' ? '' : `?tab=${tabId}`}`}
            className={`tab${tab === tabId ? ' active' : ''}`}
          >
            <Icon size={15} />
            {label}
            {tabId === 'files' && (files ?? []).length > 0 && (
              <span className="tab-count">{(files ?? []).length}</span>
            )}
            {tabId === 'people' && (members ?? []).length > 0 && (
              <span className="tab-count">{(members ?? []).length}</span>
            )}
          </Link>
        ))}
      </nav>

      {ok && <p className="alert alert-success">{ok}</p>}
      {error && <p className="alert alert-error">{error}</p>}

      <div className="workspace-grid">
        <div style={{ minWidth: 0 }}>
          {tab === 'chat' && (
            <Discussion
              projectId={project.id}
              userId={user.id}
              canComment={canComment}
              isAdmin={isAdmin}
              initialComments={comments ?? []}
              initialNames={names}
            />
          )}

          {tab === 'files' && (
            <FilesPanel
              projectId={project.id}
              userId={user.id}
              canEdit={canEdit}
              isLead={isLead}
              files={files ?? []}
              names={names}
            />
          )}

          {tab === 'resources' && (
            <div className="panel">
              <div className="panel-head">
                <span className="panel-title">
                  <Link2 size={14} /> Resource Links
                </span>
              </div>

              {(links ?? []).length === 0 && <p className="empty">No resource links yet.</p>}

              {(links ?? []).map((l) => (
                <div key={l.id} className="panel-row">
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <a
                      href={l.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ color: 'var(--accent-text)', fontSize: 13.5, fontWeight: 500 }}
                    >
                      {l.title || l.url}
                    </a>
                    <p className="faint" style={{ fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {l.url}
                      {l.added_by && <> · Added by {names[l.added_by] ?? '…'}</>}
                    </p>
                  </div>
                  {(l.added_by === user.id || isLead) && (
                    <form action={deleteResourceLink.bind(null, project.id, l.id)}>
                      <button type="submit" className="btn btn-sm btn-danger">Delete</button>
                    </form>
                  )}
                </div>
              ))}

              {canEdit && (
                <form
                  action={addResourceLink.bind(null, project.id)}
                  className="panel-foot"
                  style={{ display: 'flex', gap: 8 }}
                >
                  <input className="input" type="url" name="url" required placeholder="https://…" style={{ flex: 2 }} />
                  <input className="input" type="text" name="title" maxLength={120} placeholder="Title (optional)" style={{ flex: 1 }} />
                  <button type="submit" className="btn">Add Link</button>
                </form>
              )}
            </div>
          )}

          {tab === 'timeline' && (
            <TimelineSection
              projectId={project.id}
              tasks={tasks ?? []}
              milestones={milestones ?? []}
              members={members ?? []}
              names={names}
              canEdit={canEdit}
              feed={feed}
            />
          )}

          {tab === 'people' && (
            <div>
              <div className="table-frame" style={{ marginBottom: 16 }}>
                <table className="table">
                  <thead>
                    <tr>
                      <th>Member</th>
                      <th>Role</th>
                      {isLead && <th style={{ width: 230 }}>Manage</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {(members ?? []).map((m) => (
                      <tr key={m.user_id}>
                        <td style={{ fontWeight: 500 }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}>
                            <span className="avatar" style={{ width: 24, height: 24, fontSize: 10 }}>
                              {(m.profiles?.display_name ?? '?').slice(0, 2).toUpperCase()}
                            </span>
                            {m.profiles?.display_name ?? 'Unknown'}
                            {m.user_id === user.id && (
                              <span className="faint" style={{ fontWeight: 400 }}>(you)</span>
                            )}
                          </span>
                        </td>
                        <td>
                          <span className={m.role === 'lead' ? 'pill pill-accent' : 'pill pill-gray'}>
                            {ROLE_OPTIONS.find(([v]) => v === m.role)?.[1] ?? m.role}
                          </span>
                        </td>
                        {isLead && (
                          <td>
                            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                              <form
                                action={updateProjectMemberRole.bind(null, project.id, m.user_id)}
                                style={{ display: 'flex', gap: 6 }}
                              >
                                <select className="select" name="role" defaultValue={m.role} style={{ width: 118, padding: '4px 8px', fontSize: 12.5 }}>
                                  {ROLE_OPTIONS.map(([value, label]) => (
                                    <option key={value} value={value}>{label}</option>
                                  ))}
                                </select>
                                <button type="submit" className="btn btn-sm">Set</button>
                              </form>
                              {m.user_id !== user.id && (
                                <form action={removeProjectMember.bind(null, project.id, m.user_id)}>
                                  <button type="submit" className="btn btn-sm btn-danger">Remove</button>
                                </form>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {isLead &&
                (candidates.length > 0 ? (
                  <div className="panel">
                    <div className="panel-head">
                      <span className="panel-title">
                        <Users size={14} /> Add a Team Member
                      </span>
                    </div>
                    <form
                      action={addProjectMember.bind(null, project.id)}
                      className="panel-body"
                      style={{ display: 'flex', gap: 8, alignItems: 'center' }}
                    >
                      <select className="select" name="user_id" required style={{ flex: 1 }}>
                        <option value="">Choose a team member…</option>
                        {candidates.map((c) => (
                          <option key={c.user_id} value={c.user_id}>
                            {c.profiles?.display_name ?? c.user_id}
                          </option>
                        ))}
                      </select>
                      <select className="select" name="role" defaultValue="editor" style={{ width: 140 }}>
                        {ROLE_OPTIONS.map(([value, label]) => (
                          <option key={value} value={value}>{label}</option>
                        ))}
                      </select>
                      <button type="submit" className="btn btn-primary">Add</button>
                    </form>
                  </div>
                ) : (
                  <p className="faint" style={{ fontSize: 12.5 }}>
                    Everyone on the team is already on this project. Members can
                    only be added from the team — that&apos;s the rule, not a limitation.
                  </p>
                ))}
            </div>
          )}
        </div>

        <aside className="rail">
          <div className="panel">
            <div className="panel-head">
              <span className="panel-title">
                <Megaphone size={14} /> Announcements
              </span>
            </div>
            <div className="panel-body" style={{ paddingTop: 6, paddingBottom: 6 }}>
              {(announcements ?? []).length === 0 && (
                <p className="faint" style={{ fontSize: 12.5, padding: '8px 0' }}>
                  {isLead
                    ? 'Nothing posted yet. Use the box below to update your team.'
                    : 'Nothing posted yet.'}
                </p>
              )}
              {(announcements ?? []).map((a) => (
                <div key={a.id} className="announcement">
                  <p className="announcement-meta">
                    <span style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>
                      {a.author_id ? (names[a.author_id] ?? '…') : 'Removed user'}
                    </span>
                    <span>
                      {new Date(a.created_at).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                    </span>
                    {isLead && (
                      <form action={deleteAnnouncement.bind(null, project.id, a.id)} style={{ marginLeft: 'auto' }}>
                        <button
                          type="submit"
                          className="icon-btn"
                          aria-label="Delete announcement"
                          style={{ padding: 2, fontSize: 11 }}
                        >
                          ✕
                        </button>
                      </form>
                    )}
                  </p>
                  <p className="announcement-body">{a.body}</p>
                </div>
              ))}
            </div>
            {isLead && (
              <form action={postAnnouncement.bind(null, project.id)} className="panel-foot" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <textarea
                  className="input"
                  name="body"
                  required
                  minLength={4}
                  maxLength={1000}
                  rows={2}
                  placeholder="Post an announcement to the whole project"
                  style={{ resize: 'vertical', fontFamily: 'inherit' }}
                />
                <div>
                  <button type="submit" className="btn btn-primary btn-sm">Post</button>
                </div>
              </form>
            )}
          </div>

          <div className="panel">
            <div className="panel-head">
              <span className="panel-title">
                <CalendarClock size={14} /> Deadlines
              </span>
            </div>
            <div className="panel-body" style={{ paddingTop: 4, paddingBottom: 4 }}>
              {deadlines.length === 0 && (
                <p className="faint" style={{ fontSize: 12.5, padding: '8px 0' }}>
                  Nothing due. Add due dates on the Timeline tab.
                </p>
              )}
              {deadlines.map((d, i) => (
                <div key={i} className="deadline-item">
                  <span className={`deadline-date${d.date < today ? ' overdue' : ''}`}>
                    {d.date < today ? 'Overdue' : fmtDeadline(d.date)}
                  </span>
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: 'block', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {d.title}
                    </span>
                    <span className="faint" style={{ fontSize: 11.5 }}>
                      {d.kind}
                      {'who' in d && d.who ? ` · ${d.who}` : ''}
                    </span>
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="panel">
            <div className="panel-head">
              <span className="panel-title">
                <Users size={14} /> Members
              </span>
            </div>
            <div className="panel-body" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {(members ?? []).map((m) => (
                <span key={m.user_id} className="pill pill-gray" title={ROLE_OPTIONS.find(([v]) => v === m.role)?.[1] ?? m.role}>
                  {m.profiles?.display_name ?? 'Unknown'}
                </span>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}
