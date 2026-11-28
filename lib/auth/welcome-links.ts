export type WelcomeLink = "signIn" | "signUp" | "dashboard";

/** Signed-out visitors can sign in or register; signed-in visitors only go to the Übersicht. */
export function welcomeLinksFor(signedIn: boolean): WelcomeLink[] {
  return signedIn ? ["dashboard"] : ["signIn", "signUp"];
}
