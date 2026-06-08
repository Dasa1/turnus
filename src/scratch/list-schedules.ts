// @ts-nocheck
import { db } from "../db";
import * as schema from "../db/schema";
import { eq } from "drizzle-orm";

async function main() {
  const periods = await db.select().from(schema.schedulePeriods);
  console.log("=== SCHEDULE PERIODS ===");
  for (const p of periods) {
    console.log(`Period ID: ${p.id}, Name: ${p.name}, Start: ${p.startDate}, End: ${p.endDate}`);
    const versions = await db.select().from(schema.scheduleVersions).where(eq(schema.scheduleVersions.schedulePeriodId, p.id));
    for (const v of versions) {
      console.log(`  Version ID: ${v.id}, Name: ${v.name}, IsActive: ${v.isActive}`);
    }
  }
}

import { eq } from "drizzle-orm";
main().catch(console.error);
