'use client'

import { useState } from 'react'
import { FolderPlus, X } from 'lucide-react'
import { createProject } from '../../projects/actions'

// Deliberately not an always-open form: creating a project is a commitment,
// so it sits behind a button and requires a real description (server-enforced
// too — see createProject).
export default function NewProjectForm({ teamId }: { teamId: string }) {
  const [open, setOpen] = useState(false)
  const [description, setDescription] = useState('')

  if (!open) {
    return (
      <button className="btn" onClick={() => setOpen(true)}>
        <FolderPlus size={14} /> New project
      </button>
    )
  }

  return (
    <div className="panel">
      <div className="panel-head">
        <span className="panel-title">
          <FolderPlus size={14} /> Create a Project
        </span>
        <button
          className="icon-btn"
          style={{ marginLeft: 'auto' }}
          onClick={() => setOpen(false)}
          aria-label="Cancel"
        >
          <X size={15} />
        </button>
      </div>
      <form
        action={createProject.bind(null, teamId)}
        className="panel-body"
        style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
      >
        <input
          className="input"
          type="text"
          name="title"
          required
          minLength={4}
          maxLength={120}
          placeholder="Project title"
        />
        <div>
          <textarea
            className="input"
            name="description"
            required
            minLength={20}
            maxLength={300}
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe what this project is about and what the team will research or build (minimum 20 characters)."
            style={{ resize: 'vertical', fontFamily: 'inherit' }}
          />
          <p className="faint" style={{ fontSize: 11.5, marginTop: 4 }}>
            {description.trim().length < 20
              ? `${20 - description.trim().length} more character${20 - description.trim().length === 1 ? '' : 's'} needed`
              : `${description.trim().length}/300 characters`}
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button type="submit" className="btn btn-primary" disabled={description.trim().length < 20}>
            Create Project
          </button>
          <p className="faint" style={{ fontSize: 12 }}>
            You&apos;ll be the project lead and can add members from this team.
          </p>
        </div>
      </form>
    </div>
  )
}
