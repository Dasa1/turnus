import { parseISO, differenceInDays, format, addDays, differenceInHours, addHours, differenceInMinutes } from "date-fns";
import { 
  TempAssignment, 
  TempAbsence, 
  RuleViolation, 
  validateSchedule, 
  parseLocalDateTime, 
  parseLocalDate,
  segmentShifts,
  getLocalParts,
  localTimeToDate,
  RuleOptions,
  getWeekKey,
  getCalendarWeeks
} from "./rules-engine";

export interface EngineEmployee {
  id: string;
  fullName: string;
  isActive: boolean;
  contractHoursWeekly?: number;
  employmentStartDate?: string;
  employmentEndDate?: string;
}

export interface EngineShiftType {
  id: string;
  name: string;
  code: string;
  startTime: string; // "HH:MM"
  endTime: string; // "HH:MM"
  minRequired?: number;
  color?: string;
}

export interface EngineRotationGroup {
  id: string;
  templateId: string;
  name: string;
  offsetDays: number;
  cycleLengthDays: number;
  steps: {
    dayIndex: number;
    shiftTypeId: string | "DAY_OFF";
    isDayOff: boolean;
  }[];
}

export interface EngineRotationMembership {
  employeeId: string;
  groupId: string;
  startsOn: string; // "YYYY-MM-DD"
}

export interface RotationState {
  id: string;
  workerId: string;
  rotationGroupId: string;
  nextShiftStartAt: Date;
  nextPatternIndex: number;
  timezone: string;
}

export interface AssignmentDecision {
  employeeId: string;
  employeeName: string;
  date: string;
  assigned: boolean;
  explanation: string;
}

interface GenerationInput {
  startDate: string; // "YYYY-MM-DD"
  endDate: string; // "YYYY-MM-DD"
  employees: EngineEmployee[];
  shiftTypes: EngineShiftType[];
  groups: EngineRotationGroup[];
  memberships: EngineRotationMembership[];
  absences: TempAbsence[];
  lockedAssignments: TempAssignment[];
  minDailyRestHours?: number;
  checkShiftCoverage?: boolean;
  rotationStates?: RotationState[];
  holidays?: string[];
  generatorMode?: "ROTATION" | "POOL";
  ruleOptions?: RuleOptions;
}

interface GenerationResult {
  assignments: TempAssignment[];
  violations: RuleViolation[];
  decisions: AssignmentDecision[];
}

/**
 * Gradi vremenski intervalni pattern iz rotation steps.
 * 
 * RotationSteps koriste dayIndex model (koji dan ciklusa ima koju smjenu),
 * ali engine treba time-interval pattern (koliko sati rada, koliko odmora).
 * 
 * Ključni insight: za overnight smjene (endTime < startTime, npr. noćna 19:00-07:00),
 * smjena zapravo počinje na PRETHODNOM danu u večernjim satima. dayIndex u bazi
 * označava dan kojemu smjena "pripada" (radni dan), ali start je dan ranije.
 * Primjer: noćna na dayIndex=2 zapravo počinje na dayIndex=1 u 19:00.
 */
function buildPatternFromSteps(
  steps: { dayIndex: number; shiftTypeId: string | "DAY_OFF"; isDayOff: boolean }[],
  shiftTypesMap: Map<string, EngineShiftType>,
  cycleLengthDays: number
): { workHours: number; restHours: number; shiftTypeId: string }[] {
  // Izvuci samo radne korake (ne slobodne dane), sortirano po dayIndex
  const workSteps = steps
    .filter(s => !s.isDayOff && s.shiftTypeId !== "DAY_OFF")
    .sort((a, b) => a.dayIndex - b.dayIndex);

  if (workSteps.length === 0) return [];

  const pattern: { workHours: number; restHours: number; shiftTypeId: string }[] = [];
  const cycleHours = cycleLengthDays * 24;

  // Za svaki radni korak, izračunaj apsolutni start/end unutar ciklusa
  const absPositions: { absStart: number; absEnd: number; shiftTypeId: string }[] = [];

  for (const step of workSteps) {
    const st = shiftTypesMap.get(step.shiftTypeId);
    if (!st) continue;

    const startH = parseInt(st.startTime.split(":")[0]);
    const startM = parseInt(st.startTime.split(":")[1] || "0");
    const endH = parseInt(st.endTime.split(":")[0]);
    const endM = parseInt(st.endTime.split(":")[1] || "0");

    const startDecimal = startH + startM / 60;
    const endDecimal = endH + endM / 60;

    let workHours = endDecimal - startDecimal;
    if (workHours <= 0) workHours += 24; // overnight smjena

    const absStart = step.dayIndex * 24 + startDecimal;

    absPositions.push({
      absStart,
      absEnd: absStart + workHours,
      shiftTypeId: step.shiftTypeId
    });
  }

  // Sortiraj po apsolutnom startu
  absPositions.sort((a, b) => a.absStart - b.absStart);

  // Izračunaj odmor između svake smjene
  for (let i = 0; i < absPositions.length; i++) {
    const curr = absPositions[i];
    const next = absPositions[(i + 1) % absPositions.length];

    let nextStart = next.absStart;
    // Ako je sljedeći korak na početku ciklusa (wrap-around), dodaj puni ciklus
    if (i === absPositions.length - 1) {
      nextStart = next.absStart + cycleHours;
    }

    const restHours = nextStart - curr.absEnd;
    const workHours = curr.absEnd - curr.absStart;

    pattern.push({
      workHours,
      restHours,
      shiftTypeId: curr.shiftTypeId
    });
  }

  return pattern;
}

/**
 * Glavni vremenski intervalni scheduling engine.
 * Podržava bilo koji turnus definiran kroz RotationSteps (12-24-48, 24-48, custom).
 */
