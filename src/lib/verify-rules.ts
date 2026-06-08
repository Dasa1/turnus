import { db } from "../db";
import * as schema from "../db/schema";
import { eq } from "drizzle-orm";
import { 
  validateSchedule, 
  parseLocalDate, 
  parseLocalDateTime,
  getLocalParts,
  segmentShifts
} from "./rules-engine";
import { calculatePeriodWorkHourFund } from "./scheduling-engine";
import { differenceInHours, addDays } from "date-fns";
import { CROATIAN_HOLIDAYS_2026 } from "./holidays";

async function verifyDatabaseSchedule() {
  console.log("\n=======================================================");
  console.log("🔍 ZAPOČINJEM VERIFIKACIJU RASPOREDA IZ BAZE PODATAKA");
  console.log("=======================================================\n");

  // 1. Dohvati podatke iz baze
  const employees = await db.query.employees.findMany({
    where: eq(schema.employees.isActive, true)
  });

  const shiftTypes = await db.query.shiftTypes.findMany();
  const shiftTypesMap = new Map(shiftTypes.map(st => [st.id, st]));

  const absences = await db.query.absences.findMany({
    where: eq(schema.absences.status, "APPROVED")
  });

  // Pronađi zadnji kreirani period rasporeda koji zapravo ima dodjele smjena
  const allPeriods = await db.query.schedulePeriods.findMany({
    orderBy: (fields, { desc }) => [desc(fields.createdAt)],
  });

  if (allPeriods.length === 0) {
    console.log("❌ Nije pronađen nijedan period rasporeda u bazi.");
    process.exit(1);
  }

  let activePeriod = null;
  let latestVersion = null;
  let assignments: any[] = [];

  for (const period of allPeriods) {
    const versions = await db.query.scheduleVersions.findMany({
      where: eq(schema.scheduleVersions.schedulePeriodId, period.id),
      orderBy: (fields, { desc }) => [desc(fields.createdAt)],
    });

    for (const v of versions) {
      const asgs = await db.query.shiftAssignments.findMany({
        where: eq(schema.shiftAssignments.scheduleVersionId, v.id)
      });
      if (asgs.length > 0) {
        activePeriod = period;
        latestVersion = v;
        assignments = asgs;
        break;
      }
    }
    if (activePeriod) break;
  }

  if (!activePeriod || !latestVersion) {
    // Ako nema nijednog popunjenog rasporeda, uzmi najnoviji prazan za analizu
    activePeriod = allPeriods[0];
    const versions = await db.query.scheduleVersions.findMany({
      where: eq(schema.scheduleVersions.schedulePeriodId, activePeriod.id),
      orderBy: (fields, { desc }) => [desc(fields.createdAt)],
    });
    latestVersion = versions[0];
    assignments = [];
  }

  console.log(`📅 Analiziram period: ${activePeriod.name} (${activePeriod.periodStart} do ${activePeriod.periodEnd})`);
  console.log(`📦 Verzija rasporeda ID: ${latestVersion.id}`);
  console.log(`📊 Ukupno smjena u bazi: ${assignments.length}`);

  // 2. Izračunaj fond sati i provjeri odstupanja po zaposleniku
  const baseFund = calculatePeriodWorkHourFund(activePeriod.periodStart, activePeriod.periodEnd, { holidays: CROATIAN_HOLIDAYS_2026 });
  console.log(`💼 Standardni mjesečni fond sati: ${baseFund}h`);

  const getShiftDuration = (shiftTypeId: string): number => {
    const st = shiftTypesMap.get(shiftTypeId);
    if (!st) return 0;
    const start = parseInt(st.startTime.split(":")[0]);
    const end = parseInt(st.endTime.split(":")[0]);
    let hours = end - start;
    if (hours <= 0) hours += 24;
    return hours;
  };

  let totalErrors = 0;
  let totalWarnings = 0;

  console.log("\n👤 --- PROVJERA FONDA SATI PO RADNIKU ---");
  
  for (const emp of employees) {
    // Računaj sate godišnjeg odmora u radne dane
    const empAbsences = absences.filter(abs => abs.employeeId === emp.id);
    let vacationDays = 0;
    empAbsences.forEach(abs => {
      if (abs.type === "VACATION") {
        const start = parseLocalDate(abs.startDate);
        const end = parseLocalDate(abs.endDate);
        const curr = new Date(start);
        while (curr <= end) {
          const day = curr.getDay();
          if (day !== 0 && day !== 6) { // Ponedjeljak - petak
            vacationDays++;
          }
          curr.setDate(curr.getDate() + 1);
        }
      }
    });

    const targetHours = calculatePeriodWorkHourFund(
      activePeriod.periodStart,
      activePeriod.periodEnd,
      {
        holidays: CROATIAN_HOLIDAYS_2026,
        contractHoursWeekly: emp.contractHoursWeekly,
        employmentStartDate: emp.employmentStartDate || undefined,
        employmentEndDate: emp.employmentEndDate || undefined
      }
    ) - (vacationDays * 8);
    
    // Računaj odrađene sate iz segmenata (GAP-3)
    const empAssignments = assignments.filter(a => a.employeeId === emp.id);
    const tempEmpAsgs = empAssignments.map(a => {
      const st = shiftTypesMap.get(a.shiftTypeId)!;
      return {
        id: a.id,
        employeeId: a.employeeId,
        employeeName: "",
        shiftTypeId: a.shiftTypeId,
        shiftCode: st.code,
        shiftName: st.name,
        startTime: st.startTime,
        endTime: st.endTime,
        date: a.localDate,
        locked: a.locked
      };
    });
    const segments = segmentShifts(tempEmpAsgs, CROATIAN_HOLIDAYS_2026);
    const monthKey = activePeriod.periodStart.substring(0, 7); // "YYYY-MM"
    const monthSegments = segments.filter(s => s.monthKey === monthKey);
    const totalMinutes = monthSegments.reduce((sum, s) => sum + s.minutes, 0);
    const actualHours = totalMinutes / 60;
    const diff = actualHours - targetHours;

    const statusIcon = Math.abs(diff) === 0 ? "✅" : (Math.abs(diff) < 4 ? "🛈" : "❌");
    if (statusIcon === "❌") totalErrors++;

    console.log(
      `${statusIcon} ${emp.firstName} ${emp.lastName}: ` +
      `Odrađeno: ${actualHours}h / Cilj: ${targetHours}h (Razlika: ${diff > 0 ? "+" + diff : diff}h) ` +
      `[Godišnji: ${vacationDays} dana]`
    );
  }

  // 3. Pokretanje Rules Engine provjere
  console.log("\n⚖️ --- PROVJERA ZAKONA O RADU (ZOR) & PRAVILA POKRIVENOSTI ---");
  
  // Prilagodi objekte za Rules Engine validator
  const tempAssignments = assignments.map(a => {
    const st = shiftTypesMap.get(a.shiftTypeId)!;
    return {
      id: a.id,
      employeeId: a.employeeId,
      employeeName: "", // ne treba za validator
      shiftTypeId: a.shiftTypeId,
      shiftCode: st.code,
      shiftName: st.name,
      startTime: st.startTime,
      endTime: st.endTime,
      date: a.localDate,
      locked: a.locked
    };
  });

  const tempAbsences = absences.map(a => ({
    id: a.id,
    employeeId: a.employeeId,
    startDate: a.startDate,
    endDate: a.endDate,
    type: a.type as "VACATION" | "SICK" | "OTHER"
  }));

  const engineShiftTypes = shiftTypes.map(st => ({
    id: st.id,
    name: st.name,
    code: st.code,
    startTime: st.startTime,
    endTime: st.endTime
  }));

  const violations = validateSchedule(
    tempAssignments,
    tempAbsences,
    12, // minimalni dnevni odmor
    engineShiftTypes,
    true, // uključi provjeru pokrivenosti po smjenama
    CROATIAN_HOLIDAYS_2026
  );

  if (violations.length === 0) {
    console.log("✅ Raspored u potpunosti zadovoljava sva zakonska pravila i minimalnu pokrivenost!");
  } else {
    violations.forEach(v => {
      const isBlocker = v.severity === "CONDITIONAL_BLOCKER" || v.severity === "ERROR";
      if (isBlocker) {
        totalErrors++;
        console.log(`❌ BLOCKER [${v.ruleKey}]: ${v.message}`);
      } else {
        totalWarnings++;
        console.log(`⚠️ UPOZORENJE [${v.ruleKey}]: ${v.message}`);
      }
    });
  }

  console.log("\n=======================================================");
  console.log(`🏁 REZULTAT VERIFIKACIJE:`);
  console.log(`🔴 Kritične greške: ${totalErrors}`);
  console.log(`🟡 Upozorenja: ${totalWarnings}`);
  console.log("=======================================================\n");

  process.exit(totalErrors > 0 ? 1 : 0);
}

verifyDatabaseSchedule().catch(err => {
  console.error("Greška pri izvođenju verifikacije:", err);
  process.exit(1);
});
