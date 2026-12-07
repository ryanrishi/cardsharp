"use client";

import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { setMerchantCategory, setTransactionCategory } from "@/plaid/actions";

export function CategoryPicker({
  transactionId,
  merchantKey,
  categoryId,
  overridden,
  categories,
}: {
  transactionId: string;
  merchantKey: string;
  categoryId: string;
  overridden: boolean;
  categories: { id: string; label: string }[];
}) {
  const [pending, startTransition] = useTransition();
  return (
    <div className="flex items-center gap-1">
      <NativeSelect
        size="sm"
        aria-label="Category"
        disabled={pending}
        value={categoryId}
        onChange={(e) => startTransition(() => setTransactionCategory(transactionId, e.target.value))}
      >
        {categories.map((c) => (
          <NativeSelectOption key={c.id} value={c.id}>
            {c.label}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      {overridden && (
        <Button
          variant="ghost"
          size="sm"
          disabled={pending}
          title={`Use this category for every purchase at ${merchantKey}`}
          onClick={() =>
            startTransition(async () => {
              await setMerchantCategory(merchantKey, categoryId);
              await setTransactionCategory(transactionId, null);
            })
          }
        >
          All from merchant
        </Button>
      )}
    </div>
  );
}