export function generateSchedule(input: GenerationInput): GenerationResult {
  if (input.generatorMode === "POOL") {
    return generatePoolSchedule(input);
  }
  const {
    startDate,
    endDate,
    employees,
    shiftTypes,
    groups,
    memberships,
    absences,
    lockedAssignments,
    minDailyRestHours = 12,
    rotationStates = []
  } = input;

  // Dvije liste: periodAssignments = samo smjene u ciljanom periodu (output)
  //              allAssignments = uključuje i buffer smjene (za validaciju)
  const periodAssignments: TempAssignment[] = [];
  const allAssignments: TempAssignment[] = [];
  const decisions: AssignmentDecision[] = [];

  // Buffer ±96h oko ciljanog perioda (za validaciju odmora na granicama mjeseca)
  const startParsed = parseISO(startDate);
  const endParsed = parseISO(endDate);
  const bufferedStart = addHours(startParsed, -96);
  const bufferedEnd = addHours(endParsed, 96);

  const shiftTypesMap = new Map(shiftTypes.map(st => [st.id, st]));

  // Fallback pattern za slučaj kad nema steps
  const defaultPattern = [
    { workHours: 12, restHours: 24, shiftTypeId: shiftTypes.find(st => st.code === "D")?.id || "" },
    { workHours: 12, restHours: 48, shiftTypeId: shiftTypes.find(st => st.code === "N")?.id || "" }
  ];

  employees.forEach((emp) => {
    // 1. Učitaj rotation_state ili membership
    const state = rotationStates.find(rs => rs.workerId === emp.id);
    const membership = memberships.find(m => m.employeeId === emp.id);
    
    if (!state && !membership) {
      decisions.push({
        employeeId: emp.id,
        employeeName: emp.fullName,
        date: startDate,
        assigned: false,
        explanation: `Nema trajnog stanja rotacije niti članstva u turnus grupi.`
      });
      return;
    }

    // 2. Pronađi grupu i izgradi pattern iz rotation steps
    const group = membership
      ? groups.find(g => g.id === membership.groupId)
      : (state ? groups.find(g => g.id === state.rotationGroupId) : undefined);

    let pattern: { workHours: number; restHours: number; shiftTypeId: string }[];

    if (group && group.steps && group.steps.length > 0) {
      const builtPattern = buildPatternFromSteps(group.steps, shiftTypesMap, group.cycleLengthDays);
      pattern = builtPattern.length > 0 ? builtPattern : defaultPattern;
    } else {
      pattern = defaultPattern;
    }

    // 3. Inicijaliziraj kursor
    let cursor: Date;
    let patternIndex = 0;

    if (state) {
      cursor = new Date(state.nextShiftStartAt);
      patternIndex = state.nextPatternIndex % pattern.length;
    } else if (membership) {
      cursor = parseLocalDate(membership.startsOn);
      // Koristi startTime prve smjene u patternu umjesto hardkodiranog 07:00
      const firstShiftType = shiftTypesMap.get(pattern[0]?.shiftTypeId);
      if (firstShiftType) {
        const firstStartH = parseInt(firstShiftType.startTime.split(":")[0]);
        const firstStartM = parseInt(firstShiftType.startTime.split(":")[1] || "0");
        cursor = addHours(cursor, firstStartH);
        cursor = new Date(cursor.getTime() + firstStartM * 60000);
      } else {
        cursor = addHours(cursor, 7); // fallback
      }
      
      if (group) {
        cursor = addDays(cursor, group.offsetDays);
      }
    } else {
      return;
    }

    // 4. Uskladi kursor s buffer periodom (pomakni naprijed ili natrag)
    if (cursor > bufferedStart) {
      while (cursor > bufferedStart) {
        patternIndex = (patternIndex - 1 + pattern.length) % pattern.length;
        const prevStep = pattern[patternIndex];
        cursor = addHours(cursor, -(prevStep.workHours + prevStep.restHours));
      }
    } else {
      while (cursor < bufferedStart) {
        const step = pattern[patternIndex];
        cursor = addHours(cursor, step.workHours + step.restHours);
        patternIndex = (patternIndex + 1) % pattern.length;
      }
    }

    // 5. Generiraj smjene dok kursor ne prijeđe kraj buffera
    while (cursor < bufferedEnd) {
      const currentStep = pattern[patternIndex];
      const stepStart = new Date(cursor);
      const stepEnd = addHours(stepStart, currentStep.workHours);

      const localParts = getLocalParts(stepStart);
      const dateStr = `${localParts.yr}-${String(localParts.mo).padStart(2, '0')}-${String(localParts.dt).padStart(2, '0')}`;

      // Provjera je li smjena unutar buffera
      if (stepStart >= bufferedStart && stepStart < bufferedEnd) {
        // Provjera zaključanih smjena
        const lockedAsg = lockedAssignments.find(
          la => la.employeeId === emp.id && la.date === dateStr
        );

        if (lockedAsg) {
          allAssignments.push(lockedAsg);
          if (dateStr >= startDate && dateStr <= endDate) {
            periodAssignments.push(lockedAsg);
          }
          decisions.push({
            employeeId: emp.id,
            employeeName: emp.fullName,
            date: dateStr,
            assigned: true,
            explanation: `Zadržana zaključana smjena ${lockedAsg.shiftCode} koju je postavio planer.`
          });
        } else {
          // Provjera odsutnosti po vremenskom intervalu (ne samo po datumu)
          const hasAbsence = absences.some(abs => {
            if (abs.employeeId !== emp.id) return false;
            // Interval odsutnosti: [absStart 00:00, absEnd 23:59:59]
            const absStart = parseLocalDate(abs.startDate);
            const absEnd = parseLocalDate(abs.endDate);
            absEnd.setHours(23, 59, 59, 999);
            // Interval smjene: [stepStart, stepEnd)
            // Overlap: smjena počinje prije kraja odsutnosti I završava nakon početka odsutnosti
            return stepStart <= absEnd && stepEnd > absStart;
          });

          if (hasAbsence) {
            decisions.push({
              employeeId: emp.id,
              employeeName: emp.fullName,
              date: dateStr,
              assigned: false,
              explanation: `Zaposlenik je slobodan jer ima odobrenu odsutnost.`
            });
          } else {
            // Pronađi vrstu smjene iz pattern-a (dinamički, ne hardkodirano D/N)
            const shiftType = shiftTypesMap.get(currentStep.shiftTypeId);
            if (shiftType) {
              const assignment: TempAssignment = {
                id: Math.random().toString(),
                employeeId: emp.id,
                employeeName: emp.fullName,
                shiftTypeId: shiftType.id,
                shiftCode: shiftType.code,
                shiftName: shiftType.name,
                startTime: shiftType.startTime,
                endTime: shiftType.endTime,
                date: dateStr,
                locked: false,
                source: "ROTATION",
                reason: "coverage"
              };

              allAssignments.push(assignment);
              // Samo smjene unutar ciljanog perioda idu u output
              if (dateStr >= startDate && dateStr <= endDate) {
                periodAssignments.push(assignment);
              }

              decisions.push({
                employeeId: emp.id,
                employeeName: emp.fullName,
                date: dateStr,
                assigned: true,
                explanation: `Dodijeljena smjena ${shiftType.code} prema ciklusu turnusa (${group?.name || "default"}).`
              });
            }
          }
        }
      }

      // Pomakni kursor: kraj smjene + odmor
      cursor = addHours(stepEnd, currentStep.restHours);
      patternIndex = (patternIndex + 1) % pattern.length;
    }
  });

  // Validacija koristi SVE smjene (uključujući buffer) za ispravnu provjeru odmora
  const violations = validateSchedule(
    allAssignments,
    absences,
    minDailyRestHours,
    shiftTypes,
    input.checkShiftCoverage ?? true,
    input.holidays || [],
    input.ruleOptions
  );

  // Vraćamo samo smjene unutar ciljanog perioda
  return {
    assignments: periodAssignments,
    violations,
    decisions
  };
}

// =====================================================================
// FOND SATI: Poboljšani izračun (GAP-2)
// =====================================================================

/**
 * Računa fond radnih sati za zadani period.
 * Uzima u obzir: blagdane, ugovorene sate, period zaposlenja.
 * Specifikacija sekcija 17.1.
 */
export function calculatePeriodWorkHourFund(
  startStr: string,
  endStr: string,
  options?: {
    holidays?: string[];           // YYYY-MM-DD lista blagdana
    contractHoursWeekly?: number;  // default 40
    employmentStartDate?: string;  // YYYY-MM-DD
    employmentEndDate?: string;    // YYYY-MM-DD
  }
): number {
  const [startY, startM, startD] = startStr.split("-").map(Number);
  const [endY, endM, endD] = endStr.split("-").map(Number);
  const start = new Date(startY, startM - 1, startD);
  const end = new Date(endY, endM - 1, endD);

  const holidays = new Set(options?.holidays || []);
  const contractHours = options?.contractHoursWeekly ?? 40;
  const dailyNorm = contractHours / 5; // standard 5 radnih dana tjedno

  let workDays = 0;
  const curr = new Date(start);
  while (curr <= end) {
    const dateStr = `${curr.getFullYear()}-${String(curr.getMonth() + 1).padStart(2, '0')}-${String(curr.getDate()).padStart(2, '0')}`;
    const day = curr.getDay();

    // Provjera perioda zaposlenja
    if (options?.employmentStartDate && dateStr < options.employmentStartDate) {
      curr.setDate(curr.getDate() + 1);
      continue;
    }
    if (options?.employmentEndDate && dateStr > options.employmentEndDate) {
      curr.setDate(curr.getDate() + 1);
      continue;
    }

    // Nije vikend i nije blagdan
    if (day !== 0 && day !== 6 && !holidays.has(dateStr)) {
      workDays++;
    }
    curr.setDate(curr.getDate() + 1);
  }
  return workDays * dailyNorm;
}

type RestType =
  | 'UNASSIGNED_FREE_TIME'
  | 'REST_24_AFTER_SHIFT'
  | 'REST_48_LONG_RECOVERY'
  | 'WEEKLY_REST'
  | 'PROTECTED_REST';

function classifyRestInterval(
  gapHours: number,
  prevShiftCode: string | null,
  nextShiftCode: string | null,
  dateStr: string,
  absences: TempAbsence[],
  employeeId: string
): RestType {
  // Provjeri je li interval zaštićen odsutnostima
  const isProtected = absences.some(abs => {
    return abs.employeeId === employeeId &&
      dateStr >= abs.startDate && dateStr <= abs.endDate;
  });
  if (isProtected) return 'PROTECTED_REST';

  // Ako nema susjednih smjena, to je običan slobodan interval
  if (gapHours >= 999) return 'UNASSIGNED_FREE_TIME';

  // U turnusu 12-24-48:
  // Nakon noćne N (19:00-07:00) slijedi 48h odmor do dnevne D (07:00 dva dana kasnije)
  if (prevShiftCode === "N" && nextShiftCode === "D" && gapHours >= 40 && gapHours <= 56) {
    return 'REST_48_LONG_RECOVERY';
  }

  // Nakon dnevne D (07:00-19:00) slijedi 24h odmor do noćne N (19:00 sljedećeg dana)
  if (prevShiftCode === "D" && nextShiftCode === "N" && gapHours >= 20 && gapHours <= 28) {
    return 'REST_24_AFTER_SHIFT';
  }

  // Ako je gap veći od 56h, to je dugi slobodan period koji ne narušava osnovnu rotaciju
  if (gapHours > 56) {
    return 'UNASSIGNED_FREE_TIME';
  }

  // Ako je gap između 24h i 56h ali nije specifični turnus odmor, smatra se WEEKLY_REST
  if (gapHours >= 24) {
    return 'WEEKLY_REST';
  }

  return 'UNASSIGNED_FREE_TIME';
}

// =====================================================================
// SCORING FUNKCIJA (GAP-9) — Specifikacija sekcija 14
// =====================================================================

interface CorrectionCandidate {
  assignment: TempAssignment;
  durationHours: number;
  restType: RestType;
  score: number;
  dayOfWeek: number; // 0=ned, 6=sub
  isNightShift: boolean;
}

const DEFAULT_WEIGHTS: Record<string, number> = {
  longRestSplit: 30000,
  longRestExtremeSplit: 50000,
  doubleNightCorrection: 10000,
  commutePenalty: 20000,
  jShiftStackingBase: 10000,
  sundayWork: 1000,
  saturdayWork: 500,
  holidayWork: 2000,
  preferShorter: 1000,
};

/**
 * Scoring funkcija za korekcijske kandidate prema specifikaciji sekcija 14.
 * Niži score = bolji kandidat.
 */
