import { redirect } from 'next/navigation'

// The timeline is now a tab inside the project workspace. Old links (e.g. in
// notification emails or bookmarks) land here and get forwarded.
export default async function TimelinePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  redirect(`/projects/${id}?tab=timeline`)
}
