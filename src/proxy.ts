import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

// Next.js 16 proxy (formerly middleware). Protects every app route:
// unauthenticated requests are redirected to /login. Also refreshes the
// Supabase session cookie on each request, per the @supabase/ssr pattern.
export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // IMPORTANT: getUser() validates the JWT against Supabase Auth.
  // Do not replace with getSession(), which trusts the cookie unverified.
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const path = request.nextUrl.pathname
  const isPublic = path === '/login' || path.startsWith('/auth')

  if (!user && !isPublic) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.search = ''
    return NextResponse.redirect(url)
  }

  // Disabled users are blocked on every request: sign out and bounce to login.
  // Checked here (not just RLS) so a disabled account loses the whole app.
  if (user && !isPublic) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('disabled')
      .eq('id', user.id)
      .single()
    if (profile?.disabled) {
      await supabase.auth.signOut({ scope: 'local' })
      const url = request.nextUrl.clone()
      url.pathname = '/login'
      url.search = 'disabled=1'
      return NextResponse.redirect(url)
    }
  }

  if (user && path === '/login') {
    const url = request.nextUrl.clone()
    url.pathname = '/'
    url.search = ''
    return NextResponse.redirect(url)
  }

  // Must return supabaseResponse as-is so refreshed auth cookies reach the
  // browser; replacing it would desync sessions.
  return supabaseResponse
}

export const config = {
  matcher: [
    // All routes except Next.js internals and static assets.
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
}
