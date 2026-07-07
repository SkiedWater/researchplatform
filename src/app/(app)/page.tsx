import Link from 'next/link'
import { Users } from 'lucide-react'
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
      <h1 className="page-title" style={{ marginBottom: 6 }}>
        Welcome back, {profile?.display_name}
      </h1>
      <p className="muted" style={{ marginBottom: 28 }}>
        {(teams ?? []).length === 0
          ? 'Create your first team in the sidebar to get started.'
          : 'Your teams and their projects. You only see projects you belong to.'}
      </p>

      {error && <p className="error-text" style={{ marginBottom: 16 }}>{error}</p>}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
          gap: 12,
        }}
      >
        {(teams ?? []).map((t) => (
          <Link key={t.id} href={`/teams/${t.id}`} className="card card-hover">
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 10 }}>
              <span className="avatar" style={{ borderRadius: 8 }}>
                <Users size={13} />
              </span>
              <span style={{ fontWeight: 500, fontSize: 14.5 }}>{t.name}</span>
            </div>
            <p className="faint" style={{ fontSize: 12.5 }}>
              {t.team_members?.[0]?.count ?? 0} member{(t.team_members?.[0]?.count ?? 0) === 1 ? '' : 's'} ·{' '}
              {t.projects?.[0]?.count ?? 0} project{(t.projects?.[0]?.count ?? 0) === 1 ? '' : 's'} you can see
            </p>
          </Link>
        ))}
      </div>
    </>
  )
}
