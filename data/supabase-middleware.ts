import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export type Role = "organiser" | "team";

/** Refreshes the sign-in cookies and says who is signed in. Never throws: any failure means signed out. */
export async function readSession(request: NextRequest): Promise<{ response: NextResponse; role: Role | null }> {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return { response, role: null };
  try {
    const supabase = createServerClient(url, key, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          for (const { name, value } of list) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of list) response.cookies.set(name, value, options);
        },
      },
    });
    const { data, error } = await supabase.auth.getClaims();
    if (error || !data?.claims) return { response, role: null };
    const appMeta = data.claims.app_metadata as { role?: string } | undefined;
    return { response, role: appMeta?.role === "organiser" ? "organiser" : "team" };
  } catch {
    return { response, role: null };
  }
}
