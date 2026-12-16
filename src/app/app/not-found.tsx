import Link from "next/link";
import { MapPinOff } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="max-w-xl mx-auto py-12 text-center space-y-4">
      <MapPinOff className="w-10 h-10 mx-auto text-muted-foreground" />
      <h1 className="text-2xl font-bold">That page couldn&apos;t be found</h1>
      <p className="text-muted-foreground">
        This can happen if a resident, event, or other item belongs to a
        different establishment than the one you&apos;re currently viewing.
      </p>
      <Button asChild variant="secondary" className="rounded-xl">
        <Link href="/app">Back to dashboard</Link>
      </Button>
    </div>
  );
}
