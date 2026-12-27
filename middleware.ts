import { NextResponse, type NextRequest } from "next/server";
import { readSession } from "./data/supabase-middleware";

// The pages check who you are before they load. The database checks again for every read and write.
export async function middleware(request: NextRequest) {
  const { response, role } = await readSession(request);
  const path = request.nextUrl.pathname;
  const go = (to: string) => {
    const redirect = NextResponse.redirect(new URL(to, request.url));
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    return redirect;
  };

  if (path.startsWith("/organiser")) {
    if (role === "organiser") return response;
    return go(role === "team" ? "/team" : "/sign-in");
  }
  if (!role) return go("/sign-in");
  if (role === "organiser") return go("/organiser/marking");
  return response;
}

export const config = { matcher: ["/team/:path*", "/organiser/:path*"] };
