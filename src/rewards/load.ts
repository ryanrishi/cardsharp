import type { Db } from "@/db";
import type { RewardCard } from "./earn";

export async function loadRewardCards(db: Db): Promise<RewardCard[]> {
  const cards = await db.query.cards.findMany({
    where: (c, { eq }) => eq(c.active, true),
    with: { earnRules: true, program: { with: { redemptions: true } } },
  });
  return cards.map((c) => {
    const redemption = c.program.redemptions.find((r) => r.isDefault);
    return {
      id: c.id,
      name: c.name,
      baseMultiplier: c.baseMultiplier,
      centsPerPoint: redemption
        ? { low: redemption.lowCentsPerPoint, high: redemption.highCentsPerPoint }
        : { low: 1, high: 1 },
      rules: c.earnRules,
    };
  });
}
