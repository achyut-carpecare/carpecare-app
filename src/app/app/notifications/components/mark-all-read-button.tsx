"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { markAllNotificationsReadAction } from "../lib/actions";

export function MarkAllReadButton() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function handleClick() {
    startTransition(async () => {
      const result = await markAllNotificationsReadAction();
      if (result.error) {
        toast.error(result.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <Button
      variant="outline"
      size="sm"
      className="rounded-xl"
      disabled={isPending}
      onClick={handleClick}
    >
      <CheckCheck className="w-4 h-4 mr-2" />
      Mark all read
    </Button>
  );
}
