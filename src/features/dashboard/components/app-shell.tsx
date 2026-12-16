"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Bell,
  Briefcase,
  Building2,
  ChevronsUpDown,
  ClipboardCheck,
  HelpCircle,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Shield,
  User,
  Users,
  UserCog,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Separator } from "@/components/ui/separator";
import { signOut } from "@/features/auth/actions";
import {
  WorkspaceSwitcher,
  type WorkspaceGroup,
  type WorkspaceType,
} from "./workspace-switcher";

interface CareHome {
  id: string;
  name: string | null;
  kind: "family" | "domiciliary" | "residential";
  organisationId?: string | null;
}

interface Organisation {
  id: string;
  name: string | null;
}

interface AppShellProps {
  userEmail?: string | null;
  userRole: boolean;
  careHomes: CareHome[];
  adminCareHomeIds?: string[];
  itAdminCareHomeIds?: string[];
  personScopedCareHomeIds?: string[];
  organisations?: Organisation[];
  unreadNotificationCount?: number;
  pendingApprovalCount?: number;
  children: React.ReactNode;
}

interface NavItem {
  name: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

function resolveHref(item: NavItem, currentCareHomeId: string | undefined) {
  if (item.href === "/app") {
    return currentCareHomeId ? `/app/care-homes/${currentCareHomeId}` : "/app";
  }
  if (item.href === "/patients" && currentCareHomeId) {
    return `/app/care-homes/${currentCareHomeId}/patients`;
  }
  if (item.href === "/events" && currentCareHomeId) {
    return `/app/care-homes/${currentCareHomeId}/events`;
  }
  if (item.href === "/members" && currentCareHomeId) {
    return `/app/care-homes/${currentCareHomeId}/members`;
  }
  return item.href;
}

export function AppShell({
  userEmail,
  userRole,
  careHomes,
  adminCareHomeIds = [],
  itAdminCareHomeIds = [],
  personScopedCareHomeIds = [],
  organisations = [],
  unreadNotificationCount = 0,
  pendingApprovalCount = 0,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const careHomeMatch = pathname.match(/\/app\/care-homes\/([^/]+)/);
  const orgMatch = pathname.match(/\/app\/organisations\/([^/]+)/);
  const currentOrganisationId = orgMatch?.[1];
  const visitedCareHomeId = careHomeMatch?.[1];

  // On pages that aren't scoped to a care home (Notifications, Approvals,
  // Account), there's nothing in the URL to say which workspace is
  // "current" - remember the last one actually visited instead of
  // defaulting to an arbitrary careHomes[0], which made the sidebar jump
  // back to a different establishment than the one the carer had just
  // switched to (reported in testing: switching to "The Pines", then
  // visiting Notifications, showed the previous establishment again).
  // This is derived during render (not in an effect) per React's own
  // guidance for adjusting state from a changing value: AppShell stays
  // mounted across client-side navigation within /app, so this plain
  // state already survives from one page to the next in the same visit.
  const [prevVisitedCareHomeId, setPrevVisitedCareHomeId] =
    useState(visitedCareHomeId);
  const [lastCareHomeId, setLastCareHomeId] = useState<string | undefined>(
    visitedCareHomeId,
  );
  if (visitedCareHomeId !== prevVisitedCareHomeId) {
    setPrevVisitedCareHomeId(visitedCareHomeId);
    if (visitedCareHomeId) setLastCareHomeId(visitedCareHomeId);
  }

  const rememberedCareHomeId =
    lastCareHomeId && careHomes.some((h) => h.id === lastCareHomeId)
      ? lastCareHomeId
      : undefined;

  const currentCareHomeId =
    visitedCareHomeId ??
    (currentOrganisationId
      ? undefined
      : (rememberedCareHomeId ?? careHomes[0]?.id));

  const establishments = careHomes.filter((h) => h.kind !== "family");
  const families = careHomes.filter((h) => h.kind === "family");

  const orgNameById = new Map(organisations.map((o) => [o.id, o.name]));
  const withOrgLabel = (homes: CareHome[]) =>
    homes.map((h) => ({
      ...h,
      groupLabel: h.organisationId
        ? (orgNameById.get(h.organisationId) ?? undefined)
        : undefined,
    }));

  const currentCareHome = careHomes.find((h) => h.id === currentCareHomeId);

  const workspaceGroups: WorkspaceGroup[] = [
    ...(establishments.length > 0
      ? [
          {
            type: "establishment" as const,
            label: "Establishments",
            items: withOrgLabel(establishments),
          },
        ]
      : []),
    ...(families.length > 0
      ? [
          {
            type: "family" as const,
            label: "Family",
            items: withOrgLabel(families),
          },
        ]
      : []),
    ...(organisations.length > 0
      ? [
          {
            type: "organisation" as const,
            label: "Organisations",
            items: organisations,
          },
        ]
      : []),
  ];

  const activeWorkspaceType: WorkspaceType = currentOrganisationId
    ? "organisation"
    : currentCareHome
      ? currentCareHome.kind === "family"
        ? "family"
        : "establishment"
      : establishments.length > 0
        ? "establishment"
        : families.length > 0
          ? "family"
          : "organisation";

  const activeWorkspaceItemId = currentOrganisationId ?? currentCareHomeId;

  const workspaceNavItems: NavItem[] = [
    { name: "Dashboard", href: "/app", icon: LayoutDashboard },
    { name: "Residents", href: "/patients", icon: Users },
    { name: "All events", href: "/events", icon: Activity },
    { name: "Members", href: "/members", icon: UserCog },
  ];

  const crossWorkspaceNavItems: NavItem[] = [
    {
      name: "Notifications",
      href: "/app/notifications",
      icon: Bell,
      badge: unreadNotificationCount,
    },
    ...(adminCareHomeIds.length > 0
      ? [
          {
            name: "Approvals",
            href: "/app/approvals",
            icon: ClipboardCheck,
            badge: pendingApprovalCount,
          },
        ]
      : []),
  ];

  const adminItems: NavItem[] = [
    { name: "Establishments", href: "/app/admin", icon: Building2 },
    {
      name: "Organisations",
      href: "/app/admin/organisations",
      icon: Briefcase,
    },
    { name: "Users", href: "/app/admin/users", icon: Shield },
  ];

  const showWorkspaceNav = activeWorkspaceType !== "organisation";

  const allNavItems = [...workspaceNavItems, ...(userRole ? adminItems : [])];

  const activeNavItem = (() => {
    const candidates = allNavItems
      .map((item) => ({ item, href: resolveHref(item, currentCareHomeId) }))
      .filter(({ href }) => {
        if (href === "/app") return pathname === "/app";
        return pathname.startsWith(href);
      })
      .sort((a, b) => b.href.length - a.href.length);

    return candidates[0]?.item ?? null;
  })();

  function isActive(item: NavItem) {
    return item === activeNavItem;
  }

  const isMemberOfCurrentCareHome = currentCareHomeId
    ? careHomes.some((h) => h.id === currentCareHomeId)
    : false;
  const isAdminOfCurrentCareHome = currentCareHomeId
    ? adminCareHomeIds.includes(currentCareHomeId)
    : false;
  const isItAdminOfCurrentCareHome = currentCareHomeId
    ? itAdminCareHomeIds.includes(currentCareHomeId)
    : false;
  const isPersonScopedOfCurrentCareHome = currentCareHomeId
    ? personScopedCareHomeIds.includes(currentCareHomeId)
    : false;

  const currentCareHomeName = currentCareHome?.name ?? "Establishment";
  const viewingNonMemberCareHome =
    !!currentCareHomeId && !isMemberOfCurrentCareHome;

  return (
    <div className="min-h-full flex">
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <button
        onClick={() => setMobileOpen(!mobileOpen)}
        className="fixed top-4 left-4 z-50 lg:hidden p-2 rounded-lg bg-card border border-border shadow-sm"
      >
        {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
      </button>

      <aside
        className={`fixed lg:sticky top-0 left-0 h-screen w-[260px] border-r border-border bg-card flex flex-col z-40 transition-transform duration-200 ease-in-out ${
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        <div className="p-4 border-b border-border">
          <Link href="/app" className="flex items-center gap-2">
            <Image src="/logo.png" alt="" width={28} height={28} priority />
            <span className="font-heading font-semibold text-lg text-primary-text">
              Carpe Care
            </span>
          </Link>
        </div>

        <nav className="flex-1 p-3 space-y-6 overflow-y-auto">
          <div className="space-y-2 px-3">
            <WorkspaceSwitcher
              groups={workspaceGroups}
              activeType={activeWorkspaceType}
              activeItemId={activeWorkspaceItemId}
            />
            {viewingNonMemberCareHome && (
              <div className="text-xs text-muted-foreground px-1">
                Viewing:{" "}
                <span className="font-medium text-foreground">
                  {currentCareHomeName}
                </span>
              </div>
            )}
          </div>

          <div className="space-y-1">
            {crossWorkspaceNavItems.map((item) => {
              const active = pathname.startsWith(item.href);
              const Icon = item.icon;

              return (
                <Link
                  key={item.name}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors ${
                    active
                      ? "bg-primary/10 text-primary-text font-semibold"
                      : "text-muted-foreground hover:bg-muted"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span className="flex-1">{item.name}</span>
                  {!!item.badge && (
                    <Badge
                      variant="secondary"
                      className="rounded-full px-1.5 min-w-5 justify-center"
                    >
                      {item.badge > 99 ? "99+" : item.badge}
                    </Badge>
                  )}
                </Link>
              );
            })}
          </div>

          {showWorkspaceNav && (
            <div className="space-y-1">
              {workspaceNavItems.map((item) => {
                const href = resolveHref(item, currentCareHomeId);
                const active = isActive(item);
                const Icon = item.icon;

                const requiresCareHome =
                  item.href === "/patients" ||
                  item.href === "/events" ||
                  item.href === "/members";
                if (requiresCareHome && !currentCareHomeId) {
                  return null;
                }

                if (
                  item.href === "/members" &&
                  !userRole &&
                  !isAdminOfCurrentCareHome
                ) {
                  return null;
                }

                // IT Admin manages logins and access, not clinical data -
                // Dashboard/Residents/Events would only ever 403 for them.
                const isClinicalOnlyLink =
                  item.href === "/app" ||
                  item.href === "/patients" ||
                  item.href === "/events";
                if (
                  isClinicalOnlyLink &&
                  !userRole &&
                  isItAdminOfCurrentCareHome
                ) {
                  return null;
                }

                // The establishment-wide dashboard has nothing a
                // person-scoped member can see - it just redirects them to
                // Residents (already filtered to their grants). No point
                // showing a link that only ever bounces elsewhere.
                if (
                  item.href === "/app" &&
                  !userRole &&
                  isPersonScopedOfCurrentCareHome
                ) {
                  return null;
                }

                return (
                  <Link
                    key={item.name}
                    href={href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors ${
                      active
                        ? "bg-primary/10 text-primary-text font-semibold"
                        : "text-muted-foreground hover:bg-muted"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {item.name}
                  </Link>
                );
              })}
            </div>
          )}

          {userRole && (
            <div className="space-y-1">
              <div className="px-3 py-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Administration
                </span>
              </div>
              {adminItems.map((item) => {
                const active = isActive(item);
                const Icon = item.icon;

                return (
                  <Link
                    key={item.name}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors ${
                      active
                        ? "bg-primary/10 text-primary-text font-semibold"
                        : "text-muted-foreground hover:bg-muted"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {item.name}
                  </Link>
                );
              })}
            </div>
          )}
        </nav>

        <Separator />

        <div className="p-3">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-primary-text">
                  <User className="w-4 h-4" />
                </span>
                <span className="flex-1 truncate text-left">
                  {userEmail ?? "Account"}
                </span>
                <ChevronsUpDown className="w-4 h-4 shrink-0" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" side="top" className="w-56">
              <DropdownMenuItem asChild>
                <Link href="/app/account">
                  <Settings className="w-4 h-4" />
                  Account
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/help">
                  <HelpCircle className="w-4 h-4" />
                  Help
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <a
                  href="https://www.carpecare.co.uk/"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Home className="w-4 h-4" />
                  Visit website
                </a>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onClick={() => signOut()}>
                <LogOut className="w-4 h-4" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </aside>

      <main className="flex-1 min-h-screen p-6 pt-16 lg:pt-6">{children}</main>
    </div>
  );
}
