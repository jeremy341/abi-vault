import { visibleSections, workspaceNavigation, type NavViewer } from "@/components/presentation/navigation";
import type { WorkspaceKey } from "@/features/workspaces/registry";
import type { HelpLink, HelpTopic } from "./content";

/*
 * A help link is shown only when the same person would see that page in the navigation.
 * The rules come from navigation.ts (permission and feature per tab), not from a copy here.
 */

/** Every address the navigation knows, including the pages below a tab. */
export function knownPaths(): string[] {
  return (Object.keys(workspaceNavigation) as WorkspaceKey[]).flatMap((workspace) =>
    workspaceNavigation[workspace].sections.flatMap((section) =>
      section.tabs.flatMap((tab) => [tab.href, ...(tab.pages ?? []).map((page) => page.href)]),
    ),
  );
}

/** The addresses this person may open, in the workspaces they can enter. */
export function openablePaths(workspaces: ReadonlyArray<WorkspaceKey>, viewer: NavViewer): Set<string> {
  const keys = workspaces.length ? workspaces : (["finance"] as WorkspaceKey[]);
  const paths = new Set<string>();
  for (const workspace of keys) {
    for (const section of visibleSections(workspace, viewer)) {
      for (const tab of section.tabs) {
        paths.add(tab.href);
        for (const page of tab.pages ?? []) paths.add(page.href);
      }
    }
  }
  return paths;
}

export function visibleLinks(topic: HelpTopic, openable: ReadonlySet<string>): HelpLink[] {
  return topic.links.filter((link) => openable.has(link.href));
}
