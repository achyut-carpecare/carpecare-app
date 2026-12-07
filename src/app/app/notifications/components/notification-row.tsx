"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Clock, Mail, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDateTime } from "@/features/dashboard/lib/format";
import { markNotificationReadAction } from "../lib/actions";

interface Notification {
  id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

const ICON_BY_TYPE: Record<
  string,
  React.ComponentType<{ className?: string }>
> = {
  share_request_pending: Mail,
  share_request_approved: CheckCircle2,
  share_request_declined: XCircle,
  share_request_expired: Clock,
};

export function NotificationRow({
  notification,
}: {
  notification: Notification;
}) {
  const router = useRouter();
  const Icon = ICON_BY_TYPE[notification.type] ?? Mail;
  const isUnread = !notification.readAt;
  const [isNavigating, setIsNavigating] = useState(false);

  // Wait for the read-receipt to land before navigating, rather than firing
  // it alongside a plain <Link> and hoping it lands first - the bell badge
  // on the destination page would otherwise read a stale unread count.
  async function handleClick(event: React.MouseEvent) {
    if (!isUnread) return;
    event.preventDefault();
    if (isNavigating) return;
    setIsNavigating(true);
    await markNotificationReadAction(notification.id);
    if (notification.link) {
      router.push(notification.link);
    } else {
      setIsNavigating(false);
    }
  }

  const content = (
    <div
      className={cn(
        "flex items-start gap-3 rounded-xl p-3 transition-colors hover:bg-muted/50",
        isUnread && "bg-primary/5",
      )}
    >
      <Icon className="w-5 h-5 text-primary-text mt-0.5 shrink-0" />
      <div className="flex-1 space-y-0.5">
        <p className="text-sm font-medium">{notification.title}</p>
        {notification.body && (
          <p className="text-sm text-muted-foreground">{notification.body}</p>
        )}
        <p className="text-xs text-muted-foreground">
          {formatDateTime(notification.createdAt)}
        </p>
      </div>
      {isUnread && (
        <span className="w-2 h-2 rounded-full bg-primary mt-1.5 shrink-0" />
      )}
    </div>
  );

  if (!notification.link) {
    return (
      <div onClick={handleClick} className="cursor-default">
        {content}
      </div>
    );
  }

  return (
    <Link href={notification.link} onClick={handleClick}>
      {content}
    </Link>
  );
}
