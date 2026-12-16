import Link from "next/link";
import { Mail } from "lucide-react";
import { createClient } from "@/features/auth/server";
import { db } from "@/features/database";
import { getUserProfileById } from "@/features/database/queries";
import { UserMenu } from "./UserMenu";

// Deliberately distinct from the shared formatName in dashboard/lib/format
// - this greets the CURRENTLY SIGNED-IN user ("there" reads naturally as
// "Hi there"), unlike every other formatName call site, which names a
// third party in an admin-facing list ("Unknown"/"Someone").
function formatGreetingName(first?: string | null, last?: string | null) {
  return [first, last].filter(Boolean).join(" ") || "there";
}

export async function Header() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const profile = user ? await getUserProfileById(db, user.id) : undefined;

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border/40 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="layout-wide px-4">
        <div className="layout-center flex h-16 items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <span
              className="text-xl font-bold tracking-tight text-primary-text"
              style={{ fontFamily: "var(--font-heading)" }}
            >
              Carpe Care
            </span>
          </Link>

          <div className="flex items-center gap-4">
            <a
              href="mailto:contact@carpecare.co.uk"
              className="hidden items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground sm:flex"
            >
              <Mail className="size-4" />
              <span>contact@carpecare.co.uk</span>
            </a>
            <Link
              href="/help"
              className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              Help
            </Link>

            {user ? (
              <UserMenu
                name={formatGreetingName(profile?.firstName, profile?.lastName)}
                email={user.email}
              />
            ) : (
              <Link
                href="/auth/login"
                className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                Sign in
              </Link>
            )}

            <a
              href="#updates"
              className="inline-flex items-center justify-center rounded-full border border-transparent bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              Get Updates
            </a>
          </div>
        </div>
      </div>
    </header>
  );
}
