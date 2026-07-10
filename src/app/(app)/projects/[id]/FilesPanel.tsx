'use client'

import { useMemo, useRef, useState } from 'react'
import { FileText, Paperclip, Upload } from 'lucide-react'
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

const MAX_BYTES = 50 * 1024 * 1024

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
      setError('Files are limited to 50 MB.')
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
    <section>
      <div className="panel">
        <div className="panel-head">
          <span className="panel-title">
            <Paperclip size={14} /> Files
          </span>
          <span className="faint" style={{ marginLeft: 'auto', fontSize: 12 }}>
            {files.length === 0 ? '' : `${files.length} file${files.length === 1 ? '' : 's'} · 20 MB max`}
          </span>
        </div>

        {files.length === 0 && <p className="empty">No files yet.</p>}

        {files.map((f) => (
          <div key={f.id} className="panel-row">
            <span className="entity-icon" style={{ width: 30, height: 30, borderRadius: 8 }}>
              <FileText size={14} />
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <button
                onClick={() => download(f)}
                title="Download"
                style={{
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  cursor: 'pointer',
                  color: 'var(--accent-text)',
                  fontSize: 13.5,
                  fontWeight: 500,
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
          <form onSubmit={upload} className="panel-foot" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input
              ref={inputRef}
              type="file"
              required
              style={{ flex: 1, fontSize: 13, color: 'var(--text-secondary)' }}
            />
            <button type="submit" className="btn" disabled={busy}>
              <Upload size={14} /> {busy ? 'Uploading…' : 'Upload'}
            </button>
          </form>
        )}
        {error && <p className="error-text" style={{ padding: '10px 18px' }}>{error}</p>}
      </div>
    </section>
  )
}
