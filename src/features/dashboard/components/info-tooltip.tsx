"use client";

import { Info } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

interface InfoTooltipProps {
  title?: string;
  children: React.ReactNode;
}

/**
 * A small "i" icon that, on click, pops up a plain-language definition.
 * Every instance ends with the same generic "ask your admin" line so
 * callers only need to supply the definition itself.
 */
export function InfoTooltip({ title, children }: InfoTooltipProps) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inline-flex h-4 w-4 items-center justify-center rounded-full text-muted-foreground hover:text-foreground transition-colors"
          aria-label={title ? `About ${title}` : "More information"}
        >
          <Info className="w-3.5 h-3.5" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="space-y-2">
        {title && <p className="font-medium">{title}</p>}
        <p className="text-muted-foreground">{children}</p>
        <p className="text-xs text-muted-foreground pt-2 border-t border-border">
          Contact your admin for more information.
        </p>
      </PopoverContent>
    </Popover>
  );
}
