"use client";

import React, { useState, useEffect } from "react";
import AppShell from "@/components/layout/AppShell";
import EmptyState from "@/components/ui/empty-state";
import { 
  Calendar as CalendarIcon, 
  Sparkles, 
  AlertTriangle, 
  CheckCircle2, 
  Lock, 
  Unlock,
  Trash2, 
  Edit3, 
  X, 
  Plus, 
  Check, 
  Clock,
  ChevronRight,
  ChevronDown,
  Eye,
  EyeOff,
  Scale,
  Share2,
  Maximize2,
  Minimize2,
  History,
  AlertOctagon,
  Settings,
  MessageSquare,
  ShieldCheck,
  ShieldAlert
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useOrganization } from "@/context/organization-context";
import { 
  getEmployees, 
  getShiftTypes, 
  getAbsences, 
  getOrCreateSchedulePeriod, 
  getShiftAssignments, 
  saveShiftAssignments, 
  toggleAssignmentLock, 
  createManualAssignment, 
  deleteAssignment, 
  publishSchedulePeriod,
  getRotationData,
  getSwapRequests,
  approveEmployeeShiftSwap,
  rejectEmployeeShiftSwap,
  swapShiftsTransaction,
  deleteSchedule,
  createAuditEvent,
  getAuditEvents,
  getOptimizerSettings
} from "@/app/actions/db-actions";

// Import core engine logike
import { 
  generateSchedule, 
  EngineEmployee, 
  EngineShiftType, 
  EngineRotationGroup, 
  EngineRotationMembership,
  balanceScheduleHours,
  calculatePeriodWorkHourFund,
  calculateActualHoursFromSegments
} from "@/lib/scheduling-engine";
import { TempAssignment, TempAbsence, RuleViolation, validateSchedule, RuleOptions } from "@/lib/rules-engine";
import { CROATIAN_HOLIDAYS_2026, CROATIAN_HOLIDAY_NAMES_2026 } from "@/lib/holidays";

const SHIFT_COLORS: { [key: string]: string } = {
  "D": "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
  "N": "bg-indigo-500/10 text-indigo-400 border-indigo-500/20",
  "J": "bg-amber-500/10 text-amber-400 border-amber-500/20",
  "P": "bg-blue-500/10 text-blue-400 border-blue-500/20",
  "D12": "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
  "N12": "bg-indigo-500/10 text-indigo-400 border-indigo-500/20",
  "N5": "bg-indigo-500/10 text-indigo-400 border-indigo-500/20",
  "N7": "bg-indigo-500/10 text-indigo-400 border-indigo-500/20",
  "N4": "bg-indigo-500/10 text-indigo-400 border-indigo-500/20",
  "N8": "bg-indigo-500/10 text-indigo-400 border-indigo-500/20",
  "J8": "bg-amber-500/10 text-amber-400 border-amber-500/20",
  "J7": "bg-amber-500/10 text-amber-400 border-amber-500/20",
  "J6": "bg-amber-500/10 text-amber-400 border-amber-500/20",
  "J5": "bg-amber-500/10 text-amber-400 border-amber-500/20",
  "J4": "bg-amber-500/10 text-amber-400 border-amber-500/20",
  "DAY_OFF": "bg-slate-950/20 text-slate-650 border-slate-900/50"
};

const COLOR_CLASSES: { [key: string]: string } = {
  yellow: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
  indigo: "bg-indigo-500/10 text-indigo-400 border-indigo-500/20",
  amber: "bg-amber-500/10 text-amber-400 border-amber-500/20",
  blue: "bg-blue-500/10 text-blue-400 border-blue-500/20",
  emerald: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  rose: "bg-rose-500/10 text-rose-400 border-rose-500/20",
  purple: "bg-purple-500/10 text-purple-400 border-purple-500/20",
  teal: "bg-teal-500/10 text-teal-400 border-teal-500/20"
};

const getAbsenceCode = (type: string) => {
  const t = type.toUpperCase();
  if (t === "SICK" || t === "BOLOVANJE" || t === "B") return "B";
  if (t === "VACATION" || t === "GODIŠNJI" || t === "GODIŠNJI ODMOR" || t === "G") return "G";
  return "O"; // Ostalo / Other
};

