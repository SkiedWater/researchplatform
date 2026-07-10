import Link from 'next/link'
import { ArrowUpRight, CheckSquare, FolderOpen, Plus, Users } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'

const PERSONAL_TEAM_NAME = 'Personal workspace'

type TeamCard = {
  id: string
  name: string
  created_by: string | null
  team_members: { count: number }[]
  projects: { count: number }[]
}

type ProjectCard = {
  id: string
  title: string
  description: string | null
  status: string
}

type MyTask = {
  id: string
  title: string
  status: string
  due_date: string | null
  project_id: string
  projects: { title: string } | null
}

const statusPill: Record<string, string> = {
  active: 'pill pill-green',
  done: 'pill pill-blue',
  archived: 'pill pill-gray',
}

const taskPill: Record<string, string> = {
  todo: 'pill pill-gray',
  doing: 'pill pill-amber',
}

function dueLabel(d: string | null) {
  if (!d) return 'No due date'
  const today = new Date().toISOString().slice(0, 10)
  const date = new Date(d + 'T00:00:00').toLocaleDateString([], { month: 'short', day: 'numeric' })
  if (d < today) return `Overdue — ${date}`
  if (d === today) return 'Due today'
  return `Due ${date}`
}

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const { error } = await searchParams

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const [{ data: profile }, { data: teams }, { data: projects }, { data: myTasks }] =
    await Promise.all([
      supabase.from('profiles').select('display_name').eq('id', user!.id).single(),
      supabase
        .from('teams')
        .select('id, name, created_by, team_members(count), projects(count)')
        .order('created_at', { ascending: true })
        .overrideTypes<TeamCard[]>(),
      supabase
        .from('projects')
        .select('id, title, description, status')
        .order('created_at', { ascending: false })
        .limit(9)
        .overrideTypes<ProjectCard[]>(),
      supabase
        .from('tasks')
        .select('id, title, status, due_date, project_id, projects(title)')
        .eq('assignee_id', user!.id)
        .neq('status', 'done')
        .order('due_date', { ascending: true, nullsFirst: false })
        .limit(8)
        .overrideTypes<MyTask[]>(),
    ])

  const visibleTeams = (teams ?? []).filter((t) => t.name !== PERSONAL_TEAM_NAME)
  const today = new Date().toISOString().slice(0, 10)
  const hasAnything = (projects ?? []).length > 0 || visibleTeams.length > 0

  return (
    <>
      <div className="page-head">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <h1 className="page-title">Welcome back, {profile?.display_name}</h1>
          <Link href="/create" className="btn btn-primary" style={{ gap: 7, flexShrink: 0 }}>
            <Plus size={15} /> Create
          </Link>
        </div>
        <p className="page-desc">
          {hasAnything
            ? 'Your tasks, projects, and teams at a glance.'
            : 'Nothing here yet. Create your first project to get started.'}
        </p>
      </div>

      {error && <p className="alert alert-error">{error}</p>}

      <div className="panel" style={{ marginBottom: 24 }}>
        <div className="panel-head">
          <span className="panel-title">
            <CheckSquare size={14} /> My Tasks
          </span>
          <span className="faint" style={{ marginLeft: 'auto', fontSize: 12 }}>
            {(myTasks ?? []).length === 0 ? '' : `${(myTasks ?? []).length} open`}
          </span>
        </div>
        {(myTasks ?? []).length === 0 && (
          <p className="empty">No open tasks are assigned to you. Enjoy the quiet.</p>
        )}
        {(myTasks ?? []).map((t) => (
          <Link
            key={t.id}
            href={`/projects/${t.project_id}?tab=timeline`}
            className="panel-row"
            style={{ color: 'inherit' }}
          >
            <span className={taskPill[t.status] ?? 'pill pill-gray'}>
              {t.status === 'doing' ? 'In progress' : 'To do'}
            </span>
            <span
              style={{
                flex: 1,
                minWidth: 0,
                fontSize: 13.5,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {t.title}
              <span className="faint"> — {t.projects?.title ?? 'Project'}</span>
            </span>
            <span
              className="faint"
              style={{
                fontSize: 12,
                flexShrink: 0,
                color: t.due_date && t.due_date < today ? 'var(--danger)' : undefined,
                fontWeight: t.due_date && t.due_date <= today ? 600 : undefined,
              }}
            >
              {dueLabel(t.due_date)}
            </span>
          </Link>
        ))}
      </div>

      <p className="section-label">Projects</p>
      {(projects ?? []).length === 0 && (
        <p className="faint" style={{ fontSize: 13, marginBottom: 24 }}>
          You are not a member of any project yet.
        </p>
      )}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))',
          gap: 14,
          marginBottom: 28,
        }}
      >
        {(projects ?? []).map((p) => (
          <Link key={p.id} href={`/projects/${p.id}`} className="entity-card card-hover">
            <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
              <span className="entity-icon">
                <FolderOpen size={15} />
              </span>
              <span className="entity-title" style={{ flex: 1, minWidth: 0 }}>
                {p.title}
              </span>
              <span className={statusPill[p.status] ?? 'pill pill-gray'} style={{ flexShrink: 0 }}>
                {p.status === 'done' ? 'Complete' : p.status === 'archived' ? 'Archived' : 'Active'}
              </span>
            </div>
            {p.description && (
              <p className="faint" style={{ fontSize: 12.5 }}>
                {p.description.length > 90 ? p.description.slice(0, 90) + '…' : p.description}
              </p>
            )}
          </Link>
        ))}
      </div>

      <p className="section-label">Teams</p>
      {visibleTeams.length === 0 && (
        <p className="faint" style={{ fontSize: 13 }}>
          You are not on any team yet. Teams are for group work — create one from the
          Create page when you need to collaborate.
        </p>
      )}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))',
          gap: 14,
        }}
      >
        {visibleTeams.map((t) => {
          const memberCount = t.team_members?.[0]?.count ?? 0
          const projectCount = t.projects?.[0]?.count ?? 0
          return (
            <Link key={t.id} href={`/teams/${t.id}`} className="entity-card card-hover">
              <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                <span className="entity-icon">
                  <Users size={15} />
                </span>
                <span className="entity-title" style={{ flex: 1, minWidth: 0 }}>
                  {t.name}
                </span>
                <ArrowUpRight size={15} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
              </div>
              <p className="faint" style={{ fontSize: 12.5 }}>
                {memberCount} member{memberCount === 1 ? '' : 's'} · {projectCount} project
                {projectCount === 1 ? '' : 's'} you can see
              </p>
            </Link>
          )
        })}
      </div>
    </>
  )
}
