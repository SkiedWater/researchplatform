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
      <div className="nav-group">
        <p className="nav-group-label">Workspace</p>
        <Link href="/" className={`sidebar-link${pathname === '/' ? ' active' : ''}`}>
          <Home size={15} /> Overview
        </Link>
        <Link
          href="/notifications"
          className={`sidebar-link${pathname.startsWith('/notifications') ? ' active' : ''}`}
        >
          <Bell size={15} /> Notifications
          {unread > 0 && (
            <span className="badge-count" style={{ marginLeft: 'auto' }}>
              {unread > 99 ? '99+' : unread}
            </span>
          )}
        </Link>
      </div>

      {isAdmin && (
        <div className="nav-group">
          <p className="nav-group-label">Admin</p>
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
        </div>
      )}

      <div className="nav-group">
        <p className="nav-group-label">Teams</p>
        {teams.length === 0 && (
          <p className="faint" style={{ fontSize: 12.5, padding: '0 10px' }}>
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
      </div>
    </nav>
  )
}