const getPreviousDayShiftType = (
  employeeId: string, 
  prevDateStr: string, 
  rotationMemberships: any[], 
  rotationGroups: any[], 
  shiftTypes: any[]
): any | null => {
  const membership = rotationMemberships.find(m => m.employeeId === employeeId);
  if (!membership) return null;
  
  const group = rotationGroups.find(g => g.id === membership.rotationGroupId || g.id === membership.groupId);
  if (!group || !group.steps || group.steps.length === 0) return null;
  
  const start = new Date(membership.startsOn);
  const target = new Date(prevDateStr);
  const diffDays = Math.round((target.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + group.offsetDays;
  
  const cycleLength = group.cycleLengthDays || 4;
  const cycleIndex = ((diffDays % cycleLength) + cycleLength) % cycleLength;
  const step = group.steps.find((s: any) => s.dayIndex === cycleIndex);
  if (!step || step.isDayOff || step.shiftTypeId === "DAY_OFF") return null;
  
  return shiftTypes.find((s: any) => s.id === step.shiftTypeId) || null;
};

export default function SchedulesPage() {
  const { selectedOrg, selectedPeriod, periods } = useOrganization();
  const orgId = selectedOrg?.id || "demo-org-123";

  const [hasGenerated, setHasGenerated] = useState(false);
  const [assignments, setAssignments] = useState<TempAssignment[]>([]);
  const [violations, setViolations] = useState<RuleViolation[]>([]);
  const [lockedAssignments, setLockedAssignments] = useState<TempAssignment[]>([]);

  // ZOR konfiguracija minimalnog odmora
  const [minDailyRest, setMinDailyRest] = useState<number>(12);

  // Pravilo minimalne pokrivenosti smjena (omogućeno kao opcija da ne hardkodiramo)
  const [checkShiftCoverage, setCheckShiftCoverage] = useState<boolean>(true);

  // Puni zaslon za kalendarski grid
  const [isMaximized, setIsMaximized] = useState(false);

  // Dinamički izračun mjesečnog fonda sati na temelju broja radnih dana u periodu
  const MONTHLY_NORM = calculatePeriodWorkHourFund(
    selectedPeriod.startDate,
    selectedPeriod.endDate,
    { holidays: CROATIAN_HOLIDAYS_2026 }
  );

  // Publish & Audit State
  const [isPublished, setIsPublished] = useState(false);
  const [publishedSnapshot, setPublishedSnapshot] = useState<TempAssignment[]>([]);
  const [isPublishModalOpen, setIsPublishModalOpen] = useState(false);
  const [sendEmails, setSendEmails] = useState(true);

  // Modals & Panels state
  const [isGenerateModalOpen, setIsGenerateModalOpen] = useState(false);
  const [isConflictDrawerOpen, setIsConflictDrawerOpen] = useState(false);
  
  // Overrides state
  const [overriddenViolationIds, setOverriddenViolationIds] = useState<string[]>([]);
  const [overrideReasons, setOverrideReasons] = useState<{ [id: string]: string }>({});
  const [activeOverrideId, setActiveOverrideId] = useState<string | null>(null);
  const [tempOverrideReason, setTempOverrideReason] = useState("");

  // Generator settings
  const [genScope, setGenScope] = useState("ALL");
  const [genRespectLocked, setGenRespectLocked] = useState(true);
  const [genRespectAbsences, setGenRespectAbsences] = useState(true);
  const [genMode, setGenMode] = useState<"FULL" | "SMART">("FULL");
  const [generatorMode, setGeneratorMode] = useState<"ROTATION" | "POOL">("ROTATION");
  const [zorRules, setZorRules] = useState({
    weeklyRest: true,
    weeklyLimit: true,
    referenceAverage: true,
    consecutiveNights: true,
    dailyRest: true,
  });
  const [isZorSettingsOpen, setIsZorSettingsOpen] = useState(false);
  const [regenerateFromDate, setRegenerateFromDate] = useState("");

  // Sinkronizacija početnog datuma za smart regeneraciju s odabranim periodom
  useEffect(() => {
    if (selectedPeriod?.startDate) {
      setRegenerateFromDate(selectedPeriod.startDate);
    }
  }, [selectedPeriod]);

  // Drag and Drop state
  const [draggedAsg, setDraggedAsg] = useState<TempAssignment | null>(null);

  // Edit Shift Drawer states
  const [isEditDrawerOpen, setIsEditDrawerOpen] = useState(false);
  const [shiftMinOverrides, setShiftMinOverrides] = useState<Record<string, number>>({});
  const [selectedCellDate, setSelectedCellDate] = useState("");
  const [selectedCellEmpId, setSelectedCellEmpId] = useState("");
  const [selectedCellEmpName, setSelectedCellEmpName] = useState("");
  const [selectedAsgId, setSelectedAsgId] = useState<string | null>(null);
  
  // Drawer form fields
  const [drawerShiftId, setDrawerShiftId] = useState("");
  const [drawerLocked, setDrawerLocked] = useState(false);

  // ==========================================
  // RESPONSIVE & LAYOUT STATE
  // ==========================================
  const [isRightPanelOpen, setIsRightPanelOpen] = useState(true);
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const [isLegendOpen, setIsLegendOpen] = useState(false);
  const [mobileActiveTab, setMobileActiveTab] = useState<"Dan" | "Zaposlenik" | "Problemi">("Dan");
  const [mobileSelectedDate, setMobileSelectedDate] = useState("");
  const [mobileSelectedEmployeeId, setMobileSelectedEmployeeId] = useState("");

  // Sync mobile selected date when selectedPeriod changes
  useEffect(() => {
    if (selectedPeriod?.startDate) {
      setMobileSelectedDate(selectedPeriod.startDate);
    }
  }, [selectedPeriod]);


  // ==========================================
  // DATABASE QUERIES & MUTATIONS (TanStack)
  // ==========================================

  // 1. Dohvat zaposlenika
  const { data: dbEmployees = [], isLoading: loadingEmployees } = useQuery({
    queryKey: ["employees", orgId],
    queryFn: () => getEmployees(orgId),
    enabled: !!orgId
  });

  const employees: EngineEmployee[] = dbEmployees.map(emp => ({
    id: emp.id,
    fullName: `${emp.firstName} ${emp.lastName}`,
    isActive: emp.isActive,
    contractHoursWeekly: emp.contractHours,
    employmentStartDate: emp.employmentStartDate || undefined,
    employmentEndDate: emp.employmentEndDate || undefined,
  }));

  // 2. Dohvat vrsta smjena
  const { data: dbShiftTypes = [], isLoading: loadingShiftTypes } = useQuery({
    queryKey: ["shiftTypes", orgId],
    queryFn: () => getShiftTypes(orgId),
    enabled: !!orgId
  });

  const shiftTypes: EngineShiftType[] = React.useMemo(() => {
    return dbShiftTypes.map(st => ({
      id: st.id,
      name: st.name,
      code: st.code,
      startTime: st.startTime,
      endTime: st.endTime,
      color: st.color,
      minRequired: checkShiftCoverage 
        ? (shiftMinOverrides[st.id] ?? (st.code === "D" || st.code === "N" ? 3 : 0)) 
        : 0
    }));
  }, [dbShiftTypes, checkShiftCoverage, shiftMinOverrides]);

  const getAssignmentColorClass = React.useCallback((asg: any, displayCode: string): string => {
    if (asg) {
      const st = dbShiftTypes.find((t: any) => t.id === asg.shiftTypeId);
      if (st && st.color && COLOR_CLASSES[st.color]) {
        return COLOR_CLASSES[st.color];
      }
    }
    const code = displayCode || (asg ? asg.shiftCode : "");
    if (SHIFT_COLORS[code]) return SHIFT_COLORS[code];
    if (code.startsWith("J") || code.startsWith("K")) return SHIFT_COLORS.J;
    if (code.startsWith("P")) return SHIFT_COLORS.P;
    if (code.startsWith("D")) return SHIFT_COLORS.D;
    if (code.startsWith("N")) return SHIFT_COLORS.N;
    return SHIFT_COLORS.DAY_OFF;
  }, [dbShiftTypes]);

  // 3. Dohvat odsutnosti
  const { data: dbAbsences = [], isLoading: loadingAbsences } = useQuery({
    queryKey: ["absences", orgId],
    queryFn: () => getAbsences(orgId),
    enabled: !!orgId
  });

  const absences: TempAbsence[] = dbAbsences.map(abs => ({
    id: abs.id,
    employeeId: abs.employeeId,
    startDate: abs.startDate,
    endDate: abs.endDate,
    type: abs.type as "SICK" | "VACATION" | "OTHER"
  }));

  // 4. Dohvat/Kreiranje razdoblja i verzije rasporeda
  const { data: periodData, refetch: refetchPeriod, isLoading: loadingPeriod } = useQuery({
    queryKey: ["schedulePeriod", orgId, selectedPeriod.name],
    queryFn: () => getOrCreateSchedulePeriod(
      orgId,
      selectedPeriod.name,
      selectedPeriod.startDate,
      selectedPeriod.endDate
    ),
    enabled: !!orgId && !!selectedPeriod.name
  });

  const period = periodData?.period;
  const version = periodData?.version;

  // 5. Dohvat turnusa (rotacija)
  const { data: rotationData, isLoading: loadingRotations } = useQuery({
    queryKey: ["rotationData", orgId],
    queryFn: () => getRotationData(orgId),
    enabled: !!orgId
  });

  const rotationGroups: EngineRotationGroup[] = rotationData?.groups || [];
  const rotationMemberships: EngineRotationMembership[] = rotationData?.memberships || [];

  // 6. Dohvat dodijeljenih smjena (Assignments)
  const { data: dbAssignments, refetch: refetchAssignments, isLoading: loadingAssignments } = useQuery({
    queryKey: ["assignments", version?.id],
    queryFn: () => getShiftAssignments(version!.id),
    enabled: !!version?.id
  });

  // 6.b. Dohvat dodijeljenih smjena za PRETHODNO razdoblje (za prijelazne noćne)
  const prevPeriod = periods.find(p => {
    if (!selectedPeriod?.startDate) return false;
    const parts = selectedPeriod.startDate.split("-").map(Number);
    if (parts.length !== 3) return false;
    const currentStart = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    const oneDayBeforeStart = new Date(currentStart.getTime() - 24 * 60 * 60 * 1000);
    const oneDayBeforeStartStr = `${oneDayBeforeStart.getUTCFullYear()}-${String(oneDayBeforeStart.getUTCMonth() + 1).padStart(2, '0')}-${String(oneDayBeforeStart.getUTCDate()).padStart(2, '0')}`;
    return p.endDate === oneDayBeforeStartStr;
  });

  const { data: prevPeriodData } = useQuery({
    queryKey: ["schedulePeriod", orgId, prevPeriod?.name],
    queryFn: () => getOrCreateSchedulePeriod(
      orgId,
      prevPeriod!.name,
      prevPeriod!.startDate,
      prevPeriod!.endDate
    ),
    enabled: !!orgId && !!prevPeriod?.name
  });

  const prevVersion = prevPeriodData?.version;

  const { data: dbPrevAssignments } = useQuery({
    queryKey: ["assignments", prevVersion?.id],
    queryFn: () => getShiftAssignments(prevVersion!.id),
    enabled: !!prevVersion?.id
  });

  // Mapiranje dodjela prethodnog razdoblja koje su blizu granice (zadnja 3 dana)
  const prevMonthBoundaryAssignments = React.useMemo<TempAssignment[]>(() => {
    if (!dbPrevAssignments || !dbEmployees || !dbShiftTypes || !selectedPeriod?.startDate) return [];
    
    const parts = selectedPeriod.startDate.split("-").map(Number);
    if (parts.length !== 3) return [];
    const currentStart = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    const threeDaysBeforeStart = new Date(currentStart.getTime() - 3 * 24 * 60 * 60 * 1000);
    const threeDaysBeforeStartStr = `${threeDaysBeforeStart.getUTCFullYear()}-${String(threeDaysBeforeStart.getUTCMonth() + 1).padStart(2, '0')}-${String(threeDaysBeforeStart.getUTCDate()).padStart(2, '0')}`;

    return dbPrevAssignments
      .filter(asg => asg.date >= threeDaysBeforeStartStr)
      .map(asg => {
        const emp = dbEmployees.find(e => e.id === asg.employeeId);
        const st = dbShiftTypes.find(s => s.id === asg.shiftTypeId);
        
        return {
          id: asg.id,
          employeeId: asg.employeeId,
          employeeName: emp ? `${emp.firstName} ${emp.lastName}` : "Zaposlenik",
          shiftTypeId: asg.shiftTypeId,
          shiftCode: st ? st.code : "D",
          shiftName: st ? st.name : "Dnevna",
          startTime: st ? st.startTime : "07:00",
          endTime: st ? st.endTime : "19:00",
          date: asg.date,
          locked: asg.locked,
          source: asg.source,
          reason: asg.reason ?? undefined
        };
      });
  }, [dbPrevAssignments, dbEmployees, dbShiftTypes, selectedPeriod?.startDate]);

  // 8. Dohvat zahtjeva za zamjenu
  const { data: dbSwapRequests = [], refetch: refetchSwapRequests } = useQuery({
    queryKey: ["swapRequests", orgId],
    queryFn: () => getSwapRequests(orgId),
    enabled: !!orgId
  });

  // 9. Dohvat audit logova iz baze
  const { data: dbAuditLogs = [], refetch: refetchAuditLogs } = useQuery({
    queryKey: ["auditLogs", orgId],
    queryFn: () => getAuditEvents(orgId),
    enabled: !!orgId
  });

  // 10. Dohvat postavki optimizatora
  const { data: optimizerSettingsData } = useQuery({
    queryKey: ["optimizerSettings", orgId],
    queryFn: () => getOptimizerSettings(orgId),
    enabled: !!orgId
  });

  // Sync mobile selected employee when employees list load
  useEffect(() => {
    if (dbEmployees && dbEmployees.length > 0) {
      setMobileSelectedEmployeeId(dbEmployees[0].id);
    }
  }, [dbEmployees]);

  // Mutacija za upis novog audit loga
  const auditMutation = useMutation({
    mutationFn: createAuditEvent,
    onSuccess: () => {
      refetchAuditLogs();
    }
  });

  const assignmentsList = dbAssignments || null;

  // Učitavanje i mapiranje dodjela u React lokalno stanje za grid
  useEffect(() => {
    if (assignmentsList && assignmentsList.length > 0 && dbEmployees.length > 0 && dbShiftTypes.length > 0) {
      const mapped = assignmentsList.map(asg => {
        const emp = dbEmployees.find(e => e.id === asg.employeeId);
        const st = dbShiftTypes.find(s => s.id === asg.shiftTypeId);
        
        return {
          id: asg.id,
          employeeId: asg.employeeId,
          employeeName: emp ? `${emp.firstName} ${emp.lastName}` : "Zaposlenik",
          shiftTypeId: asg.shiftTypeId,
          shiftCode: st ? st.code : "D",
          shiftName: st ? st.name : "Dnevna",
          startTime: st ? st.startTime : "07:00",
          endTime: st ? st.endTime : "19:00",
          date: asg.date,
          locked: asg.locked,
          source: asg.source,
          reason: asg.reason ?? undefined
        };
      });

      setAssignments(mapped);
      setLockedAssignments(mapped.filter(m => m.locked));
      setHasGenerated(true);

      // Pokreni validaciju pravila nad stvarnim smjenama s ekrana
      const combined = [...prevMonthBoundaryAssignments, ...mapped];
      const violations = validateSchedule(
        combined,
        absences,
        minDailyRest,
        shiftTypes,
        checkShiftCoverage,
        CROATIAN_HOLIDAYS_2026
      );
      setViolations(violations.filter(
        v => v.date >= selectedPeriod.startDate && v.date <= selectedPeriod.endDate
      ));
    } else {
      // Spriječi beskonačni re-render petlju provjerom stanja
      setAssignments(prev => prev.length > 0 ? [] : prev);
      setLockedAssignments(prev => prev.length > 0 ? [] : prev);
      setHasGenerated(prev => prev ? false : prev);
      setViolations(prev => prev.length > 0 ? [] : prev);
    }
  }, [assignmentsList, dbEmployees, dbShiftTypes, selectedPeriod, prevMonthBoundaryAssignments]);

  // Usklađivanje statusa objave razdoblja
  useEffect(() => {
    if (period) {
      setIsPublished(period.status === "PUBLISHED");
    }
  }, [period]);

  // Set default drawer shift type when shiftTypes load
  useEffect(() => {
    if (shiftTypes.length > 0 && !drawerShiftId) {
      setDrawerShiftId(shiftTypes[0].id);
    }
  }, [shiftTypes]);

  // Praznici i blagdani u tekućem mjesecu za prikaz
  const holidaysInMonth = React.useMemo(() => {
    if (!selectedPeriod?.startDate) return [];
    const monthPrefix = selectedPeriod.startDate.substring(0, 7); // "YYYY-MM"
    return CROATIAN_HOLIDAYS_2026.filter(h => h.startsWith(monthPrefix)).map(h => ({
      dateStr: h,
      name: CROATIAN_HOLIDAY_NAMES_2026[h] || "Praznik"
    }));
  }, [selectedPeriod?.startDate]);

  // Stvarni broj dana u odabranom periodu (28-31, ne hardkodirano 30)
  const daysInPeriod = (() => {
    const start = new Date(selectedPeriod.startDate);
    const end = new Date(selectedPeriod.endDate);
    const dayCount = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
    return Array.from({ length: dayCount }, (_, i) => {
      const d = new Date(start);
      d.setDate(d.getDate() + i);
      return {
        dateStr: d.toISOString().split("T")[0],
        dayLabel: d.toLocaleDateString("hr-HR", { weekday: "short" }),
        dayNum: d.getDate()
      };
    });
  })();

  const calculateAbsenceHours = (empId: string) => {
    let count = 0;
    daysInPeriod.forEach((day) => {
      const isWeekend = day.dayLabel === "sub" || day.dayLabel === "ned";
      if (isWeekend) return;

      const hasAbs = absences.some((abs) => {
        const start = new Date(abs.startDate);
        const end = new Date(abs.endDate);
        const cellD = new Date(day.dateStr);
        return abs.employeeId === empId && cellD >= start && cellD <= end;
      });

      if (hasAbs) {
        count += 8;
      }
    });
    return count;
  };

  const calculatePlannedHours = (empId: string) => {
    const empAsgs = assignments.filter(a => a.employeeId === empId && a.shiftCode !== "DAY_OFF");
    const prevEmpAsgs = prevMonthBoundaryAssignments.filter(a => a.employeeId === empId && a.shiftCode !== "DAY_OFF");
    const combined = [...prevEmpAsgs, ...empAsgs];
    // Koristi segmente za ispravan izračun sati (poštuje granice mjeseca)
    const monthKey = selectedPeriod.startDate.substring(0, 7); // "YYYY-MM"
    return calculateActualHoursFromSegments(combined, monthKey);
  };

  // Log audit events to database
  const addAuditLog = (text: string, actionCode: string = "SCHEDULE_ACTION", entityType: string = "SchedulePeriod", entityId?: string) => {
    auditMutation.mutate({
      organizationId: orgId,
      action: actionCode,
      entityType,
      entityId: entityId || undefined,
      detailsJson: { message: text }
    });
  };

  // Glavna funkcija za automatsko generiranje rasporeda i perzistenciju
  const handleAutoGenerate = async () => {
    if (!version) return;

    // Ako je odabrana smart regeneracija, u memoriji zamrzni sve smjene prije odabranog datuma
    let finalLockedAssignments = [...lockedAssignments];
    if (genMode === "SMART" && regenerateFromDate) {
      const frozen = assignments.filter(a => a.date < regenerateFromDate);
      // Spajanje bez dupliranja
      finalLockedAssignments = [
        ...finalLockedAssignments,
        ...frozen.filter(f => !finalLockedAssignments.some(l => l.employeeId === f.employeeId && l.date === f.date))
      ];
    }

    const ruleOpts: RuleOptions = {
      checkWeeklyRest: zorRules.weeklyRest,
      checkWeeklyLimit: zorRules.weeklyLimit,
      checkReferenceAverage: zorRules.referenceAverage,
      checkConsecutiveNights: zorRules.consecutiveNights,
      checkDailyRest: zorRules.dailyRest,
    };

    // Pri automatskom generiranju uvijek koristimo stvarne ciljeve pokrivenosti (ignorirajući checkShiftCoverage gumb)
    // kako bi generator i inicijalni balancer znali koje smjene moraju popuniti.
    const generatorShiftTypes = dbShiftTypes.map(st => ({
      id: st.id,
      name: st.name,
      code: st.code,
      startTime: st.startTime,
      endTime: st.endTime,
      color: st.color,
      minRequired: shiftMinOverrides[st.id] ?? (st.code === "D" || st.code === "N" ? 3 : 0)
    }));

    const result = generateSchedule({
      startDate: selectedPeriod.startDate,
      endDate: selectedPeriod.endDate,
      employees: genScope === "ALL" ? employees : employees.slice(0, 8),
      shiftTypes: generatorShiftTypes,
      groups: rotationGroups,
      memberships: rotationMemberships,
      absences: genRespectAbsences ? absences : [],
      lockedAssignments: genRespectLocked 
        ? [...prevMonthBoundaryAssignments, ...finalLockedAssignments] 
        : prevMonthBoundaryAssignments,
      minDailyRestHours: minDailyRest,
      checkShiftCoverage: true, // Uvijek validiraj pokrivenost unutar samog generatora da se ispravno popune mjesta
      holidays: CROATIAN_HOLIDAYS_2026,
      generatorMode: generatorMode,
      ruleOptions: ruleOpts
    });

    // Automatski uravnoteži sate koristeći ZOR optimizator odmah pri generiranju
    const balancedResult = balanceScheduleHours(
      [...prevMonthBoundaryAssignments, ...result.assignments],
      genRespectAbsences ? absences : [],
      generatorShiftTypes,
      genScope === "ALL" ? employees : employees.slice(0, 8),
      minDailyRest,
      MONTHLY_NORM,
      CROATIAN_HOLIDAYS_2026,
      genMode === "SMART" ? regenerateFromDate : undefined,
      optimizerSettingsData?.weights,
      ruleOpts
    );

    // Spremi samo one smjene koje pripadaju tekućem mjesecu
    const onlyCurrentMonthBalanced = balancedResult.balancedAssignments.filter(
      a => a.date >= selectedPeriod.startDate && a.date <= selectedPeriod.endDate
    );

    // Spremi sve generirane i uravnotežene smjene u bazu (ako je smart, brišemo i spremamo samo od regenerateFromDate)
    await saveShiftAssignments(
      version.id,
      orgId,
      onlyCurrentMonthBalanced.map(a => ({
        employeeId: a.employeeId,
        date: a.date,
        shiftTypeId: a.shiftTypeId,
        locked: !!a.locked,
        source: a.source,
        reason: a.reason
      })),
      CROATIAN_HOLIDAYS_2026,
      genMode === "SMART" ? regenerateFromDate : undefined
    );

    refetchAssignments();
    
    setOverriddenViolationIds([]); 
    setOverrideReasons({});
    setHasGenerated(true);
    setIsGenerateModalOpen(false);
    setIsPublished(false); // Resetira se status objave u UI
    
    if (genMode === "SMART" && regenerateFromDate) {
      addAuditLog(`Pametno regeneriran raspored od datuma ${regenerateFromDate} za razdoblje ${selectedPeriod.name}.`);
    } else {
      addAuditLog(`Automatski generiran raspored za razdoblje ${selectedPeriod.name}.`);
    }
  };

  // Funkcija za automatsko preraspoređivanje i uravnoteženje sati (ZOR)
  const handleBalanceHours = async () => {
    if (!version || assignments.length === 0) return;

    const combined = [...prevMonthBoundaryAssignments, ...assignments];

    const ruleOpts: RuleOptions = {
      checkWeeklyRest: zorRules.weeklyRest,
      checkWeeklyLimit: zorRules.weeklyLimit,
      checkReferenceAverage: zorRules.referenceAverage,
      checkConsecutiveNights: zorRules.consecutiveNights,
      checkDailyRest: zorRules.dailyRest,
    };

    const result = balanceScheduleHours(
      combined,
      absences,
      shiftTypes,
      employees,
      minDailyRest,
      MONTHLY_NORM,
      CROATIAN_HOLIDAYS_2026,
      undefined,
      optimizerSettingsData?.weights,
      ruleOpts
    );

    if (result.swapCount === 0) {
      alert("Raspored je već maksimalno uravnotežen prema zadanim ZOR pravilima!");
      return;
    }

    const onlyCurrent = result.balancedAssignments.filter(
      a => a.date >= selectedPeriod.startDate && a.date <= selectedPeriod.endDate
    );

    // Spremi uravnotežene smjene u bazu
    await saveShiftAssignments(version.id, orgId, onlyCurrent.map(a => ({
      employeeId: a.employeeId,
      date: a.date,
      shiftTypeId: a.shiftTypeId,
      locked: !!a.locked,
      source: a.source,
      reason: a.reason
    })), CROATIAN_HOLIDAYS_2026);

    // Osvježi sve podatke
    refetchAssignments();

    addAuditLog(`Automatski uravnoteženi sati (ZOR preraspodjela). Napravljeno je ${result.swapCount} sukladnih zamjena.`);
    alert(`Uspješno preraspoređeno ${result.swapCount} smjena! Sati su ujednačeni i usklađeni sa ZOR-om.`);
  };

  // Funkcija za brisanje rasporeda
  const handleDeleteSchedule = async () => {
    if (!version || assignments.length === 0) return;
    
    const hasLocked = assignments.some(a => a.locked);
    let mode: "ALL" | "GENERATED_ONLY" = "ALL";
    
    if (hasLocked) {
      const deleteAll = confirm(
        "Raspored sadrži zaključane smjene.\n\n" +
        "Želite li obrisati APSOLUTNO SVE smjene (uključujući i zaključane)?\n\n" +
        "OK = Obriši apsolutno sve smjene\n" +
        "Cancel = Obriši samo generirane smjene (zadrži zaključane)"
      );
      if (deleteAll) {
        mode = "ALL";
      } else {
        const keepLocked = confirm(
          "Želite li obrisati samo generirane smjene (zadržati zaključane)?"
        );
        if (!keepLocked) return; // Odustao
        mode = "GENERATED_ONLY";
      }
    } else {
      if (!confirm("Jeste li sigurni da želite obrisati cijeli raspored?")) return;
    }

    const result = await deleteSchedule(version.id, mode);
    
    refetchAssignments();
    
    addAuditLog(`Obrisan raspored (${mode === "ALL" ? "sve smjene" : "samo generirane"}). Obrisano ${result.deletedCount} smjena.`);
    alert(`Obrisano ${result.deletedCount} smjena.`);
  };

  // Ponovno pokreni validator kod promjena postavki ZOR-a
  const runValidatorOnChanges = (currentAsgs: TempAssignment[]) => {
    const combined = [...prevMonthBoundaryAssignments, ...currentAsgs];
    const violations = validateSchedule(
      combined,
      absences,
      minDailyRest,
      shiftTypes,
      checkShiftCoverage,
      CROATIAN_HOLIDAYS_2026,
      {
        checkWeeklyRest: zorRules.weeklyRest,
        checkWeeklyLimit: zorRules.weeklyLimit,
        checkReferenceAverage: zorRules.referenceAverage,
        checkConsecutiveNights: zorRules.consecutiveNights,
        checkDailyRest: zorRules.dailyRest,
      }
    );
    // Filtriramo samo one prekršaje koji se odnose na dane u tekućem mjesecu
    const currentViolations = violations.filter(
      v => v.date >= selectedPeriod.startDate && v.date <= selectedPeriod.endDate
    );
    setViolations(currentViolations);
  };

  // Okidač za validator kad se promijene postavke ZOR-a ili pokrivenosti
  useEffect(() => {
    runValidatorOnChanges(assignments);
  }, [minDailyRest, checkShiftCoverage, prevMonthBoundaryAssignments, zorRules]);

  // Otvaranje drawer-a za dodavanje/uređivanje smjene u ćeliji
  const handleCellClick = (dateStr: string, empId: string, empName: string) => {
    const existing = assignments.find(a => a.employeeId === empId && a.date === dateStr);
    
    setSelectedCellDate(dateStr);
    setSelectedCellEmpId(empId);
    setSelectedCellEmpName(empName);

    if (existing) {
      setSelectedAsgId(existing.id);
      setDrawerShiftId(existing.shiftTypeId);
      setDrawerLocked(existing.locked || false);
    } else {
      setSelectedAsgId(null);
      setDrawerShiftId(shiftTypes[0]?.id || "");
      setDrawerLocked(true);
    }

    setIsEditDrawerOpen(true);
  };

  // Spremanje izmjena iz Drawera
  const handleSaveDrawer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!version) return;

    const isDayOff = drawerShiftId === "DAY_OFF";
    const shift = shiftTypes.find(s => s.id === drawerShiftId);
    if (!shift && !isDayOff) return;

    // Upis u bazu
    await createManualAssignment({
      organizationId: orgId,
      scheduleVersionId: version.id,
      employeeId: selectedCellEmpId,
      shiftTypeId: drawerShiftId,
      date: selectedCellDate,
      locked: drawerLocked
    });

    refetchAssignments();
    setIsEditDrawerOpen(false);
    addAuditLog(`Ručna izmjena smjene za ${selectedCellEmpName} na dan ${selectedCellDate} (${isDayOff ? "Slobodno" : shift!.code}).`);
  };

  // Brisanje smjene iz Drawera
  const handleDeleteShift = async () => {
    if (!selectedAsgId) return;

    if (confirm("Jeste li sigurni da želite ukloniti ovu smjenu?")) {
      await deleteAssignment(selectedAsgId);
      refetchAssignments();
      setIsEditDrawerOpen(false);
      addAuditLog(`Obrisana smjena za ${selectedCellEmpName} na dan ${selectedCellDate}.`);
    }
  };

  // Drag-and-Drop mehanizam s auto-saveom
  const handleDragStart = (asg: TempAssignment) => {
    setDraggedAsg(asg);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = async (targetDate: string, targetEmpId: string, targetEmpName: string) => {
    if (!draggedAsg || !version) return;

    const targetHasAsg = assignments.some(a => a.employeeId === targetEmpId && a.date === targetDate);
    if (targetHasAsg) {
      alert("Ciljani zaposlenik već ima dodijeljenu smjenu na taj dan!");
      setDraggedAsg(null);
      return;
    }

    // 1. Upiši novu smjenu na ciljano mjesto (automatski zaključanu)
    await createManualAssignment({
      organizationId: orgId,
      scheduleVersionId: version.id,
      employeeId: targetEmpId,
      shiftTypeId: draggedAsg.shiftTypeId,
      date: targetDate,
      locked: true
    });

    // 2. Obriši staru smjenu s izvorišnog mjesta
    await deleteAssignment(draggedAsg.id);

    refetchAssignments();
    setDraggedAsg(null);
    addAuditLog(`Drag & Drop premještanje smjene ${draggedAsg.shiftCode} od radnika ${draggedAsg.employeeName} na ${targetEmpName} (${targetDate}).`);
  };

  // Mehanizam rješavanja konflikata (Override)
  const openOverrideForm = (violationId: string) => {
    setActiveOverrideId(violationId);
    setTempOverrideReason("");
  };

  const handleSaveOverride = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOverrideId || !tempOverrideReason.trim()) return;

    setOverriddenViolationIds([...overriddenViolationIds, activeOverrideId]);
    setOverrideReasons({
      ...overrideReasons,
      [activeOverrideId]: tempOverrideReason.trim()
    });

    const v = violations.find(vi => vi.id === activeOverrideId);
    addAuditLog(`Odobreno premoštenje pravila (${v?.ruleKey}) za ${v?.employeeName} na dan ${v?.date}. Razlog: "${tempOverrideReason.trim()}".`);

    setActiveOverrideId(null);
    setTempOverrideReason("");
  };

  // Jump to cell akcija iz Conflict Drawera
  const handleJumpToCell = (date: string, employeeId: string, employeeName: string) => {
    setIsConflictDrawerOpen(false);
    setTimeout(() => {
      handleCellClick(date, employeeId, employeeName);
    }, 150);
  };

  // Funkcija za konačnu objavu rasporeda
  const handleConfirmPublish = async () => {
    if (!period) return;
    await publishSchedulePeriod(period.id);
    refetchPeriod();
    setIsPublishModalOpen(false);
    addAuditLog(`Raspored za razdoblje ${selectedPeriod.name} je USPJEŠNO OBJAVLJEN. ${sendEmails ? "E-mail obavijesti su poslane." : "Bez slanja e-mailova."}`);
  };

  // Filtrirani preostali konflikti koji nisu odobreni/overridden
  const activeViolations = violations.filter(v => !overriddenViolationIds.includes(v.id));
  const hasErrors = activeViolations.some(v => v.severity === "ERROR");

  const isLoading = loadingEmployees || loadingShiftTypes || loadingAbsences || loadingPeriod || loadingRotations || loadingAssignments ||
    (dbAssignments && dbAssignments.length > 0 && !hasGenerated);

  if (isLoading) {
    return (
      <AppShell>
        <div className="flex items-center justify-center h-full min-h-[60vh]">
          <div className="flex flex-col items-center gap-4">
            <div className="w-12 h-12 rounded-full border-4 border-indigo-500/10 border-t-indigo-500 animate-spin" />
            <p className="text-slate-400 text-sm font-semibold tracking-wider animate-pulse">Učitavanje rasporeda i pravila...</p>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="p-4 md:p-8 h-full flex flex-col font-sans">
        
        {/* ==========================================
            DESKTOP LAYOUT
        ========================================== */}
        <div className={`${isMaximized ? "flex" : "hidden md:flex"} flex-col flex-1 min-h-0`}>
          <div className="flex flex-col gap-3 mb-5 flex-shrink-0">
          <div className="flex-shrink-0">
            <h1 className="text-xl md:text-2xl font-black text-slate-100 flex items-center gap-3 whitespace-nowrap">
              <CalendarIcon className="w-7 h-7 text-indigo-500 flex-shrink-0" />
              <span>Raspored Smjena</span>
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Rule Config: Dnevni odmor */}
            <div className="h-9 flex items-center gap-1 bg-slate-900 border border-slate-800 rounded-xl p-1 text-xs">
              <span className="text-slate-500 px-2 font-semibold">Dnevni odmor:</span>
              <button
                onClick={() => setMinDailyRest(11)}
                className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                  minDailyRest === 11 
                    ? "bg-indigo-600 text-white shadow" 
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                11h
              </button>
              <button
                onClick={() => setMinDailyRest(12)}
                className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                  minDailyRest === 12 
                    ? "bg-indigo-600 text-white shadow" 
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                12h
              </button>
            </div>

            {/* Rule Config: Min. pokrivenost */}
            <div className="h-9 flex items-center gap-1 bg-slate-900 border border-slate-800 rounded-xl p-1 text-xs">
              <span className="text-slate-500 px-2 font-semibold">Min. pokrivenost:</span>
              <button
                onClick={() => {
                  setCheckShiftCoverage(true);
                  addAuditLog("Uključeno pravilo minimalne pokrivenosti smjena.");
                }}
                className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                  checkShiftCoverage 
                    ? "bg-indigo-600 text-white shadow" 
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Uklj.
              </button>
              <button
                onClick={() => {
                  setCheckShiftCoverage(false);
                  addAuditLog("Isključeno pravilo minimalne pokrivenosti smjena.");
                }}
                className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                  !checkShiftCoverage 
                    ? "bg-indigo-600 text-white shadow" 
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Isklj.
              </button>
            </div>

            {/* Rule Config: ZOR Toggles Popover */}
            <div className="relative">
              <Button
                onClick={() => setIsZorSettingsOpen(!isZorSettingsOpen)}
                className="h-9 bg-slate-900 border border-slate-800 hover:border-slate-700 hover:bg-slate-800 text-slate-355 font-bold px-3 rounded-xl flex items-center gap-1.5 text-xs shadow-md cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 text-indigo-400" />
                ZOR Pravila
                <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
              </Button>
              {isZorSettingsOpen && (
                <>
                  <div className="fixed inset-0 z-20" onClick={() => setIsZorSettingsOpen(false)} />
                  <div className="absolute right-0 mt-2 w-72 bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl z-30 p-4 space-y-3.5 text-xs text-slate-300">
                    <h4 className="font-bold text-slate-200 border-b border-slate-850 pb-2 flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4 text-indigo-400" />
                      Aktivna ZOR Pravila
                    </h4>
                    <div className="space-y-3">
                      <label className="flex items-center justify-between p-2 hover:bg-slate-850/50 rounded-xl cursor-pointer transition-colors">
                        <span className="font-semibold text-slate-250">Dnevni odmor (12h)</span>
                        <input
                          type="checkbox"
                          checked={zorRules.dailyRest}
                          onChange={(e) => {
                            setZorRules(prev => ({ ...prev, dailyRest: e.target.checked }));
                            addAuditLog(`${e.target.checked ? 'Uključena' : 'Isključena'} provjera minimalnog dnevnog odmora.`);
                          }}
                          className="h-4.5 w-4.5 rounded bg-slate-950 border-slate-800 text-indigo-600 focus:ring-indigo-500/20 transition-all"
                        />
                      </label>
                      <label className="flex items-center justify-between p-2 hover:bg-slate-850/50 rounded-xl cursor-pointer transition-colors">
                        <span className="font-semibold text-slate-250">Tjedni odmor (min. 24h)</span>
                        <input
                          type="checkbox"
                          checked={zorRules.weeklyRest}
                          onChange={(e) => {
                            setZorRules(prev => ({ ...prev, weeklyRest: e.target.checked }));
                            addAuditLog(`${e.target.checked ? 'Uključena' : 'Isključena'} provjera tjednog odmora.`);
                          }}
                          className="h-4.5 w-4.5 rounded bg-slate-950 border-slate-800 text-indigo-600 focus:ring-indigo-500/20 transition-all"
                        />
                      </label>
                      <label className="flex items-center justify-between p-2 hover:bg-slate-850/50 rounded-xl cursor-pointer transition-colors">
                        <span className="font-semibold text-slate-250">Tjedni limit rada (50h)</span>
                        <input
                          type="checkbox"
                          checked={zorRules.weeklyLimit}
                          onChange={(e) => {
                            setZorRules(prev => ({ ...prev, weeklyLimit: e.target.checked }));
                            addAuditLog(`${e.target.checked ? 'Uključena' : 'Isključena'} provjera tjednog limita od 50h.`);
                          }}
                          className="h-4.5 w-4.5 rounded bg-slate-950 border-slate-800 text-indigo-600 focus:ring-indigo-500/20 transition-all"
                        />
                      </label>
                      <label className="flex items-center justify-between p-2 hover:bg-slate-850/50 rounded-xl cursor-pointer transition-colors">
                        <span className="font-semibold text-slate-250">Referentni prosjek (48h)</span>
                        <input
                          type="checkbox"
                          checked={zorRules.referenceAverage}
                          onChange={(e) => {
                            setZorRules(prev => ({ ...prev, referenceAverage: e.target.checked }));
                            addAuditLog(`${e.target.checked ? 'Uključena' : 'Isključena'} provjera referentnog tjednog prosjeka.`);
                          }}
                          className="h-4.5 w-4.5 rounded bg-slate-950 border-slate-800 text-indigo-600 focus:ring-indigo-500/20 transition-all"
                        />
                      </label>
                      <label className="flex items-center justify-between p-2 hover:bg-slate-850/50 rounded-xl cursor-pointer transition-colors">
                        <span className="font-semibold text-slate-250">Uzastopne noćne (max 7)</span>
                        <input
                          type="checkbox"
                          checked={zorRules.consecutiveNights}
                          onChange={(e) => {
                            setZorRules(prev => ({ ...prev, consecutiveNights: e.target.checked }));
                            addAuditLog(`${e.target.checked ? 'Uključena' : 'Isključena'} provjera uzastopnih noćnih smjena.`);
                          }}
                          className="h-4.5 w-4.5 rounded bg-slate-950 border-slate-800 text-indigo-600 focus:ring-indigo-500/20 transition-all"
                        />
                      </label>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Legenda smjena Popover */}
            <div className="relative">
              <Button
                onClick={() => setIsLegendOpen(!isLegendOpen)}
                className="h-9 bg-slate-900 border border-slate-800 hover:border-slate-700 hover:bg-slate-800 text-slate-350 font-bold px-3 rounded-xl flex items-center gap-1.5 text-xs shadow-md"
              >
                <Settings className="w-4 h-4 text-indigo-400" />
                Legenda smjena
              </Button>
              {isLegendOpen && (
                <>
                  <div className="fixed inset-0 z-20" onClick={() => setIsLegendOpen(false)} />
                  <div className="absolute right-0 mt-2 w-64 bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl z-30 p-4 space-y-3 text-xs text-slate-300">
                    <h4 className="font-bold text-slate-200 border-b border-slate-850 pb-2">Legenda Oznaka Smjena</h4>
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <span className="w-8 text-center font-bold px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-400 border-blue-500/20 text-[10px]">D12</span>
                        <span>Dnevna smjena (12h, 07:00-19:00)</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="w-8 text-center font-bold px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-400 border-indigo-500/20 text-[10px]">N12</span>
                        <span>Noćna smjena (12h, 19:00-07:00)</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="w-8 text-center font-bold px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 border-amber-500/20 text-[10px]">J8</span>
                        <span>Dopunska smjena (8h, 08:00-16:00)</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="w-8 text-center font-bold px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 border-amber-500/20 text-[10px]">J4-J7</span>
                        <span>Dopunske jutarnje smjene (4h do 7h)</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="w-8 text-center font-bold px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700 text-[10px]">S</span>
                        <span>Slobodan dan (Day Off)</span>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Collapsible Panel Toggle */}
            {hasGenerated && (
              <Button
                onClick={() => setIsRightPanelOpen(!isRightPanelOpen)}
                className="h-9 bg-slate-900 border border-slate-800 hover:border-slate-700 hover:bg-slate-800 text-slate-350 font-bold px-3 rounded-xl flex items-center gap-1.5 text-xs shadow-md"
              >
                {isRightPanelOpen ? (
                  <>
                    <EyeOff className="w-4 h-4 text-slate-400" />
                    Sakrij aktivnosti
                  </>
                ) : (
                  <>
                    <Eye className="w-4 h-4 text-indigo-400" />
                    Prikaži aktivnosti
                  </>
                )}
              </Button>
            )}

            {/* Puni zaslon */}
            {!isMaximized && (
              <Button
                onClick={() => setIsMaximized(true)}
                className="h-9 bg-slate-900 border border-slate-800 hover:border-slate-700 hover:bg-slate-800 text-slate-300 font-bold px-3 rounded-xl flex items-center gap-1.5 text-xs shadow-md cursor-pointer hover:scale-[1.01] transition-transform"
              >
                <Maximize2 className="w-4 h-4 text-indigo-400" />
                Puni zaslon
              </Button>
            )}

            {/* Primary Action: Objavi */}
            {hasGenerated && (
              <Button
                onClick={() => setIsPublishModalOpen(true)}
                className={`h-9 text-white font-bold px-3.5 rounded-xl text-xs shadow-lg transition-transform hover:scale-[1.01] ${
                  isPublished 
                    ? "bg-slate-800 border border-slate-750 hover:bg-slate-750 text-slate-300 shadow-slate-900/50" 
                    : "bg-emerald-600 hover:bg-emerald-500 shadow-emerald-600/10"
                }`}
              >
                <Share2 className="w-4 h-4 mr-1.5 inline-block" />
                {isPublished ? "Ažuriraj objavu" : "Objavi raspored"}
              </Button>
            )}

            {/* Generate Button / dropdown trigger */}
            {!hasGenerated ? (
              <Button
                onClick={() => setIsGenerateModalOpen(true)}
                className="h-9 bg-indigo-600 hover:bg-indigo-500 text-white font-bold px-3.5 rounded-xl flex items-center gap-2 text-xs shadow-lg shadow-indigo-600/10 hover:scale-[1.01] transition-transform"
              >
                <Sparkles className="w-4 h-4 text-yellow-400" />
                Automatski generiraj
              </Button>
            ) : (
              /* Više Actions Dropdown Menu */
              <div className="relative">
                <Button
                  onClick={() => setIsMoreMenuOpen(!isMoreMenuOpen)}
                  className="h-9 bg-slate-900 border border-slate-800 hover:border-slate-700 hover:bg-slate-800 text-slate-300 font-bold px-3 rounded-xl flex items-center gap-1.5 text-xs shadow-md"
                >
                  <span>Više</span>
                  <ChevronDown className="w-4 h-4 text-slate-500" />
                </Button>
                
                {isMoreMenuOpen && (
                  <>
                    <div className="fixed inset-0 z-20" onClick={() => setIsMoreMenuOpen(false)} />
                    <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl z-30 overflow-hidden py-1.5 text-xs font-semibold">
                      <button
                        onClick={() => {
                          setIsMoreMenuOpen(false);
                          handleBalanceHours();
                        }}
                        className="w-full text-left px-4 py-2.5 hover:bg-slate-850 transition-colors flex items-center gap-2 text-slate-200"
                      >
                        <Scale className="w-4 h-4 text-emerald-400" />
                        Uravnoteži sate (ZOR)
                      </button>
                      <button
                        onClick={() => {
                          setIsMoreMenuOpen(false);
                          setIsGenerateModalOpen(true);
                        }}
                        className="w-full text-left px-4 py-2.5 hover:bg-slate-855 transition-colors flex items-center gap-2 text-slate-200"
                      >
                        <Sparkles className="w-4 h-4 text-yellow-400" />
                        Regeneriraj raspored
                      </button>
                      <div className="border-t border-slate-800/80 my-1" />
                      <button
                        onClick={() => {
                          setIsMoreMenuOpen(false);
                          handleDeleteSchedule();
                        }}
                        className="w-full text-left px-4 py-2.5 hover:bg-red-500/10 text-red-400 hover:text-red-300 transition-colors flex items-center gap-2"
                      >
                        <Trash2 className="w-4 h-4 text-red-400" />
                        Obriši raspored
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Violations Summary Banner */}
        {hasGenerated && (
          <div className={`p-4 rounded-2xl mb-6 border flex flex-col md:flex-row md:items-center justify-between gap-4 backdrop-blur shadow-lg transition-all duration-300 ${
            activeViolations.length > 0 
              ? "bg-amber-500/5 border-amber-500/10 text-amber-300" 
              : "bg-emerald-500/5 border-emerald-500/10 text-emerald-400"
          }`}>
            <div className="flex items-center gap-3">
              {activeViolations.length > 0 ? (
                <AlertTriangle className="w-5 h-5 text-amber-500 flex-shrink-0" />
              ) : (
                <CheckCircle2 className="w-5 h-5 text-emerald-500 flex-shrink-0" />
              )}
              <div>
                <p className="font-bold text-sm">
                  {activeViolations.length > 0 
                    ? `Pronađeno je ${activeViolations.length} aktivnih prekršaja pravila!`
                    : "Raspored nema pronađenih konflikata prema trenutno konfiguriranim pravilima."}
                </p>
                <p className="text-xs text-slate-450 mt-0.5 leading-relaxed">
                  Provjera sukladnosti prema Zakonu o radu (preklapanja, godišnji/bolovanja, minimalni dnevni odmor {minDailyRest}h).
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              {activeViolations.length === 0 && (
                <span className="text-[10px] font-bold uppercase px-2.5 py-2.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  Usklađeno
                </span>
              )}
              <Button
                onClick={() => setIsConflictDrawerOpen(true)}
                className={`font-bold px-4 py-2.5 rounded-xl text-[10px] uppercase shadow-lg transition-transform hover:scale-[1.01] cursor-pointer flex-shrink-0 ${
                  activeViolations.length > 0
                    ? "bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-amber-500/10"
                    : "bg-slate-800 border border-slate-750 hover:bg-slate-750 text-slate-300 shadow-slate-900/50"
                }`}
              >
                {activeViolations.length > 0 ? "Pregledaj konflikte" : "Postavke pravila"}
              </Button>
            </div>
          </div>
        )}

        {/* Main Content Split: Left (Grid), Right (Optional Audit logs) */}
        {!hasGenerated ? (
          <div className="flex-1 flex flex-col justify-center py-12">
            <EmptyState
              title="Raspored nije generiran"
              description="Kliknite gumb iznad za automatsko generiranje rasporeda na temelju turnusnih rotacija i provjeru hrvatskih zakonskih propisa."
              icon={CalendarIcon}
              actionText="Generiraj raspored"
              onActionClick={() => setIsGenerateModalOpen(true)}
            />
          </div>
        ) : (
          <div className="flex-1 grid grid-cols-1 lg:grid-cols-4 gap-6 min-h-0">
            {/* Calendar Grid (3 Columns or full) */}
            <div className={`flex flex-col min-h-0 min-w-0 ${
              isMaximized 
                ? "fixed inset-0 z-40 bg-slate-950 p-6 w-screen h-screen flex flex-col overflow-hidden" 
                : isRightPanelOpen ? "lg:col-span-3" : "lg:col-span-4"
            }`}>
              {isMaximized && (
                <div className="flex flex-col gap-2 mb-4 flex-shrink-0 animate-in fade-in slide-in-from-top-4 duration-200">
                  <div className="flex items-center justify-between bg-slate-900/40 border border-slate-800 p-4 rounded-2xl">
                    <div>
                      <h2 className="text-md md:text-lg font-black text-slate-100 flex items-center gap-2">
                        <CalendarIcon className="w-5 h-5 text-indigo-500" />
                        Raspored: Vatrogasci (Puni zaslon)
                      </h2>
                    </div>
                    <div className="flex items-center gap-3">
                      <Button
                        onClick={() => setIsMaximized(false)}
                        className="bg-slate-800 border border-slate-750 hover:bg-slate-700 text-slate-200 font-bold px-4 py-2 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer shadow-lg"
                      >
                        <Minimize2 className="w-4 h-4 text-indigo-400" />
                        Zatvori puni zaslon
                      </Button>
                    </div>
                  </div>
                  {/* Tip za mobilne korisnike */}
                  <div className="md:hidden flex items-center gap-2.5 bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 p-3.5 rounded-2xl text-xs font-semibold">
                    <span className="text-base leading-none">📱</span>
                    <span>Zakrenite mobitel vodoravno (landscape) za bolji pregled tablice!</span>
                  </div>
                </div>
              )}

              {/* Holiday Info Banner */}
              {holidaysInMonth.length > 0 && (
                <div className="p-3.5 rounded-2xl mb-4 border bg-indigo-500/5 border-indigo-500/10 text-indigo-300 text-xs flex items-start gap-3 flex-shrink-0">
                  <span className="text-base leading-none">ℹ️</span>
                  <div>
                    <p className="font-bold">Smanjen mjesečni fond sati zbog blagdana/praznika!</p>
                    <p className="text-slate-400 mt-0.5 leading-relaxed">
                      Mjesečni fond sati (norma) za {selectedPeriod.name} iznosi <strong>{MONTHLY_NORM}h</strong> jer je smanjen za {holidaysInMonth.length * 8}h zbog neradnih dana/praznika:{" "}
                      <span className="text-indigo-200 font-semibold">
                        {holidaysInMonth.map(h => `${h.name} (${h.dateStr.split("-")[2]}.${h.dateStr.split("-")[1]}.)`).join(", ")}
                      </span>.
                      Zaposlenici koji rade na ove dane ostvaruju pravo na uvećanje plaće za rad na blagdan, no njihova ciljana norma za redovnu plaću ostaje smanjena na {MONTHLY_NORM}h.
                    </p>
                  </div>
                </div>
              )}

              <div className="flex-1 overflow-auto custom-scrollbar border border-slate-800 rounded-3xl bg-slate-900/10 backdrop-blur-md shadow-2xl relative">
                <table className="w-full min-w-[1856px] text-left border-collapse table-fixed">
                  <colgroup>
                    <col className="w-44" />
                    {daysInPeriod.map((day) => (
                      <col key={day.dateStr} className="w-14" />
                    ))}
                  </colgroup>
                  <thead>
                    <tr className="border-b border-slate-800/80 bg-slate-900/40 text-xs font-semibold text-slate-400">
                      <th className="py-4 px-4 sticky left-0 top-0 bg-slate-900 z-30 border-r border-slate-800 text-slate-100 shadow-md">
                        Zaposlenici / Dani
                      </th>
                      {daysInPeriod.map((day) => {
                        const dayCoverageViolations = activeViolations.filter(
                          (v) => v.ruleKey === "MIN_SHIFT_COVERAGE" && v.date === day.dateStr
                        );
                        const hasCoverageDeficit = dayCoverageViolations.length > 0;
                        const isHoliday = CROATIAN_HOLIDAYS_2026.includes(day.dateStr);
                        const holidayName = CROATIAN_HOLIDAY_NAMES_2026[day.dateStr];

                        return (
                          <th 
                            key={day.dateStr} 
                            className={`py-3 px-1 text-center border-r border-slate-800/40 sticky top-0 z-20 ${
                              isHoliday ? "bg-[#1e0e11]" : "bg-slate-900"
                            }`}
                            title={isHoliday ? `Blagdan: ${holidayName}` : undefined}
                          >
                            <span className={`block text-[10px] uppercase font-bold ${
                              isHoliday ? "text-rose-400" : "text-slate-500"
                            }`}>{day.dayLabel}</span>
                            <span className="inline-flex items-center gap-1 mt-0.5 justify-center w-full">
                              <span className={`text-sm font-extrabold ${
                                isHoliday ? "text-rose-400" : "text-slate-200"
                              }`}>{day.dayNum}</span>
                              {hasCoverageDeficit && (
                                <span 
                                  className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse flex-shrink-0" 
                                  title={`Nedovoljna pokrivenost smjena! (${dayCoverageViolations.length} smjena ima manjak ljudi)`}
                                />
                              )}
                            </span>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/50 text-xs text-slate-350">
                    {employees.map((emp) => {
                      const absenceHours = calculateAbsenceHours(emp.id);
                      const netNorm = MONTHLY_NORM - absenceHours;
                      const plannedHours = calculatePlannedHours(emp.id);
                      const currentDiff = plannedHours - netNorm;

                      return (
                        <tr key={emp.id} className="hover:bg-slate-900/10 h-16 transition-colors">
                          <td className="sticky left-0 bg-slate-900 z-10 border-r border-slate-800 shadow-md h-16 p-0">
                            <div className="flex items-center gap-2.5 h-full px-4">
                              <div className="w-7 h-7 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center font-bold text-[10px] flex-shrink-0">
                                {emp.fullName[0]}
                                {emp.fullName.split(" ")[1]?.[0] || ""}
                              </div>
                              <div className="min-w-0">
                                <p className="truncate text-xs text-slate-100 leading-tight">{emp.fullName}</p>
                                <p className="text-[9px] text-slate-450 font-semibold mt-0.5 leading-none">
                                  Plan: <span className="font-bold text-slate-200">{plannedHours}h</span> / Cilj: <span className="font-bold text-slate-200">{netNorm}h</span>{absenceHours > 0 && <span className="text-rose-400"> (-{absenceHours}h)</span>}
                                </p>
                                <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                                  <span className={`text-[8px] tracking-wide font-extrabold px-1 py-0.5 rounded-sm flex items-center gap-0.5 ${
                                    Math.abs(currentDiff) < 0.5 
                                      ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20" 
                                      : Math.abs(currentDiff) <= 4 
                                      ? "bg-amber-500/10 text-amber-400 border border-amber-500/20"
                                      : "bg-rose-500/10 text-rose-400 border border-rose-500/20"
                                  }`}>
                                    <span>{Math.abs(currentDiff) < 0.5 ? "✅" : Math.abs(currentDiff) <= 4 ? "⚠️" : "❌"}</span>
                                    <span>Δ: {currentDiff > 0 ? "+" : ""}{currentDiff}h</span>
                                  </span>
                                </div>
                              </div>
                            </div>
                          </td>
                          {daysInPeriod.map((day) => {
                              const asg = assignments.find(
                                (a) => a.employeeId === emp.id && a.date === day.dateStr
                              );

                            const hasAbsence = absences.find(
                              (abs) => {
                                const start = new Date(abs.startDate);
                                const end = new Date(abs.endDate);
                                const cellD = new Date(day.dateStr);
                                return abs.employeeId === emp.id && cellD >= start && cellD <= end;
                              }
                            );

                            const cellViolation = activeViolations.find(
                              (v) => v.employeeId === emp.id && v.date === day.dateStr && (!asg || v.assignmentId === asg.id)
                            );

                            // Određivanje vizualnog koda za prikaz u ćeliji (ZOR Optimizator proces)
                            let displayCode = "";
                            let displayTitle = "";
                            let isTransitNight = false;

                            if (asg) {
                              if (asg.shiftCode === "D") {
                                displayCode = "D12";
                                displayTitle = `${asg.shiftName} (${asg.startTime}-${asg.endTime})`;
                              } else if (asg.shiftCode === "N") {
                                if (day.dateStr === selectedPeriod.endDate) {
                                  isTransitNight = true;
                                  if (asg.startTime === "19:00") {
                                    displayCode = "N5";
                                    displayTitle = "Prvi dio prijelazne noćne smjene (19:00-24:00)";
                                  } else {
                                    displayCode = "N4";
                                    displayTitle = "Prvi dio prijelazne noćne smjene (20:00-24:00)";
                                  }
                                } else {
                                  displayCode = "N12";
                                  displayTitle = `${asg.shiftName} (${asg.startTime}-${asg.endTime})`;
                                }
                              } else if (asg.shiftCode === "J") {
                                displayCode = "J8";
                                displayTitle = `${asg.shiftName} (${asg.startTime}-${asg.endTime})`;
                                if (asg.reason === "balance_fund") {
                                  displayTitle += " - Uravnoteženje fonda";
                                }
                              } else if (asg.shiftCode.startsWith("J")) {
                                displayCode = asg.shiftCode;
                                displayTitle = `${asg.shiftName} (${asg.startTime}-${asg.endTime})`;
                                if (asg.reason === "balance_fund") {
                                  displayTitle += " - Uravnoteženje fonda";
                                }
                              } else if (asg.shiftCode.startsWith("K")) {
                                const kNum = asg.shiftCode.replace("K", "");
                                displayCode = "J" + kNum;
                                displayTitle = `Dopunska jutarnja smjena (${kNum}h) (${asg.startTime}-${asg.endTime})`;
                                if (asg.reason === "balance_fund") {
                                  displayTitle += " - Uravnoteženje fonda";
                                }
                              } else if (asg.shiftCode === "DAY_OFF") {
                                displayCode = "S";
                                displayTitle = "Slobodan dan";
                              } else {
                                displayCode = asg.shiftCode;
                                displayTitle = `${asg.shiftName} (${asg.startTime}-${asg.endTime})`;
                                if (asg.reason === "balance_fund") {
                                  displayTitle += " - Uravnoteženje fonda";
                                }
                              }
                            } else {
                              // Ako nema dodjele, provjeri je li prvi dan u mjesecu i je li dan prije bila noćna
                              if (day.dateStr === selectedPeriod.startDate) {
                                const d = new Date(day.dateStr);
                                d.setDate(d.getDate() - 1);
                                const prevDateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                                
                                const prevAsg = prevMonthBoundaryAssignments.find(
                                  (a) => a.employeeId === emp.id && a.date === prevDateStr
                                );
                                const prevShiftType = prevAsg 
                                  ? shiftTypes.find((st: any) => st.id === prevAsg.shiftTypeId)
                                  : getPreviousDayShiftType(emp.id, prevDateStr, rotationMemberships, rotationGroups, shiftTypes);

                                if (prevShiftType && prevShiftType.code === "N") {
                                  isTransitNight = true;
                                  if (prevShiftType.startTime === "19:00") {
                                    displayCode = "N7";
                                    displayTitle = "Drugi dio prijelazne noćne smjene (00:00-07:00)";
                                  } else {
                                    displayCode = "N8";
                                    displayTitle = "Drugi dio prijelazne noćne smjene (00:00-08:00)";
                                  }
                                } else {
                                  displayCode = "";
                                }
                              } else {
                                displayCode = "";
                              }
                            }

                            // PROVJERA BEDŽA ✏️: Promijenjeno nakon objave
                            let isChangedAfterPublish = false;
                            if (isPublished && asg) {
                              const snapshotAsg = publishedSnapshot.find(
                                (pa) => pa.employeeId === emp.id && pa.date === day.dateStr
                              );
                              if (!snapshotAsg || snapshotAsg.shiftTypeId !== asg.shiftTypeId) {
                                isChangedAfterPublish = true;
                              }
                            }

                            const isHoliday = CROATIAN_HOLIDAYS_2026.includes(day.dateStr);
                            return (
                              <td 
                                key={day.dateStr} 
                                className={`py-1 px-1.5 text-center border-r border-slate-800/40 relative h-16 ${
                                  isHoliday ? "bg-rose-500/5" : ""
                                }`}
                                onDragOver={handleDragOver}
                                onDrop={() => handleDrop(day.dateStr, emp.id, emp.fullName)}
                              >
                                {hasAbsence ? (
                                  <div 
                                    className={`w-full h-11 rounded-xl flex items-center justify-center font-black text-xs border shadow-inner transition-transform hover:scale-[1.03] ${
                                      getAbsenceCode(hasAbsence.type) === "B"
                                        ? "bg-rose-500/10 text-rose-400 border-rose-500/20"
                                        : getAbsenceCode(hasAbsence.type) === "G"
                                        ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                                        : "bg-slate-500/10 text-slate-400 border-slate-500/20"
                                    }`}
                                    title={hasAbsence.type === "SICK" || hasAbsence.type.toUpperCase() === "BOLOVANJE" ? "Bolovanje" : "Godišnji odmor"}
                                  >
                                    {getAbsenceCode(hasAbsence.type)}
                                  </div>
                                ) : (asg || isTransitNight) ? (
                                  isTransitNight ? (
                                    <div 
                                      className={`w-full h-11 rounded-xl flex flex-col items-center justify-center font-black border text-xs tracking-tight shadow-md transition-all hover:scale-[1.03] select-none relative group ${
                                        getAssignmentColorClass(asg, displayCode)
                                      }`}
                                      title={displayTitle}
                                    >
                                      {displayCode}
                                    </div>
                                  ) : (
                                    <div 
                                      draggable
                                      onDragStart={() => asg && handleDragStart(asg)}
                                      onClick={() => handleCellClick(day.dateStr, emp.id, emp.fullName)}
                                      className={`w-full h-11 rounded-xl flex flex-col items-center justify-center font-black border text-xs tracking-tight shadow-md transition-all cursor-grab active:cursor-grabbing hover:scale-[1.03] select-none relative group ${
                                        getAssignmentColorClass(asg, displayCode)
                                      }`}
                                      title={displayTitle}
                                    >
                                      {displayCode}

                                      {/* ✏️ Changed after publish badge */}
                                      {isChangedAfterPublish && (
                                        <span className="absolute top-1 left-1 w-2.5 h-2.5 text-[8px] flex items-center justify-center bg-violet-600 text-white rounded-full font-bold shadow animate-bounce" title="Izmijenjeno nakon objave">
                                          ✏️
                                        </span>
                                      )}

                                      {asg?.locked && (
                                        <Lock className="w-2.5 h-2.5 text-slate-400/60 absolute bottom-1 right-1" />
                                      )}

                                      {cellViolation && (
                                        <span className={`w-2 h-2 rounded-full absolute top-1 right-1 animate-ping ${
                                          cellViolation.severity === "ERROR" ? "bg-rose-500" : "bg-amber-500"
                                        }`} />
                                      )}
                                    </div>
                                  )
                                ) : (
                                  <button
                                    onClick={() => handleCellClick(day.dateStr, emp.id, emp.fullName)}
                                    className="w-full h-11 rounded-xl border border-dashed border-slate-800 hover:border-indigo-500/40 hover:bg-indigo-500/5 transition-all flex items-center justify-center text-slate-700 hover:text-indigo-400 group"
                                  >
                                    <Plus className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity" />
                                  </button>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}

                    {/* RED: UKUPNO PO DANIMA */}
                    <tr className="bg-slate-950/60 font-semibold h-16 border-t-2 border-slate-800 text-slate-200">
                      <td className="sticky left-0 bg-slate-950 z-10 border-r border-slate-800 shadow-md h-16 p-0">
                        <div className="flex items-center gap-2.5 h-full px-4">
                          <div className="w-7 h-7 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center font-bold text-[10px] flex-shrink-0">
                            Σ
                          </div>
                          <div>
                            <p className="text-xs font-black text-slate-100 leading-tight">Ukupno u smjeni</p>
                            <p className="text-[9px] text-slate-400 font-semibold mt-0.5">Dnevna pokrivenost</p>
                          </div>
                        </div>
                      </td>

                      {daysInPeriod.map((day) => {
                        const dayAsgs = assignments.filter(
                          (a) => a.date === day.dateStr && a.shiftCode !== "DAY_OFF"
                        );
                        const dCount = dayAsgs.filter(a => a.shiftCode === "D" || a.shiftCode === "D12").length;
                        const nCount = dayAsgs.filter(a => a.shiftCode === "N" || a.shiftCode === "N12" || a.shiftCode.startsWith("N")).length;
                        const jCount = dayAsgs.filter(a => a.shiftCode.startsWith("J")).length;
                        const pCount = dayAsgs.filter(a => a.shiftCode === "P").length;
                        const isHoliday = CROATIAN_HOLIDAYS_2026.includes(day.dateStr);

                        return (
                          <td key={day.dateStr} className={`py-2 px-1 text-center border-r border-slate-800/40 h-16 ${
                            isHoliday ? "bg-rose-950/20" : ""
                          }`}>
                            <div className="flex flex-col gap-0.5 items-center justify-center h-full text-[10px] font-black tracking-tighter leading-none">
                              {dCount > 0 && <span className="text-yellow-400">D12: {dCount}</span>}
                              {nCount > 0 && <span className="text-indigo-400">N12: {nCount}</span>}
                              {jCount > 0 && <span className="text-amber-400">J-smjene: {jCount}</span>}
                              {pCount > 0 && <span className="text-blue-400">P: {pCount}</span>}
                              {dayAsgs.length === 0 && <span className="text-slate-600">-</span>}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {isRightPanelOpen && (
              <div className="lg:col-span-1 flex flex-col gap-6 h-full max-h-[calc(100vh-14rem)] overflow-y-auto pr-1">
                {/* Swap Requests Panel */}
                <div className="border border-slate-800 rounded-3xl p-5 bg-slate-900/10 backdrop-blur-md shadow-2xl flex flex-col overflow-hidden">
                  <h3 className="font-bold text-slate-100 text-xs uppercase tracking-wider mb-4 border-b border-slate-800 pb-3 flex items-center gap-2">
                    <Scale className="w-4 h-4 text-indigo-400" />
                    Zahtjevi za zamjenu
                  </h3>
                  
                  <div className="space-y-3 max-h-[250px] overflow-y-auto pr-1 text-[10px] leading-relaxed">
                    {dbSwapRequests.length === 0 ? (
                      <p className="text-slate-600 text-center py-6">Nema zahtjeva za zamjenu.</p>
                    ) : (
                      dbSwapRequests.map((req: any) => {
                        const requester = dbEmployees.find(e => e.id === req.requesterId);
                        const receiver = dbEmployees.find(e => e.id === req.receiverId);
                        return (
                          <div key={req.id} className="p-2.5 bg-slate-950/40 border border-slate-850 rounded-xl space-y-2">
                            <div className="flex justify-between items-center text-slate-400">
                              <span className="font-bold text-indigo-400">Zamjena smjena</span>
                              <span className={`px-1.5 py-0.5 rounded text-[8px] font-extrabold uppercase ${
                                req.status === "PENDING" ? "bg-amber-500/10 text-amber-400 border border-amber-500/20" :
                                req.status === "APPROVED" ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20" :
                                "bg-rose-500/10 text-rose-400 border border-rose-500/20"
                              }`}>
                                {req.status}
                              </span>
                            </div>
                            <p className="text-[10px] text-slate-200">
                              <strong>{requester ? `${requester.firstName} ${requester.lastName}` : "Zaposlenik 1"}</strong> želi zamijeniti smjenu s <strong>{receiver ? `${receiver.firstName} ${receiver.lastName}` : "Zaposlenik 2"}</strong>.
                            </p>
                            {req.reason && <p className="text-[9px] text-slate-455 italic">Status: {req.reason}</p>}
                            {req.status === "PENDING" && (
                              <div className="flex gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    if (!version) return;
                                    const res = await approveEmployeeShiftSwap(orgId, version.id, req.id);
                                    if (res.success) {
                                      alert("Zahtjev je uspješno odobren!");
                                      refetchSwapRequests();
                                      refetchAssignments();
                                    } else {
                                      alert(`Greška pri odobrenju: ${res.error}`);
                                      refetchSwapRequests();
                                    }
                                  }}
                                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-2 py-1 rounded text-[9px] cursor-pointer"
                                >
                                  Odobri
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const res = await rejectEmployeeShiftSwap(req.id);
                                    if (res.success) {
                                      alert("Zahtjev odbijen!");
                                      refetchSwapRequests();
                                    } else {
                                      alert(`Greška: ${res.error}`);
                                    }
                                  }}
                                  className="bg-slate-800 hover:bg-slate-750 text-slate-350 font-bold px-2 py-1 rounded text-[9px] cursor-pointer"
                                >
                                  Odbij
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Audit Log Side Panel */}
                <div className="border border-slate-800 rounded-3xl p-5 bg-slate-900/10 backdrop-blur-md shadow-2xl flex flex-col flex-1 overflow-hidden">
                  <h3 className="font-bold text-slate-100 text-xs uppercase tracking-wider mb-4 border-b border-slate-800 pb-3 flex items-center gap-2">
                    <History className="w-4 h-4 text-indigo-400" />
                    Audit Događaji (Logovi)
                  </h3>
                  
                  <div className="space-y-3 overflow-y-auto flex-1 pr-1.5 text-[10px] leading-relaxed">
                    {dbAuditLogs.length === 0 ? (
                      <p className="text-slate-650 text-center py-12">Nema zabilježenih akcija. Generirajte ili uredite raspored.</p>
                    ) : (
                      dbAuditLogs.map((log: any) => {
                        const logTime = new Date(log.createdAt).toLocaleTimeString("hr-HR", { hour: "2-digit", minute: "2-digit" });
                        const logDate = new Date(log.createdAt).toLocaleDateString("hr-HR", { day: "2-digit", month: "2-digit" });
                        const logMsg = log.detailsJson?.message || log.action;
                        return (
                          <div key={log.id} className="p-2.5 bg-slate-950/40 border border-slate-850 rounded-xl space-y-1">
                            <div className="flex items-center justify-between text-slate-500">
                              <span className="font-bold text-[9px] uppercase tracking-wider text-indigo-400">{log.action}</span>
                              <span>{logTime} ({logDate})</span>
                            </div>
                            <p className="font-medium text-slate-300">{logMsg}</p>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
        </div> {/* END DESKTOP LAYOUT */}

        {/* ==========================================
            MOBILE LAYOUT
        ========================================== */}
        <div className={`${isMaximized ? "hidden" : "md:hidden"} flex flex-col flex-1 min-h-0 space-y-4 pb-20`}>
          {/* Top Summary Header */}
          <div className="flex items-center justify-between bg-slate-900/40 border border-slate-800 p-4 rounded-2xl flex-shrink-0">
            <div>
              <p className="text-[10px] text-slate-500 font-extrabold uppercase tracking-widest">{selectedOrg?.name || "Turnus.ai"}</p>
              <h2 className="text-lg font-black text-slate-100 mt-0.5">{selectedPeriod.name}</h2>
            </div>
            <div className="flex items-center gap-2">
              <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-full border ${
                activeViolations.length === 0
                  ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                  : "bg-amber-500/10 text-amber-400 border-amber-500/20"
              }`}>
                <span className={`w-1.5 h-1.5 rounded-full ${activeViolations.length === 0 ? "bg-emerald-500" : "bg-amber-500"}`} />
                {activeViolations.length === 0 ? "Usklađeno" : `${activeViolations.length} prekršaja`}
              </span>
              
              <button
                onClick={() => setIsMaximized(true)}
                className="p-2 bg-slate-900 border border-slate-800 rounded-xl text-slate-350 hover:text-slate-200 cursor-pointer"
                title="Prikaži tablicu"
              >
                <Maximize2 className="w-4 h-4 text-indigo-400" />
              </button>

              <button
                onClick={() => setIsLegendOpen(!isLegendOpen)}
                className="p-2 bg-slate-900 border border-slate-800 rounded-xl text-slate-350 hover:text-slate-200 cursor-pointer"
                title="Legenda smjena"
              >
                <Settings className="w-4 h-4 text-indigo-400" />
              </button>
            </div>
          </div>

          {/* View switcher tabs */}
          <div className="grid grid-cols-4 gap-1 bg-slate-900/60 p-1 border border-slate-800/60 rounded-xl flex-shrink-0">
            {(["Dan", "Zaposlenik", "Problemi"] as const).map((tab) => {
              const count = tab === "Problemi" ? activeViolations.length : 0;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setMobileActiveTab(tab)}
                  className={`py-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                    mobileActiveTab === tab
                      ? "bg-indigo-600 text-white shadow"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {tab}
                  {count > 0 && (
                    <span className="bg-rose-600 text-white text-[8px] font-extrabold px-1.5 py-0.5 rounded-full">
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setIsMaximized(true)}
              className="py-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5 text-indigo-400" />
              Kalendar
            </button>
          </div>

          {/* Tab content area */}
          <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar space-y-4">
            
            {/* TAB: DAN */}
            {mobileActiveTab === "Dan" && (
              <>
                {/* Horizontal Date Picker */}
                <div className="flex overflow-x-auto gap-2 pb-2 custom-scrollbar snap-x flex-shrink-0">
                  {daysInPeriod.map((day) => {
                    const isSelected = mobileSelectedDate === day.dateStr;
                    const dayViolations = violations.filter(v => v.date === day.dateStr);
                    const dayCoverageViolations = activeViolations.filter(
                      (v) => v.ruleKey === "MIN_SHIFT_COVERAGE" && v.date === day.dateStr
                    );
                    const hasError = dayViolations.some(v => v.severity === "ERROR");
                    const hasWarning = dayViolations.some(v => v.severity === "WARNING") || dayCoverageViolations.length > 0;
                    
                    return (
                      <button
                        key={day.dateStr}
                        onClick={() => setMobileSelectedDate(day.dateStr)}
                        className={`flex flex-col items-center justify-between p-2 rounded-xl min-w-[52px] h-[72px] border transition-all snap-start ${
                          isSelected
                            ? "bg-indigo-600 border-indigo-500 text-white font-extrabold shadow-lg shadow-indigo-600/20"
                            : "bg-slate-900/60 border-slate-800 text-slate-400 hover:bg-slate-850 hover:text-slate-200"
                        }`}
                      >
                        <span className="text-[9px] uppercase tracking-wider font-semibold opacity-75">{day.dayLabel}</span>
                        <span className="text-base font-black leading-none">{day.dayNum}</span>
                        <div className="flex gap-0.5 h-1">
                          {hasError ? (
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                          ) : hasWarning ? (
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                          ) : null}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {!hasGenerated ? (
                  <div className="bg-slate-900/40 border border-slate-800 rounded-2xl p-6 text-center">
                    <p className="text-xs text-slate-500">Raspored nije generiran. Kliknite gumb "Automatski generiraj" za pokretanje.</p>
                    <Button
                      onClick={() => setIsGenerateModalOpen(true)}
                      className="mt-4 bg-indigo-600 hover:bg-indigo-500 text-white font-bold px-4 py-2.5 rounded-xl text-xs flex items-center gap-2 mx-auto"
                    >
                      <Sparkles className="w-4 h-4 text-yellow-400" />
                      Generiraj
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Shift Cards */}
                    <div className="space-y-3">
                      {shiftTypes.map((st) => {
                        const dayAsgs = assignments.filter(
                          (a) => a.date === mobileSelectedDate && (a.shiftTypeId === st.id || a.shiftCode === st.code)
                        );
                        
                        const minReq = shiftMinOverrides[st.id] ?? st.minRequired ?? 0;
                        const isCoverageDeficit = minReq > 0 && dayAsgs.length < minReq;

                        return (
                          <div key={st.id} className="bg-slate-900/30 border border-slate-800/80 rounded-2xl p-4 space-y-3">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <span className={`text-[10px] font-black px-2 py-0.5 rounded border ${
                                  (st.color && COLOR_CLASSES[st.color]) || SHIFT_COLORS[st.code] || SHIFT_COLORS.D
                                }`}>
                                  {st.code}
                                </span>
                                <div>
                                  <h4 className="text-xs font-black text-slate-200">{st.name}</h4>
                                  <p className="text-[9px] text-slate-500 mt-0.5">{st.startTime} – {st.endTime}</p>
                                </div>
                              </div>
                              <div className="text-right">
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-lg ${
                                  isCoverageDeficit
                                    ? "bg-rose-500/10 text-rose-400 border-rose-500/20"
                                    : "bg-slate-800 text-slate-400"
                                }`}>
                                  {dayAsgs.length} / {minReq}
                                </span>
                              </div>
                            </div>

                            {isCoverageDeficit && (
                              <p className="text-[10px] text-rose-400 font-semibold bg-rose-500/5 p-2 rounded-lg border border-rose-500/10 flex items-center gap-1">
                                <AlertOctagon className="w-3.5 h-3.5 text-rose-500" />
                                Nedostaje {minReq - dayAsgs.length} zaposlenik/a
                              </p>
                            )}

                            {dayAsgs.length > 0 ? (
                              <div className="grid grid-cols-1 gap-2 pt-1">
                                {dayAsgs.map((asg) => (
                                  <div
                                    key={asg.id}
                                    onClick={() => handleCellClick(mobileSelectedDate, asg.employeeId, asg.employeeName)}
                                    className="flex items-center justify-between p-2.5 bg-slate-950/40 border border-slate-850 hover:border-slate-800 rounded-xl cursor-pointer transition-colors"
                                  >
                                    <span className="text-xs font-semibold text-slate-200">{asg.employeeName}</span>
                                    <div className="flex items-center gap-1.5">
                                      {asg.locked && <Lock className="w-3 h-3 text-slate-500" />}
                                      <ChevronRight className="w-3.5 h-3.5 text-slate-650" />
                                    </div>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <p className="text-[10px] text-slate-650 italic">Nema raspoređenih zaposlenika za ovu smjenu.</p>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* All Workers list for the day */}
                    <div className="bg-slate-900/20 border border-slate-850 rounded-2xl p-4 space-y-3">
                      <h3 className="text-xs font-bold text-slate-350 uppercase tracking-wider">Svi zaposlenici (danas)</h3>
                      <div className="divide-y divide-slate-850/60 max-h-[250px] overflow-y-auto pr-1">
                        {employees.map((emp) => {
                          const asg = assignments.find(a => a.employeeId === emp.id && a.date === mobileSelectedDate);
                          const hasAbs = absences.find(abs => {
                            const start = new Date(abs.startDate);
                            const end = new Date(abs.endDate);
                            const cellD = new Date(mobileSelectedDate);
                            return abs.employeeId === emp.id && cellD >= start && cellD <= end;
                          });

                          let labelText = "Slobodan dan";
                          let labelStyle = "text-slate-550";
                          if (hasAbs) {
                            labelText = hasAbs.type === "SICK" ? "Bolovanje" : "Godišnji odmor";
                            labelStyle = hasAbs.type === "SICK" ? "text-rose-400 bg-rose-500/5 px-2 py-0.5 rounded border border-rose-500/10" : "text-emerald-400 bg-emerald-500/5 px-2 py-0.5 rounded border border-emerald-500/10";
                          } else if (asg) {
                            labelText = `${asg.shiftCode} (${asg.startTime}-${asg.endTime})`;
                            labelStyle = asg.shiftCode === "D" || asg.shiftCode === "D12" ? "text-yellow-400 font-bold" : "text-indigo-400 font-bold";
                          }

                          return (
                            <div
                              key={emp.id}
                              onClick={() => handleCellClick(mobileSelectedDate, emp.id, emp.fullName)}
                              className="flex items-center justify-between py-2.5 cursor-pointer text-xs group"
                            >
                              <span className="font-semibold text-slate-300 group-hover:text-indigo-400 transition-colors">{emp.fullName}</span>
                              <div className="flex items-center gap-2">
                                <span className={labelStyle}>{labelText}</span>
                                <ChevronRight className="w-3.5 h-3.5 text-slate-650" />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* TAB: ZAPOSLENIK */}
            {mobileActiveTab === "Zaposlenik" && (
              <div className="space-y-4">
                {/* Employee selector */}
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">Zaposlenik</label>
                  <select
                    value={mobileSelectedEmployeeId}
                    onChange={(e) => setMobileSelectedEmployeeId(e.target.value)}
                    className="block w-full px-4 py-3 bg-slate-900 border border-slate-800 rounded-xl text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-sm font-semibold"
                  >
                    {employees.map(emp => (
                      <option key={emp.id} value={emp.id}>{emp.fullName}</option>
                    ))}
                  </select>
                </div>

                {/* Employee Norm Card */}
                {(() => {
                  const emp = employees.find(e => e.id === mobileSelectedEmployeeId);
                  if (!emp) return null;

                  const absenceHours = calculateAbsenceHours(emp.id);
                  const netNorm = MONTHLY_NORM - absenceHours;
                  const plannedHours = calculatePlannedHours(emp.id);
                  const currentDiff = plannedHours - netNorm;

                  return (
                    <div className="bg-slate-900/30 border border-slate-800 rounded-2xl p-4 space-y-3">
                      <div className="flex justify-between items-center">
                        <h4 className="text-xs font-black text-slate-200">Statistika za lipanj</h4>
                        <span className={`text-[9px] tracking-wide font-extrabold px-2 py-0.5 rounded-md flex items-center gap-0.5 ${
                          Math.abs(currentDiff) < 0.5 
                            ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" 
                            : Math.abs(currentDiff) <= 4 
                            ? "bg-amber-500/10 text-amber-400 border-amber-500/20"
                            : "bg-rose-500/10 text-rose-400 border-rose-500/20"
                        }`}>
                          <span>{Math.abs(currentDiff) < 0.5 ? "✅" : Math.abs(currentDiff) <= 4 ? "⚠️" : "❌"}</span>
                          <span>Razlika: {currentDiff > 0 ? "+" : ""}{currentDiff}h</span>
                        </span>
                      </div>
                      
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="p-2 bg-slate-950/40 border border-slate-850 rounded-xl">
                          <p className="text-[9px] text-slate-550 font-bold uppercase">Planirano</p>
                          <p className="text-sm font-black text-slate-200 mt-1">{plannedHours}h</p>
                        </div>
                        <div className="p-2 bg-slate-950/40 border border-slate-850 rounded-xl">
                          <p className="text-[9px] text-slate-550 font-bold uppercase">Cilj</p>
                          <p className="text-sm font-black text-slate-200 mt-1">{netNorm}h</p>
                        </div>
                        <div className="p-2 bg-slate-950/40 border border-slate-850 rounded-xl">
                          <p className="text-[9px] text-slate-550 font-bold uppercase">Odsutnost</p>
                          <p className="text-sm font-black text-rose-400 mt-1">{absenceHours}h</p>
                        </div>
                      </div>

                      {/* Daily Linear Calendar List */}
                      <div className="pt-2 space-y-2 max-h-[350px] overflow-y-auto pr-1">
                        <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">Raspored po danima</h4>
                        {daysInPeriod.map((day) => {
                          const asg = assignments.find(a => a.employeeId === emp.id && a.date === day.dateStr);
                          const hasAbs = absences.find(abs => {
                            const start = new Date(abs.startDate);
                            const end = new Date(abs.endDate);
                            const cellD = new Date(day.dateStr);
                            return abs.employeeId === emp.id && cellD >= start && cellD <= end;
                          });

                          let code = "S";
                          let desc = "Slobodan dan";
                          let style = "bg-slate-950/30 text-slate-500 border-slate-900";

                          if (hasAbs) {
                            code = getAbsenceCode(hasAbs.type);
                            desc = hasAbs.type === "SICK" ? "Bolovanje" : "Godišnji odmor";
                            style = hasAbs.type === "SICK" ? "bg-rose-500/10 text-rose-400 border-rose-500/20" : "bg-emerald-500/10 text-emerald-400 border-emerald-500/20";
                          } else if (asg) {
                            code = asg.shiftCode;
                            desc = `${asg.shiftName} (${asg.startTime}-${asg.endTime})`;
                            style = getAssignmentColorClass(asg, code);
                          }

                          return (
                            <div
                              key={day.dateStr}
                              onClick={() => handleCellClick(day.dateStr, emp.id, emp.fullName)}
                              className="flex items-center justify-between p-2 bg-slate-950/40 border border-slate-850 hover:border-slate-800 rounded-xl cursor-pointer text-xs transition-colors"
                            >
                              <div className="flex items-center gap-2.5">
                                <span className="text-slate-400 font-bold">{day.dayNum}. ({day.dayLabel})</span>
                                <span className="text-[10px] text-slate-500 font-semibold">{desc}</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className={`text-[10px] font-black px-2 py-0.5 rounded border ${style}`}>
                                  {code}
                                </span>
                                <ChevronRight className="w-3.5 h-3.5 text-slate-650" />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}

            {/* TAB: PROBLEMI */}
            {mobileActiveTab === "Problemi" && (
              <div className="space-y-3">
                {activeViolations.length === 0 ? (
                  <div className="bg-slate-900/30 border border-slate-800 rounded-2xl p-8 text-center space-y-3">
                    <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
                    <h4 className="font-bold text-slate-200">Nema pronađenih konflikata</h4>
                    <p className="text-xs text-slate-500">Raspored je potpuno usklađen prema Zakonu o radu i preostalim pravilima.</p>
                  </div>
                ) : (
                  activeViolations.map((v) => (
                    <div
                      key={v.id}
                      className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 bg-slate-900/30 backdrop-blur shadow-lg ${
                        v.severity === "ERROR" ? "border-rose-500/20" : "border-amber-500/20"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="font-black text-xs text-slate-100">{v.employeeName}</h4>
                          <p className="text-[9px] text-slate-550 mt-0.5">{v.date} · Rule: {v.ruleKey}</p>
                        </div>
                        <span className={`text-[8px] font-bold px-1.5 py-0.5 rounded uppercase border ${
                          v.severity === "ERROR"
                            ? "bg-rose-500/10 text-rose-400 border-rose-500/20"
                            : "bg-amber-500/10 text-amber-400 border-amber-500/20"
                        }`}>
                          {v.severity === "ERROR" ? "Blokator" : "Upozorenje"}
                        </span>
                      </div>
                      
                      <p className="text-xs text-slate-350 leading-relaxed font-semibold">
                        {v.message}
                      </p>

                      <div className="flex items-center justify-between pt-2 border-t border-slate-850/60 mt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setMobileActiveTab("Dan");
                            setMobileSelectedDate(v.date);
                          }}
                          className="text-[10px] text-indigo-400 hover:text-indigo-300 font-bold flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Prikaži
                        </button>
                        
                        <button
                          type="button"
                          onClick={() => handleCellClick(v.date, v.employeeId, v.employeeName)}
                          className="text-[10px] text-indigo-400 hover:text-indigo-300 font-bold flex items-center gap-1"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Uredi smjenu
                        </button>

                        <button
                          type="button"
                          onClick={() => openOverrideForm(v.id)}
                          className="text-[10px] text-amber-400 hover:text-amber-300 font-bold flex items-center gap-1"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          Premosti
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

          </div>
          
          {/* Quick Publish / Generate Actions at bottom of mobile view */}
          {hasGenerated && (
            <div className="pt-2 flex gap-3 flex-shrink-0">
              <Button
                onClick={() => setIsPublishModalOpen(true)}
                className={`flex-1 text-white font-bold py-3.5 rounded-xl text-xs shadow-lg transition-transform hover:scale-[1.01] ${
                  isPublished 
                    ? "bg-slate-800 border border-slate-750 text-slate-300" 
                    : "bg-emerald-600 hover:bg-emerald-500 shadow-emerald-600/10"
                }`}
              >
                <Share2 className="w-4 h-4 mr-1.5 inline-block" />
                {isPublished ? "Ažuriraj objavu" : "Objavi raspored"}
              </Button>

              <div className="relative flex-shrink-0">
                <Button
                  onClick={() => setIsMoreMenuOpen(!isMoreMenuOpen)}
                  className="bg-slate-900 border border-slate-800 hover:bg-slate-850 text-slate-300 font-bold px-4 py-3.5 rounded-xl text-xs flex items-center gap-1 shadow-md"
                >
                  <span>Više</span>
                  <ChevronDown className="w-4 h-4 text-slate-500" />
                </Button>
                
                {isMoreMenuOpen && (
                  <>
                    <div className="fixed inset-0 z-20" onClick={() => setIsMoreMenuOpen(false)} />
                    <div className="absolute right-0 bottom-full mb-2 w-56 rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl z-30 overflow-hidden py-1.5 text-xs font-semibold">
                      <button
                        onClick={() => {
                          setIsMoreMenuOpen(false);
                          handleBalanceHours();
                        }}
                        className="w-full text-left px-4 py-2.5 hover:bg-slate-850 transition-colors flex items-center gap-2 text-slate-200"
                      >
                        <Scale className="w-4 h-4 text-emerald-400" />
                        Uravnoteži sate (ZOR)
                      </button>
                      <button
                        onClick={() => {
                          setIsMoreMenuOpen(false);
                          setIsGenerateModalOpen(true);
                        }}
                        className="w-full text-left px-4 py-2.5 hover:bg-slate-850 transition-colors flex items-center gap-2 text-slate-200"
                      >
                        <Sparkles className="w-4 h-4 text-yellow-400" />
                        Regeneriraj raspored
                      </button>
                      <div className="border-t border-slate-800/80 my-1" />
                      <button
                        onClick={() => {
                          setIsMoreMenuOpen(false);
                          handleDeleteSchedule();
                        }}
                        className="w-full text-left px-4 py-2.5 hover:bg-red-500/10 text-red-400 hover:text-red-300 transition-colors flex items-center gap-2"
                      >
                        <Trash2 className="w-4 h-4 text-red-400" />
                        Obriši raspored
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* ==========================================
            PUBLISH SCHEDULE MODAL
        ========================================== */}
        {isPublishModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm" onClick={() => setIsPublishModalOpen(false)} />
            
            <div className="relative w-full max-w-md bg-slate-900 border border-slate-800 shadow-2xl rounded-2xl flex flex-col overflow-hidden z-10">
              <div className="h-16 border-b border-slate-800 px-6 flex items-center justify-between bg-slate-950">
                <h3 className="font-bold text-lg text-slate-100 flex items-center gap-2">
                  <Share2 className="w-5 h-5 text-indigo-400" />
                  Potvrda objave rasporeda
                </h3>
                <button
                  onClick={() => setIsPublishModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-5">
                <div className="p-4 rounded-2xl bg-slate-950/40 border border-slate-850 space-y-2">
                  <div className="text-xs text-slate-400">
                    Period: <span className="font-bold text-slate-200">01.06.2026. – 30.06.2026.</span>
                  </div>
                  <div className="text-xs text-slate-450">
                    Zaposlenika: <span className="font-bold text-slate-200">{employees.length} raspoređenih</span>
                  </div>
                </div>

                {/* PROVJERA BLOKATORA (Block on Error) */}
                {hasErrors ? (
                  <div className="p-4 bg-rose-500/5 border border-rose-500/10 rounded-2xl space-y-2 text-xs">
                    <h4 className="font-bold text-rose-400 flex items-center gap-1.5 uppercase tracking-wider text-[10px]">
                      <AlertOctagon className="w-4 h-4 text-rose-500" />
                      Objavljivanje je blokirano!
                    </h4>
                    <p className="text-slate-350 leading-relaxed">
                      Raspored ima aktivne blokirajuće greške (Errors). Prije objave morate ukloniti sve preklapanja smjena ili rad na odsutnostima.
                    </p>
                  </div>
                ) : activeViolations.length > 0 ? (
                  <div className="p-4 bg-amber-500/5 border border-amber-500/10 rounded-2xl space-y-2 text-xs">
                    <h4 className="font-bold text-amber-400 flex items-center gap-1.5 uppercase tracking-wider text-[10px]">
                      <AlertTriangle className="w-4 h-4 text-amber-500 animate-pulse" />
                      Upozorenje prije objave
                    </h4>
                    <p className="text-slate-350 leading-relaxed">
                      Pronađeno je {activeViolations.length} blažih upozorenja. Možete nastaviti s objavom ako ste provjerili i odobrili ove uvjete.
                    </p>
                  </div>
                ) : (
                  <div className="p-4 bg-emerald-500/5 border border-emerald-500/10 rounded-2xl space-y-2 text-xs">
                    <h4 className="font-bold text-emerald-400 flex items-center gap-1.5 uppercase tracking-wider text-[10px]">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                      Raspored je u potpunosti spreman
                    </h4>
                    <p className="text-slate-350 leading-relaxed">
                      Nisu pronađeni nikakvi konflikti. Raspored je spreman za slanje.
                    </p>
                  </div>
                )}

                {/* Email notify checkbox */}
                {!hasErrors && (
                  <div className="flex items-center justify-between p-4 bg-slate-950/40 border border-slate-850 rounded-2xl">
                    <div>
                      <h4 className="font-bold text-xs text-slate-200">Pošalji obavijesti zaposlenicima</h4>
                      <p className="text-[10px] text-slate-500 mt-0.5">Zaposlenici će primiti e-mail s poveznicom na svoj raspored.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={sendEmails}
                      onChange={(e) => setSendEmails(e.target.checked)}
                      className="h-4.5 w-4.5 rounded bg-slate-950 border-slate-800 text-indigo-600 focus:ring-indigo-500/20 transition-all"
                    />
                  </div>
                )}
              </div>

              <div className="p-6 border-t border-slate-800 bg-slate-950/50 flex items-center justify-end gap-3">
                <Button
                  onClick={() => setIsPublishModalOpen(false)}
                  className="bg-slate-900 border border-slate-850 hover:bg-slate-800 text-slate-400 font-semibold px-4 py-2 rounded-xl text-sm"
                >
                  Odustani
                </Button>
                
                <Button
                  onClick={handleConfirmPublish}
                  disabled={hasErrors}
                  className={`font-bold px-5 py-2.5 rounded-xl text-sm transition-transform shadow-lg ${
                    hasErrors 
                      ? "bg-slate-800 text-slate-600 border border-slate-850 cursor-not-allowed opacity-45 shadow-none" 
                      : "bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-600/10 hover:scale-[1.01]"
                  }`}
                >
                  {isPublished ? "Ažuriraj objavu" : "Potvrdi objavu"}
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* ==========================================
            GENERATE SCHEDULE MODAL
        ========================================== */}
        {isGenerateModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm" onClick={() => setIsGenerateModalOpen(false)} />
            
            <div className="relative w-full max-w-md bg-slate-900 border border-slate-800 shadow-2xl rounded-2xl flex flex-col overflow-hidden z-10">
              <div className="h-16 border-b border-slate-800 px-6 flex items-center justify-between bg-slate-950">
                <h3 className="font-bold text-lg text-slate-100 flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-indigo-400" />
                  Postavke generiranja rasporeda
                </h3>
                <button
                  onClick={() => setIsGenerateModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-5">
                <div>
                  <label className="block text-xs font-semibold text-slate-350 uppercase tracking-wider">Algoritam generiranja</label>
                  <div className="grid grid-cols-2 gap-3 mt-2">
                    <button
                      type="button"
                      onClick={() => setGeneratorMode("ROTATION")}
                      className={`px-4 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                        generatorMode === "ROTATION"
                          ? "bg-indigo-600/10 border-indigo-500 text-indigo-400"
                          : "bg-slate-950/40 border-slate-850 text-slate-400 hover:text-slate-200 hover:bg-slate-900/40"
                      }`}
                    >
                      Ciklički turnus
                    </button>
                    <button
                      type="button"
                      onClick={() => setGeneratorMode("POOL")}
                      className={`px-4 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                        generatorMode === "POOL"
                          ? "bg-indigo-600/10 border-indigo-500 text-indigo-400"
                          : "bg-slate-950/40 border-slate-850 text-slate-400 hover:text-slate-200 hover:bg-slate-900/40"
                      }`}
                    >
                      Dinamički pool
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-1">
                    {generatorMode === "ROTATION" 
                      ? "Planira prateći fiksne turnusne cikluse grupa (A, B, C, D)." 
                      : "Planira iz slobodnog bazena zaposlenika bez obzira na grupe i cikluse."}
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-350 uppercase tracking-wider">Način generiranja</label>
                  <div className="grid grid-cols-2 gap-3 mt-2">
                    <button
                      type="button"
                      onClick={() => setGenMode("FULL")}
                      className={`px-4 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                        genMode === "FULL"
                          ? "bg-indigo-600/10 border-indigo-500 text-indigo-400"
                          : "bg-slate-950/40 border-slate-850 text-slate-400 hover:text-slate-200 hover:bg-slate-900/40"
                      }`}
                    >
                      Cijeli mjesec
                    </button>
                    <button
                      type="button"
                      onClick={() => setGenMode("SMART")}
                      className={`px-4 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                        genMode === "SMART"
                          ? "bg-indigo-600/10 border-indigo-500 text-indigo-400"
                          : "bg-slate-950/40 border-slate-850 text-slate-400 hover:text-slate-200 hover:bg-slate-900/40"
                      }`}
                    >
                      Smart regeneracija
                    </button>
                  </div>
                </div>

                {genMode === "SMART" && (
                  <div className="space-y-1.5 animate-fadeIn duration-200">
                    <label className="block text-xs font-semibold text-slate-350 uppercase tracking-wider">Regeneriraj od datuma</label>
                    <input
                      type="date"
                      value={regenerateFromDate}
                      min={selectedPeriod.startDate}
                      max={selectedPeriod.endDate}
                      onChange={(e) => setRegenerateFromDate(e.target.value)}
                      className="mt-1 block w-full px-4 py-3 bg-slate-950/60 border border-slate-800 rounded-xl text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-sm font-semibold"
                    />
                    <p className="text-[10px] text-slate-500 leading-relaxed">
                      Sve smjene prije ovog datuma bit će zamrznute, a preostali dani će se automatski regenerirati i optimizirati.
                    </p>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-350 uppercase tracking-wider">Opseg generiranja</label>
                  <select
                    value={genScope}
                    onChange={(e) => setGenScope(e.target.value)}
                    className="mt-2 block w-full px-4 py-3 bg-slate-950/60 border border-slate-800 rounded-xl text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-sm font-semibold"
                  >
                    <option value="ALL">Svi zaposlenici (16)</option>
                    <option value="TEAM">Samo Vatrogasci: Grupa A i B (8)</option>
                  </select>
                </div>

                <div className="flex items-center justify-between p-4 bg-slate-950/40 border border-slate-850 rounded-2xl">
                  <div>
                    <h4 className="font-bold text-xs text-slate-200">Poštuj zaključane smjene</h4>
                    <p className="text-[10px] text-slate-500 mt-0.5">Generator neće mijenjati smjene s ikonom 🔒.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={genRespectLocked}
                    onChange={(e) => setGenRespectLocked(e.target.checked)}
                    className="h-4.5 w-4.5 rounded bg-slate-950 border-slate-800 text-indigo-600 focus:ring-indigo-500/20 transition-all"
                  />
                </div>

                <div className="flex items-center justify-between p-4 bg-slate-950/40 border border-slate-850 rounded-2xl">
                  <div>
                    <h4 className="font-bold text-xs text-slate-200">Poštuj odsutnosti (ZOR)</h4>
                    <p className="text-[10px] text-slate-500 mt-0.5">Automatski izuzmi radnike na bolovanju/godišnjem.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={genRespectAbsences}
                    onChange={(e) => setGenRespectAbsences(e.target.checked)}
                    className="h-4.5 w-4.5 rounded bg-slate-950 border-slate-800 text-indigo-600 focus:ring-indigo-500/20 transition-all"
                  />
                </div>
              </div>

              <div className="p-6 border-t border-slate-800 bg-slate-950/50 flex items-center justify-end gap-3">
                <Button
                  onClick={() => setIsGenerateModalOpen(false)}
                  className="bg-slate-900 border border-slate-850 hover:bg-slate-800 text-slate-400 font-semibold px-4 py-2 rounded-xl text-sm"
                >
                  Odustani
                </Button>
                <Button
                  onClick={handleAutoGenerate}
                  className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold px-5 py-2.5 rounded-xl text-sm shadow-lg shadow-indigo-600/10 flex items-center gap-1.5"
                >
                  Pokreni generiranje
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* ==========================================
            CONFLICT DRAWER
        ========================================== */}
        {isConflictDrawerOpen && (
          <div className="fixed inset-0 z-50 flex flex-col md:flex-row justify-end items-end md:items-stretch">
            <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm" onClick={() => setIsConflictDrawerOpen(false)} />
            
            <div className="relative w-full md:max-w-lg bg-slate-900 border-t md:border-t-0 md:border-l border-slate-800 shadow-2xl flex flex-col h-[85vh] md:h-full z-10 rounded-t-3xl md:rounded-t-none">
              <div className="h-16 border-b border-slate-800 px-6 flex items-center justify-between bg-slate-950">
                <h3 className="font-bold text-lg text-slate-100 flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-amber-500 animate-bounce" />
                  ZOR Konflikti i Prekršaji
                </h3>
                <button
                  onClick={() => setIsConflictDrawerOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                
                {/* DYNAMIC SHIFT COVERAGE CONFIGURATION PANEL */}
                <div className="p-4 bg-slate-950/60 border border-slate-800/80 rounded-2xl space-y-3 shadow-inner">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-slate-200 text-xs flex items-center gap-1.5 uppercase tracking-wider">
                      <Settings className="w-4 h-4 text-indigo-400" />
                      Podešavanje minimuma radnika po smjeni
                    </h4>
                    
                    {/* Toggle switch for shift coverage rule */}
                    <div className="flex items-center gap-1 bg-slate-900 border border-slate-800 rounded-lg p-0.5 text-[10px]">
                      <button
                        type="button"
                        onClick={() => {
                          setCheckShiftCoverage(true);
                          addAuditLog("Uključeno pravilo minimalne pokrivenosti smjena.");
                        }}
                        className={`px-1.5 py-0.5 rounded font-extrabold transition-all cursor-pointer ${
                          checkShiftCoverage 
                            ? "bg-indigo-600 text-white shadow" 
                            : "text-slate-500 hover:text-slate-300"
                        }`}
                      >
                        Uklj.
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCheckShiftCoverage(false);
                          addAuditLog("Isključeno pravilo minimalne pokrivenosti smjena.");
                        }}
                        className={`px-1.5 py-0.5 rounded font-extrabold transition-all cursor-pointer ${
                          !checkShiftCoverage 
                            ? "bg-indigo-600 text-white shadow" 
                            : "text-slate-500 hover:text-slate-300"
                        }`}
                      >
                        Isklj.
                      </button>
                    </div>
                  </div>
                  
                  <p className="text-[10px] text-slate-500 leading-normal">
                    Podesite potreban broj zaposlenika za svaku aktivnu smjenu. Tablica i prekršaji pokrivenosti će se trenutno prilagoditi.
                  </p>
                  
                  {checkShiftCoverage ? (
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      {shiftTypes.map((st) => (
                        <div key={st.id} className="flex items-center justify-between p-2.5 bg-slate-900/60 border border-slate-850 rounded-xl">
                          <span className="text-xs font-bold text-slate-350 flex items-center gap-2">
                            <span className={`w-2 h-2 rounded-full ${st.code === "D" ? "bg-yellow-400" : st.code === "N" ? "bg-indigo-400" : st.code === "J" ? "bg-amber-400" : "bg-blue-400"}`} />
                            Smjena {st.code}:
                          </span>
                          <input
                            type="number"
                            min={0}
                            max={10}
                            value={shiftMinOverrides[st.id] ?? st.minRequired ?? 0}
                            onChange={(e) => {
                              const val = parseInt(e.target.value) || 0;
                              setShiftMinOverrides(prev => ({ ...prev, [st.id]: val }));
                              const updated = shiftTypes.map(item => ({
                                ...item,
                                minRequired: item.id === st.id ? val : (shiftMinOverrides[item.id] ?? item.minRequired)
                              }));
                              // Okida revalidaciju!
                              const result = generateSchedule({
                                startDate: selectedPeriod.startDate,
                                endDate: selectedPeriod.endDate,
                                employees: employees,
                                shiftTypes: updated,
                                groups: rotationGroups,
                                memberships: rotationMemberships,
                                absences,
                                lockedAssignments,
                                minDailyRestHours: minDailyRest,
                                checkShiftCoverage: checkShiftCoverage
                              });
                              setViolations(result.violations);
                            }}
                            className="w-12 px-1.5 py-1 bg-slate-950 border border-slate-800 rounded-lg text-slate-200 text-xs font-bold text-center focus:outline-none focus:border-indigo-500 transition-all"
                          />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-3 bg-slate-900/40 border border-dashed border-slate-800 rounded-xl text-center">
                      <p className="text-[10px] text-slate-500 font-semibold leading-relaxed">
                        Provjera minimalne pokrivenosti je trenutno isključena. Pravilo možete ponovno uključiti tipkom gore desno.
                      </p>
                    </div>
                  )}
                </div>
                {activeViolations.length === 0 ? (
                  <div className="text-center py-12 space-y-3">
                    <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
                    <h4 className="font-bold text-slate-200">Svi konflikti su riješeni!</h4>
                    <p className="text-xs text-slate-500">Raspored je potpuno usklađen s konfiguriranim pravilima.</p>
                  </div>
                ) : (
                  activeViolations.map((v) => {
                    const isOverridingThis = activeOverrideId === v.id;

                    return (
                      <div 
                        key={v.id} 
                        className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 shadow-lg bg-slate-950/40 backdrop-blur transition-all ${
                          v.severity === "ERROR" ? "border-rose-500/20" : "border-amber-500/20"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <h4 className="font-black text-xs text-slate-100">
                              {v.employeeName} · {v.date}
                            </h4>
                            <p className="text-[10px] text-slate-500 mt-0.5 uppercase tracking-wider font-semibold">
                              Pravilo: {v.ruleKey}
                            </p>
                          </div>
                          
                          <span className={`text-[8px] font-bold px-1.5 py-0.5 rounded uppercase border ${
                            v.severity === "ERROR"
                              ? "bg-rose-500/10 text-rose-400 border-rose-500/20"
                              : "bg-amber-500/10 text-amber-400 border-amber-500/20"
                          }`}>
                            {v.severity === "ERROR" ? "Blokator" : "Upozorenje"}
                          </span>
                        </div>

                        <p className="text-xs text-slate-300 leading-relaxed font-semibold">
                          {v.message}
                        </p>

                        {isOverridingThis ? (
                          <form onSubmit={handleSaveOverride} className="mt-2 space-y-3 pt-3 border-t border-slate-800/80">
                            <div>
                              <label className="block text-[10px] font-semibold text-slate-450 uppercase tracking-wider">
                                Razlog odobrenja (Override reason)
                              </label>
                              <input
                                type="text"
                                required
                                value={tempOverrideReason}
                                onChange={(e) => setTempOverrideReason(e.target.value)}
                                placeholder="Npr. Izvanredno pokrivanje objekta, pristanak radnika..."
                                className="mt-2 block w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-slate-200 placeholder-slate-650 focus:outline-none focus:ring-1 focus:ring-indigo-500 text-xs"
                              />
                            </div>
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setActiveOverrideId(null)}
                                className="px-2.5 py-1.5 border border-slate-850 hover:bg-slate-800 text-slate-400 rounded-lg text-[10px] font-bold"
                              >
                                Odustani
                              </button>
                              <Button
                                type="submit"
                                className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold px-3 py-1.5 rounded-lg text-[10px]"
                              >
                                Odobri konflikt
                              </Button>
                            </div>
                          </form>
                        ) : (
                          <div className="mt-2 pt-3 border-t border-slate-800/60 flex items-center justify-between">
                            <button
                              onClick={() => handleJumpToCell(v.date, v.employeeId, v.employeeName)}
                              className="text-[10px] text-indigo-400 hover:text-indigo-300 font-bold flex items-center gap-1 transition-colors"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Prikaži na kalendaru
                            </button>

                            <button
                              onClick={() => openOverrideForm(v.id)}
                              className="text-[10px] text-amber-400 hover:text-amber-300 font-bold flex items-center gap-1 transition-colors"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              Odobri uz razlog
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}

        {/* ==========================================
            SHIFT EDIT DRAWER (SLIDE-IN PANEL)
        ========================================== */}
        {isEditDrawerOpen && (
          <div className="fixed inset-0 z-50 flex flex-col md:flex-row justify-end items-end md:items-stretch">
            <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm" onClick={() => setIsEditDrawerOpen(false)} />
            
            <div className="relative w-full md:max-w-md bg-slate-900 border-t md:border-t-0 md:border-l border-slate-800 shadow-2xl flex flex-col h-[85vh] md:h-full z-10 rounded-t-3xl md:rounded-t-none">
              <div className="h-16 border-b border-slate-800 px-6 flex items-center justify-between bg-slate-950">
                <h3 className="font-bold text-lg text-slate-100 flex items-center gap-2">
                  <Edit3 className="w-5 h-5 text-indigo-400" />
                  Uredi smjenu
                </h3>
                <button
                  onClick={() => setIsEditDrawerOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveDrawer} className="flex-1 overflow-y-auto p-6 space-y-6">
                <div className="p-4 rounded-2xl bg-slate-950/40 border border-slate-850 space-y-2">
                  <div className="text-xs text-slate-400">
                    Zaposlenik: <span className="font-bold text-slate-250">{selectedCellEmpName}</span>
                  </div>
                  <div className="text-xs text-slate-400">
                    Datum smjene: <span className="font-bold text-slate-250">{selectedCellDate}</span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-350 uppercase tracking-wider">Vrsta smjene</label>
                  <select
                    value={drawerShiftId}
                    onChange={(e) => setDrawerShiftId(e.target.value)}
                    className="mt-2 block w-full px-4 py-3 bg-slate-950/60 border border-slate-800 rounded-xl text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-sm font-semibold"
                  >
                    {shiftTypes.map(st => (
                      <option key={st.id} value={st.id}>
                        {st.name} ({st.startTime} – {st.endTime})
                      </option>
                    ))}
                    <option value="DAY_OFF">Slobodan dan (DAY_OFF)</option>
                  </select>
                </div>

                <div className="flex items-center justify-between p-4 bg-slate-950/40 border border-slate-850 rounded-2xl">
                  <div>
                    <h4 className="font-bold text-xs text-slate-200 flex items-center gap-1.5">
                      {drawerLocked ? <Lock className="w-3.5 h-3.5 text-indigo-400" /> : <Unlock className="w-3.5 h-3.5 text-slate-500" />}
                      Zaključaj smjenu
                    </h4>
                    <p className="text-[10px] text-slate-500 mt-0.5">Automatski generator neće prebrisati ovu smjenu.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={drawerLocked}
                    onChange={(e) => setDrawerLocked(e.target.checked)}
                    className="h-4.5 w-4.5 rounded bg-slate-950 border-slate-800 text-indigo-600 focus:ring-indigo-500/20 transition-all"
                  />
                </div>

                {selectedAsgId && violations.some(v => v.assignmentId === selectedAsgId) && (
                  <div className="p-4 bg-rose-500/5 border border-rose-500/10 rounded-2xl space-y-2">
                    <h4 className="font-bold text-xs text-rose-400 flex items-center gap-1.5">
                      <AlertOctagon className="w-4 h-4 text-rose-500" />
                      Pronađen konflikt!
                    </h4>
                    {violations.filter(v => v.assignmentId === selectedAsgId).map((v) => (
                      <p key={v.id} className="text-[10px] text-rose-350 leading-relaxed font-semibold">
                        {v.message}
                      </p>
                    ))}
                  </div>
                )}

                <div className="pt-4 space-y-3">
                  <Button
                    type="submit"
                    className="w-full py-6 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold shadow-lg shadow-indigo-600/10 transition-all hover:scale-[1.01]"
                  >
                    Spremi izmjene
                  </Button>
                  
                  {selectedAsgId && (
                    <>
                      <button
                        type="button"
                        onClick={handleDeleteShift}
                        className="w-full py-3.5 rounded-xl border border-rose-500/20 hover:border-rose-500/30 bg-rose-500/5 hover:bg-rose-500/10 text-rose-400 text-xs font-bold transition-all flex items-center justify-center gap-1.5"
                      >
                        <Trash2 className="w-4.5 h-4.5" />
                        Ukloni smjenu
                      </button>

                      <div className="pt-4 border-t border-slate-800 space-y-3">
                        <label className="block text-xs font-semibold text-slate-350 uppercase tracking-wider">Atomska zamjena smjena (Swap)</label>
                        <p className="text-[10px] text-slate-500">Sustav će izvršiti transakciju uz provjeru ZOR pravila za oba zaposlenika.</p>
                        
                        <select
                          id="swapTargetSelect"
                          className="mt-2 block w-full px-4 py-3 bg-slate-950/60 border border-slate-800 rounded-xl text-slate-200 focus:outline-none text-sm font-semibold"
                        >
                          <option value="">Odaberi smjenu za zamjenu...</option>
                          {assignments
                            .filter(a => a.id !== selectedAsgId && a.shiftCode !== "DAY_OFF")
                            .map(a => (
                              <option key={a.id} value={a.id}>
                                {a.employeeName} - {a.date} ({a.shiftCode})
                              </option>
                            ))}
                        </select>

                        <button
                          type="button"
                          onClick={async () => {
                            const selectEl = document.getElementById("swapTargetSelect") as HTMLSelectElement;
                            const targetAsgId = selectEl?.value;
                            if (!targetAsgId) {
                              alert("Molimo odaberite ciljanu smjenu!");
                              return;
                            }
                            if (!version) return;
                            if (confirm("Jeste li sigurni da želite izvršiti atomsku zamjenu smjena?")) {
                              const res = await swapShiftsTransaction(orgId, version.id, selectedAsgId, targetAsgId);
                              if (res.success) {
                                alert("Uspješno zamijenjeno!");
                                refetchAssignments();
                                setIsEditDrawerOpen(false);
                              } else {
                                alert(`Greška pri zamjeni: ${(res as any).error || "Nepoznati prekršaj"}`);
                              }
                            }
                          }}
                          className="w-full py-3.5 rounded-xl border border-indigo-500/20 hover:border-indigo-500/30 bg-indigo-500/5 hover:bg-indigo-500/10 text-indigo-400 text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Scale className="w-4.5 h-4.5" />
                          Izvrši zamjenu (ZOR provjera)
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
