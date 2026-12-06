import { createHash } from "node:crypto";
import EntryBar from "@/components/EntryBar";
import { ROLE_LABEL, canDo } from "@/features/people/roles";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { JoinActions } from "./JoinActions";

export const dynamic = "force-dynamic";

async function previewInvitation(token: string) {
  // All issued links use 32 random bytes, encoded as base64url.
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;

  const hash = createHash("sha256").update(token).digest("hex");
  const { data: invite, error } = await createSupabaseAdminClient()
    .from("organization_invite_links")
    .select("role, uses, max_uses, expires_at, revoked_at, committees(name)")
    .eq("token_hash", hash)
    .maybeSingle<{
      role: string;
      uses: number;
      max_uses: number;
      expires_at: string;
      revoked_at: string | null;
      committees: { name: string } | null;
    }>();

  if (error || !invite?.committees || invite.revoked_at || invite.uses >= invite.max_uses ||
      !(Date.parse(invite.expires_at) > Date.now())) return null;
  if (invite.role !== "admin" && invite.role !== "supervisor" && invite.role !== "student") return null;

  // Older student links are accepted as Finanzteam by acceptRoleInviteLink.
  const role: "admin" | "supervisor" = invite.role === "admin" ? "admin" : "supervisor";
  return { className: invite.committees.name, role };
}

export default async function JoinPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invitation = await previewInvitation(token);

  return (
    <div className="entry">
      <EntryBar />
      <main className="entry-main">
        <div className="entry-panel">
          {invitation ? (
            <>
              <div>
                <h1 className="entry-title">Einladung zur Klasse</h1>
                <p className="entry-desc">Du wurdest zu {invitation.className} eingeladen als {ROLE_LABEL[invitation.role]}.</p>
              </div>
              <section className="entry-permissions" aria-labelledby="invite-permissions">
                <h2 id="invite-permissions">Das darfst du in Finanzen</h2>
                <ul>
                  {canDo(invitation.role).map((text) => <li key={text}>{text}</li>)}
                </ul>
              </section>
              <JoinActions token={token} />
            </>
          ) : (
            <div>
              <h1 className="entry-title">Dieser Einladungslink ist ungültig</h1>
              <p className="entry-desc">Frag einen Admin deiner Klasse nach einem neuen Link.</p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
