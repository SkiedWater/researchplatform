import Link from 'next/link'
import { ArrowUpRight, Users } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'

type TeamCard = {
  id: string
  name: string
  team_members: { count: number }[]
  projects: { count: number }[]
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

  const [{ data: profile }, { data: teams }] = await Promise.all([
    supabase.from('profiles').select('display_name').eq('id', user!.id).single(),
    supabase
      .from('teams')
      .select('id, name, team_members(count), projects(count)')
      .order('created_at', { ascending: true })
      .overrideTypes<TeamCard[]>(),
  ])

  return (
    <>
      <div className="page-head">
        <h1 className="page-title">Welcome back, {profile?.display_name}</h1>
        <p className="page-desc">
          {(teams ?? []).length === 0
            ? 'Create your first team in the sidebar to get started.'
            : 'Your teams and their projects. You will only see projects you are a member of.'}
        </p>
      </div>

      {error && <p className="alert alert-error">{error}</p>}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))',
          gap: 14,
        }}
      >
        {(teams ?? []).map((t) => {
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