function scoreCorrectionCandidate(
  candidate: CorrectionCandidate,
  currentAsgs: TempAssignment[],
  empId: string,
  targetHours: number,
  currentHours: number,
  holidays: string[] = [],
  weights?: Record<string, number>
): number {
  const w = { ...DEFAULT_WEIGHTS, ...weights };
  let score = 0;

  // --- PENALTIES ---

  // Zaštićeni odmor — automatski se ne dodaje, ali za sigurnost
  if (candidate.restType === 'PROTECTED_REST') {
    score += 100000;
  }

  // Tjedni odmor
  if (candidate.restType === 'WEEKLY_REST') {
    score += 70000;
  }

  const empAsgs = currentAsgs.filter(a => a.employeeId === empId);
  const candStart = parseLocalDateTime(candidate.assignment.date, candidate.assignment.startTime);
  const candEnd = parseLocalDateTime(candidate.assignment.date, candidate.assignment.endTime);

  let prevEnd: Date | null = null;
  let nextStart: Date | null = null;
  let prevCode: string | null = null;
  let nextCode: string | null = null;

  empAsgs.forEach(a => {
    const aStart = parseLocalDateTime(a.date, a.startTime);
    let aEnd = parseLocalDateTime(a.date, a.endTime);
    if (aEnd <= aStart) aEnd = addDays(aEnd, 1);

    if (aEnd <= candStart) {
      if (!prevEnd || aEnd > prevEnd) {
        prevEnd = aEnd;
        prevCode = a.shiftCode;
      }
    }
    if (aStart >= candEnd) {
      if (!nextStart || aStart < nextStart) {
        nextStart = aStart;
        nextCode = a.shiftCode;
      }
    }
  });

  const restBefore = prevEnd ? differenceInHours(candStart, prevEnd) : 999;
  const restAfter = nextStart ? differenceInHours(nextStart, candEnd) : 999;

  // Razbija 48h odmor na dva odmora kraća od 24h
  if (candidate.restType === 'REST_48_LONG_RECOVERY') {
    // Dodatni penalty za korekciju unutar 48h odmora
    score += w.longRestSplit; // longRestSplit (default: 30000)

    if (restBefore < 24 && restAfter < 24) {
      score += w.longRestExtremeSplit; // longRestExtremeSplit (default: 50000)
    }
  }

  // Korekcija između dvije noćne smjene
  if (prevCode === "N" && nextCode === "N") {
    score += w.doubleNightCorrection; // doubleNightCorrection (default: 10000)
  }

  // Dodatni dolazak na posao
  if (candidate.restType === 'UNASSIGNED_FREE_TIME' || candidate.restType === 'REST_24_AFTER_SHIFT') {
    score += w.commutePenalty; // commutePenalty (default: 20000)
  }

  // Noćni rad
  if (candidate.isNightShift) {
    score += 3000;
  }

  // Rad blagdanom
  if (holidays.includes(candidate.assignment.date)) {
    score += w.holidayWork; // holidayWork (default: 2000)
  }

  // Nedjelja
  if (candidate.dayOfWeek === 0) {
    score += w.sundayWork; // sundayWork (default: 1000)
  }

  // Subota (vikend)
  if (candidate.dayOfWeek === 6) {
    score += w.saturdayWork; // saturdayWork (default: 500)
  }

  // Bazni penalty po korekcijskoj smjeni
  score += 500;

  // Gomilanje dopunskih smjena (Stacking) penalty:
  // Count existing J-shifts on the target date across the entire team (all employees)
  const targetDate = candidate.assignment.date;
  const existingJShifts = currentAsgs.filter(a => 
    a.date === targetDate && 
    (a.shiftCode.startsWith('J') || a.shiftCode === 'P')
  ).length;
  if (existingJShifts > 0) {
    score += existingJShifts * w.jShiftStackingBase;
  }

  // --- BONUSES (oduzimanje) ---

  // Smanjuje odstupanje od fonda
  const newDiff = Math.abs((currentHours + candidate.durationHours) - targetHours);
  const oldDiff = Math.abs(currentHours - targetHours);
  if (newDiff < oldDiff) {
    score -= 2000;
  }

  // Korekcija uz postojeći radni blok (isti dan ima smjenu ili je dan prije/poslije smjene)
  const asgDate = candidate.assignment.date;
  const hasAdjacentShift = currentAsgs.some(a => {
    if (a.employeeId !== empId) return false;
    const aDate = new Date(a.date);
    const cDate = new Date(asgDate);
    const diff = Math.abs(differenceInDays(cDate, aDate));
    return diff <= 1;
  });
  if (hasAdjacentShift && candidate.restType !== 'REST_48_LONG_RECOVERY') {
    score -= 3000;
  }

  // Preferira 4h nad 8h kad čuva odmor (spec: prefer_4h_over_8h_when_less_disruptive)
  if (candidate.durationHours === 4 && candidate.restType === 'REST_48_LONG_RECOVERY') {
    score -= w.preferShorter; // preferShorter (default: 1000)
  }

  return score;
}


// =====================================================================
// IZRAČUN SATI IZ SEGMENATA (GAP-3) — Specifikacija sekcija 17.2
// =====================================================================

/**
 * Računa ostvarene sate za radnika u zadanom mjesecu koristeći segmente.
 * Specifikacija: planned_month_minutes = SUM(segment.minutes WHERE segment.month_key == month_key)
 */
export function calculateActualHoursFromSegments(
  empAsgs: TempAssignment[],
  monthKey: string // "YYYY-MM"
): number {
  if (empAsgs.length === 0) return 0;
  const segments = segmentShifts(empAsgs);
  const monthSegments = segments.filter(s => s.monthKey === monthKey);
  const totalMinutes = monthSegments.reduce((sum, s) => sum + s.minutes, 0);
  return totalMinutes / 60;
}

// =====================================================================
// SLOBODNI INTERVALI (Task 2.2 + 2.3) — za K4/K8 korekcije
// =====================================================================

interface FreeInterval {
  start: Date;        // Najraniji mogući početak korekcije (nakon 12h odmora)
  end: Date;          // Najkasniji mogući kraj korekcije (12h odmora prije sljedeće smjene)
  durationHours: number;
  dateStr: string;    // Lokalni datum (za assignment.date)
  restType: RestType;
  prevShiftCode: string | null;
  nextShiftCode: string | null;
}

/**
 * Pronalazi slobodne intervale za zaposlenika u kojima je moguće umetnuti korekciju.
 * Poštuje minimalni odmor (12h) PRIJE i POSLIJE korekcije.
 * 
 * Primjer: 
 *   Noćna završava 07:00 15.06., sljedeća Dnevna počinje 07:00 17.06.
 *   Slobodan interval: 07:00+12h=19:00 15.06. → 07:00-12h=19:00 16.06.
 *   Koristivih 24h za korekciju. K8 bi mogao biti npr. 07:00-15:00 16.06.
 */
function findFreeIntervals(
  empAsgs: TempAssignment[],
  periodStart: Date,
  periodEnd: Date,
  minRestHours: number = 12
): FreeInterval[] {
  if (empAsgs.length === 0) return [];

  // Izračunaj apsolutni start/end za svaku smjenu
  const shifts: { start: Date; end: Date; code: string }[] = [];
  for (const asg of empAsgs) {
    const shiftStart = parseLocalDateTime(asg.date, asg.startTime);
    let shiftEnd = parseLocalDateTime(asg.date, asg.endTime);
    if (shiftEnd <= shiftStart) shiftEnd = addDays(shiftEnd, 1); // overnight
    shifts.push({ start: shiftStart, end: shiftEnd, code: asg.shiftCode });
  }

  // Sortiraj po startu
  shifts.sort((a, b) => a.start.getTime() - b.start.getTime());

  const intervals: FreeInterval[] = [];
  const minRestMs = minRestHours * 3600 * 1000;

  for (let i = 0; i < shifts.length; i++) {
    const curr = shifts[i];
    const next = shifts[(i + 1) % shifts.length];

    // Preskočimo wrap-around na kraju liste
    if (i === shifts.length - 1 && shifts.length > 1) {
      // Provjeri i prostor od zadnje smjene do kraja perioda
      const freeStart = new Date(curr.end.getTime() + minRestMs);
      const freeEnd = new Date(periodEnd.getTime()); // do kraja perioda
      
      if (freeEnd > freeStart) {
        const durationHours = (freeEnd.getTime() - freeStart.getTime()) / 3600000;
        if (durationHours >= 1) { // Minimalno 1h za korekcijske blokove
          const localParts = getLocalParts(freeStart);
          const dateStr = `${localParts.yr}-${String(localParts.mo).padStart(2, '0')}-${String(localParts.dt).padStart(2, '0')}`;
          
          const gapTotalHours = (periodEnd.getTime() - curr.end.getTime()) / 3600000;
          
          intervals.push({
            start: freeStart,
            end: freeEnd,
            durationHours,
            dateStr,
            restType: classifyRestInterval(gapTotalHours, curr.code, null, dateStr, [], ""),
            prevShiftCode: curr.code,
            nextShiftCode: null
          });
        }
      }
      break;
    }

    // Slobodni interval između curr.end i next.start
    const totalGapMs = next.start.getTime() - curr.end.getTime();
    const totalGapHours = totalGapMs / 3600000;

    // Oduzmi 2x minRest (odmor nakon prethodne + odmor prije sljedeće)
    const freeStart = new Date(curr.end.getTime() + minRestMs);
    const freeEnd = new Date(next.start.getTime() - minRestMs);

    if (freeEnd <= freeStart) continue; // Nema prostora nakon oduzimanja odmora

    const durationHours = (freeEnd.getTime() - freeStart.getTime()) / 3600000;
    if (durationHours < 1) continue; // Premalo za bilo kakvu korekciju

    // Preskočimo intervale izvan perioda
    if (freeEnd <= periodStart || freeStart >= periodEnd) continue;

    // Clamp na period
    const clampedStart = freeStart < periodStart ? periodStart : freeStart;
    const clampedEnd = freeEnd > periodEnd ? periodEnd : freeEnd;
    const clampedDuration = (clampedEnd.getTime() - clampedStart.getTime()) / 3600000;
    if (clampedDuration < 1) continue;

    const localParts = getLocalParts(clampedStart);
    const dateStr = `${localParts.yr}-${String(localParts.mo).padStart(2, '0')}-${String(localParts.dt).padStart(2, '0')}`;

    intervals.push({
      start: clampedStart,
      end: clampedEnd,
      durationHours: clampedDuration,
      dateStr,
      restType: classifyRestInterval(totalGapHours, curr.code, next.code, dateStr, [], ""),
      prevShiftCode: curr.code,
      nextShiftCode: next.code
    });
  }

  // Također dodaj interval od početka perioda do prve smjene
  if (shifts.length > 0 && shifts[0].start > periodStart) {
    const freeStart = periodStart;
    const freeEnd = new Date(shifts[0].start.getTime() - minRestMs);
    
    if (freeEnd > freeStart) {
      const durationHours = (freeEnd.getTime() - freeStart.getTime()) / 3600000;
      if (durationHours >= 1) {
        const localParts = getLocalParts(freeStart);
        const dateStr = `${localParts.yr}-${String(localParts.mo).padStart(2, '0')}-${String(localParts.dt).padStart(2, '0')}`;
        
        intervals.push({
          start: freeStart,
          end: freeEnd,
          durationHours,
          dateStr,
          restType: 'UNASSIGNED_FREE_TIME',
          prevShiftCode: null,
          nextShiftCode: shifts[0].code
        });
      }
    }
  }

  return intervals;
}

