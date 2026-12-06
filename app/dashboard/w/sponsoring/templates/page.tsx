import { getTemplateContext, listSponsorTemplates } from "@/features/sponsoring/actions/templates";
import { loadSponsoringData } from "@/features/sponsoring/data";
import { TemplatesManager } from "@/components/sponsoring/templates/TemplatesManager";

export default async function SponsoringTemplatesPage() {
  const [templates, context, data] = await Promise.all([
    listSponsorTemplates().catch(() => null),
    getTemplateContext().catch(() => null),
    loadSponsoringData().catch(() => null),
  ]);
  return (
    <TemplatesManager
      initialData={data?.ok ? data : null}
      initialTemplates={templates?.ok ? templates.templates : null}
      initialSenderName={context?.ok ? context.displayName : ""}
      initialLoadError={templates?.ok ? "" : "Die Vorlagen konnten nicht geladen werden."}
    />
  );
}
