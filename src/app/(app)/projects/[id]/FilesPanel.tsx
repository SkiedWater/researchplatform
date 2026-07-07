'use client'

import { useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import FlagButton from '@/components/FlagButton'

type FileRow = {
  id: string
  file_name: string
  size_bytes: number | null
  storage_path: string
  uploaded_by: string | null
  created_at: string
}

const MAX_BYTES = 20 * 1024 * 1024

function fmtSize(n: number | null) {
  if (!n) return ''
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

export default function FilesPanel({
  projectId,
  userId,
  canEdit,
  isLead,
  files,
  names,
}: {
  projectId: string
  userId: string
  canEdit: boolean
  isLead: boolean
  files: FileRow[]
  names: Record<string, string>
}) {
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function upload(e: React.FormEvent) {
    e.preventDefault()
    const file = inputRef.current?.files?.[0]
    if (!file) return
    if (file.size > MAX_BYTES) {
      setError('Files are limited to 20 MB.')
      return
    }
    setBusy(true)
    setError(null)

    // Path convention is load-bearing: storage RLS parses the first segment
    // as the project id. Never change this format.
    const safeName = file.name.replace(/[^\w.\- ]+/g, '_')
    const path = `${projectId}/${crypto.randomUUID()}-${safeName}`

    const { error: upErr } = await supabase.storage.from('project-files').upload(path, file)
    if (upErr) {
      setBusy(false)
      setError('Upload failed — your role may not allow uploads.')
      return
    }

    const { error: metaErr } = await supabase.from('project_files').insert({
      project_id: projectId,
      uploaded_by: userId,
      storage_path: path,
      file_name: file.name,
      size_bytes: file.size,
    })
    setBusy(false)
    if (metaErr) {
      // Roll back the blob so no orphan remains.
      await supabase.storage.from('project-files').remove([path])
      setError('Could not record the file. Try again.')
      return
    }
    if (inputRef.current) inputRef.current.value = ''
    router.refresh()
  }

  async function download(f: FileRow) {
    setError(null)
    const { data, error } = await supabase.storage.from('project-files').download(f.storage_path)
    if (error || !data) {
      setError('Download failed.')
      return
    }
    const url = URL.createObjectURL(data)
    const a = document.createElement('a')
    a.href = url
    a.download = f.file_name
    a.click()
    URL.revokeObjectURL(url)
  }

  async function remove(f: FileRow) {
    setError(null)
    // Blob first, then metadata — a stray metadata row is visible and fixable,
    // an orphaned blob is invisible.
    const { error: sErr } = await supabase.storage.from('project-files').remove([f.storage_path])
    if (sErr) {
      setError('Could not delete the file from storage.')
      return
    }
    await supabase.from('project_files').delete().eq('id', f.id)
    router.refresh()
  }

  return (
    <section style={{ marginBottom: 32 }}>
      <p className="section-label">Files</p>
      <div className="card">
        {files.length === 0 && (
          <p className="faint" style={{ fontSize: 13, marginBottom: canEdit ? 12 : 0 }}>
            No files yet.
          </p>
        )}
        {files.map((f) => (
          <div
            key={f.id}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '8px 0',
              borderBottom: '1px solid var(--border)',
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <button
                onClick={() => download(f)}
                style={{
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  cursor: 'pointer',
                  color: 'var(--accent)',
                  fontSize: 13.5,
                  fontFamily: 'inherit',
                }}
              >
                {f.file_name}
              </button>
              <p className="faint" style={{ fontSize: 12 }}>
                {fmtSize(f.size_bytes)}
                {f.uploaded_by && <> · {names[f.uploaded_by] ?? '…'}</>} ·{' '}
                {new Date(f.created_at).toLocaleDateString()}
              </p>
            </div>
            <FlagButton targetType="file" targetId={f.id} userId={userId} />
            {(f.uploaded_by === userId || isLead) && (
              <button className="btn btn-sm btn-danger" onClick={() => remove(f)}>
                Delete
              </button>
            )}
          </div>
        ))}

        {canEdit && (
          <form onSubmit={upload} style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 12 }}>
            <input
              ref={inputRef}
              type="file"
              required
              style={{ flex: 1, fontSize: 13, color: 'var(--text-secondary)' }}
            />
            <button type="submit" className="btn" disabled={busy}>
              {busy ? 'Uploading…' : 'Upload'}
            </button>
          </form>
        )}
        {error && <p className="error-text" style={{ marginTop: 10 }}>{error}</p>}
      </div>
    </section>
  )
}