/**
 * Izračunava optimalan start/end za korekciju unutar slobodnog intervala.
 * Cilj: sredina intervala (minimizira ometanje odmora s obje strane).
 */
function optimalCorrectionTime(
  interval: FreeInterval,
  durationHours: number
): { start: Date; end: Date; dateStr: string } {
  const durationMs = durationHours * 3600000;
  const intervalMid = interval.start.getTime() + (interval.end.getTime() - interval.start.getTime()) / 2;
  
  // Pozicioniraj korekciju u sredinu intervala
  let corrStart = new Date(intervalMid - durationMs / 2);
  let corrEnd = new Date(intervalMid + durationMs / 2);
  
  // Clamp unutar intervala
  if (corrStart < interval.start) {
    corrStart = new Date(interval.start);
    corrEnd = new Date(corrStart.getTime() + durationMs);
  }
  if (corrEnd > interval.end) {
    corrEnd = new Date(interval.end);
    corrStart = new Date(corrEnd.getTime() - durationMs);
  }

  // Zaokruži na pune sate za čitljivost
  corrStart.setMinutes(0, 0, 0);
  corrEnd = new Date(corrStart.getTime() + durationMs);

  const localParts = getLocalParts(corrStart);
  const dateStr = `${localParts.yr}-${String(localParts.mo).padStart(2, '0')}-${String(localParts.dt).padStart(2, '0')}`;

  return { start: corrStart, end: corrEnd, dateStr };
}

// =====================================================================
// OPTIMIZATOR — Specifikacija sekcije 13.2-13.4, 14, A7
// =====================================================================

/**
 * Optimizator za balansiranje sati po radniku.
 * Koristi optimizaciju kandidata umjesto greedy petlje (specifikacija sekcija 13.2).
 * 
 * Za manjak sati:
 * - Generira sve legalne korekcijske kandidate (K8, K4)
 * - Klasificira slobodne intervale (REST_24, REST_48, PROTECTED, FREE)
 * - Scorira kandidate i bira globalno najbolju kombinaciju
 * - Max 2 korekcije po radniku (spec A7)
 *
 * Za višak sati:
 * - Pokušava zamijeniti 12h smjenu s 8h smjenom (D→J, N→P) 
 * - Zatim briše smjene samo ako pokrivenost dopušta
 */
interface ComplementaryPair {
  shift1: EngineShiftType;
  shift2: EngineShiftType;
  duration1: number;
  duration2: number;
}

function findComplementaryPairs(shiftTypes: EngineShiftType[]): ComplementaryPair[] {
  const shiftD = shiftTypes.find(st => st.code === "D");
  const baseStart = shiftD?.startTime || "07:00";
  const baseEnd = shiftD?.endTime || "19:00";

  const baseStartH = parseInt(baseStart.split(":")[0]);
  const baseStartM = parseInt(baseStart.split(":")[1] || "0");
  const baseEndH = parseInt(baseEnd.split(":")[0]);
  const baseEndM = parseInt(baseEnd.split(":")[1] || "0");

  let baseDuration = baseEndH + baseEndM / 60 - (baseStartH + baseStartM / 60);
  if (baseDuration <= 0) baseDuration += 24;

  const pairs: ComplementaryPair[] = [];

  // Prva smjena (shift1) mora počinjati na baseStart i završavati na T (prije baseEnd)
  const candidates1 = shiftTypes.filter(st => st.startTime === baseStart && st.id !== shiftD?.id);

  for (const s1 of candidates1) {
    const s1StartH = parseInt(s1.startTime.split(":")[0]);
    const s1StartM = parseInt(s1.startTime.split(":")[1] || "0");
    const s1EndH = parseInt(s1.endTime.split(":")[0]);
    const s1EndM = parseInt(s1.endTime.split(":")[1] || "0");

    let d1 = s1EndH + s1EndM / 60 - (s1StartH + s1StartM / 60);
    if (d1 <= 0) d1 += 24;

    if (d1 >= baseDuration) continue; // mora biti kraća od D

    // Druga smjena (shift2) mora počinjati na s1.endTime i završavati na baseEnd
    const candidates2 = shiftTypes.filter(st => st.startTime === s1.endTime && st.endTime === baseEnd && st.id !== shiftD?.id);

    for (const s2 of candidates2) {
      const s2StartH = parseInt(s2.startTime.split(":")[0]);
      const s2StartM = parseInt(s2.startTime.split(":")[1] || "0");
      const s2EndH = parseInt(s2.endTime.split(":")[0]);
      const s2EndM = parseInt(s2.endTime.split(":")[1] || "0");

      let d2 = s2EndH + s2EndM / 60 - (s2StartH + s2StartM / 60);
      if (d2 <= 0) d2 += 24;

      if (Math.abs(d1 + d2 - baseDuration) < 0.01) {
        pairs.push({
          shift1: s1,
          shift2: s2,
          duration1: d1,
          duration2: d2
        });
      }
    }
  }

  return pairs;
}

