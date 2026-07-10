import Link from 'next/link'
import { redirect } from 'next/navigation'
import { FolderPlus, Users } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { createProjectAnywhere } from '../projects/actions'
import { createTeam } from '../teams/actions'

const PERSONAL_TEAM_NAME = 'Personal workspace'

export default async function CreatePage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; error?: string }>
}) {
  const { type: rawType, error } = await searchParams
  const type = rawType === 'team' ? 'team' : 'project'

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  // Destination picker: the caller's real teams (their personal workspace is
  // handled by the dedicated "Personal" option instead).
  const { data: teams } = await supabase
    .from('teams')
    .select('id, name, created_by')
    .order('created_at', { ascending: true })
  const realTeams = (teams ?? []).filter(
    (t) => !(t.name === PERSONAL_TEAM_NAME && t.created_by === user.id)
  )

  return (
    <div style={{ maxWidth: 560 }}>
      <div className="page-head">
        <h1 className="page-title">Create</h1>
        <p className="page-desc">
          Start a project for your work, or set up a team to collaborate with a group.
        </p>
      </div>

      <nav className="tab-bar" aria-label="Create options" style={{ marginBottom: 20 }}>
        <Link href="/create?type=project" className={`tab${type === 'project' ? ' active' : ''}`}>
          <FolderPlus size={15} /> Project
        </Link>
        <Link href="/create?type=team" className={`tab${type === 'team' ? ' active' : ''}`}>
          <Users size={15} /> Team
        </Link>
      </nav>

      {error && <p className="alert alert-error">{error}</p>}

      {type === 'project' ? (
        <div className="panel">
          <div className="panel-head">
            <span className="panel-title">
              <FolderPlus size={14} /> New Project
            </span>
          </div>
          <form
            action={createProjectAnywhere}
            className="panel-body"
            style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
          >
            <label className="field-label" htmlFor="cp-title">Title</label>
            <input
              id="cp-title"
              className="input"
              type="text"
              name="title"
              required
              minLength={4}
              maxLength={120}
              placeholder="What is this project called?"
            />

            <label className="field-label" htmlFor="cp-desc">Description</label>
            <textarea
              id="cp-desc"
              className="input"
              name="description"
              required
              minLength={20}
              maxLength={300}
              rows={3}
              placeholder="Describe what you will research or build (minimum 20 characters)."
              style={{ resize: 'vertical', fontFamily: 'inherit' }}
            />

            <label className="field-label" htmlFor="cp-dest">Where should it live?</label>
            <select id="cp-dest" className="select" name="destination" defaultValue="personal">
              <option value="personal">Personal — only you</option>
              {realTeams.map((t) => (
                <option key={t.id} value={t.id}>
                  Team — {t.name}
                </option>
              ))}
            </select>
            <p className="faint" style={{ fontSize: 12, marginTop: -4 }}>
              Personal projects are private to you. You can always create a team later
              and start shared projects there.
            </p>

            <div>
              <button type="submit" className="btn btn-primary">Create Project</button>
            </div>
          </form>
        </div>
      ) : (
        <div className="panel">
          <div className="panel-head">
            <span className="panel-title">
              <Users size={14} /> New Team
            </span>
          </div>
          <form
            action={createTeam}
            className="panel-body"
            style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
          >
            <p className="muted" style={{ fontSize: 13 }}>
              Teams are shared spaces for a real group — a class, a club, or a research
              group. You become the owner and add members by their email address.
              For work you are doing alone, create a personal project instead.
            </p>

            <label className="field-label" htmlFor="ct-name">Team name</label>
            <input
              id="ct-name"
              className="input"
              type="text"
              name="name"
              required
              minLength={3}
              maxLength={80}
              placeholder="For example: Robotics Club"
            />

            <div>
              <button type="submit" className="btn btn-primary">Create Team</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
