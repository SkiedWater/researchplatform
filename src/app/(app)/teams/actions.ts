'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'

// Deliberate friction: teams are shared spaces for real groups, so creation
// lives behind /create with a proper name required — not a one-line input.
export async function createTeam(formData: FormData) {
  const name = String(formData.get('name') ?? '').trim()
  if (name.length < 3 || name.length > 80) {
    redirect('/create?type=team&error=' + encodeURIComponent('Team names must be 3–80 characters.'))
  }
  if (name.toLowerCase() === 'personal workspace') {
    redirect('/create?type=team&error=' + encodeURIComponent('That name is reserved. Choose another.'))
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  // Generate the id here instead of using INSERT...RETURNING: the SELECT
  // policy on teams depends on the membership row the on_team_created trigger
  // creates, which isn't visible yet at RETURNING time.
  const id = crypto.randomUUID()
  const { error } = await supabase.from('teams').insert({ id, name, created_by: user.id })
  if (error) {
    redirect('/create?type=team&error=' + encodeURIComponent(error.message))
  }
  redirect(`/teams/${id}`)
}

// Owner-only (enforced by RLS, not by this code): adds an EXISTING platform
// user to the team. No directory/picker — the owner must know the exact email.
// Only the email -> user-id lookup uses the service role; the actual insert
// runs with the caller's session so the database decides if they're allowed.
export async function addTeamMember(teamId: string, formData: FormData) {
  if (!/^[0-9a-f-]{36}$/i.test(teamId)) redirect('/')
  const back = (q: string) => redirect(`/teams/${teamId}?` + q)

  const email = String(formData.get('email') ?? '').trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    back('error=' + encodeURIComponent('Enter a valid email address.'))
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const admin = createAdminClient()
  const { data: userList, error: lookupError } = await admin.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  })
  if (lookupError) {
    back('error=' + encodeURIComponent('Could not look up that email. Try again.'))
  }
  const target = userList!.users.find((u) => u.email?.toLowerCase() === email)
  if (!target) {
    back('error=' + encodeURIComponent('No account with that email exists on this platform.'))
  }

  // RLS "owner adds team member" is the real gate here.
  const { error } = await supabase
    .from('team_members')
    .insert({ team_id: teamId, user_id: target!.id })
  if (error) {
    const msg =
      error.code === '23505'
        ? 'That person is already on this team.'
        : error.message.includes('row-level security')
          ? 'Only the team owner can add members.'
          : error.message
    back('error=' + encodeURIComponent(msg))
  }
  back('ok=' + encodeURIComponent(email + ' added to the team.'))
}
