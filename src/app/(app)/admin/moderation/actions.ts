'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'

// Every action re-verifies the caller is a live admin, then acts with the
// service role — admins moderate content/users they don't otherwise own, and
// disabling a user isn't expressible via the profiles RLS policies.
async function requireAdmin() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: profile } = await supabase
    .from('profiles')
    .select('role, disabled')
    .eq('id', user.id)
    .single()
  if (!profile || profile.role !== 'admin' || profile.disabled) redirect('/')
  return { admin: createAdminClient(), callerId: user.id }
}

const back = (q: string) => redirect('/admin/moderation?' + q)

export async function removeContent(flagId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(flagId)) redirect('/admin/moderation')
  const { admin } = await requireAdmin()

  const { data: flag } = await admin
    .from('flags')
    .select('target_type, target_id')
    .eq('id', flagId)
    .maybeSingle()
  if (!flag) back('error=' + encodeURIComponent('Flag not found.'))

  if (flag!.target_type === 'comment') {
    await admin.from('project_comments').delete().eq('id', flag!.target_id)
  } else if (flag!.target_type === 'file') {
    const { data: file } = await admin
      .from('project_files')
      .select('storage_path')
      .eq('id', flag!.target_id)
      .maybeSingle()
    if (file) await admin.storage.from('project-files').remove([file.storage_path])
    await admin.from('project_files').delete().eq('id', flag!.target_id)
  } else if (flag!.target_type === 'project') {
    // Cascades to the project's comments, files metadata, tasks, etc.
    await admin.from('projects').delete().eq('id', flag!.target_id)
  }

  // Resolve every open flag pointing at the same target.
  await admin
    .from('flags')
    .update({ status: 'reviewed' })
    .eq('target_type', flag!.target_type)
    .eq('target_id', flag!.target_id)
  back('ok=' + encodeURIComponent('Content removed.'))
}

export async function disableUser(userId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(userId)) redirect('/admin/moderation')
  const { admin, callerId } = await requireAdmin()
  if (userId === callerId) {
    back('error=' + encodeURIComponent('You cannot disable your own admin account.'))
  }
  const { error } = await admin.from('profiles').update({ disabled: true }).eq('id', userId)
  if (error) back('error=' + encodeURIComponent(error.message))
  back('ok=' + encodeURIComponent('User disabled and blocked from the app.'))
}

export async function resolveFlag(flagId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(flagId)) redirect('/admin/moderation')
  const { admin } = await requireAdmin()
  await admin.from('flags').update({ status: 'reviewed' }).eq('id', flagId)
  back('ok=' + encodeURIComponent('Flag dismissed.'))
}
