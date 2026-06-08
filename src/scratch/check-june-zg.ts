import { db } from "../db";
import * as schema from "../db/schema";
import { generateSchedule, balanceScheduleHours, calculateActualHoursFromSegments } from "../lib/scheduling-engine";
import { getEmployees, getShiftTypes, getAbsences, getRotationData } from "../app/actions/db-actions";
import { eq } from "drizzle-orm";
import { CROATIAN_HOLIDAYS_2026 } from "../lib/holidays";

async function main() {
  console.log("=== DIAGNOSTIKA LIPANJ 2026 ===");
  
  const orgs = await db.select().from(schema.organizations);
  if (orgs.length === 0) {
    console.error("Nema organizacija!");
    return;
  }
  const org = orgs[0];
  console.log(`Organizacija: ${org.name}`);

  const employees = await getEmployees(org.id);
  const shiftTypes = await getShiftTypes(org.id);
  const absences = await getAbsences(org.id);
  const rotationData = await getRotationData(org.id);

  const engineEmployees = employees.map(emp => ({
    id: emp.id,
    fullName: `${emp.firstName} ${emp.lastName}`,
    isActive: emp.isActive,
    contractHoursWeekly: emp.contractHours,
    employmentStartDate: emp.employmentStartDate || undefined,
    employmentEndDate: emp.employmentEndDate || undefined,
  }));

  const engineShiftTypes = shiftTypes.map(st => ({
    id: st.id,
    name: st.name,
    code: st.code,
    startTime: st.startTime,
    endTime: st.endTime,
    minRequired: st.code === "D" || st.code === "N" ? 3 : 0
  }));

  const engineAbsences = absences.map(abs => ({
    id: abs.id,
    employeeId: abs.employeeId,
    startDate: abs.startDate,
    endDate: abs.endDate,
    type: abs.type as "SICK" | "VACATION" | "OTHER"
  }));

  const startDate = "2026-06-01";
  const endDate = "2026-06-30";
  const minDailyRest = 11;

  const baseResult = generateSchedule({
    startDate,
    endDate,
    employees: engineEmployees,
    shiftTypes: engineShiftTypes,
    groups: rotationData.groups,
    memberships: rotationData.memberships,
    absences: engineAbsences,
    lockedAssignments: [],
    minDailyRestHours: minDailyRest,
    checkShiftCoverage: true,
    holidays: CROATIAN_HOLIDAYS_2026
  });

  const balancedResult = balanceScheduleHours(
    baseResult.assignments,
    engineAbsences,
    engineShiftTypes,
    engineEmployees,
    minDailyRest,
    160, // Mjesečni normativ za lipanj 2026.
    CROATIAN_HOLIDAYS_2026
  );

  console.log("\nRezultati balansiranja po zaposlenicima:");
  engineEmployees.forEach(emp => {
    const empAsgs = balancedResult.balancedAssignments.filter(a => a.employeeId === emp.id);
    const hours = calculateActualHoursFromSegments(empAsgs, "2026-06");
    
    const baseAsgs = baseResult.assignments.filter(a => a.employeeId === emp.id);
    const baseHours = calculateActualHoursFromSegments(baseAsgs, "2026-06");

    const addedK = empAsgs.filter(a => a.shiftCode.startsWith("K"));

    console.log(`${emp.fullName}: BaseHours=${baseHours}h, BalancedHours=${hours}h (Target=160h)`);
    if (addedK.length > 0) {
      console.log(`  - Dodane korekcije: ${addedK.map(a => `${a.shiftCode} na dan ${a.date}`).join(", ")}`);
    }
  });
}

main().catch(err => {
  console.error(err);
});
