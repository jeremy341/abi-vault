# Workspaces and permissions

Abi Vault has one workspace per committee. The sidebar shows only the sections of the
active workspace; people who belong to more than one switch with the dropdown on
the brand block (phone: "Mehr" sheet). Quick search (Cmd/Ctrl+K) lists the pages of
every workspace the person can enter.

| Workspace | Route | Governed by |
| --- | --- | --- |
| Finanzen | `/dashboard/...` | class role (`admin`, `supervisor`, `student`) |
| Sponsoring | `/dashboard/w/sponsoring/...` | workspace role (`lead`, `member`, `viewer`) |

## Navigation

A section with several routes shows them as tabs under the page title. People see
only the tabs they may open; a section without any is not shown, and a single tab
shows no bar.

| Workspace | Section | Tabs |
| --- | --- | --- |
| Finanzen | Übersicht | `/dashboard` |
| Finanzen | Buchungen | Transaktionen, Erstattungen (only where the feature is on) |
| Finanzen | Belege | Belege |
| Finanzen | Kassen | Kassen, Bankverbindungen |
| Finanzen | Planung | Ziele, Beiträge |
| Finanzen | Berichte | Auswertung, Kassenbericht |
| Finanzen | Abschluss | Monatsabschluss |
| Finanzen | Prüfung | Prüfung (has its own views inside the page) |
| Finanzen | Verwaltung | Personen, Sperren und Verlauf (`/dashboard/admin`), Einstellungen |
| Sponsoring | Übersicht | `/dashboard/w/sponsoring` |
| Sponsoring | Firmen | Liste, Pipeline, Verlauf |
| Sponsoring | Aufgaben | Aufgaben |
| Sponsoring | Angebote | Pakete, Vorlagen |
| Sponsoring | Team | Team |

Students see Übersicht, Buchungen (Transaktionen, plus Erstattungen where on), Planung
and Berichte (Auswertung; a student auditor also gets Prüfung). Kassen, Bankverbindungen
and Verwaltung do not appear for them. The phone dock holds a person's first four
sections; the rest is under "Mehr".

### Hilfe and the welcome tour

"Hilfe" (`/dashboard/help`, `helpEntry` in `navigation.ts`) is open to every signed-in person. It
belongs to no workspace, section or tab, so it adds no tab bar and no dock slot. It sits in the
sidebar foot as "Hilfe und Rundgang" (a small menu: "Hilfe öffnen", "Rundgang starten"), in the
"Mehr" sheet, and in quick search ("Hilfe öffnen", "Rundgang starten"). On the help page the
menu stays the one the person came from.

The welcome tour ("Willkommens-Rundgang", `components/onboarding/`, steps in `features/onboarding/tour.ts`)
opens by itself the first time the dashboard is open on a device, 4 to 6 steps, plain German.
`tourSteps()` picks the steps from what the person may do, not from a guess about their job:

| Who | Steps |
| --- | --- |
| Admin | Willkommen, Buchungen, Belege, Wer darf was (can set up access and close months), Sponsoring (if allowed), Hilfe |
| Supervisor | The same, "Wer darf was" says "Finanzteam: du buchst und lädst Belege hoch" |
| Student | Willkommen (read-only), Das siehst du und das nicht (and why), Buchungen, Ziele (if allowed), Sponsoring (if allowed), Hilfe |
| Sponsoring lead / member / viewer | The Sponsoring step says what that level may do (Ziel, Pakete, Team / Firmen und Kontakte / ansehen) |

"Zeig mir" appears only for a page the person may open. "gesehen" is kept in `localStorage` per device
and per `TOUR_VERSION` (`features/onboarding/progress.ts`); "Später", Escape and the close button hide it
for the visit and count, and after two of them it stops opening by itself. No database change. It never
opens on sign-in pages, in print, over another dialog, or for automated browsers (`?rundgang=1` starts it).

## Two kinds of role

- **Class role** (`committee_memberships.role`): decides everything in Finanzen.
- **Workspace role** (`workspace_memberships.role`): decides what a person may do in
  one other workspace.

### Who gets into which workspace

| Class role | Finanzen | Other workspaces |
| --- | --- | --- |
| `admin` | full | implicit `lead` in every workspace, no membership needed |
| `supervisor` | books and reviews | only with a workspace membership |
| `student` | read-only transparency view | only with a workspace membership |

"Access to both" is therefore a class role plus a workspace membership. A student
who is a Sponsoring `member` can edit companies there and still sees only the
transparency view in Finanzen. Class admins and workspace leads add and remove
people on the workspace's Team page. Only people who are active class members can
be added, and nobody can change their own role.

### Sponsoring permissions

| Permission | lead | member | viewer |
| --- | :-: | :-: | :-: |
| `sponsoring:view` | yes | yes | yes |
| `sponsoring:edit` (companies, contacts) | yes | yes | no |
| `sponsoring:archive` | yes | no | no |
| `sponsoring:manage` (goal, packages) | yes | no | no |
| `sponsoring:team` (manage members) | yes | no | no |

### Sponsoring features

| Funktion | `lead` | `member` | `viewer` |
| --- | --- | --- | --- |
| Ziel | ansehen, verwalten | ansehen | ansehen |
| Pipeline | lesen, anlegen, ändern, archivieren | lesen, anlegen, ändern | lesen |
| Kontakte | lesen, anlegen, ändern, löschen | lesen, anlegen, ändern, löschen | lesen |
| Pakete | ansehen, anlegen, ändern | ansehen | ansehen |
| Vorlagen | lesen, anlegen, ändern, alle löschen | lesen, anlegen, ändern, eigene löschen | lesen |
| Dokumente | lesen, hochladen, alle löschen | lesen, hochladen, eigene löschen | lesen |
| Export | ja | ja | ja |
| Mit Finanzen verknüpfen | ja | ja | ansehen |

Eine neue Buchung in Finanzen benötigt zusätzlich die Finanzen-Berechtigung
`createTransactions`. Pledges in Sponsoring sind selbst keine Buchungen.

## Where it is enforced

1. `features/workspaces/registry.ts` and `features/auth/permissions.ts` define the tables.
2. Layouts call `guardRoute` / `guardWorkspaceRoute` and redirect to `/dashboard`.
3. Server actions call `requirePermission` / `requireWorkspacePermission`.
4. Postgres RLS is the last line: `app_private.workspace_role_of` and `can_workspace`
   back every Sponsoring policy, and `guard_sponsor_archive` keeps archiving to leads.

Migrations: `20261128000100_workspaces.sql`, `20261128000200_sponsoring.sql`,
`20261128000300_sponsoring_extensions.sql`.

## Adding a workspace

Add its key and permissions to the registry, its sections and tabs in
`components/presentation/navigation.ts`, a `workspaces` row per committee (extend the
default-workspaces trigger), tables with RLS through `can_workspace`, and pages under
`app/dashboard/w/<key>/`.

## Known limits

- Ein Pledge ist keine Finanzen-Buchung; es kann mit einer bestehenden Buchung verknüpft werden.
- Sponsoring's statuses and fields are a first version and need the committee's feedback.
