import { NextResponse, type NextRequest } from "next/server";
import { confirmEmailLink, type EmailLinkType } from "@/data/auth";

const allowed: EmailLinkType[] = ["invite", "recovery", "email"];

// Invitation and password emails link here. A good link signs the person in and sends them to choose a password.
export async function GET(request: NextRequest) {
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type") as EmailLinkType | null;
  if (tokenHash && type && allowed.includes(type) && (await confirmEmailLink(tokenHash, type))) {
    return NextResponse.redirect(new URL("/sign-in?step=set-password", request.url));
  }
  return NextResponse.redirect(new URL("/sign-in?problem=link", request.url));
}
