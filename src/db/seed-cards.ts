import type { BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";

type Tx = Parameters<Parameters<BetterSQLite3Database<typeof schema>["transaction"]>[0]>[0];
type Rule = Omit<typeof schema.earnRules.$inferInsert, "cardId">;
type Credit = Omit<typeof schema.credits.$inferInsert, "cardId">;

const verifiedOn = "2026-12-06";
const reserveUrl = "https://creditcards.chase.com/rewards-credit-cards/sapphire/reserve";
const reserveBenefitsUrl = "https://www.chase.com/sapphire-cards/personal/reserve";
const goldUrl = "https://www.americanexpress.com/us/credit-cards/card/gold-card/";
const goldDiningUrl = "https://www.americanexpress.com/en-us/credit-cards/credit-intel/amex-gold-dining/";

const reserveRules: Rule[] = [
  { categoryId: "chase_travel", multiplier: 8, notes: "Includes The Edit", sourceUrl: reserveUrl },
  { categoryId: "flights", multiplier: 4, notes: "Booked direct with the airline", sourceUrl: reserveUrl },
  { categoryId: "hotels", multiplier: 4, notes: "Booked direct with the hotel", sourceUrl: reserveUrl },
  { categoryId: "dining", multiplier: 3, notes: "Worldwide, includes takeout and delivery", sourceUrl: reserveUrl },
  { categoryId: "lyft", multiplier: 5, notes: "Through 2027-09-30", sourceUrl: reserveUrl },
];

const reserveCredits: Credit[] = [
  { name: "Travel credit", amountCents: 30_000, period: "cardmember_year", detection: "statement_credit", matchPattern: "travel credit", sourceUrl: reserveUrl },
  { name: "The Edit credit", amountCents: 50_000, period: "annual", detection: "manual", notes: "Up to $250 per prepaid 2+ night booking", sourceUrl: reserveUrl },
  { name: "Select hotels credit", amountCents: 25_000, period: "annual", detection: "manual", endsOn: "2026-12-31", notes: "One time; prepaid 2+ night Chase Travel booking at IHG, Montage, Pendry, Omni, Virgin, Minor, Pan Pacific", sourceUrl: reserveBenefitsUrl },
  { name: "Exclusive Tables dining credit", amountCents: 15_000, period: "semiannual", detection: "manual", notes: "Sapphire Reserve Exclusive Tables restaurants on OpenTable", sourceUrl: reserveUrl },
  { name: "StubHub credit", amountCents: 15_000, period: "semiannual", detection: "merchant_spend", matchPattern: "stubhub|viagogo", endsOn: "2027-12-31", notes: "Activation required", sourceUrl: reserveUrl },
  { name: "Shops at Chase credit", amountCents: 25_000, period: "annual", detection: "statement_credit", matchPattern: "shops at chase", notes: "Unlocked by $75K spend in a calendar year", sourceUrl: reserveBenefitsUrl, verifiedOn: "2026-12-12" },
  { name: "DoorDash promos", amountCents: 3_500, period: "monthly", detection: "manual", endsOn: "2029-12-31", notes: "In-app: $15 off any order + 2 × $10 off non-restaurant orders", sourceUrl: reserveUrl },
  { name: "Lyft credit", amountCents: 1_000, period: "monthly", detection: "merchant_spend", matchPattern: "lyft", endsOn: "2027-09-30", notes: "In-app credit on the ride subtotal", sourceUrl: reserveUrl },
  { name: "Peloton membership credit", amountCents: 1_000, period: "monthly", detection: "merchant_spend", matchPattern: "peloton", endsOn: "2027-12-31", notes: "Activation required", sourceUrl: reserveBenefitsUrl },
];

const goldRules: Rule[] = [
  { categoryId: "dining", multiplier: 4, annualCapCents: 5_000_000, multiplierAfterCap: 1, notes: "Worldwide; US takeout and delivery", sourceUrl: goldDiningUrl },
  { categoryId: "groceries", multiplier: 4, annualCapCents: 2_500_000, multiplierAfterCap: 1, notes: "US supermarkets", sourceUrl: goldUrl },
  { categoryId: "amex_travel_hotels", multiplier: 5, notes: "Prepaid hotels via Amex Travel", sourceUrl: goldUrl },
  { categoryId: "flights", multiplier: 3, notes: "Direct with the airline or via Amex Travel", sourceUrl: goldUrl },
  { categoryId: "amex_travel_cars", multiplier: 2, notes: "Prepaid car rentals via Amex Travel", sourceUrl: goldUrl },
];

const goldCredits: Credit[] = [
  { name: "Dining credit", amountCents: 1_000, period: "monthly", detection: "statement_credit", matchPattern: "dining credit", notes: "Enrollment required; Grubhub, Seamless, Buffalo Wild Wings, Five Guys, The Cheesecake Factory, Wonder", sourceUrl: goldDiningUrl },
  { name: "Uber Cash", amountCents: 1_000, period: "monthly", detection: "manual", notes: "In-app; add the card to Uber", sourceUrl: goldUrl },
  { name: "Resy credit", amountCents: 5_000, period: "semiannual", detection: "statement_credit", matchPattern: "resy credit", notes: "Enrollment required; US Resy restaurants", sourceUrl: goldUrl },
  { name: "Dunkin' credit", amountCents: 700, period: "monthly", detection: "statement_credit", matchPattern: "dunkin", notes: "Enrollment required", sourceUrl: goldUrl },
];

function addCard(
  tx: Tx,
  card: Omit<typeof schema.cards.$inferInsert, "programId">,
  programId: number,
  rules: Rule[],
  credits: Credit[],
) {
  const { id: cardId } = tx
    .insert(schema.cards)
    .values({ ...card, programId, verifiedOn })
    .returning({ id: schema.cards.id })
    .get();
  tx.insert(schema.earnRules).values(rules.map((r) => ({ ...r, cardId, verifiedOn }))).run();
  tx.insert(schema.credits).values(credits.map((c) => ({ verifiedOn, ...c, cardId }))).run();
}

export function seedCards(tx: Tx) {
  const [ur, mr] = tx
    .insert(schema.programs)
    .values([{ name: "Chase Ultimate Rewards" }, { name: "Amex Membership Rewards" }])
    .returning({ id: schema.programs.id })
    .all();

  tx.insert(schema.redemptions)
    .values([
      { programId: ur.id, name: "Airline and hotel transfers", lowCentsPerPoint: 1.3, highCentsPerPoint: 2, isDefault: true },
      { programId: ur.id, name: "Chase Travel with Points Boost", lowCentsPerPoint: 1, highCentsPerPoint: 2 },
      { programId: ur.id, name: "Cash back", lowCentsPerPoint: 1, highCentsPerPoint: 1 },
      { programId: mr.id, name: "Airline and hotel transfers", lowCentsPerPoint: 1.3, highCentsPerPoint: 2, isDefault: true },
      { programId: mr.id, name: "Amex Travel flights", lowCentsPerPoint: 1, highCentsPerPoint: 1 },
      { programId: mr.id, name: "Statement credit", lowCentsPerPoint: 0.6, highCentsPerPoint: 0.6 },
    ])
    .run();

  addCard(
    tx,
    { name: "Chase Sapphire Reserve", issuer: "Chase", annualFeeCents: 79_500, baseMultiplier: 1, sourceUrl: reserveUrl },
    ur.id,
    reserveRules,
    reserveCredits,
  );
  addCard(
    tx,
    { name: "Amex Gold", issuer: "American Express", annualFeeCents: 32_500, baseMultiplier: 1, sourceUrl: goldUrl },
    mr.id,
    goldRules,
    goldCredits,
  );
}
