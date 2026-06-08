import { db } from "../db";
import * as schema from "../db/schema";

async function main() {
  console.log("=== DODJELA ZAPOSLENIKA U GRUPE TURNUSA ===");
  
  // 1. Dohvati sve zaposlenike
  const employees = await db.select().from(schema.employees);
  console.log(`Pronađeno zaposlenika: ${employees.length}`);
  
  // 2. Dohvati grupe turnusa
  const groups = await db.select().from(schema.rotationGroups);
  console.log(`Pronađeno grupa turnusa: ${groups.length}`);
  
  if (employees.length === 0 || groups.length === 0) {
    console.error("Nema zaposlenika ili grupa u bazi!");
    return;
  }

  // Očisti stara članstva
  await db.delete(schema.rotationMemberships);
  console.log("Obrisana stara članstva.");

  // Rasporedi zaposlenike ravnomjerno u 4 grupe (po 3 zaposlenika po grupi)
  const sortedEmployees = [...employees].sort((a, b) => a.lastName.localeCompare(b.lastName));
  const membershipsToInsert = [];

  for (let i = 0; i < sortedEmployees.length; i++) {
    const emp = sortedEmployees[i];
    const groupIndex = Math.floor(i / 3) % groups.length;
    const group = groups[groupIndex];

    membershipsToInsert.push({
      rotationGroupId: group.id,
      employeeId: emp.id,
      startsOn: "2026-06-01",
    });
    console.log(`Dodjeljujem: ${emp.firstName} ${emp.lastName} -> ${group.name}`);
  }

  await db.insert(schema.rotationMemberships).values(membershipsToInsert);
  console.log("=== DODJELA USPJEŠNO ZAVRŠENA ===");
}

main().catch(console.error);
