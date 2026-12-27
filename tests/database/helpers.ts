import { createHmac } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const secret = process.env.JWT_SECRET ?? "";
const url = process.env.POSTGREST_URL ?? "";

function sign(claims: Record<string, unknown>): string {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const body = `${part({ alg: "HS256", typ: "JWT" })}.${part({ ...claims, exp: Math.floor(Date.now() / 1000) + 3600 })}`;
  return `${body}.${createHmac("sha256", secret).update(body).digest("base64url")}`;
}

export function tokenFor(person: "organiser" | "team", sub: string): string {
  return sign({ role: "authenticated", sub, app_metadata: person === "organiser" ? { role: "organiser" } : {} });
}

export const apiUrl = url;

/** A client signed in as someone, talking to a local PostgREST (the same service Supabase uses). */
export function clientFor(person: "organiser" | "team", sub: string) {
  const token = sign({ role: "authenticated", sub, app_metadata: person === "organiser" ? { role: "organiser" } : {} });
  return createClient("http://local.test", token, {
    auth: { persistSession: false, autoRefreshToken: false },
    // Supabase serves the data API under /rest/v1. A bare PostgREST does not, so the prefix is removed here.
    global: { headers: { Authorization: `Bearer ${token}` }, fetch: (input, init) => fetch(String(input).replace("http://local.test/rest/v1", url), init) },
  });
}
