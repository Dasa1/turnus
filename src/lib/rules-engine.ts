import { parseISO, differenceInHours, addDays, format, differenceInMinutes, differenceInDays } from "date-fns";

/**
 * Robusno i lokalno sigurno parsiranje datuma i vremena
 * Izbjegava bilo kakve UTC/timezone pomake jer izravno konstruira Date objekt u lokalnom vremenu
 */
export function parseLocalDateTime(dateStr: string, timeStr: string): Date {
  const [year, month, day] = dateStr.split("-").map(Number);
  const [hours, minutes] = timeStr.split(":").map(Number);
  return new Date(year, month - 1, day, hours, minutes, 0, 0);
}

export function parseLocalDate(dateStr: string): Date {
  const [year, month, day] = dateStr.split("-").map(Number);
  return new Date(year, month - 1, day, 0, 0, 0, 0);
}

const zagrebFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "Europe/Zagreb",
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
  hour12: false,
});

// Helper to get local date parts in Europe/Zagreb timezone
export function getLocalParts(date: Date): { yr: number; mo: number; dt: number; hr: number; min: number } {
  const parts = zagrebFormatter.formatToParts(date);
  const findPart = (type: string) => {
    const p = parts.find(part => part.type === type);
    return p ? parseInt(p.value, 10) : 0;
  };
  
  let hour = findPart("hour");
  if (hour === 24) hour = 0; // Fix en-US hour 24 format issue

  return {
    yr: findPart("year"),
    mo: findPart("month"),
    dt: findPart("day"),
    hr: hour,
    min: findPart("minute"),
  };
}

export function localTimeToDate(yr: number, mo: number, dt: number, hr: number, min: number): Date {
  const pad = (n: number) => String(n).padStart(2, '0');
  const isoStr = `${yr}-${pad(mo)}-${pad(dt)}T${pad(hr)}:${pad(min)}:00`;
  const testDate = new Date(`${isoStr}Z`);
  const local = getLocalParts(testDate);
  const guessTime = testDate.getTime();
  
  // Izračunaj odstupanje u minutama i korigiraj
  const diffMinutes = 
    (yr - local.yr) * 525600 + 
    (mo - local.mo) * 43800 + 
    (dt - local.dt) * 1440 + 
    (hr - local.hr) * 60 + 
    (min - local.min);
    
  return new Date(guessTime + diffMinutes * 60000);
}

export interface TempAssignment {
  id: string;
  employeeId: string;
  employeeName: string;
  shiftTypeId: string;
  shiftCode: string;
  shiftName: string;
  startTime: string; // "HH:MM"
  endTime: string; // "HH:MM"
  date: string; // "YYYY-MM-DD"
  locked?: boolean;
  source?: string;
  reason?: string;
}

export interface TempAbsence {
  id: string;
  employeeId: string;
  startDate: string; // "YYYY-MM-DD"
  endDate: string; // "YYYY-MM-DD"
  type: "VACATION" | "SICK" | "OTHER";
}

export interface RuleViolation {
  id: string;
  ruleKey: 
    | "SHIFT_OVERLAP" 
    | "ABSENCE_CONFLICT" 
    | "MIN_DAILY_REST" 
    | "WEEKLY_REST_TOO_SHORT"
    | "WEEKLY_LIMIT_EXCEEDED"
    | "REFERENCE_AVERAGE_EXCEEDED"
    | "OVERTIME_WEEKLY_LIMIT_EXCEEDED"
    | "OVERTIME_YEARLY_LIMIT_EXCEEDED"
    | "NIGHT_WORKER_AVERAGE_EXCEEDED"
    | "CONSECUTIVE_NIGHT_SHIFTS_EXCEEDED"
    | "LOCKED_SHIFT_CHANGE_ATTEMPT"
    | "MISSING_QUALIFICATION"
    | "MIN_SHIFT_COVERAGE";
  severity: "ERROR" | "CONDITIONAL_BLOCKER" | "WARNING" | "INFO";
  employeeId: string;
  employeeName: string;
  date: string;
  assignmentId?: string;
  message: string;
  evidence: {
    measuredHours?: number;
    requiredHours?: number;
    details?: string;
  };
}

