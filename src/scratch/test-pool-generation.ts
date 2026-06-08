import { db } from "../db";
import * as schema from "../db/schema";
import { generateSchedule, balanceScheduleHours, calculateActualHoursFromSegments } from "../lib/scheduling-engine";
import { getEmployees, getShiftTypes, getAbsences } from "../app/actions/db-actions";
import { CROATIAN_HOLIDAYS_2026 } from "../lib/holidays";

async function runScenario(options: {
  scenarioName: string;
  employeeCount: number;
  minRequiredDN: number;
  targetNorm: number;
  employees: any[];
  shiftTypes: any[];
  absences: any[];
}) {
  console.log(`\n==================================================`);
  console.log(`SCENARIJ: ${options.scenarioName}`);
  console.log(`Broj radnika: ${options.employeeCount}, Pokrivenost D/N: ${options.minRequiredDN}, Ciljana norma: ${options.targetNorm}h`);
  console.log(`==================================================`);

  const activeEmps = options.employees.slice(0, options.employeeCount);
  
  const engineEmployees = activeEmps.map(emp => ({
    id: emp.id,
    fullName: `${emp.firstName} ${emp.lastName}`,
    isActive: emp.isActive,
    contractHoursWeekly: emp.contractHours,
    employmentStartDate: emp.employmentStartDate || undefined,
    employmentEndDate: emp.employmentEndDate || undefined,
  }));

  const engineShiftTypes = options.shiftTypes.map(st => ({
    id: st.id,
    name: st.name,
    code: st.code,
    startTime: st.startTime,
    endTime: st.endTime,
    minRequired: st.code === "D" || st.code === "N" ? options.minRequiredDN : 0
  }));

  const engineAbsences = options.absences.map(abs => ({
    id: abs.id,
    employeeId: abs.employeeId,
    startDate: abs.startDate,
    endDate: abs.endDate,
    type: abs.type as "SICK" | "VACATION" | "OTHER"
  }));

  const startDate = "2026-06-01";
  const endDate = "2026-06-30";
  const minDailyRest = 12;

  const result = generateSchedule({
    startDate,
    endDate,
    employees: engineEmployees,
    shiftTypes: engineShiftTypes,
    groups: [],
    memberships: [],
    absences: engineAbsences,
    lockedAssignments: [],
    minDailyRestHours: minDailyRest,
    checkShiftCoverage: true,
    holidays: CROATIAN_HOLIDAYS_2026,
    generatorMode: "POOL"
  });

  console.log(`Generirano smjena iz poola: ${result.assignments.length}`);
  console.log(`ZOR prekršaji nakon prve faze: ${result.violations.length}`);

  // Pokreni balanceScheduleHours
  const balancedResult = balanceScheduleHours(
    result.assignments,
    engineAbsences,
    engineShiftTypes,
    engineEmployees,
    minDailyRest,
    options.targetNorm,
    CROATIAN_HOLIDAYS_2026
  );

  console.log(`Nakon optimizacije ukupno smjena: ${balancedResult.balancedAssignments.length}`);
  console.log(`Broj odrađenih zamjena/brisanja (swaps): ${balancedResult.swapCount}`);

  // Izbrojimo preostale prekršaje
  const finalViolations = balancedResult.balancedAssignments.length > 0 ? result.violations : [];
  console.log(`ZOR prekršaji na kraju: ${finalViolations.length}`);

  console.log("\nPlanirani radni sati po zaposlenicima:");
  for (const emp of engineEmployees) {
    const empAsgs = balancedResult.balancedAssignments.filter(a => a.employeeId === emp.id);
    const hours = calculateActualHoursFromSegments(empAsgs, "2026-06");
    console.log(` - ${emp.fullName}: ${hours.toFixed(1)}h (Cilj: ${options.targetNorm}h)`);
  }

  if (engineEmployees.length > 0) {
    const firstEmp = engineEmployees[0];
    const empAsgs = balancedResult.balancedAssignments.filter(a => a.employeeId === firstEmp.id);
    empAsgs.sort((a, b) => a.date.localeCompare(b.date));
    console.log(`\nPrvih 10 smjena za zaposlenika ${firstEmp.fullName}:`);
    empAsgs.slice(0, 10).forEach(a => {
      console.log(` - ${a.date}: Smjena ${a.shiftCode} (${a.startTime}-${a.endTime})`);
    });
  }
}

async function main() {
  console.log("=== POČETAK DIAGNOSTIKE POOL GENERATORA (VIŠE SCENARIJA) ===");
  
  const orgs = await db.select().from(schema.organizations);
  if (orgs.length === 0) {
    console.error("Nema organizacija u bazi!");
    return;
  }
  const org = orgs[0];

  const employees = await getEmployees(org.id);
  const shiftTypes = await getShiftTypes(org.id);
  const absences = await getAbsences(org.id);

  // Scenarij 1: 12 zaposlenika, D/N pokrivenost = 2, norma = 120h (nema korekcija jer je sati točno 120h)
  await runScenario({
    scenarioName: "Idealna pokrivenost bez potrebe za korekcijama",
    employeeCount: 12,
    minRequiredDN: 2,
    targetNorm: 120,
    employees,
    shiftTypes,
    absences
  });

  // Scenarij 2: 12 zaposlenika, D/N pokrivenost = 3 (ukupno 180h po radniku), norma = 168h (optimizer će morati smanjiti sate!)
  await runScenario({
    scenarioName: "Prevelika pokrivenost (sati iznad norme, optimizer smanjuje)",
    employeeCount: 12,
    minRequiredDN: 3,
    targetNorm: 168,
    employees,
    shiftTypes,
    absences
  });

  // Scenarij 3: 8 zaposlenika, D/N pokrivenost = 2 (ukupno 180h po radniku), norma = 168h
  await runScenario({
    scenarioName: "Optimalan manji tim, optimizer smanjuje sate",
    employeeCount: 8,
    minRequiredDN: 2,
    targetNorm: 168,
    employees,
    shiftTypes,
    absences
  });
}

main().catch(err => {
  console.error("Greška pri pokretanju:", err);
});
