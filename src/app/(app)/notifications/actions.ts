'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

// RLS "update own notifications" restricts these to the caller's own rows.

export async function markAllRead() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  await supabase.from('notifications').update({ read: true }).eq('user_id', user.id).eq('read', false)
  redirect('/notifications')
}

export async function markRead(notificationId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(notificationId)) redirect('/notifications')
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  await supabase.from('notifications').update({ read: true }).eq('id', notificationId)
  redirect('/notifications')
}
