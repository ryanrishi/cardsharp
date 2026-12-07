import type { BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";
import { seedCards } from "./seed-cards";

const categories = [
  { id: "dining", label: "Dining" },
  { id: "groceries", label: "US supermarkets" },
  { id: "flights", label: "Flights booked direct" },
  { id: "hotels", label: "Hotels booked direct" },
  { id: "car_rental", label: "Car rental" },
  { id: "transit", label: "Transit and rideshare" },
  { id: "travel_other", label: "Other travel" },
  { id: "chase_travel", label: "Chase Travel portal" },
  { id: "amex_travel_hotels", label: "Amex Travel prepaid hotels" },
  { id: "amex_travel_cars", label: "Amex Travel prepaid car rentals" },
  { id: "lyft", label: "Lyft" },
  { id: "gas", label: "Gas" },
  { id: "streaming", label: "Streaming" },
  { id: "drugstores", label: "Drugstores" },
  { id: "other", label: "Everything else" },
];

const categoryMap: Record<string, string> = {
  FOOD_AND_DRINK_RESTAURANT: "dining",
  FOOD_AND_DRINK_FAST_FOOD: "dining",
  FOOD_AND_DRINK_COFFEE: "dining",
  FOOD_AND_DRINK_GROCERIES: "groceries",
  TRAVEL_FLIGHTS: "flights",
  TRAVEL_LODGING: "hotels",
  TRAVEL_RENTAL_CARS: "car_rental",
  TRAVEL_OTHER_TRAVEL: "travel_other",
  TRANSPORTATION_PUBLIC_TRANSIT: "transit",
  TRANSPORTATION_TAXIS_AND_RIDE_SHARES: "transit",
  TRANSPORTATION_BIKES_AND_SCOOTERS: "transit",
  TRANSPORTATION_PARKING: "transit",
  TRANSPORTATION_TOLLS: "transit",
  TRANSPORTATION_GAS: "gas",
  ENTERTAINMENT_TV_AND_MOVIES: "streaming",
  ENTERTAINMENT_MUSIC_AND_AUDIO: "streaming",
  MEDICAL_PHARMACIES_AND_SUPPLEMENTS: "drugstores",
};

export function seed(db: BetterSQLite3Database<typeof schema>) {
  db.transaction(
    (tx) => {
      if (tx.select().from(schema.categories).limit(1).all().length > 0) return;

      tx.insert(schema.categories).values(categories).run();
      tx.insert(schema.categoryMap)
        .values(Object.entries(categoryMap).map(([plaidDetailed, categoryId]) => ({ plaidDetailed, categoryId })))
        .run();
      seedCards(tx);
    },
    { behavior: "immediate" },
  );
}
