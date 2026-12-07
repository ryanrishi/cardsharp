"use client";

import { startTransition, useActionState } from "react";
import { cn } from "@/lib/utils";

/** Shows the error an action returns. Submits without React's automatic form reset, so input survives an error. */
export function ActionForm({
  action,
  className,
  children,
}: {
  action: (fd: FormData) => Promise<string | null>;
  className?: string;
  children: React.ReactNode;
}) {
  const [error, formAction, pending] = useActionState((_: string | null, fd: FormData) => action(fd), null);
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
      {error && <p className="text-xs text-destructive">{error}</p>}
    </form>
  );
}
