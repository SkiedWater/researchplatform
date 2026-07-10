'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { notifyAssignment } from '@/lib/notify'

const UUID_RE = /^[0-9a-f-]{36}$/i
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const TASK_STATUSES = ['todo', 'doing', 'done'] as const

async function requireUser() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  return { supabase, user: user! }
}

// All writes below run with the caller's session — RLS (editor+) is the gate.

export async function createTask(projectId: string, formData: FormData) {
  if (!UUID_RE.test(projectId)) redirect('/')
  const back = (q: string) => redirect(`/projects/${projectId}?tab=timeline&` + q)

  const title = String(formData.get('title') ?? '').trim()
  const assignee = String(formData.get('assignee_id') ?? '')
  const due = String(formData.get('due_date') ?? '')
  if (!title || title.length > 200) {
    back('error=' + encodeURIComponent('Task title is required (max 200 characters).'))
  }
  if (assignee && !UUID_RE.test(assignee)) back('error=' + encodeURIComponent('Invalid assignee.'))
  if (due && !DATE_RE.test(due)) back('error=' + encodeURIComponent('Invalid due date.'))

  const { supabase, user } = await requireUser()
  const { data: task, error } = await supabase
    .from('tasks')
    .insert({
      project_id: projectId,
      title,
      assignee_id: assignee || null,
      due_date: due || null,
      created_by: user.id,
    })
    .select('id')
    .single()
  if (error) {
    const msg = error.message.includes('row-level security')
      ? 'Your role does not allow creating tasks.'
      : error.message
    back('error=' + encodeURIComponent(msg))
  }

  if (assignee) {
    const { data: me } = await supabase.from('profiles').select('display_name').eq('id', user.id).single()
    await notifyAssignment({
      projectId,
      taskTitle: title,
      assigneeId: assignee,
      actorId: user.id,
      actorName: me?.display_name ?? 'Someone',
    })
  }
  void task
  back('ok=' + encodeURIComponent('Task created.'))
}

export async function setTaskStatus(projectId: string, taskId: string, formData: FormData) {
  if (!UUID_RE.test(projectId) || !UUID_RE.test(taskId)) redirect('/')
  const back = (q: string) => redirect(`/projects/${projectId}?tab=timeline&` + q)

  const status = String(formData.get('status') ?? '')
  if (!TASK_STATUSES.includes(status as never)) back('error=' + encodeURIComponent('Invalid status.'))

  const { supabase } = await requireUser()
  const { data, error } = await supabase
    .from('tasks')
    .update({ status })
    .eq('id', taskId)
    .select('id')
  if (error) back('error=' + encodeURIComponent(error.message))
  if (!data || data.length === 0) {
    back('error=' + encodeURIComponent('Your role does not allow updating tasks.'))
  }
  back('ok=' + encodeURIComponent('Task updated.'))
}

export async function deleteTask(projectId: string, taskId: string) {
  if (!UUID_RE.test(projectId) || !UUID_RE.test(taskId)) redirect('/')
  const back = (q: string) => redirect(`/projects/${projectId}?tab=timeline&` + q)

  const { supabase } = await requireUser()
  const { data, error } = await supabase.from('tasks').delete().eq('id', taskId).select('id')
  if (error) back('error=' + encodeURIComponent(error.message))
  if (!data || data.length === 0) {
    back('error=' + encodeURIComponent('Your role does not allow deleting tasks.'))
  }
  back('ok=' + encodeURIComponent('Task deleted.'))
}

export async function createMilestone(projectId: string, formData: FormData) {
  if (!UUID_RE.test(projectId)) redirect('/')
  const back = (q: string) => redirect(`/projects/${projectId}?tab=timeline&` + q)

  const title = String(formData.get('title') ?? '').trim()
  const due = String(formData.get('due_date') ?? '')
  if (!title || title.length > 200) {
    back('error=' + encodeURIComponent('Milestone title is required (max 200 characters).'))
  }
  if (due && !DATE_RE.test(due)) back('error=' + encodeURIComponent('Invalid due date.'))

  const { supabase } = await requireUser()
  const { error } = await supabase.from('milestones').insert({
    project_id: projectId,
    title,
    due_date: due || null,
  })
  if (error) {
    const msg = error.message.includes('row-level security')
      ? 'Your role does not allow creating milestones.'
      : error.message
    back('error=' + encodeURIComponent(msg))
  }
  back('ok=' + encodeURIComponent('Milestone added.'))
}

export async function toggleMilestone(projectId: string, milestoneId: string, done: boolean) {
  if (!UUID_RE.test(projectId) || !UUID_RE.test(milestoneId)) redirect('/')
  const back = (q: string) => redirect(`/projects/${projectId}?tab=timeline&` + q)

  const { supabase } = await requireUser()
  const { data, error } = await supabase
    .from('milestones')
    .update({ done })
    .eq('id', milestoneId)
    .select('id')
  if (error) back('error=' + encodeURIComponent(error.message))
  if (!data || data.length === 0) {
    back('error=' + encodeURIComponent('Your role does not allow updating milestones.'))
  }
  back('ok=' + encodeURIComponent(done ? 'Milestone completed.' : 'Milestone reopened.'))
}

export async function deleteMilestone(projectId: string, milestoneId: string) {
  if (!UUID_RE.test(projectId) || !UUID_RE.test(milestoneId)) redirect('/')
  const back = (q: string) => redirect(`/projects/${projectId}?tab=timeline&` + q)

  const { supabase } = await requireUser()
  const { data, error } = await supabase.from('milestones').delete().eq('id', milestoneId).select('id')
  if (error) back('error=' + encodeURIComponent(error.message))
  if (!data || data.length === 0) {
    back('error=' + encodeURIComponent('Your role does not allow deleting milestones.'))
  }
  back('ok=' + encodeURIComponent('Milestone deleted.'))
}
