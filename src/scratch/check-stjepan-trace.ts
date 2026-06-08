import { db } from "../db";
import * as schema from "../db/schema";
import { getEmployees, getShiftTypes, getAbsences, getRotationData } from "../app/actions/db-actions";
import { CROATIAN_HOLIDAYS_2026 } from "../lib/holidays";
import { generateSchedule, calculateActualHoursFromSegments, calculatePeriodWorkHourFund } from "../lib/scheduling-engine";
import { parseLocalDate, parseLocalDateTime, getLocalParts, validateSchedule, TempAssignment } from "../lib/rules-engine";
import { addDays, differenceInHours } from "date-fns";

async function main() {
  console.log("=== POČETAK DETALJNE TRASIRANE DIAGNOSTIKE ===");
  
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

  const stjepan = engineEmployees.find(e => e.fullName.includes("Stjepan Marić"))!;
  console.log("Stjepan Marić database record:", stjepan);
  
  const empAbsences = absences.filter(abs => abs.employeeId === stjepan.id);
  let vacationDays = 0;
  empAbsences.forEach(abs => {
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
  console.log("Stjepan Marić vacation days:", vacationDays);

  const employeeBaseFund = calculatePeriodWorkHourFund(
    startDate,
    endDate,
    {
      holidays: CROATIAN_HOLIDAYS_2026,
      contractHoursWeekly: stjepan.contractHoursWeekly,
      employmentStartDate: stjepan.employmentStartDate,
      employmentEndDate: stjepan.employmentEndDate
    }
  );
  console.log("Stjepan Marić base fund:", employeeBaseFund);
  const actualTarget = employeeBaseFund - (vacationDays * 8);
  console.log("Stjepan Marić actual target:", actualTarget);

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

  // RUN TRACED BALANCER
  console.log(`Pronađen Stjepan Marić, ID: ${stjepan.id}`);

  let currentAsgs = baseResult.assignments.map(a => ({ ...a }));
  const shiftTypesMap = new Map(engineShiftTypes.map(st => [st.id, st]));
  const [yr, mo] = "2026-06".split("-").map(Number);
  const daysInMonth = new Date(yr, mo, 0).getDate();

  const corrK8 = engineShiftTypes.find(st => st.code === "K8");
  const corrK7 = engineShiftTypes.find(st => st.code === "K7");
  const corrK6 = engineShiftTypes.find(st => st.code === "K6");
  const corrK5 = engineShiftTypes.find(st => st.code === "K5");
  const corrK4 = engineShiftTypes.find(st => st.code === "K4");
  const corrK3 = engineShiftTypes.find(st => st.code === "K3");
  const corrK2 = engineShiftTypes.find(st => st.code === "K2");
  const corrK1 = engineShiftTypes.find(st => st.code === "K1");
  const shiftJ = engineShiftTypes.find(st => st.code === "J");
  const shiftP = engineShiftTypes.find(st => st.code === "P");

  const correctionShiftsMap = new Map<number, any>();
  if (corrK1) correctionShiftsMap.set(1, corrK1);
  if (corrK2) correctionShiftsMap.set(2, corrK2);
  if (corrK3) correctionShiftsMap.set(3, corrK3);
  if (corrK4) correctionShiftsMap.set(4, corrK4);
  if (corrK5) correctionShiftsMap.set(5, corrK5);
  if (corrK6) correctionShiftsMap.set(6, corrK6);
  if (corrK7) correctionShiftsMap.set(7, corrK7);
  if (corrK8) correctionShiftsMap.set(8, corrK8);

  const getEmployeeTarget = (emp: any) => {
    return 160; // june target
  };

  // COPY HELPER FUNCTIONS
  function getValidCorrectionCombos(target: number): number[][] {
    if (target === 0) return [[]];
    const results: number[][] = [];
    const candidates = [8, 4, 7, 6, 5, 3, 2, 1];

    function backtrack(start: number, current: number[], currentSum: number) {
      if (currentSum === target) {
        const hasShift = current.some(x => x === 4 || x === 8);
        const hasBlock = current.some(x => x === 1 || x === 2 || x === 3 || x === 5 || x === 6 || x === 7);
        if (hasBlock && !hasShift) return;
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

  function getSortedSolutions(diff: number): any[] {
    const targetDelta = -diff;
    const solutions: any[] = [];

    for (let deletions = 0; deletions <= 2; deletions++) {
      for (let swaps = 0; swaps <= 4; swaps++) {
        const baseChange = -deletions * 12 - swaps * 4;
        const neededCorrection = targetDelta - baseChange;

        if (neededCorrection < 0) continue;

        const combos = getValidCorrectionCombos(neededCorrection);
        for (const combo of combos) {
          const cost = deletions * 10 + swaps * 3 + combo.length * 1.5;
          solutions.push({ swaps, deletions, corrections: combo, cost });
        }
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

  function tryApplySolution(emp: any, solution: any): boolean {
    const backupAsgs = currentAsgs.map(a => ({ ...a }));
    let deletionsDone = 0;
    
    if (solution.deletions > 0) {
      const removable = backupAsgs.filter(a =>
        a.employeeId === emp.id && !a.locked && (a.shiftCode === "D" || a.shiftCode === "N")
      );
      removable.sort((a, b) => {
        const aDay = parseInt(a.date.split("-")[2]);
        const bDay = parseInt(b.date.split("-")[2]);
        return Math.abs(aDay - 15) - Math.abs(bDay - 15);
      });

      for (const asg of removable) {
        if (deletionsDone >= solution.deletions) break;
        const st = shiftTypesMap.get(asg.shiftTypeId);
        if (!st) continue;
        const minReq = st.minRequired ?? 0;
        const countOnDay = backupAsgs.filter(a => a.date === asg.date && a.shiftTypeId === asg.shiftTypeId).length;
        if (countOnDay > minReq) {
          const idx = backupAsgs.findIndex(a => a.id === asg.id);
          if (idx !== -1) {
            backupAsgs.splice(idx, 1);
            deletionsDone++;
          }
        }
      }
      if (deletionsDone < solution.deletions) {
        if (emp.id === stjepan.id) console.log(`  [Trace] failed deletions: done ${deletionsDone}/${solution.deletions}`);
        return false;
      }
    }

    let swapsDone = 0;
    if (solution.swaps > 0) {
      const replaceable = backupAsgs.filter(a =>
        a.employeeId === emp.id && !a.locked && (a.shiftCode === "D" || a.shiftCode === "N")
      );
      replaceable.sort((a, b) => {
        const aDay = parseInt(a.date.split("-")[2]);
        const bDay = parseInt(b.date.split("-")[2]);
        return Math.abs(aDay - 15) - Math.abs(bDay - 15);
      });

      for (const asg of replaceable) {
        if (swapsDone >= solution.swaps) break;
        const st = shiftTypesMap.get(asg.shiftTypeId);
        if (!st) continue;
        const minReq = st.minRequired ?? 0;
        const countOnDay = backupAsgs.filter(a => a.date === asg.date && a.shiftTypeId === asg.shiftTypeId).length;
        if (countOnDay > minReq) {
          let replacementShift: any;
          if (asg.shiftCode === "D") replacementShift = shiftJ;
          else if (asg.shiftCode === "N") replacementShift = shiftP;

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
                locked: false
              };
              swapsDone++;
            }
          }
        }
      }
      if (swapsDone < solution.swaps) {
        if (emp.id === stjepan.id) console.log(`  [Trace] failed swaps: done ${swapsDone}/${solution.swaps}`);
        return false;
      }
    }

    if (solution.corrections.length > 0) {
      const empAsgs = backupAsgs.filter(a => a.employeeId === emp.id);
      const freeIntervals = findFreeIntervals(empAsgs, parseLocalDate("2026-06-01"), parseLocalDate("2026-06-30"), minDailyRest);
      const sortedCorrections = [...solution.corrections].sort((a, b) => b - a);
      const usedIntervalIndices = new Set<number>();

      for (const duration of sortedCorrections) {
        let placed = false;
        for (let idx = 0; idx < freeIntervals.length; idx++) {
          if (usedIntervalIndices.has(idx)) continue;
          const interval = freeIntervals[idx];
          if (interval.durationHours < duration) continue;

          const isAbsent = engineAbsences.some(abs => abs.employeeId === emp.id && interval.dateStr >= abs.startDate && interval.dateStr <= abs.endDate);
          if (isAbsent) continue;

          const hasExistingShift = backupAsgs.some(a => a.employeeId === emp.id && a.date === interval.dateStr && a.shiftCode !== "DAY_OFF");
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
            locked: false
          };

          const testList = [...backupAsgs.filter(a => a.employeeId === emp.id), newAsg];
          const violations = validateSchedule(testList, engineAbsences.filter(abs => abs.employeeId === emp.id), minDailyRest, engineShiftTypes, false, CROATIAN_HOLIDAYS_2026);
          const hasBlocker = violations.some(v => v.employeeId === emp.id && (v.severity === "CONDITIONAL_BLOCKER" || v.severity === "ERROR"));

          if (!hasBlocker) {
            backupAsgs.push(newAsg);
            usedIntervalIndices.add(idx);
            placed = true;
            break;
          }
        }
        if (!placed) {
          if (emp.id === stjepan.id) console.log(`  [Trace] failed to place correction of ${duration}h`);
          return false;
        }
      }
    }

    const finalEmpAsgs = backupAsgs.filter(a => a.employeeId === emp.id);
    const finalViolations = validateSchedule(finalEmpAsgs, engineAbsences.filter(abs => abs.employeeId === emp.id), minDailyRest, engineShiftTypes, false, CROATIAN_HOLIDAYS_2026);
    const hasFinalBlocker = finalViolations.some(v => v.employeeId === emp.id && (v.severity === "CONDITIONAL_BLOCKER" || v.severity === "ERROR"));

    if (hasFinalBlocker) {
      if (emp.id === stjepan.id) console.log(`  [Trace] failed final compliance check`);
      return false;
    }

    currentAsgs = backupAsgs;
    return true;
  }

  // LOOP DIAGNOSTICS FOR STJEPAN
  const target = getEmployeeTarget(stjepan);
  const empAsgs = currentAsgs.filter(a => a.employeeId === stjepan.id);
  const totalHours = calculateActualHoursFromSegments(empAsgs, "2026-06");
  const diff = totalHours - target;
  console.log(`Stjepan Marić: Target=${target}h, BaseHours=${totalHours}h, diff=${diff}h`);

  const solutions = getSortedSolutions(diff);
  console.log(`Nađeno rješenja za Stjepana: ${solutions.length}`);
  console.log("Top 5 rješenja:");
  solutions.slice(0, 5).forEach((sol, i) => {
    console.log(` - #${i}: Deletions=${sol.deletions}, Swaps=${sol.swaps}, Corrections=[${sol.corrections.join(",")}], Cost=${sol.cost}`);
  });

  for (let i = 0; i < solutions.length; i++) {
    console.log(`\nPokušavam primijeniti rješenje #${i}: Deletions=${solutions[i].deletions}, Swaps=${solutions[i].swaps}, Corrections=[${solutions[i].corrections.join(",")}]`);
    const success = tryApplySolution(stjepan, solutions[i]);
    if (success) {
      console.log(`✅ USPJEŠNO PRIMIJENJENO rješenje #${i}!`);
      const newAsgs = currentAsgs.filter(a => a.employeeId === stjepan.id);
      const newHours = calculateActualHoursFromSegments(newAsgs, "2026-06");
      console.log(`Novi sati: ${newHours}h (Target 160h)`);
      break;
    } else {
      console.log(`❌ Rješenje #${i} nije uspjelo.`);
    }
  }
}

main().catch(err => {
  console.error(err);
});