export interface ShiftSegment {
  id: string;
  shiftAssignmentId: string;
  workerId: string;
  localDate: string; // YYYY-MM-DD
  startAt: Date;
  endAt: Date;
  minutes: number;
  monthKey: string; // YYYY-MM
  weekKey: string; // YYYY-Www
  tags: ("REGULAR" | "NIGHT" | "SUNDAY" | "HOLIDAY" | "OVERTIME" | "CORRECTION")[];
  payrollCode?: string;
}

/**
 * Reže smjene na obračunske i zakonske segmente
 */
export function segmentShifts(
  assignments: TempAssignment[],
  holidays: string[] = [] // YYYY-MM-DD list blagdana
): ShiftSegment[] {
  const segments: ShiftSegment[] = [];

  assignments.forEach((asg) => {
    const start = parseLocalDateTime(asg.date, asg.startTime);
    let end = parseLocalDateTime(asg.date, asg.endTime);
    if (end <= start) {
      end = addDays(end, 1);
    }

    const startLocal = getLocalParts(start);
    const endLocal = getLocalParts(end);

    const boundaries: Date[] = [start, end];

    // Sakupi sve potencijalne granice (ponoć, 06:00, 22:00) za dane u rasponu
    const startDay = new Date(start);
    startDay.setDate(startDay.getDate() - 1);
    const endDay = new Date(end);
    endDay.setDate(endDay.getDate() + 1);

    for (let d = new Date(startDay); d <= endDay; d.setDate(d.getDate() + 1)) {
      const parts = getLocalParts(d);
      
      const midnight = localTimeToDate(parts.yr, parts.mo, parts.dt, 0, 0);
      const morning = localTimeToDate(parts.yr, parts.mo, parts.dt, 6, 0);
      const night = localTimeToDate(parts.yr, parts.mo, parts.dt, 22, 0);

      boundaries.push(midnight, morning, night);

      // GAP-8: Dodaj granice mjeseca — ako je ovo 1. dan u mjesecu, dodaj ponoć kao granicu mjeseca
      // Time se osigurava da segmenti na prijelazu mjeseca dobiju ispravan month_key
      if (parts.dt === 1) {
        boundaries.push(midnight); // Duplikat se makne u sort_unique koraku
      }
    }

    // Sortiraj i makni duplikate/granice izvan smjene
    const sortedUniqueBoundaries = Array.from(
      new Set(boundaries.map(b => b.getTime()))
    )
      .map(t => new Date(t))
      .filter(b => b >= start && b <= end)
      .sort((a, b) => a.getTime() - b.getTime());

    // Generiraj segmente
    for (let i = 0; i < sortedUniqueBoundaries.length - 1; i++) {
      const segStart = sortedUniqueBoundaries[i];
      const segEnd = sortedUniqueBoundaries[i + 1];
      const durationMin = differenceInMinutes(segEnd, segStart);
      if (durationMin <= 0) continue;

      const segLocal = getLocalParts(segStart);
      const monthKey = `${segLocal.yr}-${String(segLocal.mo).padStart(2, '0')}`;
      const localDateStr = `${segLocal.yr}-${String(segLocal.mo).padStart(2, '0')}-${String(segLocal.dt).padStart(2, '0')}`;

      // Izračunaj weekKey (ISO-8601 tjedan)
      const weekKey = getWeekKey(segStart);

      // Određivanje tagova
      const tags: ("REGULAR" | "NIGHT" | "SUNDAY" | "HOLIDAY" | "OVERTIME" | "CORRECTION")[] = [];
      
      // Noćni rad: 22:00 do 06:00
      // Provjeravamo ako segment počinje unutar noćnih sati (sat >= 22 ili sat < 6)
      const isNight = segLocal.hr >= 22 || segLocal.hr < 6;
      if (isNight) {
        tags.push("NIGHT");
      } else {
        tags.push("REGULAR");
      }

      // Nedjelja: localDate.getDay() === 0
      if (segStart.getDay() === 0) {
        tags.push("SUNDAY");
      }

      // Blagdan
      if (holidays.includes(localDateStr)) {
        tags.push("HOLIDAY");
      }

      if (asg.shiftCode.includes("K") || asg.shiftName.toLowerCase().includes("korekcija")) {
        tags.push("CORRECTION");
      }

      segments.push({
        id: Math.random().toString(),
        shiftAssignmentId: asg.id,
        workerId: asg.employeeId,
        localDate: localDateStr,
        startAt: segStart,
        endAt: segEnd,
        minutes: durationMin,
        monthKey,
        weekKey,
        tags
      });
    }
  });

  return segments;
}

