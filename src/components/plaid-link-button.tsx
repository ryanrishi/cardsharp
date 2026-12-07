"use client";

import { useEffect, useState, useTransition } from "react";
import { usePlaidLink, type PlaidLinkOnSuccess } from "react-plaid-link";
import { Button } from "@/components/ui/button";
import { createLinkToken, itemReconnected, linkItem } from "@/plaid/actions";

function PlaidLinkLauncher({ token, onSuccess, onExit }: { token: string; onSuccess: PlaidLinkOnSuccess; onExit: () => void }) {
  const { open, ready } = usePlaidLink({ token, onSuccess, onExit });
  useEffect(() => {
    if (ready) open();
  }, [ready, open]);
  return null;
}

export function PlaidLinkButton({ itemId, children }: { itemId?: string; children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const onSuccess: PlaidLinkOnSuccess = (publicToken, metadata) => {
    setToken(null);
    if (itemId) {
      startTransition(() => itemReconnected(itemId));
    } else if (publicToken) {
      startTransition(() => linkItem(publicToken, metadata.institution?.name ?? "Unknown bank"));
    }
  };

  return (
    <>
      <Button
        variant={itemId ? "outline" : "default"}
        size="sm"
        disabled={pending || token !== null}
        onClick={() => startTransition(async () => setToken(await createLinkToken(itemId)))}
      >
        {pending ? "Working…" : children}
      </Button>
      {token && <PlaidLinkLauncher token={token} onSuccess={onSuccess} onExit={() => setToken(null)} />}
    </>
  );
}
