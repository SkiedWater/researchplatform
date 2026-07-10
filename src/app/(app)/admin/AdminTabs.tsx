'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Mail, ShieldAlert } from 'lucide-react'

export default function AdminTabs() {
  const pathname = usePathname()

  return (
    <nav className="tab-bar" aria-label="Admin sections">
      <Link
        href="/admin/invites"
        className={`tab${pathname.startsWith('/admin/invites') ? ' active' : ''}`}
      >
        <Mail size={15} /> Invites
      </Link>
      <Link
        href="/admin/moderation"
        className={`tab${pathname.startsWith('/admin/moderation') ? ' active' : ''}`}
      >
        <ShieldAlert size={15} /> Moderation
      </Link>
    </nav>
  )
}
