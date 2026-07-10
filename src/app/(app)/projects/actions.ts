'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { notifyAnnouncement } from '@/lib/notify'

const PROJECT_ROLES = ['lead', 'editor', 'commenter', 'viewer'] as const
const UUID_RE = /^[0-9a-f-]{36}$/i

async function requireUser() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  return { supabase, user: user! }
}

// RLS enforces: caller must be a member of the team; trigger makes them lead.
// Deliberate friction: a title alone is not enough — a real description is
// required so projects aren't created on a whim.
export async function createProject(teamId: string, formData: FormData) {
  if (!UUID_RE.test(teamId)) redirect('/')
  const title = String(formData.get('title') ?? '').trim()
  const description = String(formData.get('description') ?? '').trim()
  if (title.length < 4 || title.length > 120) {
    redirect(`/teams/${teamId}?error=` + encodeURIComponent('Project titles must be 4–120 characters.'))
  }
  if (description.length < 20 || description.length > 300) {
    redirect(
      `/teams/${teamId}?error=` +
        encodeURIComponent('Describe the project in at least 20 characters (max 300) so your team knows what it is.')
    )
  }

  const { supabase, user } = await requireUser()

  // Id generated here: INSERT...RETURNING would race the membership trigger
  // that the SELECT policy depends on (same pattern as createTeam).
  const id = crypto.randomUUID()
  const { error } = await supabase.from('projects').insert({
    id,
    team_id: teamId,
    title,
    description,
    created_by: user.id,
  })
  if (error) {
    redirect(`/teams/${teamId}?error=` + encodeURIComponent(error.message))
  }
  redirect(`/projects/${id}`)
}

// Every project must live in a team (schema + RLS are built on that), but a
// project doesn't have to be a group effort: "personal" projects live in a
// lazily created single-member team the user never has to think about.
const PERSONAL_TEAM_NAME = 'Personal workspace'

export async function createProjectAnywhere(formData: FormData) {
  const back = (q: string) => redirect('/create?type=project&' + q)

  const title = String(formData.get('title') ?? '').trim()
  const description = String(formData.get('description') ?? '').trim()
  const destination = String(formData.get('destination') ?? '')
  if (title.length < 4 || title.length > 120) {
    back('error=' + encodeURIComponent('Project titles must be 4–120 characters.'))
  }
  if (description.length < 20 || description.length > 300) {
    back('error=' + encodeURIComponent('Describe the project in at least 20 characters (max 300).'))
  }
  if (destination !== 'personal' && !UUID_RE.test(destination)) {
    back('error=' + encodeURIComponent('Choose where the project should live.'))
  }

  const { supabase, user } = await requireUser()

  let teamId = destination
  if (destination === 'personal') {
    // Find (or lazily create) the caller's personal workspace team. RLS scopes
    // the lookup to teams the caller belongs to.
    const { data: existing } = await supabase
      .from('teams')
      .select('id')
      .eq('created_by', user.id)
      .eq('name', PERSONAL_TEAM_NAME)
      .limit(1)
      .maybeSingle()
    if (existing) {
      teamId = existing.id
    } else {
      teamId = crypto.randomUUID()
      const { error } = await supabase
        .from('teams')
        .insert({ id: teamId, name: PERSONAL_TEAM_NAME, created_by: user.id })
      if (error) back('error=' + encodeURIComponent(error.message))
    }
  }

  const id = crypto.randomUUID()
  const { error } = await supabase.from('projects').insert({
    id,
    team_id: teamId,
    title,
    description,
    created_by: user.id,
  })
  if (error) {
    const msg = error.message.includes('row-level security')
      ? 'You can only create projects in teams you belong to.'
      : error.message
    back('error=' + encodeURIComponent(msg))
  }
  redirect(`/projects/${id}`)
}

// Lead-only via RLS ("lead edits project"). The status pill shouldn't be
// decorative — leads mark projects Active / Complete / Archived here.
export async function updateProjectStatus(projectId: string, formData: FormData) {
  if (!UUID_RE.test(projectId)) redirect('/')
  const back = (q: string) => redirect(`/projects/${projectId}?` + q)

  const status = String(formData.get('status') ?? '')
  if (!['active', 'done', 'archived'].includes(status)) {
    back('error=' + encodeURIComponent('Invalid status.'))
  }

  const { supabase } = await requireUser()
  const { data, error } = await supabase
    .from('projects')
    .update({ status })
    .eq('id', projectId)
    .select('id')
  if (error) back('error=' + encodeURIComponent(error.message))
  if (!data || data.length === 0) {
    back('error=' + encodeURIComponent('Only the project lead can change the status.'))
  }
  back('ok=' + encodeURIComponent('Project status updated.'))
}

// Lead-only via RLS, which also verifies the person being added is already a
// member of the project's team — the invite gate cannot be bypassed here.
export async function addProjectMember(projectId: string, formData: FormData) {
  if (!UUID_RE.test(projectId)) redirect('/')
  const back = (q: string) => redirect(`/projects/${projectId}?` + q)

  const userId = String(formData.get('user_id') ?? '')
  const role = String(formData.get('role') ?? '')
  if (!UUID_RE.test(userId) || !PROJECT_ROLES.includes(role as never)) {
    back('error=' + encodeURIComponent('Pick a person and a role.'))
  }

  const { supabase, user } = await requireUser()
  const { error } = await supabase
    .from('project_members')
    .insert({ project_id: projectId, user_id: userId, role, added_by: user.id })
  if (error) {
    const msg =
      error.code === '23505'
        ? 'That person is already on this project.'
        : error.message.includes('row-level security')
          ? 'Only the project lead can add members, and only from the team.'
          : error.message
    back('error=' + encodeURIComponent(msg))
  }
  back('ok=' + encodeURIComponent('Member added.'))
}

