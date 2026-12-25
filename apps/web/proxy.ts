import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function proxy(request: NextRequest) {
  if (process.env.NEXT_DESKTOP_DEV === '1') {
    return NextResponse.next();
  }

  const { pathname } = request.nextUrl;

  // Protect /workspace and its subroutes
  if (pathname.startsWith('/workspace')) {
    const token =
      request.cookies.get('better-auth.session_token')?.value ||
      request.cookies.get('__Secure-better-auth.session_token')?.value;

    if (!token) {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('callbackURL', pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/workspace', '/workspace/:path*'],
};
