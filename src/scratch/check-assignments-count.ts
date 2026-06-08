import { db } from "../db";
import * as schema from "../db/schema";

async function main() {
  const employees = await db.select().from(schema.employees);
  console.log("=== EMPLOYEES ===");
  for (const e of employees) {
    console.log(`ID: ${e.id}, Name: ${e.firstName} ${e.lastName}, Active: ${e.isActive}`);
  }

  const memberships = await db.select().from(schema.rotationMemberships);
  console.log("=== ROTATION MEMBERSHIPS ===");
  for (const m of memberships) {
    console.log(`EmpID: ${m.employeeId}, GroupID: ${m.rotationGroupId}, Starts: ${m.startsOn}`);
  }

  const groups = await db.select().from(schema.rotationGroups);
  console.log("=== ROTATION GROUPS ===");
  for (const g of groups) {
    console.log(`ID: ${g.id}, Name: ${g.name}`);
  }
}

main().catch(console.error);
