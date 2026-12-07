"use client";

import { useTransition } from "react";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { setAccountCard } from "@/plaid/actions";

export function AccountCardSelect({
  accountId,
  cardId,
  cards,
}: {
  accountId: string;
  cardId: number | null;
  cards: { id: number; name: string }[];
}) {
  const [pending, startTransition] = useTransition();
  return (
    <NativeSelect
      size="sm"
      aria-label="Card for this account"
      disabled={pending}
      value={cardId ?? ""}
      onChange={(e) => {
        const value = e.target.value ? Number(e.target.value) : null;
        startTransition(() => setAccountCard(accountId, value));
      }}
    >
      <NativeSelectOption value="">Not mapped</NativeSelectOption>
      {cards.map((c) => (
        <NativeSelectOption key={c.id} value={c.id}>
          {c.name}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}
