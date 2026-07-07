'use server'

import { createClient } from '@/lib/supabase/server'
import { notifyMentions } from '@/lib/notify'

// Called by the Discussion client right after a comment is inserted. Safe to
// expose: it re-reads the stored comment server-side and only notifies real
// project members, and only for a comment the caller actually authored.
export async function triggerMentionNotifications(commentId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(commentId)) return
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return
  await notifyMentions(commentId, user.id)
}
