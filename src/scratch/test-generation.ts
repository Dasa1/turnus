import { db } from "../db";
import * as schema from "../db/schema";
import { generateSchedule, balanceScheduleHours } from "../lib/scheduling-engine";
import { getEmployees, getShiftTypes, getAbsences, getRotationData, saveShiftAssignments } from "../app/actions/db-actions";
import { CROATIAN_HOLIDAYS_2026 } from "../lib/holidays";

async function main() {
  console.log("=== POČETAK TESTA GENERIRANJA ===");
  
  const orgs = await db.select().from(schema.organizations);
  if (orgs.length === 0) {
    console.error("Nema organizacija!");
    return;
  }
  const org = orgs[0];
  console.log(`Organizacija: ${org.name} (ID: ${org.id})`);

  // Dohvati period za Lipanj 2026
  const period = await db.query.schedulePeriods.findFirst({
    where: (sp, { eq }) => eq(sp.name, "Lipanj 2026")
  });
  if (!period) {
    console.error("Nema perioda za Lipanj 2026!");
    return;
  }
  const version = await db.query.scheduleVersions.findFirst({
    where: (sv, { eq }) => eq(sv.schedulePeriodId, period.id)
  });
  if (!version) {
    console.error("Nema verzije za Lipanj 2026!");
    return;
  }
  console.log(`Period: ${period.name}, Verzija ID: ${version.id}`);

  const employees = await getEmployees(org.id);
  const shiftTypes = await getShiftTypes(org.id);
  const absences = await getAbsences(org.id);
  const rotationData = await getRotationData(org.id);

  console.log(`Zaposlenika u bazi: ${employees.length}`);
  console.log(`Vrsta smjena u bazi: ${shiftTypes.length}`);
  console.log(`Grupa turnusa u bazi: ${rotationData.groups.length}`);
  console.log(`Članstava u grupama u bazi: ${rotationData.memberships.length}`);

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
  const minDailyRest = 12;

  console.log("Pokrećem generateSchedule...");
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
  console.log(`Generirano ${baseResult.assignments.length} smjena.`);

  console.log("Pokrećem balanceScheduleHours...");
  const balancedResult = balanceScheduleHours(
    baseResult.assignments,
    engineAbsences,
    engineShiftTypes,
    engineEmployees,
    minDailyRest,
    160,
    CROATIAN_HOLIDAYS_2026
  );
  console.log(`Nakon balansiranja imamo ${balancedResult.balancedAssignments.length} smjena.`);

  const onlyCurrentMonthBalanced = balancedResult.balancedAssignments.filter(
    a => a.date >= startDate && a.date <= endDate
  );

  console.log("Pokrećem saveShiftAssignments...");
  await saveShiftAssignments(
    version.id,
    org.id,
    onlyCurrentMonthBalanced.map(a => ({
      employeeId: a.employeeId,
      date: a.date,
      shiftTypeId: a.shiftTypeId,
      locked: !!a.locked,
      source: a.source,
      reason: a.reason
    })),
    CROATIAN_HOLIDAYS_2026
  );
  console.log("Uspješno spremljeno u bazu!");
}

main().catch(err => {
  console.error("GREŠKA TIJEKOM TESTA:", err);
});
