"use client";

import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { setCreditUsed } from "@/app/credits/actions";

export function CreditUsedToggle({ creditId, periodStart, marked }: { creditId: number; periodStart: string; marked: boolean }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant={marked ? "ghost" : "outline"}
      size="sm"
      disabled={pending}
      onClick={() => startTransition(() => setCreditUsed(creditId, periodStart, !marked))}
    >
      {marked ? "Undo" : "Mark used"}
    </Button>
  );
}
