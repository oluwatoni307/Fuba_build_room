import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export function supabaseIsConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

/** A database client acting as the signed-in person. The access rules in the database decide what it may do. */
export async function createDb() {
  const store = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "", process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "", {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Called while a page is rendering, where cookies cannot be written. The middleware refreshes them instead.
        }
      },
    },
  });
}
