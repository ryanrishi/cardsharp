"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { labelTransaction } from "@/app/credits/actions";

export function TransactionLabelForm({ transactionId, credits }: { transactionId: string; credits: { id: number; name: string }[] }) {
  const [choice, setChoice] = useState("");
  const [pending, startTransition] = useTransition();
  return (
    <div className="flex items-center gap-2">
      <NativeSelect size="sm" aria-label="Label" value={choice} onChange={(e) => setChoice(e.target.value)}>
        <NativeSelectOption value="">Label as…</NativeSelectOption>
        {credits.map((c) => (
          <NativeSelectOption key={c.id} value={`credit:${c.id}`}>
            {c.name}
          </NativeSelectOption>
        ))}
        <NativeSelectOption value="offer">Offer savings</NativeSelectOption>
        <NativeSelectOption value="ignore">Ignore</NativeSelectOption>
      </NativeSelect>
      <Button variant="outline" size="sm" disabled={!choice || pending} onClick={() => startTransition(() => labelTransaction(transactionId, choice))}>
        Save
      </Button>
    </div>
  );
}
