import type { AuditRow } from "@/rewards/audit";
import { dollars } from "@/lib/format";

export type DigestInput = {
  misses: (AuditRow & { merchant: string })[];
  expiringCredits: { name: string; cardName: string; remainingCents: number; daysLeft: number }[];
  itemErrors: { institutionName: string; status: string }[];
};

/** Plain-text weekly digest; returns null when there is nothing to report. */
export function formatDigest({ misses, expiringCredits, itemErrors }: DigestInput): string | null {
  const lines: string[] = [];

  const missed = misses.filter((m) => m.missedCents > 0);
  if (missed.length > 0) {
    const total = missed.reduce((sum, m) => sum + m.missedCents, 0);
    lines.push(`Missed ${dollars(total)} in the last 7 days:`);
    for (const m of [...missed].sort((a, b) => b.missedCents - a.missedCents).slice(0, 3)) {
      lines.push(`• ${m.merchant} ${dollars(m.amountCents)}: ${m.best.card.name}, not ${m.used.card.name} (+${dollars(m.missedCents)})`);
    }
  }

  if (expiringCredits.length > 0) {
    if (lines.length > 0) lines.push("");
    lines.push("Credits expiring soon:");
    for (const c of [...expiringCredits].sort((a, b) => a.daysLeft - b.daysLeft)) {
      lines.push(`• ${c.name} (${c.cardName}): ${dollars(c.remainingCents)} left, ${c.daysLeft} days`);
    }
  }

  if (itemErrors.length > 0) {
    if (lines.length > 0) lines.push("");
    lines.push(`Reconnect: ${itemErrors.map((i) => i.institutionName).join(", ")}`);
  }

  return lines.length > 0 ? lines.join("\n") : null;
}
