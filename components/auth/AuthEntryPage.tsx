import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { isLocalMode } from "@/lib/auth/local";
import { isBaseAuthEntry, signInDestination } from "@/lib/auth/sign-in-destination";
import { AuthFrame } from "./AuthFrame";
import { AuthForm } from "./AuthForm";

export default async function AuthEntryPage({ mode, steps, query }: {
  mode: "sign-in" | "sign-up";
  steps: string[] | undefined;
  query: Record<string, string | string[] | undefined>;
}) {
  const destination = signInDestination(query.redirect_url);
  const entry = isBaseAuthEntry(steps, query);
  if (entry && (isLocalMode() || (await auth()).isAuthenticated)) redirect(destination);
  return <AuthFrame><AuthForm mode={mode} destination={destination} entry={entry} /></AuthFrame>;
}
