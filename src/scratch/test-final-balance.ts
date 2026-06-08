import { db } from "../db";
import * as schema from "../db/schema";
import { getEmployees, getShiftTypes, getAbsences, getRotationData } from "../app/actions/db-actions";
import { CROATIAN_HOLIDAYS_2026 } from "../lib/holidays";
import { generateSchedule, balanceScheduleHours, calculateActualHoursFromSegments } from "../lib/scheduling-engine";
import { parseLocalDate, validateSchedule } from "../lib/rules-engine";

async function main() {
  console.log("=== POČETAK TESTA ZAVRŠNOG BALANSIRANJA ===");
  
  const orgs = await db.select().from(schema.organizations);
  const org = orgs[0];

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

  // 1. Generiraj bazu
  console.log("Generiram početni turnus...");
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

  console.log(`Početni broj dodjela: ${baseResult.assignments.length}`);

  // 2. Balansiraj sate
  console.log("Pokrećem balanceScheduleHours...");
  const balanced = balanceScheduleHours(
    baseResult.assignments,
    engineAbsences,
    engineShiftTypes,
    engineEmployees,
    minDailyRest,
    160, // June 2026 fund
    CROATIAN_HOLIDAYS_2026
  );

  console.log(`Broj promjena (zamjena/brisanja): ${balanced.swapCount}`);
  console.log(`Ukupno dodjela nakon balansiranja: ${balanced.balancedAssignments.length}`);

  console.log("\n=== REZULTATI PO ZAPOSLENICIMA ===");
  for (const emp of engineEmployees) {
    if (!emp.isActive) continue;
    const empAsgs = balanced.balancedAssignments.filter(a => a.employeeId === emp.id);
    const hours = calculateActualHoursFromSegments(empAsgs, "2026-06");
    const delta = hours - 160;

    // Pronađi dopunske jutarnje smjene za ovog zaposlenika
    const corrections = empAsgs
      .filter(a => a.shiftCode.startsWith("J") && a.shiftCode !== "J")
      .map(a => `${a.date}: ${a.shiftCode} (${a.startTime}-${a.endTime})`);

    console.log(`${emp.fullName.padEnd(20)}: ${hours}h (Delta: ${delta >= 0 ? "+" : ""}${delta}h)`);
    if (corrections.length > 0) {
      console.log(`  -> Dopunske smjene: ${corrections.join(", ")}`);
    }

    // Provjeri standalone dopunske smjene kraće od 4h
    const shortStandalone = empAsgs.filter(a => {
      if (!a.shiftCode.startsWith("J") || a.shiftCode === "J") return false;
      const duration = parseInt(a.shiftCode.replace("J", ""));
      return duration < 4;
    });
    if (shortStandalone.length > 0) {
      console.log(`  ⚠️ UPOZORENJE: Standalone dopunske smjene kraće od 4h: ${shortStandalone.map(s => `${s.date}: ${s.shiftCode}`).join(", ")}`);
    }
  }

  // 3. Provjeri ZOR usklađenost
  const violations = validateSchedule(
    balanced.balancedAssignments,
    engineAbsences,
    minDailyRest,
    engineShiftTypes,
    true, // check coverage
    CROATIAN_HOLIDAYS_2026
  );

  const blockers = violations.filter(v => v.severity === "CONDITIONAL_BLOCKER" || v.severity === "ERROR");
  console.log(`\nBroj ZOR blokirajućih grešaka nakon balansiranja: ${blockers.length}`);
  if (blockers.length > 0) {
    console.log("Greške:", blockers);
  } else {
    console.log("✅ Raspored je potpuno usklađen s hrvatskim ZOR-om!");
  }
}

main().catch(console.error);
