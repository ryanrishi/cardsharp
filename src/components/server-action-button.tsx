"use client";

import { useTransition } from "react";
import { Button } from "@/components/ui/button";

export function ServerActionButton({ action, children }: { action: () => Promise<void>; children: React.ReactNode }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button variant="outline" size="sm" disabled={pending} onClick={() => startTransition(action)}>
      {pending ? "Working…" : children}
    </Button>
  );
}
