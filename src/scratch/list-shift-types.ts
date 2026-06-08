import { db } from "../db";
import * as schema from "../db/schema";
import { getShiftTypes } from "../app/actions/db-actions";

async function main() {
  const orgs = await db.select().from(schema.organizations);
  if (orgs.length === 0) {
    console.error("Nema organizacija!");
    return;
  }
  const org = orgs[0];
  const shiftTypes = await getShiftTypes(org.id);
  console.log("=== POPIS SMJENA U BAZI ===");
  shiftTypes.forEach(st => {
    console.log(` - ID: ${st.id} | Kod: ${st.code} | Naziv: ${st.name} | Vrijeme: ${st.startTime}-${st.endTime}`);
  });
}

main().catch(console.error);