export function balanceScheduleHours(
  assignments: TempAssignment[],
  absences: TempAbsence[],
  shiftTypes: EngineShiftType[],
  employees: EngineEmployee[],
  minDailyRestHours: number = 12,
  targetMonthlyHours: number = 176,
  holidays: string[] = [],
  regenerateFromDate?: string,
  weights?: Record<string, number>,
  ruleOptions?: RuleOptions
): { balancedAssignments: TempAssignment[]; swapCount: number } {
  if (assignments.length === 0) {
    return { balancedAssignments: assignments, swapCount: 0 };
  }

  let currentAsgs = assignments.map(a => ({ ...a }));
  let changesCount = 0;

  const shiftTypesMap = new Map(shiftTypes.map(st => [st.id, st]));

  // Pronađi najčešći mjesec (YYYY-MM) u predanim dodjelama kako bismo ispravno odredili ciljani mjesec
  // (sprječava bug kada prevMonthBoundaryAssignments pomakne sampleDate u prethodni mjesec)
  const monthCounts: Record<string, number> = {};
  assignments.forEach(a => {
    const m = a.date.substring(0, 7);
    monthCounts[m] = (monthCounts[m] || 0) + 1;
  });
  let yearMonth = "";
  let maxCount = 0;
  for (const m in monthCounts) {
    if (monthCounts[m] > maxCount) {
      maxCount = monthCounts[m];
      yearMonth = m;
    }
  }
  const [yr, mo] = yearMonth.split("-").map(Number);
  const daysInMonth = new Date(yr, mo, 0).getDate();

  // Pronađi dopunske jutarnje smjene (J4–J8 ili K4-K8 iz baze) te redovne 8h smjene (J, P)
  const shiftJ8 = shiftTypes.find(st => st.code === "J8" || st.code === "K8");
  const shiftJ7 = shiftTypes.find(st => st.code === "J7" || st.code === "K7");
  const shiftJ6 = shiftTypes.find(st => st.code === "J6" || st.code === "K6");
  const shiftJ5 = shiftTypes.find(st => st.code === "J5" || st.code === "K5");
  const shiftJ4 = shiftTypes.find(st => st.code === "J4" || st.code === "K4");
  const shiftJ = shiftTypes.find(st => st.code === "J");
  const shiftP = shiftTypes.find(st => st.code === "P");

  const correctionShiftsMap = new Map<number, EngineShiftType>();
  if (shiftJ4) correctionShiftsMap.set(4, shiftJ4);
  if (shiftJ5) correctionShiftsMap.set(5, shiftJ5);
  if (shiftJ6) correctionShiftsMap.set(6, shiftJ6);
  if (shiftJ7) correctionShiftsMap.set(7, shiftJ7);
  if (shiftJ8) correctionShiftsMap.set(8, shiftJ8);

  const startDateStr = `${yearMonth}-01`;
  const endDateStr = `${yearMonth}-${String(daysInMonth).padStart(2, '0')}`;

  // Pomocna funkcija za izracun cilja
  const getEmployeeTarget = (emp: EngineEmployee) => {
    const empAbsences = absences.filter(abs => abs.employeeId === emp.id);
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

    const employeeBaseFund = calculatePeriodWorkHourFund(
      startDateStr,
      endDateStr,
      {
        holidays,
        contractHoursWeekly: emp.contractHoursWeekly,
        employmentStartDate: emp.employmentStartDate,
        employmentEndDate: emp.employmentEndDate
      }
    );
    return employeeBaseFund - (vacationDays * 8);
  };

  // Helperi za pronalazak optimalnih kombinacija korekcija
  function getValidCorrectionCombos(target: number): number[][] {
    if (target === 0) return [[]];
    const results: number[][] = [];
    const candidates = [8, 7, 6, 5, 4];

    function backtrack(start: number, current: number[], currentSum: number) {
      if (current.length > 2) return; // Max 2 correction shifts per employee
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

  interface Solution {
    swaps: number;
    deletions: number;
    cost: number;
  }

  function getSortedSolutions(): Solution[] {
    const solutions: Solution[] = [];

    for (let deletions = 0; deletions <= 3; deletions++) {
      for (let swaps = 0; swaps <= 5; swaps++) {
        // Deletions koštaju najviše (10), swaps umjereno (3)
        const cost = deletions * 10 + swaps * 3;
        solutions.push({
          swaps,
          deletions,
          cost
        });
      }
    }

    return solutions.sort((a, b) => a.cost - b.cost);
  }

  function tryApplySolution(emp: EngineEmployee, solution: Solution): boolean {
    const backupAsgs = currentAsgs.map(a => ({ ...a }));

    // 1. Odradi brisanje smjena (samo u ciljanom mjesecu)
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
        // 1. Prioritize D shifts over N shifts (delete D first, N last)
        const aIsD = a.shiftCode === "D";
        const bIsD = b.shiftCode === "D";
        if (aIsD && !bIsD) return -1;
        if (!aIsD && bIsD) return 1;

        // 2. Prioritize dates with HIGHER coverage of this shift code to avoid clumping
        const aCount = backupAsgs.filter(x => x.date === a.date && x.shiftCode === a.shiftCode).length;
        const bCount = backupAsgs.filter(x => x.date === b.date && x.shiftCode === b.shiftCode).length;
        if (aCount !== bCount) {
          return bCount - aCount; // Descending
        }

        // 3. Proximity to the middle of the month
        const aDay = parseInt(a.date.split("-")[2]);
        const bDay = parseInt(b.date.split("-")[2]);
        return Math.abs(aDay - Math.floor(daysInMonth / 2)) - Math.abs(bDay - Math.floor(daysInMonth / 2));
      });

      const deletedDates = new Set<string>();

      // Pass 1: Try unique dates first
      for (const asg of removable) {
        if (deletionsDone >= solution.deletions) break;
        if (deletedDates.has(asg.date)) continue;

        const st = shiftTypesMap.get(asg.shiftTypeId);
        if (!st) continue;
        const minReq = st.minRequired ?? 0;
        const countOnDay = backupAsgs.filter(
          a => a.date === asg.date && a.shiftTypeId === asg.shiftTypeId
        ).length;

        // Soft minimum of 1 prevents deleting the last remaining shift on a day (e.g. night shift)
        const requiredMin = Math.max(1, minReq);
        if (countOnDay > requiredMin) {
          const idx = backupAsgs.findIndex(a => a.id === asg.id);
          if (idx !== -1) {
            backupAsgs.splice(idx, 1);
            deletionsDone++;
            deletedDates.add(asg.date);
          }
        }
      }

      // Pass 2: Fallback to duplicate dates if we still need more deletions
      if (deletionsDone < solution.deletions) {
        for (const asg of removable) {
          if (deletionsDone >= solution.deletions) break;
          
          const exists = backupAsgs.some(a => a.id === asg.id);
          if (!exists) continue;

          const st = shiftTypesMap.get(asg.shiftTypeId);
          if (!st) continue;
          const minReq = st.minRequired ?? 0;
          const countOnDay = backupAsgs.filter(
            a => a.date === asg.date && a.shiftTypeId === asg.shiftTypeId
          ).length;

          const requiredMin = Math.max(1, minReq);
          if (countOnDay > requiredMin) {
            const idx = backupAsgs.findIndex(a => a.id === asg.id);
            if (idx !== -1) {
              backupAsgs.splice(idx, 1);
              deletionsDone++;
            }
          }
        }
      }

      if (deletionsDone < solution.deletions) {
        return false;
      }
    }

    // 2. Odradi zamjene 12h -> 8h (samo u ciljanom mjesecu)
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
        // 1. Prioritize D shifts over N shifts
        const aIsD = a.shiftCode === "D";
        const bIsD = b.shiftCode === "D";
        if (aIsD && !bIsD) return -1;
        if (!aIsD && bIsD) return 1;

        // 2. Prioritize dates with HIGHER coverage of this shift code
        const aCount = backupAsgs.filter(x => x.date === a.date && x.shiftCode === a.shiftCode).length;
        const bCount = backupAsgs.filter(x => x.date === b.date && x.shiftCode === b.shiftCode).length;
        if (aCount !== bCount) {
          return bCount - aCount;
        }

        // 3. Proximity to middle of the month
        const aDay = parseInt(a.date.split("-")[2]);
        const bDay = parseInt(b.date.split("-")[2]);
        return Math.abs(aDay - Math.floor(daysInMonth / 2)) - Math.abs(bDay - Math.floor(daysInMonth / 2));
      });

      const swappedDates = new Set<string>();

      // Pass 1: Try unique dates first
      for (const asg of replaceable) {
        if (swapsDone >= solution.swaps) break;
        if (swappedDates.has(asg.date)) continue;

        const st = shiftTypesMap.get(asg.shiftTypeId);
        if (!st) continue;
        const minReq = st.minRequired ?? 0;
        const countOnDay = backupAsgs.filter(
          a => a.date === asg.date && a.shiftTypeId === asg.shiftTypeId
        ).length;

        const requiredMin = Math.max(1, minReq);
        if (countOnDay > requiredMin) {
          let replacementShift: EngineShiftType | undefined;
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
              swappedDates.add(asg.date);
            }
          }
        }
      }

      // Pass 2: Fallback to duplicate dates if still needed
      if (swapsDone < solution.swaps) {
        for (const asg of replaceable) {
          if (swapsDone >= solution.swaps) break;
          
          const currentAsg = backupAsgs.find(a => a.id === asg.id);
          if (!currentAsg || (currentAsg.shiftCode !== "D" && currentAsg.shiftCode !== "N")) {
            continue;
          }

          const st = shiftTypesMap.get(asg.shiftTypeId);
          if (!st) continue;
          const minReq = st.minRequired ?? 0;
          const countOnDay = backupAsgs.filter(
            a => a.date === asg.date && a.shiftTypeId === asg.shiftTypeId
          ).length;

          const requiredMin = Math.max(1, minReq);
          if (countOnDay > requiredMin) {
            let replacementShift: EngineShiftType | undefined;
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
      }

      if (swapsDone < solution.swaps) {
        return false;
      }
    }

    // Izračunaj točne preostale sate nakon baza i nađi korekcije dinamički
    const target = getEmployeeTarget(emp);
    const empAsgsAfterBase = backupAsgs.filter(a => a.employeeId === emp.id);
    const hoursAfterBase = calculateActualHoursFromSegments(empAsgsAfterBase, yearMonth);
    const neededCorrection = target - hoursAfterBase;

    if (neededCorrection < 0) {
      return false; // Previše smo smanjili sate ili smo imali višak koji se ne može riješiti ovim swap/del
    }

    const combos = getValidCorrectionCombos(neededCorrection);
    if (combos.length === 0) {
      return false; // Nema važeće kombinacije korekcija za točnu razliku sati
    }

    let correctionsPlaced = false;
    const sortedCombos = combos.sort((a, b) => a.length - b.length);

    for (const combo of sortedCombos) {
      const tempBackup = backupAsgs.map(a => ({ ...a }));
      
      if (combo.length > 0) {
        const empAsgsForIntervals = tempBackup.filter(a => a.employeeId === emp.id);
        const periodStart = regenerateFromDate ? parseLocalDate(regenerateFromDate) : parseLocalDate(startDateStr);
        const periodEnd = parseLocalDate(endDateStr);
        periodEnd.setHours(23, 59, 59, 999);

        const freeIntervals = findFreeIntervals(empAsgsForIntervals, periodStart, periodEnd, minDailyRestHours);
        const sortedCorrections = [...combo].sort((a, b) => b - a);
        const usedIntervalIndices = new Set<number>();
        let allPlaced = true;

        for (const duration of sortedCorrections) {
          let placed = false;
          const candidates: CorrectionCandidate[] = [];

          for (let idx = 0; idx < freeIntervals.length; idx++) {
            if (usedIntervalIndices.has(idx)) continue;
            const interval = freeIntervals[idx];

            if (interval.durationHours < duration) continue;

            const isAbsent = absences.some(abs =>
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

            const newAsg: TempAssignment = {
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

            const dayOfWeek = timing.start.getDay();
            const startH = timing.start.getHours();
            const endH = timing.end.getHours();
            const isNight = startH >= 22 || startH < 6 || endH > 22 || endH <= 6;

            const testCandidate: CorrectionCandidate = {
              assignment: newAsg,
              durationHours: duration,
              restType: interval.restType,
              score: 0,
              dayOfWeek,
              isNightShift: isNight
            };

            (testCandidate as any).intervalIndex = idx;
            candidates.push(testCandidate);
          }

          // Score all candidates
          const empAsgs = tempBackup.filter(a => a.employeeId === emp.id);
          const currentHours = calculateActualHoursFromSegments(empAsgs, yearMonth);
          const targetHours = getEmployeeTarget(emp);

          for (const cand of candidates) {
            cand.score = scoreCorrectionCandidate(
              cand,
              tempBackup,
              emp.id,
              targetHours,
              currentHours,
              holidays,
              weights
            );
          }

          // Sort candidates by score (lowest score is best)
          candidates.sort((a, b) => a.score - b.score);

          // Try to apply candidates in order of score
          for (const cand of candidates) {
            const empCurrentAsgs = tempBackup.filter(a => a.employeeId === emp.id);
            const hasBlocker = hasZORBlocker(empCurrentAsgs, cand.assignment, minDailyRestHours, ruleOptions);

            if (!hasBlocker) {
              tempBackup.push(cand.assignment);
              usedIntervalIndices.add((cand as any).intervalIndex);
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
          continue; // Probaj sljedeću kombinaciju
        }
      }

      // 4. Završna ZOR provjera cijelog rasporeda zaposlenika
      const finalEmpAsgs = tempBackup.filter(a => a.employeeId === emp.id);
      const empAbs = absences.filter(abs => abs.employeeId === emp.id);
      const finalViolations = validateSchedule(finalEmpAsgs, empAbs, minDailyRestHours, shiftTypes, false, holidays, ruleOptions);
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
      return false;
    }

    currentAsgs = backupAsgs;
    changesCount++;
    return true;
  }

  function trySplitSwap(
    empA: EngineEmployee,
    deviations: { employee: EngineEmployee; diff: number; absDiff: number }[]
  ): boolean {
    const pairs = findComplementaryPairs(shiftTypes);
    if (pairs.length === 0) return false;

    // Pronađi sve D smjene radnika A u ciljanom mjesecu
    const removable = currentAsgs.filter(a =>
      a.employeeId === empA.id &&
      !a.locked &&
      a.date >= startDateStr &&
      a.date <= endDateStr &&
      a.shiftCode === "D"
    );

    // Sortiraj ih tako da krenemo od datuma s najvećim brojem D smjena (ravnomjerna raspodjela)
    removable.sort((a, b) => {
      const aCount = currentAsgs.filter(x => x.date === a.date && x.shiftCode === "D").length;
      const bCount = currentAsgs.filter(x => x.date === b.date && x.shiftCode === "D").length;
      if (aCount !== bCount) {
        return bCount - aCount; // Descending
      }
      const aDay = parseInt(a.date.split("-")[2]);
      const bDay = parseInt(b.date.split("-")[2]);
      return Math.abs(aDay - Math.floor(daysInMonth / 2)) - Math.abs(bDay - Math.floor(daysInMonth / 2));
    });

    for (const asgA of removable) {
      const dateStr = asgA.date;

      // Za svaki komplementarni par
      for (const pair of pairs) {
        // Opcije za zamjenu:
        // Opcija 1: Radnik A dobiva shift1, Radnik B dobiva shift2
        // Opcija 2: Radnik A dobiva shift2, Radnik B dobiva shift1
        const options = [
          { shiftA: pair.shift1, shiftB: pair.shift2, changeHoursA: pair.duration1 - 12 },
          { shiftA: pair.shift2, shiftB: pair.shift1, changeHoursA: pair.duration2 - 12 }
        ];

        for (const opt of options) {
          // Tražimo radnika B s manjak sati (deficit) koji je slobodan i nema ZOR blokadu
          const candidatesB = deviations
            .filter(d => d.diff <= -0.5 && d.employee.id !== empA.id)
            .map(d => d.employee);

          for (const empB of candidatesB) {
            // Provjeri je li B slobodan na dateStr
            const empBAsgs = currentAsgs.filter(a => a.employeeId === empB.id);
            const hasShift = empBAsgs.some(a => a.date === dateStr);
            if (hasShift) continue;

            const hasAbsence = absences.some(abs => {
              if (abs.employeeId !== empB.id) return false;
              const absStart = parseLocalDate(abs.startDate);
              const absEnd = parseLocalDate(abs.endDate);
              absEnd.setHours(23, 59, 59, 999);
              
              const start = parseLocalDateTime(dateStr, opt.shiftB.startTime);
              let end = parseLocalDateTime(dateStr, opt.shiftB.endTime);
              if (end <= start) end = addDays(end, 1);
              return start <= absEnd && end > absStart;
            });
            if (hasAbsence) continue;

            // Privremeno napravi zamjenu
            const tempAsgs = currentAsgs.map(a => ({ ...a }));
            
            // Zamijeni smjenu kod A
            const idxA = tempAsgs.findIndex(a => a.id === asgA.id);
            if (idxA === -1) continue;
            tempAsgs[idxA] = {
              ...tempAsgs[idxA],
              shiftTypeId: opt.shiftA.id,
              shiftCode: opt.shiftA.code,
              shiftName: opt.shiftA.name,
              startTime: opt.shiftA.startTime,
              endTime: opt.shiftA.endTime,
              source: "optimizer_split",
              reason: "balance_fund"
            };

            // Dodaj smjenu kod B
            const newAsgB: TempAssignment = {
              id: Math.random().toString(),
              employeeId: empB.id,
              employeeName: empB.fullName,
              shiftTypeId: opt.shiftB.id,
              shiftCode: opt.shiftB.code,
              shiftName: opt.shiftB.name,
              startTime: opt.shiftB.startTime,
              endTime: opt.shiftB.endTime,
              date: dateStr,
              locked: false,
              source: "optimizer_split",
              reason: "balance_fund"
            };
            tempAsgs.push(newAsgB);

            // Validacija ZOR pravila za A i B koristeći brzi hasZORBlocker
            const empACurrent = tempAsgs.filter(a => a.employeeId === empA.id && a.id !== asgA.id);
            const shiftA_asg = tempAsgs[idxA];
            const blockerA = hasZORBlocker(empACurrent, shiftA_asg, minDailyRestHours, ruleOptions);
            const blockerB = hasZORBlocker(empBAsgs, newAsgB, minDailyRestHours, ruleOptions);

            if (!blockerA && !blockerB) {
              // Prihvati promjenu!
              currentAsgs = tempAsgs;
              changesCount++;
              return true;
            }
          }
        }
      }
    }

    return false;
  }

  // Unified Round-Robin optimizacijska petlja
  let hasMoreChanges = true;
  let loopCount = 0;
  const maxLoops = 200;

  while (hasMoreChanges && loopCount < maxLoops) {
    hasMoreChanges = false;
    loopCount++;

    const empDeviations = employees
      .filter(emp => emp.isActive)
      .map(emp => {
        const target = getEmployeeTarget(emp);
        const empAsgs = currentAsgs.filter(a => a.employeeId === emp.id);
        const totalHours = calculateActualHoursFromSegments(empAsgs, yearMonth);
        const diff = totalHours - target;
        return { employee: emp, diff, absDiff: Math.abs(diff) };
      })
      .filter(item => item.absDiff >= 0.5)
      .sort((a, b) => b.absDiff - a.absDiff);

    if (empDeviations.length === 0) break;

    let applied = false;
    for (const item of empDeviations) {
      const emp = item.employee;
      
      // 1. Ako zaposlenik ima višak, prvo pokušaj split swap (čuva pokrivenost)
      if (item.diff >= 0.5) {
        const success = trySplitSwap(emp, empDeviations);
        if (success) {
          hasMoreChanges = true;
          applied = true;
          break;
        }
      }

      // 2. Ako split swap nije uspio (ili je u pitanju manjak), pokušaj standardna brisanja/zamjene
      const solutions = getSortedSolutions();
      for (const solution of solutions) {
        const success = tryApplySolution(emp, solution);
        if (success) {
          hasMoreChanges = true;
          applied = true;
          break;
        }
      }
      if (applied) break;
    }

    if (!applied) {
      break;
    }
  }

  return {
    balancedAssignments: currentAsgs,
    swapCount: changesCount
  };
}

// Globalne keš memorije za ubrzanje optimizatora (izbjegava milijune redundantnih parsiranja i Date alokacija)
const calendarWeeksCache = new Map<string, { start: Date; end: Date; key: string }[]>();
const weekKeyCache = new Map<number, string>();
const localDateMsCache = new Map<string, number>();

function getCachedCalendarWeeks(start: Date, end: Date): { start: Date; end: Date; key: string }[] {
  const cacheKey = `${start.getTime()}-${end.getTime()}`;
  let result = calendarWeeksCache.get(cacheKey);
  if (!result) {
    result = getCalendarWeeks(start, end);
    calendarWeeksCache.set(cacheKey, result);
  }
  return result;
}

function getCachedWeekKey(date: Date): string {
  const midnightMs = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  let key = weekKeyCache.get(midnightMs);
  if (!key) {
    key = getWeekKey(date);
    weekKeyCache.set(midnightMs, key);
  }
  return key;
}

function getParsedLocalDateMs(dateStr: string): number {
  let ms = localDateMsCache.get(dateStr);
  if (ms === undefined) {
    const [year, month, day] = dateStr.split("-").map(Number);
    ms = new Date(year, month - 1, day, 0, 0, 0, 0).getTime();
    localDateMsCache.set(dateStr, ms);
  }
  return ms;
}

interface ExtendedAssignment extends TempAssignment {
  __start?: Date;
  __end?: Date;
  __startMs?: number;
  __endMs?: number;
}

function getParsedTimes(a: ExtendedAssignment) {
  if (a.__start && a.__end) {
    return { start: a.__start, end: a.__end, startMs: a.__startMs!, endMs: a.__endMs! };
  }
  
  const start = parseLocalDateTime(a.date, a.startTime);
  let end = parseLocalDateTime(a.date, a.endTime);
  if (end <= start) {
    end = addDays(end, 1);
  }
  a.__start = start;
  a.__end = end;
  a.__startMs = start.getTime();
  a.__endMs = end.getTime();
  return { start, end, startMs: a.__startMs, endMs: a.__endMs };
}

function hasZORBlocker(
  empCurrentAsgs: ExtendedAssignment[],
  tempAsg: TempAssignment,
  minDailyRestHours: number,
  ruleOptions: RuleOptions | undefined
): boolean {
  const shouldCheckDaily = ruleOptions?.checkDailyRest ?? true;
  
  const tempStart = parseLocalDateTime(tempAsg.date, tempAsg.startTime);
  let tempEnd = parseLocalDateTime(tempAsg.date, tempAsg.endTime);
  if (tempEnd <= tempStart) {
    tempEnd = addDays(tempEnd, 1);
  }
  const tempStartMs = tempStart.getTime();
  const tempEndMs = tempEnd.getTime();

  const sortedIntervals: { start: Date; end: Date; startMs: number; endMs: number; asg: TempAssignment }[] = [];
  
  for (const a of empCurrentAsgs) {
    const { start, end, startMs, endMs } = getParsedTimes(a);
    
    // 1. Shift overlap check
    if (tempStartMs < endMs && tempEndMs > startMs) {
      return true;
    }
    
    // 2. Daily rest check (with the new temp assignment)
    if (shouldCheckDaily) {
      if (startMs >= tempEndMs) {
        const gap = (startMs - tempEndMs) / 3600000;
        if (gap < minDailyRestHours) return true;
      } else if (tempStartMs >= endMs) {
        const gap = (tempStartMs - endMs) / 3600000;
        if (gap < minDailyRestHours) return true;
      }
    }
    
    sortedIntervals.push({ start, end, startMs, endMs, asg: a });
  }
  
  sortedIntervals.push({ start: tempStart, end: tempEnd, startMs: tempStartMs, endMs: tempEndMs, asg: tempAsg });
  sortedIntervals.sort((a, b) => a.startMs - b.startMs);

  // Check daily rest between all shifts in the sorted order
  if (shouldCheckDaily) {
    for (let i = 0; i < sortedIntervals.length - 1; i++) {
      const gap = (sortedIntervals[i + 1].startMs - sortedIntervals[i].endMs) / 3600000;
      if (gap < minDailyRestHours) {
        return true;
      }
    }
  }

  // 3. Weekly rest too short check
  const shouldCheckWeeklyRest = ruleOptions?.checkWeeklyRest ?? true;
  if (shouldCheckWeeklyRest && sortedIntervals.length > 0) {
    const restIntervals: { startMs: number; endMs: number; durationHours: number }[] = [];
    
    // Prvi odmor
    const firstShiftStart = sortedIntervals[0].start;
    const firstShiftStartMs = sortedIntervals[0].startMs;
    // Pretpostavljamo slobodno vrijeme 7 dana prije prve smjene
    const periodStartLimitMs = firstShiftStartMs - 7 * 24 * 3600000;
    restIntervals.push({
      startMs: periodStartLimitMs,
      endMs: firstShiftStartMs,
      durationHours: 7 * 24
    });
    
    // Odmori između smjena
    for (let i = 0; i < sortedIntervals.length - 1; i++) {
      const prevEndMs = sortedIntervals[i].endMs;
      const nextStartMs = sortedIntervals[i + 1].startMs;
      if (nextStartMs > prevEndMs) {
        restIntervals.push({
          startMs: prevEndMs,
          endMs: nextStartMs,
          durationHours: (nextStartMs - prevEndMs) / 3600000
        });
      }
    }
    
    // Zadnji odmor
    const lastShiftEnd = sortedIntervals[sortedIntervals.length - 1].end;
    const lastShiftEndMs = sortedIntervals[sortedIntervals.length - 1].endMs;
    const periodEndLimitMs = lastShiftEndMs + 7 * 24 * 3600000;
    restIntervals.push({
      startMs: lastShiftEndMs,
      endMs: periodEndLimitMs,
      durationHours: 7 * 24
    });
    
    const scheduleWeeks = getCachedCalendarWeeks(
      sortedIntervals[0].start,
      sortedIntervals[sortedIntervals.length - 1].end
    );
    
    for (const wk of scheduleWeeks) {
      const wkStartMs = wk.start.getTime();
      const wkEndMs = wk.end.getTime();
      const hasValidWeeklyRest = restIntervals.some(rest => {
        const overlaps = rest.endMs > wkStartMs && rest.startMs < wkEndMs;
        return overlaps && rest.durationHours >= 24;
      });
      if (!hasValidWeeklyRest) {
        return true;
      }
    }
  }

  // 4. Weekly hours limit and Reference average check
  const shouldCheckWeeklyLimit = ruleOptions?.checkWeeklyLimit ?? true;
  const shouldCheckReferenceAverage = ruleOptions?.checkReferenceAverage ?? true;
  if (shouldCheckWeeklyLimit || shouldCheckReferenceAverage) {
    const weeklyMinutes: { [weekKey: string]: number } = {};
    for (const a of sortedIntervals) {
      const start = a.start;
      const end = a.end;
      const startMs = a.startMs;
      const endMs = a.endMs;
      const midnight = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1, 0, 0, 0, 0);
      const midnightMs = midnight.getTime();

      if (endMs <= midnightMs) {
        const minutes = (endMs - startMs) / 60000;
        const wk = getCachedWeekKey(start);
        weeklyMinutes[wk] = (weeklyMinutes[wk] || 0) + minutes;
      } else {
        const min1 = (midnightMs - startMs) / 60000;
        const wk1 = getCachedWeekKey(start);
        weeklyMinutes[wk1] = (weeklyMinutes[wk1] || 0) + min1;

        const min2 = (endMs - midnightMs) / 60000;
        const wk2 = getCachedWeekKey(midnight);
        weeklyMinutes[wk2] = (weeklyMinutes[wk2] || 0) + min2;
      }
    }

    if (shouldCheckWeeklyLimit) {
      for (const wk in weeklyMinutes) {
        if (weeklyMinutes[wk] / 60 > 50) {
          return true;
        }
      }
    }

    if (shouldCheckReferenceAverage) {
      const weeksList = Object.keys(weeklyMinutes);
      if (weeksList.length > 0) {
        const totalMinutesSum = Object.values(weeklyMinutes).reduce((sum, m) => sum + m, 0);
        const avgWeeklyHours = (totalMinutesSum / weeksList.length) / 60;
        if (avgWeeklyHours > 48) {
          return true;
        }
      }
    }
  }

  // 5. Consecutive night shifts check
  const shouldCheckConsecutiveNights = ruleOptions?.checkConsecutiveNights ?? true;
  if (shouldCheckConsecutiveNights) {
    let consecutiveNights = 0;
    let lastNightDateMs: number | null = null;

    for (const item of sortedIntervals) {
      const asg = item.asg;
      const startH = parseInt(asg.startTime.split(":")[0]);
      const endH = parseInt(asg.endTime.split(":")[0]);
      let isNight = false;
      if (asg.shiftCode === "N") {
        isNight = true;
      } else if (endH <= startH) {
        isNight = true;
      } else if (startH >= 22 || startH < 6) {
        isNight = true;
      } else if (endH > 22 || endH <= 6) {
        isNight = true;
      }

      if (isNight) {
        const currentDateMs = getParsedLocalDateMs(asg.date);
        if (lastNightDateMs !== null) {
          const diffDays = Math.round(Math.abs(currentDateMs - lastNightDateMs) / 86400000);
          if (diffDays === 1) {
            consecutiveNights++;
          } else if (diffDays > 1) {
            consecutiveNights = 1;
          }
        } else {
          consecutiveNights = 1;
        }
        lastNightDateMs = currentDateMs;
        if (consecutiveNights > 7) {
          return true;
        }
      }
    }
  }

  return false;
}

/**
 * Dinamičko planiranje iz slobodnog poola (Demand-Based Scheduling)
 */
export function generatePoolSchedule(input: GenerationInput): GenerationResult {
  const {
    startDate,
    endDate,
    employees,
    shiftTypes,
    absences,
    lockedAssignments,
    minDailyRestHours = 12,
    holidays = []
  } = input;

  const activeEmployees = employees.filter(e => e.isActive);
  if (activeEmployees.length === 0) {
    return { assignments: [], violations: [], decisions: [] };
  }

  // 1. Dobij popis svih datuma u periodu
  const startParsed = parseLocalDate(startDate);
  const endParsed = parseLocalDate(endDate);
  const dates: string[] = [];
  let curr = new Date(startParsed);
  while (curr <= endParsed) {
    dates.push(format(curr, "yyyy-MM-dd"));
    curr = addDays(curr, 1);
  }

  const shiftTypesMap = new Map(shiftTypes.map(st => [st.id, st]));
  // Smjene koje trebaju pokrivenost (minRequired > 0)
  const demandShifts = shiftTypes.filter(st => (st.minRequired ?? 0) > 0);

  // Inicijaliziramo odluke (decisions)
  const decisions: AssignmentDecision[] = [];

  // Monte Carlo parametri
  const maxIterations = 30;
  let bestAssignments: TempAssignment[] = [];
  let bestUncoveredCount = Infinity;
  let bestHourStdDev = Infinity;
  let bestDecisions: AssignmentDecision[] = [];

  // Mjesec u kojem generiramo za izračun norme i sati
  const monthKey = startDate.substring(0, 7);

  // Ciljane mjesečne norme za zaposlenike
  const employeeTargets: Record<string, number> = {};
  activeEmployees.forEach(emp => {
    const empAbsences = absences.filter(abs => abs.employeeId === emp.id);
    let vacationDays = 0;
    empAbsences.forEach(abs => {
      if (abs.type === "VACATION") {
        const start = parseLocalDate(abs.startDate);
        const end = parseLocalDate(abs.endDate);
        const c = new Date(start);
        while (c <= end) {
          const day = c.getDay();
          if (day !== 0 && day !== 6) vacationDays++;
          c.setDate(c.getDate() + 1);
        }
      }
    });

    const employeeBaseFund = calculatePeriodWorkHourFund(
      startDate,
      endDate,
      {
        holidays,
        contractHoursWeekly: emp.contractHoursWeekly,
        employmentStartDate: emp.employmentStartDate,
        employmentEndDate: emp.employmentEndDate
      }
    );
    employeeTargets[emp.id] = employeeBaseFund - (vacationDays * 8);
  });

  for (let iter = 0; iter < maxIterations; iter++) {
    // U svakoj iteraciji krećemo s lockedAssignments (koji uključuju i boundary assignments iz prošlog mjeseca)
    const currentAssignments: TempAssignment[] = lockedAssignments.map(a => ({ ...a }));
    const iterDecisions: AssignmentDecision[] = [];
    let uncoveredCount = 0;

    // Prođimo kroz dane
    for (const dateStr of dates) {
      // Za svaki dan, rasporedimo smjene koje imaju potražnju
      // Poredak smjena možemo lagano promiješati kako bismo izbjegli prednost prve smjene u listi
      const shuffledDemandShifts = [...demandShifts];
      if (iter > 0) {
        shuffledDemandShifts.sort(() => Math.random() - 0.5);
      }

      for (const shiftType of shuffledDemandShifts) {
        const minReq = shiftType.minRequired ?? 0;
        
        // Koliko je već pokriveno zaključanim smjenama na taj dan
        const lockedCount = currentAssignments.filter(
          a => a.date === dateStr && a.shiftTypeId === shiftType.id
        ).length;

        let needed = minReq - lockedCount;
        if (needed <= 0) continue;

        // Pokušaj popuniti preostala mjesta
        for (let slot = 0; slot < needed; slot++) {
          const candidates: { employee: EngineEmployee; currentHours: number; score: number }[] = [];

          for (const emp of activeEmployees) {
            // 1. Ako radnik već ima zaključanu ili dodijeljenu smjenu na taj dan, preskoči
            const empCurrentAsgs = currentAssignments.filter(a => a.employeeId === emp.id);
            const hasShift = empCurrentAsgs.some(a => a.date === dateStr);
            if (hasShift) continue;

            // 1b. Provjera odmora nakon noćne smjene (minimalno 40 sati odmora nakon noćne)
            const pastNights = empCurrentAsgs
              .filter(a => a.shiftCode === "N" && a.date < dateStr)
              .sort((a, b) => b.date.localeCompare(a.date));

            if (pastNights.length > 0) {
              const lastNight = pastNights[0];
              const lastNightStart = parseLocalDateTime(lastNight.date, lastNight.startTime);
              let lastNightEnd = parseLocalDateTime(lastNight.date, lastNight.endTime);
              if (lastNightEnd <= lastNightStart) lastNightEnd = addDays(lastNightEnd, 1);

              const currentShiftStart = parseLocalDateTime(dateStr, shiftType.startTime);
              const restHoursAfterNight = (currentShiftStart.getTime() - lastNightEnd.getTime()) / 3600000;
              if (restHoursAfterNight < 40) {
                // Preskačemo jer radnik mora imati barem 48h odmora nakon noćne
                continue;
              }
            }

            // 2. Ako ima odsutnost na taj dan, preskoči
            const shiftStart = parseLocalDateTime(dateStr, shiftType.startTime);
            let shiftEnd = parseLocalDateTime(dateStr, shiftType.endTime);
            if (shiftEnd <= shiftStart) shiftEnd = addDays(shiftEnd, 1);

            const hasAbsence = absences.some(abs => {
              if (abs.employeeId !== emp.id) return false;
              const absStart = parseLocalDate(abs.startDate);
              const absEnd = parseLocalDate(abs.endDate);
              absEnd.setHours(23, 59, 59, 999);
              return shiftStart <= absEnd && shiftEnd > absStart;
            });
            if (hasAbsence) continue;

            // 3. Provjeri ZOR pravila
            const tempAsg: TempAssignment = {
              id: "temp-pool-test",
              employeeId: emp.id,
              employeeName: emp.fullName,
              shiftTypeId: shiftType.id,
              shiftCode: shiftType.code,
              shiftName: shiftType.name,
              startTime: shiftType.startTime,
              endTime: shiftType.endTime,
              date: dateStr,
              locked: false,
              source: "POOL",
              reason: "coverage"
            };

            const hasBlocker = hasZORBlocker(
              empCurrentAsgs,
              tempAsg,
              minDailyRestHours,
              input.ruleOptions
            );

            if (hasBlocker) {
              continue;
            }

            // Radnik je kandidat!
            const empCurrentCurrentMonthAsgs = empCurrentAsgs.filter(a => a.date >= startDate && a.date <= endDate);
            const currentHours = calculateActualHoursFromSegments(empCurrentCurrentMonthAsgs, monthKey);
            
            // Pronađi zadnju odrađenu smjenu prije ovog datuma kako bismo izbjegli monotoniju
            const pastAsgs = empCurrentAsgs
              .filter(a => a.date < dateStr)
              .sort((a, b) => b.date.localeCompare(a.date)); // najnovije prvo

            let shiftTypePenalties = 0;
            if (pastAsgs.length > 0) {
              const lastAsg = pastAsgs[0];
              if (lastAsg.shiftTypeId === shiftType.id) {
                // Penal za ponavljanje iste smjene zaredom
                shiftTypePenalties += 0.45;
              } else {
                // Stimulacija rotacije D -> N i N -> D
                if (
                  (lastAsg.shiftCode === "D" && shiftType.code === "N") ||
                  (lastAsg.shiftCode === "N" && shiftType.code === "D")
                ) {
                  shiftTypePenalties -= 0.15;
                }
              }
            }

            const target = employeeTargets[emp.id] || 160;
            const hourRatio = currentHours / target;
            let randomNoise = 0;
            if (iter > 0) {
              randomNoise = (Math.random() - 0.5) * 0.3;
            }
            const score = hourRatio + shiftTypePenalties + randomNoise;

            candidates.push({ employee: emp, currentHours, score });
          }

          if (candidates.length === 0) {
            uncoveredCount++;
            iterDecisions.push({
              employeeId: "",
              employeeName: "N/A",
              date: dateStr,
              assigned: false,
              explanation: `Nije moguće popuniti smjenu ${shiftType.code} na dan ${dateStr} zbog ZOR ograničenja svih slobodnih radnika.`
            });
            continue;
          }

          candidates.sort((a, b) => a.score - b.score);

          const chosen = candidates[0];
          const newAsg: TempAssignment = {
            id: Math.random().toString(),
            employeeId: chosen.employee.id,
            employeeName: chosen.employee.fullName,
            shiftTypeId: shiftType.id,
            shiftCode: shiftType.code,
            shiftName: shiftType.name,
            startTime: shiftType.startTime,
            endTime: shiftType.endTime,
            date: dateStr,
            locked: false,
            source: "POOL",
            reason: "coverage"
          };

          currentAssignments.push(newAsg);

          iterDecisions.push({
            employeeId: chosen.employee.id,
            employeeName: chosen.employee.fullName,
            date: dateStr,
            assigned: true,
            explanation: `Dodijeljena smjena ${shiftType.code} iz slobodnog poola (trenutni sati: ${chosen.currentHours.toFixed(1)}h / cilj: ${employeeTargets[chosen.employee.id]}h).`
          });
        }
      }
    }

    // Izračunaj standardnu devijaciju sati
    const employeeHours = activeEmployees.map(emp => {
      const empAsgs = currentAssignments.filter(a => a.employeeId === emp.id && a.date >= startDate && a.date <= endDate);
      const hours = calculateActualHoursFromSegments(empAsgs, monthKey);
      const target = employeeTargets[emp.id] || 160;
      return hours - target;
    });

    const avgDeviation = employeeHours.reduce((sum, h) => sum + h, 0) / employeeHours.length;
    const variance = employeeHours.reduce((sum, h) => sum + Math.pow(h - avgDeviation, 2), 0) / employeeHours.length;
    const stdDev = Math.sqrt(variance);

    if (uncoveredCount < bestUncoveredCount || (uncoveredCount === bestUncoveredCount && stdDev < bestHourStdDev)) {
      bestAssignments = currentAssignments;
      bestUncoveredCount = uncoveredCount;
      bestHourStdDev = stdDev;
      bestDecisions = iterDecisions;
    }

    if (uncoveredCount === 0 && stdDev < 5 && iter === 0) {
      break;
    }
  }

  const finalAssignments = bestAssignments.filter(
    a => a.date >= startDate && a.date <= endDate
  );

  const violations = validateSchedule(
    bestAssignments,
    absences,
    minDailyRestHours,
    shiftTypes,
    input.checkShiftCoverage ?? true,
    holidays,
    input.ruleOptions
  );

  return {
    assignments: finalAssignments,
    violations,
    decisions: bestDecisions
  };
}

