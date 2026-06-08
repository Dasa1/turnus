import { db } from "../db";
import * as schema from "../db/schema";
import { eq } from "drizzle-orm";

async function main() {
  console.log("=== POČETAK UNOSA KOREKCIJSKIH POPODNEVNIH SMJENA ===");

  const orgs = await db.select().from(schema.organizations);
  if (orgs.length === 0) {
    console.error("Nema organizacija u bazi!");
    return;
  }
  const org = orgs[0];
  console.log(`Organizacija: ${org.name} (ID: ${org.id})`);

  const shiftsToInsert = [
    { name: "Popodnevna korekcija (4h)", code: "P4", startTime: "15:00", endTime: "19:00", color: "blue" },
    { name: "Popodnevna korekcija (5h)", code: "P5", startTime: "14:00", endTime: "19:00", color: "purple" },
    { name: "Popodnevna korekcija (6h)", code: "P6", startTime: "13:00", endTime: "19:00", color: "rose" },
    { name: "Popodnevna korekcija (7h)", code: "P7", startTime: "12:00", endTime: "19:00", color: "indigo" },
    { name: "Popodnevna korekcija (8h)", code: "P8", startTime: "11:00", endTime: "19:00", color: "teal" }
  ];

  // Provjeri postojeće smjene
  const existingShifts = await db
    .select()
    .from(schema.shiftTypes)
    .where(eq(schema.shiftTypes.organizationId, org.id));

  for (const s of shiftsToInsert) {
    const exists = existingShifts.find(es => es.code === s.code);
    if (exists) {
      console.log(`Smjena ${s.code} već postoji (ID: ${exists.id}). Preskačem.`);
    } else {
      const [inserted] = await db
        .insert(schema.shiftTypes)
        .values({
          organizationId: org.id,
          name: s.name,
          code: s.code,
          startTime: s.startTime,
          endTime: s.endTime,
          color: s.color
        })
        .returning();
      console.log(`Uspješno dodana smjena ${inserted.code} (ID: ${inserted.id}) | Vrijeme: ${inserted.startTime}-${inserted.endTime}`);
    }
  }

  console.log("=== UNOS USPJEŠNO ZAVRŠEN ===");
}

main().catch(console.error);
