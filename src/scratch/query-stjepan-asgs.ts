import { db } from "../db";
import * as schema from "../db/schema";
import { eq, and } from "drizzle-orm";

async function main() {
  const empId = "d45b0ce6-a6c5-480f-8002-bf48c85b654f"; // Stjepan Marić
  const asgs = await db
    .select({
      id: schema.shiftAssignments.id,
      date: schema.shiftAssignments.localDate,
      shiftTypeId: schema.shiftAssignments.shiftTypeId,
      locked: schema.shiftAssignments.locked,
    })
    .from(schema.shiftAssignments)
    .where(eq(schema.shiftAssignments.employeeId, empId));

  const shiftTypes = await db.select().from(schema.shiftTypes);
  const stMap = new Map(shiftTypes.map(st => [st.id, st]));

  console.log(`=== ASSIGNMENTS FOR STJEPAN MARIĆ (${asgs.length}) ===`);
  const sorted = asgs.sort((a, b) => a.date.localeCompare(b.date));
  for (const a of sorted) {
    const st = stMap.get(a.shiftTypeId);
    console.log(`Date: ${a.date}, Shift: ${st?.code} (${st?.name}), Locked: ${a.locked}`);
  }
}

main().catch(console.error);
