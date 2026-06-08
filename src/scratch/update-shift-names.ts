import { db } from "../db";
import * as schema from "../db/schema";
import { eq, and } from "drizzle-orm";

async function main() {
  console.log("=== AŽURIRANJE NAZIVA SMJENA U BAZI ===");

  const orgs = await db.select().from(schema.organizations);
  if (orgs.length === 0) {
    console.error("Nema organizacija!");
    return;
  }
  
  const updates = [
    { code: "K4", name: "Split smjena - Jutarnji dio (4h)", color: "emerald" },
    { code: "K5", name: "Split smjena - Jutarnji dio (5h)", color: "emerald" },
    { code: "K6", name: "Split smjena - Jutarnji dio (6h)", color: "emerald" },
    { code: "K7", name: "Split smjena - Jutarnji dio (7h)", color: "emerald" },
    { code: "K8", name: "Split smjena - Jutarnji dio (8h)", color: "emerald" },
    
    { code: "P4", name: "Split smjena - Popodnevni dio (4h)", color: "teal" },
    { code: "P5", name: "Split smjena - Popodnevni dio (5h)", color: "teal" },
    { code: "P6", name: "Split smjena - Popodnevni dio (6h)", color: "teal" },
    { code: "P7", name: "Split smjena - Popodnevni dio (7h)", color: "teal" },
    { code: "P8", name: "Split smjena - Popodnevni dio (8h)", color: "teal" }
  ];

  for (const org of orgs) {
    console.log(`Ažuriram za organizaciju: ${org.name}`);
    for (const up of updates) {
      const updated = await db
        .update(schema.shiftTypes)
        .set({ name: up.name, color: up.color })
        .where(
          and(
            eq(schema.shiftTypes.organizationId, org.id),
            eq(schema.shiftTypes.code, up.code)
          )
        )
        .returning();
      if (updated.length > 0) {
        console.log(` - Ažurirana smjena: ${up.code} -> "${up.name}"`);
      }
    }
  }
  console.log("=== AŽURIRANJE USPJEŠNO ZAVRŠENO ===");
}

main().catch(console.error);
