# Workspaces and permissions

Abi Vault has one workspace per committee. The sidebar shows only the tabs of the
active workspace; people who belong to more than one switch with the dropdown on
the brand block (phone: "Mehr" sheet).

| Workspace | Route | Governed by |
| --- | --- | --- |
| Finanzen | `/dashboard/...` | class role (`admin`, `supervisor`, `student`) |
| Sponsoring | `/dashboard/w/sponsoring/...` | workspace role (`lead`, `member`, `viewer`) |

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
| `sponsoring:team` (manage members) | yes | no | no |

## Where it is enforced

1. `features/workspaces/registry.ts` and `features/auth/permissions.ts` define the tables.
2. Layouts call `guardRoute` / `guardWorkspaceRoute` and redirect to `/dashboard`.
3. Server actions call `requirePermission` / `requireWorkspacePermission`.
4. Postgres RLS is the last line: `app_private.workspace_role_of` and `can_workspace`
   back every Sponsoring policy, and `guard_sponsor_archive` keeps archiving to leads.

Migrations: `20261128000100_workspaces.sql`, `20261128000200_sponsoring.sql`.

## Adding a workspace

Add its key and permissions to the registry, a nav entry in
`components/presentation/navigation.ts`, a `workspaces` row per committee (extend the
default-workspaces trigger), tables with RLS through `can_workspace`, and pages under
`app/dashboard/w/<key>/`.

## Known limits

- Pledges in Sponsoring are not linked to the Finanzen ledger.
- Sponsoring's statuses and fields are a first version and need the committee's feedback.