export async function updateProjectMemberRole(
  projectId: string,
  userId: string,
  formData: FormData
) {
  if (!UUID_RE.test(projectId) || !UUID_RE.test(userId)) redirect('/')
  const back = (q: string) => redirect(`/projects/${projectId}?` + q)

  const role = String(formData.get('role') ?? '')
  if (!PROJECT_ROLES.includes(role as never)) {
    back('error=' + encodeURIComponent('Invalid role.'))
  }

  const { supabase } = await requireUser()
  // RLS silently filters rows the caller may not update — check the count.
  const { data, error } = await supabase
    .from('project_members')
    .update({ role })
    .eq('project_id', projectId)
    .eq('user_id', userId)
    .select('user_id')
  if (error) back('error=' + encodeURIComponent(error.message))
  if (!data || data.length === 0) {
    back('error=' + encodeURIComponent('Only the project lead can change roles.'))
  }
  back('ok=' + encodeURIComponent('Role updated.'))
}

// Editor+ via RLS. URL must be http(s) — no javascript: or data: schemes.
export async function addResourceLink(projectId: string, formData: FormData) {
  if (!UUID_RE.test(projectId)) redirect('/')
  const back = (q: string) => redirect(`/projects/${projectId}?` + q)

  const rawUrl = String(formData.get('url') ?? '').trim()
  const title = String(formData.get('title') ?? '').trim()
  let url: URL
  try {
    url = new URL(rawUrl)
  } catch {
    back('error=' + encodeURIComponent('Enter a full URL, like https://example.com/article.'))
    return
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    back('error=' + encodeURIComponent('Only http(s) links are allowed.'))
  }
  if (title.length > 120) {
    back('error=' + encodeURIComponent('Title is too long (max 120 characters).'))
  }

  const { supabase, user } = await requireUser()
  const { error } = await supabase.from('resource_links').insert({
    project_id: projectId,
    url: url.href,
    title: title || null,
    added_by: user.id,
  })
  if (error) {
    const msg = error.message.includes('row-level security')
      ? 'Your role does not allow adding links.'
      : error.message
    back('error=' + encodeURIComponent(msg))
  }
  back('ok=' + encodeURIComponent('Link added.'))
}

export async function deleteResourceLink(projectId: string, linkId: string) {
  if (!UUID_RE.test(projectId) || !UUID_RE.test(linkId)) redirect('/')
  const back = (q: string) => redirect(`/projects/${projectId}?` + q)

  const { supabase } = await requireUser()
  const { data, error } = await supabase
    .from('resource_links')
    .delete()
    .eq('id', linkId)
    .select('id')
  if (error) back('error=' + encodeURIComponent(error.message))
  if (!data || data.length === 0) {
    back('error=' + encodeURIComponent('Only the person who added a link (or the lead) can remove it.'))
  }
  back('ok=' + encodeURIComponent('Link removed.'))
}

// Lead-only via RLS (insert policy checks is_project_lead + author identity).
// The notification fan-out runs after the guarded insert succeeds.
export async function postAnnouncement(projectId: string, formData: FormData) {
  if (!UUID_RE.test(projectId)) redirect('/')
  const back = (q: string) => redirect(`/projects/${projectId}?` + q)

  const body = String(formData.get('body') ?? '').trim()
  if (body.length < 4 || body.length > 1000) {
    back('error=' + encodeURIComponent('Announcements must be 4–1000 characters.'))
  }

  const { supabase, user } = await requireUser()
  const { error } = await supabase.from('announcements').insert({
    project_id: projectId,
    author_id: user.id,
    body,
  })
  if (error) {
    const msg = error.message.includes('row-level security')
      ? 'Only the project lead can post announcements.'
      : error.message
    back('error=' + encodeURIComponent(msg))
  }

  const [{ data: me }, { data: project }] = await Promise.all([
    supabase.from('profiles').select('display_name').eq('id', user.id).single(),
    supabase.from('projects').select('title').eq('id', projectId).single(),
  ])
  await notifyAnnouncement({
    projectId,
    actorId: user.id,
    actorName: me?.display_name ?? 'Someone',
    projectTitle: project?.title ?? 'your project',
  })
  back('ok=' + encodeURIComponent('Announcement posted.'))
}

export async function deleteAnnouncement(projectId: string, announcementId: string) {
  if (!UUID_RE.test(projectId) || !UUID_RE.test(announcementId)) redirect('/')
  const back = (q: string) => redirect(`/projects/${projectId}?` + q)

  const { supabase } = await requireUser()
  const { data, error } = await supabase
    .from('announcements')
    .delete()
    .eq('id', announcementId)
    .select('id')
  if (error) back('error=' + encodeURIComponent(error.message))
  if (!data || data.length === 0) {
    back('error=' + encodeURIComponent('Only the project lead can delete announcements.'))
  }
  back('ok=' + encodeURIComponent('Announcement deleted.'))
}

export async function removeProjectMember(projectId: string, userId: string) {
  if (!UUID_RE.test(projectId) || !UUID_RE.test(userId)) redirect('/')
  const back = (q: string) => redirect(`/projects/${projectId}?` + q)

  const { supabase } = await requireUser()
  const { data, error } = await supabase
    .from('project_members')
    .delete()
    .eq('project_id', projectId)
    .eq('user_id', userId)
    .select('user_id')
  if (error) back('error=' + encodeURIComponent(error.message))
  if (!data || data.length === 0) {
    back('error=' + encodeURIComponent('Only the project lead can remove members.'))
  }
  back('ok=' + encodeURIComponent('Member removed.'))
}
