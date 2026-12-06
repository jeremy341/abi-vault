import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { authEntryHref } from "@/lib/auth/sign-in-destination";

// Reject anonymous dashboard requests before streaming the branded loading state.
// The server layout still checks auth and all existing workspace/role guards.
const middleware = clerkMiddleware(async (getAuth, request) => {
    const path = request.nextUrl.pathname;
    if ((path === "/dashboard" || path.startsWith("/dashboard/")) && !(await getAuth()).isAuthenticated) {
        const destination = `${path}${request.nextUrl.search}`;
        return NextResponse.redirect(new URL(authEntryHref("sign-in", destination), request.url));
    }
});

export default function proxy(...args: Parameters<typeof middleware>) {
    if (process.env.ABI_VAULT_LOCAL_MODE === "true") return NextResponse.next();
    return middleware(...args);
}

export const config = {
    matcher: [
        "/((?!manifest\\.webmanifest$|_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico)).*)",
        "/__clerk/:path*",
        "/(api|trpc)(.*)",
    ],
};
