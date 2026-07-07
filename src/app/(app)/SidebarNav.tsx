'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Home, Users, Mail, Bell, ShieldAlert } from 'lucide-react'

export default function SidebarNav({
  teams,
  isAdmin,
  unread,
}: {
  teams: { id: string; name: string }[]
  isAdmin: boolean
  unread: number
}) {
  const pathname = usePathname()

  return (
    <nav>
      <Link href="/" className={`sidebar-link${pathname === '/' ? ' active' : ''}`}>
        <Home size={15} /> Overview
      </Link>

      <Link
        href="/notifications"
        className={`sidebar-link${pathname.startsWith('/notifications') ? ' active' : ''}`}
      >
        <Bell size={15} /> Notifications
        {unread > 0 && (
          <span
            style={{
              marginLeft: 'auto',
              background: 'var(--accent)',
              color: '#fff',
              borderRadius: 999,
              fontSize: 11,
              fontWeight: 600,
              minWidth: 18,
              height: 18,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '0 5px',
            }}
          >
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </Link>

      {isAdmin && (
        <>
          <Link
            href="/admin/invites"
            className={`sidebar-link${pathname.startsWith('/admin/invites') ? ' active' : ''}`}
          >
            <Mail size={15} /> Invites
          </Link>
          <Link
            href="/admin/moderation"
            className={`sidebar-link${pathname.startsWith('/admin/moderation') ? ' active' : ''}`}
          >
            <ShieldAlert size={15} /> Moderation
          </Link>
        </>
      )}

      <p className="section-label" style={{ margin: '16px 9px 4px' }}>
        Teams
      </p>
      {teams.length === 0 && (
        <p className="faint" style={{ fontSize: 12.5, padding: '0 9px' }}>
          No teams yet.
        </p>
      )}
      {teams.map((t) => (
        <Link
          key={t.id}
          href={`/teams/${t.id}`}
          className={`sidebar-link${pathname.startsWith(`/teams/${t.id}`) ? ' active' : ''}`}
        >
          <Users size={15} />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {t.name}
          </span>
        </Link>
      ))}
    </nav>
  )
}
