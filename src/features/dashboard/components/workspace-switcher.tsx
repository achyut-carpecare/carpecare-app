"use client";

import { useRouter, usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type WorkspaceType = "establishment" | "family" | "organisation";

interface WorkspaceItem {
  id: string;
  name: string | null;
  groupLabel?: string | null;
}

export interface WorkspaceGroup {
  type: WorkspaceType;
  label: string;
  items: WorkspaceItem[];
}

interface WorkspaceSwitcherProps {
  groups: WorkspaceGroup[];
  activeType: WorkspaceType;
  activeItemId?: string;
}

const TYPE_HREF_PREFIX: Record<WorkspaceType, string> = {
  establishment: "/app/care-homes",
  family: "/app/care-homes",
  organisation: "/app/organisations",
};

export function WorkspaceSwitcher({
  groups,
  activeType,
  activeItemId,
}: WorkspaceSwitcherProps) {
  const router = useRouter();
  const pathname = usePathname();

  const activeGroup = groups.find((g) => g.type === activeType) ?? groups[0];

  if (!activeGroup) {
    return (
      <div className="text-xs text-muted-foreground px-1">
        Not a member of any establishment
      </div>
    );
  }

  // Only these exact home-level listing pages are safe to carry across a
  // switch - they mean the same thing under any care home. Anything deeper
  // (e.g. /patients/<id> or /patients/<id>/seizure-records/<id>) names a
  // specific resident/record that belongs to the OLD care home and almost
  // certainly doesn't exist under the new one, which produced a dead-end
  // 404 in testing when switching establishments from a resident's page.
  const SAFE_PRESERVE_SUBPATH = /^\/(patients|events|members)\/?$/;

  function navigateToItem(
    type: WorkspaceType,
    itemId: string,
    preserveSubpath: boolean,
  ) {
    const prefix = TYPE_HREF_PREFIX[type];

    if (preserveSubpath) {
      const match = pathname.match(
        /^\/app\/(care-homes|organisations)\/[^/]+(\/.*)?$/,
      );
      const remainder = match?.[2] ?? "";
      if (match && SAFE_PRESERVE_SUBPATH.test(remainder)) {
        router.push(`${prefix}/${itemId}${remainder}`);
        return;
      }
    }

    router.push(`${prefix}/${itemId}`);
  }

  function handleTypeChange(type: WorkspaceType) {
    if (type === activeType) return;
    const group = groups.find((g) => g.type === type);
    const firstItem = group?.items[0];
    if (!firstItem) return;
    navigateToItem(type, firstItem.id, false);
  }

  function handleItemChange(itemId: string) {
    if (itemId === activeItemId) return;
    navigateToItem(activeType, itemId, true);
  }

  return (
    <div className="space-y-2">
      {groups.length > 1 && (
        <div className="flex rounded-xl bg-muted/50 p-1 gap-0.5">
          {groups.map((group) => (
            <button
              key={group.type}
              type="button"
              onClick={() => handleTypeChange(group.type)}
              title={group.label}
              className={cn(
                "flex-1 min-w-0 truncate rounded-lg px-1.5 py-1.5 text-[11px] font-medium transition-colors",
                group.type === activeType
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {group.label}
            </button>
          ))}
        </div>
      )}

      {activeGroup.items.length > 1 ? (
        <Select value={activeItemId ?? ""} onValueChange={handleItemChange}>
          <SelectTrigger className="w-full rounded-xl border-border bg-muted/50 text-xs">
            <SelectValue
              placeholder={`Select ${activeGroup.label.toLowerCase()}`}
            />
          </SelectTrigger>
          <SelectContent>
            {activeGroup.items.map((item) => (
              <SelectItem key={item.id} value={item.id}>
                {item.name ?? "Unnamed"}
                {item.groupLabel && (
                  <span className="text-muted-foreground">
                    {" "}
                    · {item.groupLabel}
                  </span>
                )}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        // With only one item there's nothing to actually choose - a
        // dropdown here just opens to Radix's default "highlight the
        // already-selected row" state, which with a single row reads as
        // the whole thing turning into an odd checked/coloured box
        // instead of a list to pick from.
        <div className="flex h-9 w-full items-center rounded-xl border border-border bg-muted/50 px-3 py-2 text-xs">
          <span className="truncate font-medium text-foreground">
            {activeGroup.items[0]?.name ?? "Unnamed"}
          </span>
          {activeGroup.items[0]?.groupLabel && (
            <span className="ml-1 truncate text-muted-foreground">
              · {activeGroup.items[0].groupLabel}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