export function getWeekKey(date: Date): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(),0,1));
  const weekNo = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getCalendarWeeks(startDate: Date, endDate: Date): { start: Date; end: Date; key: string }[] {
  const weeks: { start: Date; end: Date; key: string }[] = [];
  let curr = new Date(startDate);
  // Vrati se na prethodni ponedjeljak 00:00
  const day = curr.getDay();
  const diffToMonday = day === 0 ? 6 : day - 1;
  curr.setDate(curr.getDate() - diffToMonday);
  curr.setHours(0, 0, 0, 0);

  const endLimit = new Date(endDate);
  endLimit.setHours(24, 0, 0, 0);

  while (curr < endLimit) {
    const weekStart = new Date(curr);
    const weekEnd = new Date(curr);
    weekEnd.setDate(weekEnd.getDate() + 7);
    const key = getWeekKey(weekStart);
    weeks.push({ start: weekStart, end: weekEnd, key });
    curr.setDate(curr.getDate() + 7);
  }
  return weeks;
}

export interface RuleOptions {
  checkWeeklyRest?: boolean;
  checkWeeklyLimit?: boolean;
  checkReferenceAverage?: boolean;
  checkConsecutiveNights?: boolean;
  checkDailyRest?: boolean;
}

/**
 * Validira cijeli raspored i generira popis prekršenih pravila
 */
