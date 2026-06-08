import { db } from "../db";
import * as schema from "../db/schema";
import { generateSchedule, balanceScheduleHours, calculateActualHoursFromSegments } from "../lib/scheduling-engine";
import { getEmployees, getShiftTypes, getAbsences, getRotationData } from "../app/actions/db-actions";
import { eq } from "drizzle-orm";
import { CROATIAN_HOLIDAYS_2026 } from "../lib/holidays";

async function main() {
  console.log("=== POČETAK DIAGNOSTIKE RAPOREDA ===");
  
  // 1. Dohvati organizaciju
  const orgs = await db.select().from(schema.organizations);
  if (orgs.length === 0) {
    console.error("Nema organizacija u bazi!");
    return;
  }
  const org = orgs[0];
  console.log(`Organizacija: ${org.name} (ID: ${org.id})`);

  // 2. Dohvati podatke preko db-actions
  const employees = await getEmployees(org.id);
  const shiftTypes = await getShiftTypes(org.id);
  const absences = await getAbsences(org.id);
  const rotationData = await getRotationData(org.id);

  console.log(`Dohvaćeno zaposlenika: ${employees.length}`);
  console.log(`Dohvaćeno vrsta smjena: ${shiftTypes.length}`);
  console.log(`Dohvaćeno odsutnosti: ${absences.length}`);
  console.log(`Dohvaćeno grupa rotacija: ${rotationData.groups.length}`);
  console.log(`Dohvaćeno članstava u rotaciji: ${rotationData.memberships.length}`);

  // 3. Mapiraj podatke za engine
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

  // 4. Pokreni generateSchedule za Srpanj 2026.
  const startDate = "2026-07-01";
  const endDate = "2026-07-31";
  const minDailyRest = 11;

  console.log("\n--- Pokrećem generiranje bazičnog rasporeda ---");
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

  console.log(`Generirano bazičnih smjena: ${baseResult.assignments.length}`);

  // Prikaži smjene za 1. srpnja 2026. iz bazičnog rasporeda
  const baseOnJuly1 = baseResult.assignments.filter(a => a.date === "2026-07-01");
  console.log("\nSmjene na dan 2026-07-01 (Prije preraspodjele):");
  baseOnJuly1.forEach(a => {
    console.log(` - Radnik: ${a.employeeName}, Smjena: ${a.shiftCode} (${a.startTime}-${a.endTime})`);
  });

  // 5. Pokreni balanceScheduleHours
  console.log("\n--- Pokrećem optimizer (balanceScheduleHours) ---");
  const balancedResult = balanceScheduleHours(
    baseResult.assignments,
    engineAbsences,
    engineShiftTypes,
    engineEmployees,
    minDailyRest,
    184, // Mjesečni normativ
    CROATIAN_HOLIDAYS_2026
  );

  console.log(`Nakon optimizacije ukupno smjena: ${balancedResult.balancedAssignments.length}`);
  console.log(`Broj odrađenih zamjena (swaps): ${balancedResult.swapCount}`);

  // Prikaži smjene za 1. srpnja 2026. iz optimiziranog rasporeda
  const balancedOnJuly1 = balancedResult.balancedAssignments.filter(a => a.date === "2026-07-01");
  console.log("\nSmjene na dan 2026-07-01 (Nakon optimizacije):");
  balancedOnJuly1.forEach(a => {
    console.log(` - Radnik: ${a.employeeName}, Smjena: ${a.shiftCode} (${a.startTime}-${a.endTime})`);
  });

  // Prikaz po grupama za prvih nekoliko dana
  console.log("\nUsporedni prikaz pokrivenosti po danima (Sri 1 - Sub 4):");
  for (let d = 1; d <= 4; d++) {
    const dateStr = `2026-07-${String(d).padStart(2, '0')}`;
    const dayAsgs = balancedResult.balancedAssignments.filter(a => a.date === dateStr);
    const dCount = dayAsgs.filter(a => a.shiftCode === "D").length;
    const nCount = dayAsgs.filter(a => a.shiftCode === "N").length;
    const k4Count = dayAsgs.filter(a => a.shiftCode === "K4").length;
    const k8Count = dayAsgs.filter(a => a.shiftCode === "K8").length;
    console.log(`Dan ${dateStr}: D: ${dCount}, N: ${nCount}, K4: ${k4Count}, K8: ${k8Count}`);
  }

  // Prikaži sve smjene za jednog radnika iz Smjene B (npr. Luka Kralj)
  const luka = engineEmployees.find(e => e.fullName.includes("Luka Kralj"));
  if (luka) {
    console.log(`\nSve smjene za radnika Luka Kralj:`);
    const lukaAsgs = balancedResult.balancedAssignments.filter(a => a.employeeId === luka.id);
    lukaAsgs.sort((a, b) => a.date.localeCompare(b.date)).forEach(a => {
      console.log(` - Datum: ${a.date}, Smjena: ${a.shiftCode} (${a.startTime}-${a.endTime})`);
    });
  }
}

main().catch(err => {
  console.error(err);
});
