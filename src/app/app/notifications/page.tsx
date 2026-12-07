import { Bell } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireAuthenticatedUser } from "@/features/auth/guards";
import { db } from "@/features/database";
import { getNotificationsForUser } from "@/features/database/queries";
import { PageHeader } from "@/features/dashboard/components/page-header";
import { AccessDenied } from "@/features/dashboard/components/access-denied";
import { MarkAllReadButton } from "./components/mark-all-read-button";
import { NotificationRow } from "./components/notification-row";

export default async function NotificationsPage() {
  const auth = await requireAuthenticatedUser();
  if (auth.error || !auth.profile) {
    return <AccessDenied />;
  }

  const notifications = await getNotificationsForUser(db, auth.userId);
  const hasUnread = notifications.some((n) => !n.readAt);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        subtitle="Updates on share requests and other activity that needs your attention"
        actions={hasUnread ? <MarkAllReadButton /> : undefined}
      />

      <Card className="rounded-2xl">
        <CardHeader className="pb-3">
          <CardTitle className="text-lg flex items-center gap-2">
            <Bell className="w-5 h-5 text-primary-text" />
            Recent
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-1">
          {notifications.length === 0 && (
            <p className="text-sm text-muted-foreground py-6 text-center">
              No notifications yet.
            </p>
          )}
          {notifications.map((notification) => (
            <NotificationRow
              key={notification.id}
              notification={notification}
            />
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