export function validateSchedule(
  assignments: TempAssignment[],
  absences: TempAbsence[],
  minDailyRestHours: number = 12,
  shiftTypes: { id: string; name: string; code: string; minRequired?: number }[] = [],
  checkShiftCoverage: boolean = true,
  holidays: string[] = [],
  ruleOptions?: RuleOptions
): RuleViolation[] {
  const violations: RuleViolation[] = [];

  // 1. Grupiraj po zaposleniku
  const empAssignmentsMap: { [empId: string]: TempAssignment[] } = {};
  assignments.forEach((asg) => {
    if (!empAssignmentsMap[asg.employeeId]) {
      empAssignmentsMap[asg.employeeId] = [];
    }
    empAssignmentsMap[asg.employeeId].push(asg);
  });

  // Pretvori smjene u datetime intervale
  const empIntervals: { [empId: string]: { start: Date; end: Date; asg: TempAssignment }[] } = {};
  Object.keys(empAssignmentsMap).forEach(empId => {
    empIntervals[empId] = empAssignmentsMap[empId].map(asg => {
      const start = parseLocalDateTime(asg.date, asg.startTime);
      let end = parseLocalDateTime(asg.date, asg.endTime);
      if (end <= start) {
        end = addDays(end, 1);
      }
      return { start, end, asg };
    }).sort((a, b) => a.start.getTime() - b.start.getTime());
  });

  // Prolazimo kroz svakog zaposlenika
  Object.keys(empIntervals).forEach((empId) => {
    const sorted = empIntervals[empId];
    const empName = sorted[0]?.asg.employeeName || "Zaposlenik";
    const segments = segmentShifts(empAssignmentsMap[empId] || [], holidays);

    // V001: Nema preklapanja smjena
    for (let i = 0; i < sorted.length - 1; i++) {
      if (sorted[i].end > sorted[i + 1].start) {
        violations.push({
          id: Math.random().toString(),
          ruleKey: "SHIFT_OVERLAP",
          severity: "ERROR",
          employeeId: empId,
          employeeName: empName,
          date: sorted[i + 1].asg.date,
          message: `${empName} ima preklapanje smjena na dan ${sorted[i + 1].asg.date}.`,
          evidence: {
            details: `Smjena ${sorted[i].asg.shiftCode} završava u ${sorted[i].asg.endTime}, a sljedeća ${sorted[i + 1].asg.shiftCode} počinje u ${sorted[i + 1].asg.startTime}.`
          }
        });
      }
    }

    // V002: Minimalni dnevni odmor (zadano 12h prema specifikaciji, fallback 11h)
    const shouldCheckDaily = ruleOptions?.checkDailyRest ?? true;
    for (let i = 0; i < sorted.length - 1; i++) {
      const restHours = differenceInHours(sorted[i + 1].start, sorted[i].end);
      if (shouldCheckDaily && restHours < minDailyRestHours && sorted[i].end <= sorted[i + 1].start) {
        violations.push({
          id: Math.random().toString(),
          ruleKey: "MIN_DAILY_REST",
          severity: "CONDITIONAL_BLOCKER",
          employeeId: empId,
          employeeName: empName,
          date: sorted[i + 1].asg.date,
          assignmentId: sorted[i + 1].asg.id,
          message: `Nedovoljan dnevni odmor između smjena za ${empName} na dan ${sorted[i + 1].asg.date} (${restHours}h, minimum je ${minDailyRestHours}h).`,
          evidence: {
            measuredHours: restHours,
            requiredHours: minDailyRestHours,
            details: `Smjena ${sorted[i].asg.shiftCode} završava u ${sorted[i].asg.endTime}, a sljedeća ${sorted[i + 1].asg.shiftCode} počinje u ${sorted[i + 1].asg.startTime}.`
          }
        });
      }
    }

    // V003: Tjedni odmor (24h minimum za smjenske radnike prema ZOR-u)
    // Izračunavamo sve tjedne koji se nalaze u periodu rasporeda
    // Za svaki tjedan provjeravamo postoji li barem jedan neprekinuti odmor od barem 24h koji se preklapa s tim tjednom.
    const restIntervals: { start: Date; end: Date; durationHours: number }[] = [];
    
    // Prvi odmor: od 7 dana prije prve smjene do prve smjene
    if (sorted.length > 0) {
      const firstShiftStart = sorted[0].start;
      const periodStartLimit = addDays(firstShiftStart, -7);
      restIntervals.push({
        start: periodStartLimit,
        end: firstShiftStart,
        durationHours: differenceInHours(firstShiftStart, periodStartLimit)
      });
    }
    
    // Odmori između smjena
    for (let i = 0; i < sorted.length - 1; i++) {
      const prevEnd = sorted[i].end;
      const nextStart = sorted[i + 1].start;
      if (nextStart > prevEnd) {
        restIntervals.push({
          start: prevEnd,
          end: nextStart,
          durationHours: differenceInHours(nextStart, prevEnd)
        });
      }
    }
    
    // Zadnji odmor: od zadnje smjene do 7 dana nakon
    if (sorted.length > 0) {
      const lastShiftEnd = sorted[sorted.length - 1].end;
      const periodEndLimit = addDays(lastShiftEnd, 7);
      restIntervals.push({
        start: lastShiftEnd,
        end: periodEndLimit,
        durationHours: differenceInHours(periodEndLimit, lastShiftEnd)
      });
    }

    const shouldCheckWeeklyRest = ruleOptions?.checkWeeklyRest ?? true;
    if (shouldCheckWeeklyRest && sorted.length > 0) {
      const scheduleWeeks = getCalendarWeeks(
        sorted[0].start,
        sorted[sorted.length - 1].end
      );

      scheduleWeeks.forEach(wk => {
        const hasValidWeeklyRest = restIntervals.some(rest => {
          const overlaps = rest.end > wk.start && rest.start < wk.end;
          return overlaps && rest.durationHours >= 24;
        });

        if (!hasValidWeeklyRest) {
          violations.push({
            id: Math.random().toString(),
            ruleKey: "WEEKLY_REST_TOO_SHORT",
            severity: "CONDITIONAL_BLOCKER",
            employeeId: empId,
            employeeName: empName,
            date: format(wk.start, "yyyy-MM-dd"),
            message: `Tjedni odmor u tjednu ${wk.key} je prekratak za ${empName} (nema neprekinutog odmora od barem 24h).`,
            evidence: {
              measuredHours: 0,
              requiredHours: 24
            }
          });
        }
      });
    }

    // V004 & V006: Tjedni limiti i prekovremeni rad
    const weeklyMinutes: { [weekKey: string]: number } = {};
    segments.forEach(seg => {
      weeklyMinutes[seg.weekKey] = (weeklyMinutes[seg.weekKey] || 0) + seg.minutes;
    });

    const shouldCheckWeeklyLimit = ruleOptions?.checkWeeklyLimit ?? true;
    if (shouldCheckWeeklyLimit) {
      Object.keys(weeklyMinutes).forEach(wk => {
        const totalHours = weeklyMinutes[wk] / 60;
        if (totalHours > 50) {
          violations.push({
            id: Math.random().toString(),
            ruleKey: "WEEKLY_LIMIT_EXCEEDED",
            severity: "CONDITIONAL_BLOCKER",
            employeeId: empId,
            employeeName: empName,
            date: sorted.find(s => getWeekKey(s.start) === wk)?.asg.date || "",
            message: `Prekoračen tjedni limit sati za ${empName} u tjednu ${wk} (${totalHours.toFixed(1)}h, limit je 50h).`,
            evidence: {
              measuredHours: totalHours,
              requiredHours: 50
            }
          });
        }

        if (totalHours > 40) {
          const overtimeHours = totalHours - 40;
          if (overtimeHours > 10) {
            violations.push({
              id: Math.random().toString(),
              ruleKey: "OVERTIME_WEEKLY_LIMIT_EXCEEDED",
              severity: "WARNING",
              employeeId: empId,
              employeeName: empName,
              date: sorted.find(s => getWeekKey(s.start) === wk)?.asg.date || "",
              message: `Prekoračen tjedni limit prekovremenih sati za ${empName} u tjednu ${wk} (${overtimeHours.toFixed(1)}h prekovremeno, limit je 10h).`,
              evidence: {
                measuredHours: overtimeHours,
                requiredHours: 10
              }
            });
          }
        }
      });
    }

    // V005: Referentni prosjek (48h tjedno)
    const shouldCheckReferenceAverage = ruleOptions?.checkReferenceAverage ?? true;
    const weeksList = Object.keys(weeklyMinutes);
    if (shouldCheckReferenceAverage && weeksList.length > 0) {
      const totalMinutesSum = Object.values(weeklyMinutes).reduce((sum, m) => sum + m, 0);
      const avgWeeklyHours = (totalMinutesSum / weeksList.length) / 60;
      if (avgWeeklyHours > 48) {
        violations.push({
          id: Math.random().toString(),
          ruleKey: "REFERENCE_AVERAGE_EXCEEDED",
          severity: "CONDITIONAL_BLOCKER",
          employeeId: empId,
          employeeName: empName,
          date: sorted[0]?.asg.date || "",
          message: `Prosječno tjedno radno vrijeme za ${empName} iznosi ${avgWeeklyHours.toFixed(1)}h, što prelazi dopuštenih 48h.`,
          evidence: {
            measuredHours: avgWeeklyHours,
            requiredHours: 48
          }
        });
      }
    }

    // V007: Uzastopne noćne smjene (max 7)
    let consecutiveNights = 0;
    let lastNightDate: Date | null = null;
    sorted.forEach(({ start, end, asg }) => {
      const isNight = segments.some(s => s.shiftAssignmentId === asg.id && s.tags.includes("NIGHT"));
      if (isNight) {
        const currentDate = parseLocalDate(asg.date);
        if (lastNightDate) {
          const diffDays = Math.abs(differenceInDays(currentDate, lastNightDate));
          if (diffDays === 1) {
            consecutiveNights++;
          } else if (diffDays > 1) {
            consecutiveNights = 1;
          }
        } else {
          consecutiveNights = 1;
        }
        lastNightDate = currentDate;

        const shouldCheckConsecutiveNights = ruleOptions?.checkConsecutiveNights ?? true;
        if (shouldCheckConsecutiveNights && consecutiveNights > 7) {
          violations.push({
            id: Math.random().toString(),
            ruleKey: "CONSECUTIVE_NIGHT_SHIFTS_EXCEEDED",
            severity: "ERROR",
            employeeId: empId,
            employeeName: empName,
            date: asg.date,
            message: `Zaposlenik ${empName} ima više od 7 uzastopnih noćnih smjena.`,
            evidence: {
              measuredHours: consecutiveNights,
              requiredHours: 7
            }
          });
        }
      }
    });

    // V008: Odsutnosti i zabrane rada
    const empAbsences = absences.filter((abs) => abs.employeeId === empId);
    sorted.forEach(({ start, end, asg }) => {
      const conflictingAbsence = empAbsences.find((abs) => {
        const absStart = parseLocalDate(abs.startDate);
        const absEnd = parseLocalDate(abs.endDate);
        const asgDate = parseLocalDate(asg.date);
        return asgDate >= absStart && asgDate <= absEnd;
      });

      if (conflictingAbsence) {
        const absTypeStr = conflictingAbsence.type === "SICK" 
          ? "Bolovanje" 
          : conflictingAbsence.type === "VACATION" 
          ? "Godišnji odmor" 
          : "Slobodni dani";

        violations.push({
          id: Math.random().toString(),
          ruleKey: "ABSENCE_CONFLICT",
          severity: "ERROR",
          employeeId: empId,
          employeeName: empName,
          date: asg.date,
          assignmentId: asg.id,
          message: `${empName} je na rasporedu za smjenu (${asg.shiftCode}) na dan ${asg.date} iako ima prijavljenu odsutnost (${absTypeStr}).`,
          evidence: {
            details: `Evidentirano razdoblje odsutnosti: ${conflictingAbsence.startDate} do ${conflictingAbsence.endDate}`
          }
        });
      }
    });
  });

  // V011: Minimalna pokrivenost po smjenama (MIN_SHIFT_COVERAGE)
  if (checkShiftCoverage) {
    const shiftCountsByDateAndType: { [date: string]: { [shiftTypeId: string]: number } } = {};
    assignments.forEach((asg) => {
      if (!shiftCountsByDateAndType[asg.date]) {
        shiftCountsByDateAndType[asg.date] = {};
      }
      if (!shiftCountsByDateAndType[asg.date][asg.shiftTypeId]) {
        shiftCountsByDateAndType[asg.date][asg.shiftTypeId] = 0;
      }
      shiftCountsByDateAndType[asg.date][asg.shiftTypeId]++;
    });

    Object.keys(shiftCountsByDateAndType).forEach((date) => {
      const dayShifts = shiftCountsByDateAndType[date];
      
      shiftTypes.forEach((shiftType) => {
        const minRequired = shiftType.minRequired ?? 0;
        if (minRequired <= 0) return;
        
        const count = dayShifts[shiftType.id] || 0;
        if (count < minRequired) {
          violations.push({
            id: Math.random().toString(),
            ruleKey: "MIN_SHIFT_COVERAGE",
            severity: minRequired > 0 ? "ERROR" : "WARNING", // REQUIRED pokrivenost = ERROR koji blokira objavu
            employeeId: "SYSTEM",
            employeeName: `Pokrivenost: ${shiftType.code}`,
            date,
            message: `Nedovoljan broj zaposlenika u smjeni ${shiftType.name} (${shiftType.code}) na dan ${date}. Trenutno planirano: ${count}, a minimalno je potrebno: ${minRequired}.`,
            evidence: {
              measuredHours: count,
              requiredHours: minRequired,
              details: `Nedostaje ${minRequired - count} zaposlenik(a) u smjeni ${shiftType.code}.`
            }
          });
        }
      });
    });
  }

  return violations;
}
