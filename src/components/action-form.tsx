"use client";

import { startTransition, useActionState } from "react";
import { cn } from "@/lib/utils";

/** Shows the error an action returns. Submits without React's automatic form reset, so input survives an error. */
export function ActionForm({
  action,
  successMessage,
  className,
  children,
}: {
  action: (fd: FormData) => Promise<string | null>;
  successMessage?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const [result, formAction, pending] = useActionState(
    async (_: { error: string | null } | null, fd: FormData) => ({ error: await action(fd) }),
    null,
  );
  return (
    <form
      className={cn("flex flex-col gap-1", className)}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => formAction(fd));
      }}
    >
      <fieldset disabled={pending} className="contents">
        {children}
      </fieldset>
      {result?.error && <p className="text-xs text-destructive">{result.error}</p>}
      {result && !result.error && successMessage && !pending && <p className="text-xs text-muted-foreground">{successMessage}</p>}
    </form>
  );
}
