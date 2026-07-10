import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'

// The notifications table has no INSERT policy by design — only server code
// with the service role may create them. Keep all inserts funnelled here.

export async function notifyAssignment(opts: {
  projectId: string
  taskTitle: string
  assigneeId: string
  actorId: string
  actorName: string
}) {
  if (opts.assigneeId === opts.actorId) return
  const admin = createAdminClient()
  await admin.from('notifications').insert({
    user_id: opts.assigneeId,
    type: 'assignment',
    project_id: opts.projectId,
    actor_id: opts.actorId,
    body: `${opts.actorName} assigned you a task: ${opts.taskTitle}`,
  })
}

// Fan out an announcement to every project member except the author. The
// announcement row itself was already inserted under the caller's session
// (RLS verified they are the lead) — this only creates the notification rows.
export async function notifyAnnouncement(opts: {
  projectId: string
  actorId: string
  actorName: string
  projectTitle: string
}) {
  const admin = createAdminClient()
  const { data: members } = await admin
    .from('project_members')
    .select('user_id')
    .eq('project_id', opts.projectId)

  const rows = (members ?? [])
    .filter((m) => m.user_id !== opts.actorId)
    .map((m) => ({
      user_id: m.user_id,
      type: 'announcement',
      project_id: opts.projectId,
      actor_id: opts.actorId,
      body: `${opts.actorName} posted an announcement in ${opts.projectTitle}`,
    }))

  if (rows.length > 0) await admin.from('notifications').insert(rows)
}

// Re-reads the stored comment (never trusts client-supplied text), matches
// @handles against real project members, and notifies each one but the author.
export async function notifyMentions(commentId: string, callerId: string) {
  const admin = createAdminClient()

  const { data: comment } = await admin
    .from('project_comments')
    .select('id, project_id, author_id, body')
    .eq('id', commentId)
    .maybeSingle()
  if (!comment || comment.author_id !== callerId) return

  const { data: members } = await admin
    .from('project_members')
    .select('user_id, profiles:profiles!project_members_user_id_fkey(display_name)')
    .eq('project_id', comment.project_id)
    .overrideTypes<{ user_id: string; profiles: { display_name: string } | null }[]>()

  const actorName =
    (members ?? []).find((m) => m.user_id === callerId)?.profiles?.display_name ?? 'Someone'

  const rows: {
    user_id: string
    type: string
    project_id: string
    actor_id: string
    body: string
  }[] = []

  for (const m of members ?? []) {
    if (m.user_id === callerId) continue
    const name = m.profiles?.display_name
    if (!name) continue
    const re = new RegExp('@' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i')
    if (re.test(comment.body)) {
      rows.push({
        user_id: m.user_id,
        type: 'mention',
        project_id: comment.project_id,
        actor_id: callerId,
        body: `${actorName} mentioned you in a comment`,
      })
    }
  }

  if (rows.length > 0) await admin.from('notifications').insert(rows)
}
