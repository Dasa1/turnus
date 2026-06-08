// @ts-nocheck
import { db } from "../db";
import * as schema from "../db/schema";
import { getEmployees, getShiftTypes, getAbsences, getRotationData } from "../app/actions/db-actions";
import { CROATIAN_HOLIDAYS_2026 } from "../lib/holidays";
import { calculateActualHoursFromSegments, calculatePeriodWorkHourFund } from "../lib/scheduling-engine";
import { parseLocalDate, parseLocalDateTime, getLocalParts, validateSchedule, TempAssignment } from "../lib/rules-engine";
import { addDays, differenceInHours } from "date-fns";
import { eq } from "drizzle-orm";

async function main() {
  console.log("=== DIAGNOSTIKA ZA KOLOVOZ 2026 ===");
  const orgs = await db.select().from(schema.organizations);
  const org = orgs[0];

  const employees = await getEmployees(org.id);
  const shiftTypes = await getShiftTypes(org.id);
  const absences = await getAbsences(org.id);
  
  const versionId = "6e4dd039-a096-4de0-93bd-38b3f17583da"; // Kolovoz 2026

  // Učitaj dodjele za ovu verziju
  const dbAsgs = await db
    .select({
      id: schema.shiftAssignments.id,
      employeeId: schema.shiftAssignments.employeeId,
      shiftTypeId: schema.shiftAssignments.shiftTypeId,
      localDate: schema.shiftAssignments.localDate,
      locked: schema.shiftAssignments.locked,
      source: schema.shiftAssignments.source,
      reason: schema.shiftAssignments.reason,
    })
    .from(schema.shiftAssignments)
    .where(eq(schema.shiftAssignments.scheduleVersionId, versionId));

  const stMap = new Map(shiftTypes.map(st => [st.id, st]));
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

  const tempAsgs: TempAssignment[] = dbAsgs.map(a => {
    const st = stMap.get(a.shiftTypeId)!;
    return {
      id: a.id,
      employeeId: a.employeeId,
      employeeName: employees.find(e => e.id === a.employeeId)?.firstName || "Nepoznati",
      shiftTypeId: a.shiftTypeId,
      shiftCode: st.code,
      shiftName: st.name,
      startTime: st.startTime,
      endTime: st.endTime,
      date: a.localDate,
      locked: a.locked,
      source: a.source || "MANUAL",
      reason: a.reason || undefined
    };
  });

  const yearMonth = "2026-08";
  const startDateStr = "2026-08-01";
  const endDateStr = "2026-08-31";
  const daysInMonth = 31;
  const minDailyRestHours = 12;

  const shiftJ8 = engineShiftTypes.find(st => st.code === "J8" || st.code === "K8");
  const shiftJ7 = engineShiftTypes.find(st => st.code === "J7" || st.code === "K7");
  const shiftJ6 = engineShiftTypes.find(st => st.code === "J6" || st.code === "K6");
  const shiftJ5 = engineShiftTypes.find(st => st.code === "J5" || st.code === "K5");
  const shiftJ4 = engineShiftTypes.find(st => st.code === "J4" || st.code === "K4");
  const shiftJ = engineShiftTypes.find(st => st.code === "J");
  const shiftP = engineShiftTypes.find(st => st.code === "P");

  const correctionShiftsMap = new Map<number, any>();
  if (shiftJ4) correctionShiftsMap.set(4, shiftJ4);
  if (shiftJ5) correctionShiftsMap.set(5, shiftJ5);
  if (shiftJ6) correctionShiftsMap.set(6, shiftJ6);
  if (shiftJ7) correctionShiftsMap.set(7, shiftJ7);
  if (shiftJ8) correctionShiftsMap.set(8, shiftJ8);

  const getEmployeeTarget = (emp: any) => {
    const empAbs = engineAbsences.filter(abs => abs.employeeId === emp.id);
    let vacationDays = 0;
    empAbs.forEach(abs => {
      if (abs.type === "VACATION") {
        const start = parseLocalDate(abs.startDate);
        const end = parseLocalDate(abs.endDate);
        const curr = new Date(start);
        while (curr <= end) {
          const day = curr.getDay();
          if (day !== 0 && day !== 6) vacationDays++;
          curr.setDate(curr.getDate() + 1);
        }
      }
    });

    const employeeBaseFund = calculatePeriodWorkHourFund(
      startDateStr,
      endDateStr,
      {
        holidays: CROATIAN_HOLIDAYS_2026,
        contractHoursWeekly: emp.contractHoursWeekly,
        employmentStartDate: emp.employmentStartDate,
        employmentEndDate: emp.employmentEndDate
      }
    );
    return employeeBaseFund - (vacationDays * 8);
  };

  function getValidCorrectionCombos(target: number): number[][] {
    if (target === 0) return [[]];
    const results: number[][] = [];
    const candidates = [8, 7, 6, 5, 4];
    function backtrack(start: number, current: number[], currentSum: number) {
      if (current.length > 2) return;
      if (currentSum === target) {
        results.push([...current]);
        return;
      }
      if (currentSum > target) return;
      for (let i = start; i < candidates.length; i++) {
        current.push(candidates[i]);
        backtrack(i, current, currentSum + candidates[i]);
        current.pop();
      }
    }
    backtrack(0, [], 0);
    return results;
  }

  function getSortedSolutions(): any[] {
    const solutions: any[] = [];
    for (let deletions = 0; deletions <= 3; deletions++) {
      for (let swaps = 0; swaps <= 5; swaps++) {
        const cost = deletions * 10 + swaps * 3;
        solutions.push({ swaps, deletions, cost });
      }
    }
    return solutions.sort((a, b) => a.cost - b.cost);
  }

  function findFreeIntervals(empAsgs: any[], periodStart: Date, periodEnd: Date, minRestHours: number = 12): any[] {
    if (empAsgs.length === 0) return [];
    const shifts: any[] = [];
    for (const asg of empAsgs) {
      const shiftStart = parseLocalDateTime(asg.date, asg.startTime);
      let shiftEnd = parseLocalDateTime(asg.date, asg.endTime);
      if (shiftEnd <= shiftStart) shiftEnd = addDays(shiftEnd, 1);
      shifts.push({ start: shiftStart, end: shiftEnd, code: asg.shiftCode });
    }
    shifts.sort((a, b) => a.start.getTime() - b.start.getTime());

    const intervals: any[] = [];
    const minRestMs = minRestHours * 3600 * 1000;

    for (let i = 0; i < shifts.length; i++) {
      const curr = shifts[i];
      const next = shifts[(i + 1) % shifts.length];

      if (i === shifts.length - 1 && shifts.length > 1) {
        const freeStart = new Date(curr.end.getTime() + minRestMs);
        const freeEnd = new Date(periodEnd.getTime());
        if (freeEnd > freeStart) {
          const durationHours = (freeEnd.getTime() - freeStart.getTime()) / 3600000;
          if (durationHours >= 1) {
            const localParts = getLocalParts(freeStart);
            const dateStr = `${localParts.yr}-${String(localParts.mo).padStart(2, '0')}-${String(localParts.dt).padStart(2, '0')}`;
            intervals.push({ start: freeStart, end: freeEnd, durationHours, dateStr });
          }
        }
        break;
      }

      const freeStart = new Date(curr.end.getTime() + minRestMs);
      const freeEnd = new Date(next.start.getTime() - minRestMs);
      if (freeEnd <= freeStart) continue;

      const durationHours = (freeEnd.getTime() - freeStart.getTime()) / 3600000;
      if (durationHours < 1) continue;

      if (freeEnd <= periodStart || freeStart >= periodEnd) continue;

      const clampedStart = freeStart < periodStart ? periodStart : freeStart;
      const clampedEnd = freeEnd > periodEnd ? periodEnd : freeEnd;
      const clampedDuration = (clampedEnd.getTime() - clampedStart.getTime()) / 3600000;
      if (clampedDuration < 1) continue;

      const localParts = getLocalParts(clampedStart);
      const dateStr = `${localParts.yr}-${String(localParts.mo).padStart(2, '0')}-${String(localParts.dt).padStart(2, '0')}`;
      intervals.push({ start: clampedStart, end: clampedEnd, durationHours: clampedDuration, dateStr });
    }
    return intervals;
  }

  function optimalCorrectionTime(interval: any, durationHours: number): any {
    const durationMs = durationHours * 3600000;
    const intervalMid = interval.start.getTime() + (interval.end.getTime() - interval.start.getTime()) / 2;
    let corrStart = new Date(intervalMid - durationMs / 2);
    let corrEnd = new Date(intervalMid + durationMs / 2);
    if (corrStart < interval.start) {
      corrStart = new Date(interval.start);
      corrEnd = new Date(corrStart.getTime() + durationMs);
    }
    if (corrEnd > interval.end) {
      corrEnd = new Date(interval.end);
      corrStart = new Date(corrEnd.getTime() - durationMs);
    }
    corrStart.setMinutes(0, 0, 0);
    corrEnd = new Date(corrStart.getTime() + durationMs);
    const localParts = getLocalParts(corrStart);
    const dateStr = `${localParts.yr}-${String(localParts.mo).padStart(2, '0')}-${String(localParts.dt).padStart(2, '0')}`;
    return { start: corrStart, end: corrEnd, dateStr };
  }

  function tryApplySolution(emp: any, solution: any, currentAsgs: TempAssignment[]): { success: boolean; resultAsgs?: TempAssignment[]; failReason?: string } {
    const backupAsgs = currentAsgs.map(a => ({ ...a }));
    let deletionsDone = 0;

    if (solution.deletions > 0) {
      const removable = backupAsgs.filter(a =>
        a.employeeId === emp.id &&
        !a.locked &&
        a.date >= startDateStr &&
        a.date <= endDateStr &&
        (a.shiftCode === "D" || a.shiftCode === "N")
      );
      
      removable.sort((a, b) => {
        const aDay = parseInt(a.date.split("-")[2]);
        const bDay = parseInt(b.date.split("-")[2]);
        return Math.abs(aDay - Math.floor(daysInMonth / 2)) - Math.abs(bDay - Math.floor(daysInMonth / 2));
      });

      for (const asg of removable) {
        if (deletionsDone >= solution.deletions) break;

        const countOnDay = backupAsgs.filter(
          a => a.date === asg.date && a.shiftTypeId === asg.shiftTypeId
        ).length;

        // Trace min pokrivenost
        const minReq = 0; // disabled for testing
        if (countOnDay > minReq) {
          const idx = backupAsgs.findIndex(a => a.id === asg.id);
          if (idx !== -1) {
            backupAsgs.splice(idx, 1);
            deletionsDone++;
          }
        }
      }

      if (deletionsDone < solution.deletions) {
        return { success: false, failReason: `Nedovoljno smjena za brisanje (napravljeno ${deletionsDone}/${solution.deletions}) zbog min. pokrivenosti 3.` };
      }
    }

    let swapsDone = 0;
    if (solution.swaps > 0) {
      const replaceable = backupAsgs.filter(a =>
        a.employeeId === emp.id &&
        !a.locked &&
        a.date >= startDateStr &&
        a.date <= endDateStr &&
        (a.shiftCode === "D" || a.shiftCode === "N")
      );

      replaceable.sort((a, b) => {
        const aDay = parseInt(a.date.split("-")[2]);
        const bDay = parseInt(b.date.split("-")[2]);
        return Math.abs(aDay - Math.floor(daysInMonth / 2)) - Math.abs(bDay - Math.floor(daysInMonth / 2));
      });

      for (const asg of replaceable) {
        if (swapsDone >= solution.swaps) break;

        const countOnDay = backupAsgs.filter(
          a => a.date === asg.date && a.shiftTypeId === asg.shiftTypeId
        ).length;

        const minReq = 0; // disabled for testing
        if (countOnDay > minReq) {
          let replacementShift: any;
          if (asg.shiftCode === "D") {
            replacementShift = shiftJ;
          } else if (asg.shiftCode === "N") {
            replacementShift = shiftP;
          }

          if (replacementShift) {
            const idx = backupAsgs.findIndex(a => a.id === asg.id);
            if (idx !== -1) {
              backupAsgs[idx] = {
                ...backupAsgs[idx],
                shiftTypeId: replacementShift.id,
                shiftCode: replacementShift.code,
                shiftName: replacementShift.name,
                startTime: replacementShift.startTime,
                endTime: replacementShift.endTime,
                locked: false,
                source: "optimizer",
                reason: "balance_fund"
              };
              swapsDone++;
            }
          }
        }
      }

      if (swapsDone < solution.swaps) {
        return { success: false, failReason: `Nedovoljno smjena za zamjenu (napravljeno ${swapsDone}/${solution.swaps}) zbog min. pokrivenosti 3.` };
      }
    }

    const target = getEmployeeTarget(emp);
    const empAsgsAfterBase = backupAsgs.filter(a => a.employeeId === emp.id);
    const hoursAfterBase = calculateActualHoursFromSegments(empAsgsAfterBase, yearMonth);
    const neededCorrection = target - hoursAfterBase;

    if (neededCorrection < 0) {
      return { success: false, failReason: `Previše smanjeno (neededCorrection = ${neededCorrection}h < 0)` };
    }

    const combos = getValidCorrectionCombos(neededCorrection);
    if (combos.length === 0) {
      return { success: false, failReason: `Nema validne kombinacije korekcija za razliku od ${neededCorrection}h.` };
    }

    let correctionsPlaced = false;
    const sortedCombos = combos.sort((a, b) => a.length - b.length);

    for (const combo of sortedCombos) {
      const tempBackup = backupAsgs.map(a => ({ ...a }));
      
      if (combo.length > 0) {
        const empAsgsForIntervals = tempBackup.filter(a => a.employeeId === emp.id);
        const periodStart = parseLocalDate(startDateStr);
        const periodEnd = parseLocalDate(endDateStr);
        periodEnd.setHours(23, 59, 59, 999);

        const freeIntervals = findFreeIntervals(empAsgsForIntervals, periodStart, periodEnd, minDailyRestHours);
        const sortedCorrections = [...combo].sort((a, b) => b - a);
        const usedIntervalIndices = new Set<number>();
        let allPlaced = true;

        for (const duration of sortedCorrections) {
          let placed = false;
          for (let idx = 0; idx < freeIntervals.length; idx++) {
            if (usedIntervalIndices.has(idx)) continue;
            const interval = freeIntervals[idx];

            if (interval.durationHours < duration) continue;

            const isAbsent = engineAbsences.some(abs =>
              abs.employeeId === emp.id && interval.dateStr >= abs.startDate && interval.dateStr <= abs.endDate
            );
            if (isAbsent) continue;

            const hasExistingShift = tempBackup.some(a =>
              a.employeeId === emp.id &&
              a.date === interval.dateStr &&
              a.shiftCode !== "DAY_OFF" &&
              a.shiftCode !== "DAY_OFF_ROTATION"
            );
            if (hasExistingShift) continue;

            const shiftType = correctionShiftsMap.get(duration);
            if (!shiftType) continue;

            const timing = optimalCorrectionTime(interval, duration);
            const startTimeStr = `${String(timing.start.getHours()).padStart(2, '0')}:${String(timing.start.getMinutes()).padStart(2, '0')}`;
            const endTimeStr = `${String(timing.end.getHours()).padStart(2, '0')}:${String(timing.end.getMinutes()).padStart(2, '0')}`;

            const newAsg = {
              id: Math.random().toString(),
              employeeId: emp.id,
              employeeName: emp.fullName,
              shiftTypeId: shiftType.id,
              shiftCode: shiftType.code,
              shiftName: shiftType.name,
              startTime: startTimeStr,
              endTime: endTimeStr,
              date: timing.dateStr,
              locked: false,
              source: "optimizer",
              reason: "balance_fund"
            };

            const testList = [...tempBackup.filter(a => a.employeeId === emp.id), newAsg];
            const violations = validateSchedule(testList, engineAbsences.filter(abs => abs.employeeId === emp.id), minDailyRestHours, engineShiftTypes, false, CROATIAN_HOLIDAYS_2026);
            const hasBlocker = violations.some(v =>
              v.employeeId === emp.id &&
              (v.severity === "CONDITIONAL_BLOCKER" || v.severity === "ERROR")
            );

            if (!hasBlocker) {
              tempBackup.push(newAsg);
              usedIntervalIndices.add(idx);
              placed = true;
              break;
            }
          }

          if (!placed) {
            allPlaced = false;
            break;
          }
        }

        if (!allPlaced) {
          continue;
        }
      }

      const finalEmpAsgs = tempBackup.filter(a => a.employeeId === emp.id);
      const finalViolations = validateSchedule(finalEmpAsgs, engineAbsences.filter(abs => abs.employeeId === emp.id), minDailyRestHours, engineShiftTypes, false, CROATIAN_HOLIDAYS_2026);
      const hasFinalBlocker = finalViolations.some(v =>
        v.employeeId === emp.id &&
        (v.severity === "CONDITIONAL_BLOCKER" || v.severity === "ERROR")
      );

      if (!hasFinalBlocker) {
        backupAsgs.splice(0, backupAsgs.length, ...tempBackup);
        correctionsPlaced = true;
        break;
      }
    }

    if (!correctionsPlaced) {
      return { success: false, failReason: "Neuspješno postavljanje korekcija zbog ZOR konflikta." };
    }

    return { success: true, resultAsgs: backupAsgs };
  }

  // TRACE ZA ODABRANE RADNIKE S ODSTUPANJIMA
  console.log(`\nUkupno dodjela učitano: ${tempAsgs.length}`);
  const targetEmployees = engineEmployees.filter(emp => emp.isActive);

  for (const emp of targetEmployees) {
    const target = getEmployeeTarget(emp);
    const empAsgs = tempAsgs.filter(a => a.employeeId === emp.id);
    const totalHours = calculateActualHoursFromSegments(empAsgs, yearMonth);
    const diff = totalHours - target;

    if (Math.abs(diff) < 0.5) continue;

    console.log(`\n========================================`);
    console.log(`Zaposlenik: ${emp.fullName}`);
    console.log(`Planirani sati: ${totalHours}h, Ciljani sati: ${target}h, Delta: ${diff}h`);

    const solutions = getSortedSolutions();
    let solved = false;
    let failedReasons: Record<string, string> = {};

    for (const sol of solutions) {
      const run = tryApplySolution(emp, sol, tempAsgs);
      if (run.success) {
        console.log(`  ✅ USPJEH sa rješenjem: Deletions=${sol.deletions}, Swaps=${sol.swaps}.`);
        solved = true;
        break;
      } else {
        const key = `Del=${sol.deletions}, Swaps=${sol.swaps}`;
        failedReasons[key] = run.failReason || "Nepoznati razlog";
      }
    }

    if (!solved) {
      console.log(`  ❌ NIJE PRONAĐENO RJEŠENJE. Primjeri grešaka:`);
      // Ispiši nekoliko razloga
      const keys = Object.keys(failedReasons);
      keys.slice(0, 8).forEach(k => {
        console.log(`    - ${k}: ${failedReasons[k]}`);
      });
    }
  }
}

main().catch(console.error);
