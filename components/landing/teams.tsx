import { Check, ChevronsUpDown, Mail, User } from "lucide-react";
import { cn } from "cn";

import { Chapter, Panel, Tile } from "./chapter";

const WORKSPACES = [
  { name: "Personal", detail: "Your own websites", initial: null, active: false },
  { name: "Northside Dental", detail: "Team · 4 websites", initial: "N", active: true },
  { name: "Harbor Roofing", detail: "Team · 2 websites", initial: "H", active: false },
];

const MEMBERS = [
  { name: "Sam Rivera", role: "Owner", tone: "bg-primary/20 text-primary" },
  { name: "Priya Shah", role: "Admin", tone: "bg-chart-2/20 text-chart-2" },
  { name: "Leo Martin", role: "Member", tone: "bg-chart-4/20 text-chart-4" },
];

const ROLES = [
  { role: "Member", can: "Views every website and its analytics" },
  { role: "Admin", can: "Also adds websites and invites people" },
  { role: "Owner", can: "Also manages roles and the workspace itself" },
];

export function TeamsChapter() {
  return (
    <Chapter
      id="teams"
      title="Bring your team, or your clients"
      description={
        <p>
          Keep your own websites in your personal workspace, and create a team
          workspace for your business or for each client. Invite people by
          email and choose what they can do.
        </p>
      }
    >
      <Panel className="grid gap-2.5 md:grid-cols-2">
        <Tile className="p-2">
          <p className="px-2.5 pt-2 pb-1 text-xs text-muted-foreground">Workspaces</p>
          <ul>
            {WORKSPACES.map((workspace) => (
              <li
                key={workspace.name}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-2.5 py-2",
                  workspace.active && "bg-foreground/6",
                )}
              >
                <span
                  aria-hidden
                  className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/20 text-sm font-semibold text-primary"
                >
                  {workspace.initial ?? <User className="size-4" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{workspace.name}</span>
                  <span className="block text-xs text-muted-foreground">{workspace.detail}</span>
                </span>
                {workspace.active ? (
                  <Check className="size-4 text-primary" aria-label="Current workspace" />
                ) : (
                  <ChevronsUpDown className="size-3.5 text-transparent" aria-hidden />
                )}
              </li>
            ))}
          </ul>
        </Tile>

        <Tile>
          <p className="text-sm font-semibold">Northside Dental members</p>
          <ul className="mt-3 flex flex-col gap-2.5">
            {MEMBERS.map((member) => (
              <li key={member.name} className="flex items-center gap-3 text-sm">
                <span
                  aria-hidden
                  className={cn("flex size-7 items-center justify-center rounded-full text-xs font-semibold", member.tone)}
                >
                  {member.name[0]}
                </span>
                <span className="flex-1 truncate">{member.name}</span>
                <span className="rounded-md bg-foreground/6 px-2 py-0.5 text-xs">{member.role}</span>
              </li>
            ))}
            <li className="flex items-center gap-3 text-sm text-muted-foreground">
              <span aria-hidden className="flex size-7 items-center justify-center rounded-full ring-1 ring-foreground/15 ring-inset">
                <Mail className="size-3.5" />
              </span>
              <span className="flex-1 truncate">jordan@northside…</span>
              <span className="text-xs">Invited</span>
            </li>
          </ul>
        </Tile>

        <dl className="grid gap-2.5 sm:grid-cols-3 md:col-span-2">
          {ROLES.map((item) => (
            <div key={item.role} className="rounded-2xl px-4 py-3 ring-1 ring-foreground/8">
              <dt className="text-sm font-semibold">{item.role}</dt>
              <dd className="mt-0.5 text-sm text-muted-foreground">{item.can}</dd>
            </div>
          ))}
        </dl>
      </Panel>
    </Chapter>
  );
}
