import { db } from "../db";
import * as schema from "../db/schema";
import { eq, inArray, and } from "drizzle-orm";

async function main() {
  console.log("=== BRISANJE NEPOTREBNIH J4-J8 SMJENA U BAZI ===");

  const orgs = await db.select().from(schema.organizations);
  if (orgs.length === 0) {
    console.error("Nema organizacija!");
    return;
  }
  
  for (const org of orgs) {
    console.log(`Čistim smjene za organizaciju: ${org.name}`);
    const deleted = await db
      .delete(schema.shiftTypes)
      .where(
        and(
          eq(schema.shiftTypes.organizationId, org.id),
          inArray(schema.shiftTypes.code, ["J4", "J5", "J6", "J7", "J8"])
        )
      )
      .returning();

    console.log(`Uspješno obrisano ${deleted.length} smjena!`);
    deleted.forEach(st => {
      console.log(` - Obrisano: ${st.code} (${st.name})`);
    });
  }
  console.log("=== BRISANJE USPJEŠNO ZAVRŠENO ===");
}

main().catch(console.error);
