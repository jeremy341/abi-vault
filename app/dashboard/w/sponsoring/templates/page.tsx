import { getTemplateContext, listSponsorTemplates } from "@/features/sponsoring/actions/templates";
import { TemplatesManager } from "@/components/sponsoring/templates/TemplatesManager";

export default async function SponsoringTemplatesPage() {
  const [templates, context] = await Promise.all([
    listSponsorTemplates().catch(() => null),
    getTemplateContext().catch(() => null),
  ]);
  return (
    <TemplatesManager
      initialTemplates={templates?.ok ? templates.templates : null}
      initialSenderName={context?.ok ? context.displayName : ""}
      initialLoadError={templates?.ok ? "" : "Die Vorlagen konnten nicht geladen werden."}
    />
  );
}
