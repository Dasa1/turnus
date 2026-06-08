import { db } from "../db";
import * as schema from "../db/schema";

async function main() {
  const periods = await db.select().from(schema.schedulePeriods);
  console.log("=== SCHEDULE PERIODS ===");
  console.log(periods);
}

main().catch(console.error);
