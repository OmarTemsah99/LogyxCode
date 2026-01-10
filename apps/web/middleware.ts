import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function middleware(request: NextRequest) {
  const token = request.cookies.get('better-auth.session_token') || request.cookies.get('__Secure-better-auth.session_token');
  const { pathname } = request.nextUrl;

  // Paths that require authentication
  // You can adjust this list as needed. For now, let's say '/' is protected, 
  // but we want to allow login/signup.
  // Actually, usually landing page is public. Let's assume dashboard or similar is protected.
  // For this task, let's protect everything EXCEPT auth routes and public assets.
  
  if (pathname.startsWith('/_next') || pathname.startsWith('/static') || pathname.includes('.')) {
      return NextResponse.next();
  }

  if (pathname.startsWith('/login') || pathname.startsWith('/signup')) {
    if (token) {
      return NextResponse.redirect(new URL('/', request.url));
    }
    return NextResponse.next();
  }

  // If no token and trying to access protected route (everything else)
  // Check if we have a refresh token? Middleware can't easily refresh without calling API.
  // Better to just redirect to login and let client side handle refresh if we want advanced logic.
  // For MVP, if no access token -> redirect to login.
  if (!token) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico).*)'],
};
