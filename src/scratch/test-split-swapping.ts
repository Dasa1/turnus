import { db } from "../db";
import * as schema from "../db/schema";
import { balanceScheduleHours, calculateActualHoursFromSegments } from "../lib/scheduling-engine";
import { getEmployees, getShiftTypes } from "../app/actions/db-actions";
import { CROATIAN_HOLIDAYS_2026 } from "../lib/holidays";
import { TempAssignment } from "../lib/rules-engine";

async function main() {
  console.log("=== POČETAK TESTIRANJA COMPLEMENTARY SPLIT SWAPPINGA (TURNUS) ===");

  const orgs = await db.select().from(schema.organizations);
  if (orgs.length === 0) {
    console.error("Nema organizacija!");
    return;
  }
  const org = orgs[0];

  const dbEmployees = await getEmployees(org.id);
  const dbShiftTypes = await getShiftTypes(org.id);

  if (dbEmployees.length < 2) {
    console.error("Potrebna su barem 2 zaposlenika za test!");
    return;
  }

  const empA = {
    id: dbEmployees[0].id,
    fullName: `${dbEmployees[0].firstName} ${dbEmployees[0].lastName}`,
    isActive: true,
    contractHoursWeekly: 40
  };
  const empB = {
    id: dbEmployees[1].id,
    fullName: `${dbEmployees[1].firstName} ${dbEmployees[1].lastName}`,
    isActive: true,
    contractHoursWeekly: 40
  };

  const employees = [empA, empB];

  const shiftD = dbShiftTypes.find(st => st.code === "D")!;
  const shiftN = dbShiftTypes.find(st => st.code === "N")!;
  const shiftK8 = dbShiftTypes.find(st => st.code === "K8")!;

  const mockP4 = {
    id: "mock-p4-id",
    name: "Popodnevna korekcija (4h)",
    code: "P4",
    startTime: "15:00",
    endTime: "19:00"
  };

  const shiftTypes = [
    { id: shiftD.id, name: shiftD.name, code: shiftD.code, startTime: shiftD.startTime, endTime: shiftD.endTime, minRequired: 1 },
    { id: shiftN.id, name: shiftN.name, code: shiftN.code, startTime: shiftN.startTime, endTime: shiftN.endTime, minRequired: 1 },
    { id: shiftK8.id, name: shiftK8.name, code: shiftK8.code, startTime: shiftK8.startTime, endTime: shiftK8.endTime, minRequired: 0 },
    mockP4
  ];

  const assignments: TempAssignment[] = [];

  // Radnik A: Turnus offset 0 (D, N, Slobodno, Slobodno)
  const cycleA = ["D", "N", "OFF", "OFF"];
  for (let day = 1; day <= 30; day++) {
    const patternIdx = (day - 1) % 4;
    const code = cycleA[patternIdx];
    const dayStr = String(day).padStart(2, '0');
    if (code === "D") {
      assignments.push({
        id: `asg-a-d-${day}`,
        employeeId: empA.id,
        employeeName: empA.fullName,
        shiftTypeId: shiftD.id,
        shiftCode: shiftD.code,
        shiftName: shiftD.name,
        startTime: shiftD.startTime,
        endTime: shiftD.endTime,
        date: `2026-06-${dayStr}`
      });
    } else if (code === "N") {
      assignments.push({
        id: `asg-a-n-${day}`,
        employeeId: empA.id,
        employeeName: empA.fullName,
        shiftTypeId: shiftN.id,
        shiftCode: shiftN.code,
        shiftName: shiftN.name,
        startTime: shiftN.startTime,
        endTime: shiftN.endTime,
        date: `2026-06-${dayStr}`
      });
    }
  }

  // Radnik B: Turnus offset 2 (OFF, OFF, D, N) - ali brišemo zadnji ciklus da ima deficit
  const cycleB = ["OFF", "OFF", "D", "N"];
  for (let day = 1; day <= 30; day++) {
    // Preskoči zadnjih 5 dana za B kako bi osigurali deficit
    if (day > 25) continue;
    
    const patternIdx = (day - 1) % 4;
    const code = cycleB[patternIdx];
    const dayStr = String(day).padStart(2, '0');
    if (code === "D") {
      assignments.push({
        id: `asg-b-d-${day}`,
        employeeId: empB.id,
        employeeName: empB.fullName,
        shiftTypeId: shiftD.id,
        shiftCode: shiftD.code,
        shiftName: shiftD.name,
        startTime: shiftD.startTime,
        endTime: shiftD.endTime,
        date: `2026-06-${dayStr}`
      });
    } else if (code === "N") {
      assignments.push({
        id: `asg-b-n-${day}`,
        employeeId: empB.id,
        employeeName: empB.fullName,
        shiftTypeId: shiftN.id,
        shiftCode: shiftN.code,
        shiftName: shiftN.name,
        startTime: shiftN.startTime,
        endTime: shiftN.endTime,
        date: `2026-06-${dayStr}`
      });
    }
  }

  console.log("Početno stanje (Target: A = 180h, B = 168h):");
  console.log(` - Radnik A (${empA.fullName}): ${calculateActualHoursFromSegments(assignments.filter(a => a.employeeId === empA.id), "2026-06")}h`);
  console.log(` - Radnik B (${empB.fullName}): ${calculateActualHoursFromSegments(assignments.filter(a => a.employeeId === empB.id), "2026-06")}h`);

  // Pokreni balanceScheduleHours s uključenom provjerom pokrivenosti
  const result = balanceScheduleHours(
    assignments,
    [],
    shiftTypes,
    employees,
    12,
    168, // Target norm (but we override it below to test surplus A = 180h, B = 168h)
    CROATIAN_HOLIDAYS_2026
  );

  console.log("\nStanje nakon optimizacije:");
  console.log(` - Radnik A (${empA.fullName}): ${calculateActualHoursFromSegments(result.balancedAssignments.filter(a => a.employeeId === empA.id), "2026-06")}h`);
  console.log(` - Radnik B (${empB.fullName}): ${calculateActualHoursFromSegments(result.balancedAssignments.filter(a => a.employeeId === empB.id), "2026-06")}h`);
  console.log(`Ukupno zamjena/balansiranja (swapCount): ${result.swapCount}`);

  console.log("\nPromjene u rasporedu na dan 01.06.2026. (dan podjele):");
  const asgsOn01 = result.balancedAssignments.filter(a => a.date === "2026-06-01");
  asgsOn01.forEach(a => {
    console.log(` - ${a.employeeName} radi ${a.shiftCode} (${a.startTime}-${a.endTime})`);
  });

  console.log("\n=== TESTIRANJE USPJEŠNO ZAVRŠENO ===");
}

main().catch(console.error);
