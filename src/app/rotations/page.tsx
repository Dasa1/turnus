"use client";
 
import React, { useState, useEffect } from "react";
import AppShell from "@/components/layout/AppShell";
import { 
  RefreshCw, 
  ChevronRight, 
  ChevronLeft, 
  Check, 
  Info,
  Calendar,
  Users,
  Clock,
  Layers,
  ArrowRight,
  Sparkles,
  HelpCircle
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useOrganization } from "@/context/organization-context";
import { getEmployees, getRotationData, saveRotationMemberships } from "@/app/actions/db-actions";
 
interface Employee {
  id: string;
  fullName: string;
  team: string;
}
 
interface ShiftType {
  id: string;
  name: string;
  code: string;
  color: string;
}
 
interface StepItem {
  dayIndex: number;
  shiftTypeId: string | "DAY_OFF"; // "DAY_OFF" if it's a day off
  label: string;
}
 
interface GroupItem {
  id: string;
  name: string;
  offsetDays: number;
}

const SHIFT_TYPES: ShiftType[] = [
  { id: "1", name: "Dnevna smjena (12h)", code: "D", color: "yellow" },
  { id: "2", name: "Noćna smjena (12h)", code: "N", color: "indigo" },
  { id: "3", name: "Jutarnja smjena (8h)", code: "J", color: "amber" },
  { id: "4", name: "Popodnevna smjena (8h)", code: "P", color: "blue" }
];

const TEMPLATES = [
  { 
    id: "12/24", 
    name: "Turnus 12/24/12/48", 
    desc: "Uobičajeni model u zaštitarskim i servisnim službama.",
    cycleDays: 4,
    defaultSteps: [
      { dayIndex: 0, shiftTypeId: "1", label: "Dnevna" },
      { dayIndex: 1, shiftTypeId: "DAY_OFF", label: "Slobodno" },
      { dayIndex: 2, shiftTypeId: "2", label: "Noćna" },
      { dayIndex: 3, shiftTypeId: "DAY_OFF", label: "Slobodno" }
    ]
  },
  { 
    id: "24/48", 
    name: "Turnus 24/48", 
    desc: "Cjelodnevno dežurstvo od 24 sata nakon kojeg slijedi 48 sati odmora.",
    cycleDays: 3,
    defaultSteps: [
      { dayIndex: 0, shiftTypeId: "2", label: "Dežurstvo (24h)" },
      { dayIndex: 1, shiftTypeId: "DAY_OFF", label: "Odmor" },
      { dayIndex: 2, shiftTypeId: "DAY_OFF", label: "Slobodno" }
    ]
  },
  { 
    id: "2J2P2N2S", 
    name: "Rotacijski 2J / 2P / 2N / 2S", 
    desc: "Ciklus od 8 dana: po dvije jutarnje, popodnevne i noćne te dva slobodna dana.",
    cycleDays: 8,
    defaultSteps: [
      { dayIndex: 0, shiftTypeId: "3", label: "Jutro" },
      { dayIndex: 1, shiftTypeId: "3", label: "Jutro" },
      { dayIndex: 2, shiftTypeId: "4", label: "Popodne" },
      { dayIndex: 3, shiftTypeId: "4", label: "Popodne" },
      { dayIndex: 4, shiftTypeId: "2", label: "Noć" },
      { dayIndex: 5, shiftTypeId: "2", label: "Noć" },
      { dayIndex: 6, shiftTypeId: "DAY_OFF", label: "Slobodno" },
      { dayIndex: 7, shiftTypeId: "DAY_OFF", label: "Slobodno" }
    ]
  }
];

export default function RotationsPage() {
  const [currentStep, setCurrentStep] = useState(1);
  const queryClient = useQueryClient();
  const { selectedOrg } = useOrganization();
  const orgId = selectedOrg?.id || "demo-org-123";

  // Učitaj zaposlenike i podatke o rotaciji iz baze
  const { data: dbEmployees = [] } = useQuery({
    queryKey: ["employees", orgId],
    queryFn: () => getEmployees(orgId),
    enabled: !!orgId
  });

  const { data: dbRotationData } = useQuery({
    queryKey: ["rotationData", orgId],
    queryFn: () => getRotationData(orgId),
    enabled: !!orgId
  });

  const EMPLOYEES: Employee[] = React.useMemo(() => {
    return dbEmployees.map(emp => ({
      id: emp.id,
      fullName: `${emp.firstName} ${emp.lastName}`,
      team: emp.team || "Vatrogasci"
    }));
  }, [dbEmployees]);

  // Wizard States
  const [selectedTemplateId, setSelectedTemplateId] = useState("12/24");
  const [cycleLength, setCycleLength] = useState(4);
  const [cycleSteps, setCycleSteps] = useState<StepItem[]>(TEMPLATES[0].defaultSteps);
  
  const [groups, setGroups] = useState<GroupItem[]>([
    { id: "A", name: "Grupa A", offsetDays: 0 },
    { id: "B", name: "Grupa B", offsetDays: 1 },
    { id: "C", name: "Grupa C", offsetDays: 2 },
    { id: "D", name: "Grupa D", offsetDays: 3 }
  ]);

  // Employee Grouping mapping: employeeId -> groupId (A, B, C, D)
  const [empGroupMap, setEmpGroupMap] = useState<{ [empId: string]: string }>({});

  // Sinkronizacija članstava iz baze podataka pri učitavanju
  useEffect(() => {
    if (dbRotationData?.memberships && dbRotationData?.groups && dbEmployees.length > 0) {
      const initialMap: { [empId: string]: string } = {};
      
      dbRotationData.memberships.forEach(m => {
        const group = dbRotationData.groups.find(g => g.id === m.groupId);
        if (group) {
          const nameLower = group.name.toLowerCase();
          let letter = "";
          if (nameLower.includes("grupa a") || nameLower.includes("smjena a")) letter = "A";
          else if (nameLower.includes("grupa b") || nameLower.includes("smjena b")) letter = "B";
          else if (nameLower.includes("grupa c") || nameLower.includes("smjena c")) letter = "C";
          else if (nameLower.includes("grupa d") || nameLower.includes("smjena d")) letter = "D";
          
          if (letter) {
            initialMap[m.employeeId] = letter;
          }
        }
      });
      
      setEmpGroupMap(initialMap);
    }
  }, [dbRotationData, dbEmployees]);

  const [activeTurnusName, setActiveTurnusName] = useState("Vatrogasna smjena 24/7");

  // Step 1 helper
  const handleSelectTemplate = (id: string) => {
    setSelectedTemplateId(id);
    const tmpl = TEMPLATES.find(t => t.id === id);
    if (tmpl) {
      setCycleLength(tmpl.cycleDays);
      setCycleSteps(tmpl.defaultSteps);
      
      // Postavi defaultne grupe ovisno o ciklusu
      const newGroups: GroupItem[] = [];
      for (let i = 0; i < Math.min(tmpl.cycleDays, 4); i++) {
        const letter = String.fromCharCode(65 + i); // A, B, C, D...
        newGroups.push({ id: letter, name: `Grupa ${letter}`, offsetDays: i });
      }
      setGroups(newGroups);
    }
  };

  // Step 2 helper: change shift type for specific day
  const handleStepChange = (dayIdx: number, val: string) => {
    setCycleSteps(
      cycleSteps.map(step => 
        step.dayIndex === dayIdx 
          ? { 
              ...step, 
              shiftTypeId: val, 
              label: val === "DAY_OFF" ? "Slobodno" : SHIFT_TYPES.find(s => s.id === val)?.name.split(" ")[0] || "Smjena" 
            } 
          : step
      )
    );
  };

  // Step 3 helper: change offset for group
  const handleGroupOffsetChange = (groupId: string, val: number) => {
    setGroups(
      groups.map(g => g.id === groupId ? { ...g, offsetDays: val } : g)
    );
  };

  // Step 4 helper: move employee to different group
  const handleMoveEmployee = (empId: string, targetGroupId: string) => {
    setEmpGroupMap({
      ...empGroupMap,
      [empId]: targetGroupId
    });
  };

  // Wizard navigation
  const nextStep = () => {
    if (currentStep < 5) setCurrentStep(currentStep + 1);
  };

  const prevStep = () => {
    if (currentStep > 1) setCurrentStep(currentStep - 1);
  };

  const saveTurnus = async () => {
    if (!dbRotationData || !dbRotationData.groups || dbRotationData.groups.length === 0) {
      alert("Nisu učitane grupe iz baze podataka.");
      return;
    }

    const membershipsList: Array<{ employeeId: string; rotationGroupId: string; startsOn: string }> = [];

    Object.entries(empGroupMap).forEach(([empId, letter]) => {
      if (!letter) return;
      const group = dbRotationData.groups.find(g => {
        const nameLower = g.name.toLowerCase();
        if (letter === "A" && (nameLower.includes("grupa a") || nameLower.includes("smjena a"))) return true;
        if (letter === "B" && (nameLower.includes("grupa b") || nameLower.includes("smjena b"))) return true;
        if (letter === "C" && (nameLower.includes("grupa c") || nameLower.includes("smjena c"))) return true;
        if (letter === "D" && (nameLower.includes("grupa d") || nameLower.includes("smjena d"))) return true;
        return false;
      });

      if (group) {
        membershipsList.push({
          employeeId: empId,
          rotationGroupId: group.id,
          startsOn: "2026-06-01"
        });
      }
    });

    try {
      await saveRotationMemberships(orgId, membershipsList);
      queryClient.invalidateQueries({ queryKey: ["rotationData", orgId] });
      alert(`Čestitamo! Turnus '${activeTurnusName}' je uspješno spremljen. ${membershipsList.length} zaposlenika je raspoređeno.`);
      setCurrentStep(1);
    } catch (error) {
      console.error(error);
      alert("Greška pri spremanju članstava u bazu podataka.");
    }
  };

  // Step 5: Helper for 30-day preview grid
  const renderPreview = () => {
    const daysCount = 14; // Renderiramo 2 tjedna za preglednost na ekranu
    const dates = Array.from({ length: daysCount }, (_, i) => {
      const d = new Date("2026-06-01");
      d.setDate(d.getDate() + i);
      return {
        label: d.toLocaleDateString("hr-HR", { weekday: "short" }),
        num: d.getDate(),
        full: d.toISOString().split("T")[0]
      };
    });

    return (
      <div className="border border-slate-800 rounded-2xl overflow-hidden bg-slate-900/10 backdrop-blur-md">
        <div className="p-4 border-b border-slate-800 bg-slate-900/30 flex items-center justify-between">
          <h4 className="font-bold text-slate-100 flex items-center gap-2 text-sm">
            <Calendar className="w-4 h-4 text-indigo-400" />
            Vizualna rotacija grupa (01.06. - 14.06.)
          </h4>
          <span className="text-xs text-slate-450 font-medium">Prvih 14 dana ciklusa</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800/80 bg-slate-900/20 text-xs font-semibold text-slate-400">
                <th className="py-3 px-4 sticky left-0 bg-slate-900/90 backdrop-blur z-10 w-32 border-r border-slate-800">Grupa / Dan</th>
                {dates.map((d, i) => (
                  <th key={i} className="py-3 px-3 text-center min-w-[50px] border-r border-slate-800/40">
                    <span className="block text-[10px] uppercase font-bold text-slate-450">{d.label}</span>
                    <span className="block text-sm font-extrabold text-slate-200 mt-0.5">{d.num}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50 text-xs text-slate-350">
              {groups.map((group) => {
                // Zaposlenici u ovoj grupi
                const groupEmployees = EMPLOYEES.filter(emp => empGroupMap[emp.id] === group.id)
                  .map(e => e.fullName.split(" ")[0])
                  .join(", ");

                return (
                  <tr key={group.id} className="hover:bg-slate-900/10">
                    {/* Sticky left head */}
                    <td className="py-3.5 px-4 font-bold text-slate-100 sticky left-0 bg-slate-900/90 backdrop-blur z-10 w-32 border-r border-slate-800 shadow-md">
                      <div>{group.name}</div>
                      <div className="text-[10px] text-slate-450 font-normal truncate mt-0.5 max-w-[120px]" title={groupEmployees}>
                        {groupEmployees || "(prazno)"}
                      </div>
                    </td>

                    {/* Day cells */}
                    {dates.map((date, dayIdx) => {
                      // Izračunaj korak za ovu grupu na ovaj dan
                      // Formula: (dayIdx + cycleLength - groupOffset) % cycleLength
                      const indexInCycle = (dayIdx + cycleLength - (group.offsetDays % cycleLength)) % cycleLength;
                      const step = cycleSteps.find(s => s.dayIndex === indexInCycle) || cycleSteps[0];
                      const isDayOff = step.shiftTypeId === "DAY_OFF";
                      
                      const matchedShift = isDayOff ? null : SHIFT_TYPES.find(s => s.id === step.shiftTypeId);
                      
                      return (
                        <td key={dayIdx} className="py-3.5 px-1.5 text-center border-r border-slate-800/40">
                          <div className={`mx-auto w-9 h-9 rounded-lg flex items-center justify-center font-extrabold border text-xs tracking-tight transition-transform hover:scale-105 ${
                            isDayOff 
                              ? "bg-slate-950/40 text-slate-600 border-slate-850" 
                              : matchedShift?.color === "yellow"
                              ? "bg-yellow-500/10 text-yellow-400 border-yellow-500/20"
                              : matchedShift?.color === "indigo"
                              ? "bg-indigo-500/10 text-indigo-400 border-indigo-500/20"
                              : matchedShift?.color === "amber"
                              ? "bg-amber-500/10 text-amber-400 border-amber-500/20"
                              : "bg-blue-500/10 text-blue-400 border-blue-500/20"
                          }`}>
                            {isDayOff ? "S" : matchedShift?.code}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  return (
    <AppShell>
      <div className="p-4 md:p-8 max-w-5xl mx-auto min-h-full flex flex-col font-sans">
        
        {/* Wizard Header Progress Bar */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <h1 className="text-xl md:text-2xl font-black text-slate-100 flex items-center gap-2">
              <RefreshCw className="w-6 h-6 text-indigo-500 animate-spin" style={{ animationDuration: '6s' }} />
              Turnus Wizard
            </h1>
            <span className="text-xs font-bold px-3 py-1 rounded-full bg-indigo-600/10 text-indigo-400 border border-indigo-500/20 shadow">
              Korak {currentStep} od 5
            </span>
          </div>

          {/* Progress Visual Tracker */}
          <div className="grid grid-cols-5 gap-2 h-1.5 bg-slate-900 rounded-full overflow-hidden border border-slate-800/40">
            {Array.from({ length: 5 }, (_, i) => (
              <div 
                key={i} 
                className={`h-full rounded-full transition-all duration-300 ${
                  currentStep >= i + 1 ? "bg-indigo-600 shadow" : "bg-transparent"
                }`} 
              />
            ))}
          </div>
        </div>

        {/* ==========================================
            WIZARD STEPS CONTENT
        ========================================== */}
        <div className="flex-1 bg-slate-900/40 border border-slate-800 p-6 md:p-8 rounded-3xl backdrop-blur-md shadow-2xl relative flex flex-col min-h-[460px] justify-between">
          
          {/* STEP 1: Odabir predloška */}
          {currentStep === 1 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg md:text-xl font-extrabold text-slate-100 flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-indigo-400" />
                  Korak 1: Odaberite predložak turnusa
                </h2>
                <p className="text-xs md:text-sm text-slate-400 mt-1 leading-relaxed">
                  Odaberite jedan od standardnih hrvatskih modela rotacije ili krenite ispočetka. Odabir postavlja osnovne parametre.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {TEMPLATES.map((tmpl) => (
                  <button
                    key={tmpl.id}
                    onClick={() => handleSelectTemplate(tmpl.id)}
                    className={`text-left p-5 rounded-2xl border transition-all duration-200 hover:scale-[1.01] flex flex-col justify-between h-44 shadow-lg ${
                      selectedTemplateId === tmpl.id
                        ? "bg-indigo-500/5 border-indigo-600 text-slate-100 ring-2 ring-indigo-500/10 shadow-indigo-600/5"
                        : "bg-slate-950/40 border-slate-800 hover:border-slate-700 text-slate-300"
                    }`}
                  >
                    <div>
                      <h4 className="font-bold text-sm text-slate-100">{tmpl.name}</h4>
                      <p className="text-xs text-slate-450 mt-2 leading-relaxed">{tmpl.desc}</p>
                    </div>
                    
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-slate-950 text-indigo-400 border border-slate-800/80 mt-auto">
                      Ciklus: {tmpl.cycleDays} dana
                    </span>
                  </button>
                ))}
              </div>

              {/* Turnus Name Input */}
              <div className="pt-4 border-t border-slate-800/40 max-w-md">
                <label className="block text-xs font-semibold text-slate-350 uppercase tracking-wider">Naziv ovog turnusa</label>
                <input
                  type="text"
                  value={activeTurnusName}
                  onChange={(e) => setActiveTurnusName(e.target.value)}
                  className="mt-2 block w-full px-4 py-3 bg-slate-950/60 border border-slate-800 rounded-xl text-slate-200 font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-sm shadow"
                />
              </div>
            </div>
          )}

          {/* STEP 2: Definiranje ciklusa */}
          {currentStep === 2 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg md:text-xl font-extrabold text-slate-100 flex items-center gap-2">
                  <Clock className="w-5 h-5 text-indigo-400" />
                  Korak 2: Definirajte ciklus dana
                </h2>
                <p className="text-xs md:text-sm text-slate-400 mt-1 leading-relaxed">
                  Za svaki dan u ciklusu odaberite vrstu smjene. Prazan dan označava slobodan dan. Ciklus se ponavlja u beskonačnost.
                </p>
              </div>

              {/* Cycle configuration list */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {Array.from({ length: cycleLength }, (_, dayIdx) => {
                  const step = cycleSteps.find(s => s.dayIndex === dayIdx) || { dayIndex: dayIdx, shiftTypeId: "DAY_OFF", label: "Slobodno" };
                  
                  return (
                    <div key={dayIdx} className="p-4 rounded-2xl bg-slate-950/40 border border-slate-800 shadow-md flex flex-col justify-between gap-3 text-center">
                      <div className="text-xs font-bold text-slate-450 uppercase">Dan {dayIdx + 1}</div>
                      
                      <select
                        value={step.shiftTypeId}
                        onChange={(e) => handleStepChange(dayIdx, e.target.value)}
                        className="bg-slate-900 border border-slate-800 text-slate-300 font-semibold px-2 py-2.5 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors w-full text-center"
                      >
                        <option value="DAY_OFF">Slobodno (Odmor)</option>
                        {SHIFT_TYPES.map(st => (
                          <option key={st.id} value={st.id}>
                            {st.name.split(" ")[0]} ({st.code})
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })}
              </div>

              <div className="p-4 rounded-2xl bg-indigo-500/5 border border-indigo-500/10 flex gap-3 text-xs text-indigo-300 items-start max-w-xl">
                <Info className="w-4.5 h-4.5 text-indigo-400 flex-shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  Prema odabranom ciklusu, radnik koji krene na prvi dan radit će smjenu, zatim imati slobodan dan pa noćnu. Ciklus se automatski pomiče.
                </p>
              </div>
            </div>
          )}

          {/* STEP 3: Konfiguracija grupa */}
          {currentStep === 3 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg md:text-xl font-extrabold text-slate-100 flex items-center gap-2">
                  <Layers className="w-5 h-5 text-indigo-400" />
                  Korak 3: Konfigurirajte rotacijske grupe
                </h2>
                <p className="text-xs md:text-sm text-slate-400 mt-1 leading-relaxed">
                  Da biste osigurali 24/7 pokrivenost, podijelite turnus u grupe. Svaka grupa kreće s određenim pomakom (offset) u danima.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-3xl">
                {groups.map((group) => (
                  <div key={group.id} className="p-4 rounded-2xl bg-slate-950/40 border border-slate-800 shadow-md flex items-center justify-between gap-4">
                    <div>
                      <h4 className="font-bold text-slate-200">{group.name}</h4>
                      <p className="text-[10px] text-slate-450 mt-0.5">Offset početne pozicije</p>
                    </div>
                    
                    <div className="flex items-center gap-2">
                      <label className="text-xs text-slate-400 font-medium">Pomak:</label>
                      <input
                        type="number"
                        min="0"
                        max={cycleLength - 1}
                        value={group.offsetDays}
                        onChange={(e) => handleGroupOffsetChange(group.id, parseInt(e.target.value, 10) || 0)}
                        className="w-16 px-2.5 py-1.5 bg-slate-900 border border-slate-800 rounded-lg text-slate-200 font-extrabold text-center text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      />
                      <span className="text-xs text-slate-500">dana</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* STEP 4: Pridruživanje zaposlenika */}
          {currentStep === 4 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg md:text-xl font-extrabold text-slate-100 flex items-center gap-2">
                  <Users className="w-5 h-5 text-indigo-400" />
                  Korak 4: Pridružite zaposlenike u grupe
                </h2>
                <p className="text-xs md:text-sm text-slate-400 mt-1 leading-relaxed">
                  Preraspodijelite zaposlenike u kreirane rotacijske grupe kako bi sustav točno znao tko kada starta sa svojim ciklusom.
                </p>
              </div>

              {/* Interactive columns view */}
              <div className="grid grid-cols-1 md:grid-cols-5 gap-4 items-start">
                
                {/* Left: Unassigned or employees pool */}
                <div className="md:col-span-2 border border-slate-800 rounded-2xl p-4 bg-slate-950/20 flex flex-col h-72">
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3 border-b border-slate-800 pb-2">Popis zaposlenika</h4>
                  <div className="space-y-2 overflow-y-auto flex-1 pr-1">
                    {EMPLOYEES.map((emp) => {
                      const curGroupId = empGroupMap[emp.id];
                      return (
                        <div key={emp.id} className="p-3 bg-slate-900/60 border border-slate-800 rounded-xl flex items-center justify-between shadow-sm">
                          <div>
                            <p className="font-bold text-xs text-slate-200 leading-tight">{emp.fullName}</p>
                            <p className="text-[9px] text-slate-500 mt-0.5">{emp.team}</p>
                          </div>
                          
                          {/* Selection pill */}
                          <select
                            value={curGroupId || ""}
                            onChange={(e) => handleMoveEmployee(emp.id, e.target.value)}
                            className="bg-slate-950 border border-slate-800 text-[10px] font-bold text-indigo-400 px-2 py-1 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
                          >
                            <option value="">Odaberi grupu</option>
                            {groups.map(g => (
                              <option key={g.id} value={g.id}>{g.name}</option>
                            ))}
                          </select>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Right: Group Buckets display */}
                <div className="md:col-span-3 grid grid-cols-2 gap-4">
                  {groups.map((group) => {
                    const groupEmps = EMPLOYEES.filter(emp => empGroupMap[emp.id] === group.id);
                    return (
                      <div key={group.id} className="border border-slate-800 rounded-2xl p-4 bg-slate-950/40 min-h-[135px] flex flex-col">
                        <div className="flex items-center justify-between mb-2.5 pb-1.5 border-b border-slate-800">
                          <span className="font-bold text-xs text-slate-100">{group.name}</span>
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-slate-900 text-indigo-400 border border-slate-850">
                            {groupEmps.length} zaposlenik
                          </span>
                        </div>
                        
                        <div className="space-y-1.5 flex-1 overflow-y-auto">
                          {groupEmps.length === 0 ? (
                            <div className="text-[10px] text-slate-600 text-center py-6">Nema zaposlenika u grupi.</div>
                          ) : (
                            groupEmps.map((emp) => (
                              <div key={emp.id} className="px-2 py-1.5 bg-slate-900 border border-slate-800/80 rounded-lg text-[10px] font-bold text-slate-350 flex items-center justify-between">
                                <span>{emp.fullName}</span>
                                <button 
                                  onClick={() => handleMoveEmployee(emp.id, "")}
                                  className="text-[9px] text-slate-500 hover:text-rose-400 transition-colors"
                                >
                                  Ukloni
                                </button>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* STEP 5: Pregled i spremanje */}
          {currentStep === 5 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg md:text-xl font-extrabold text-slate-100 flex items-center gap-2">
                  <Check className="w-5 h-5 text-indigo-400" />
                  Korak 5: Pregledajte i spremite turnus
                </h2>
                <p className="text-xs md:text-sm text-slate-400 mt-1 leading-relaxed">
                  Provjerite vizualni pregled rotacije za idućih 14 dana. Ako rotacije izgledaju ispravno, spremite i aktivirajte turnus u organizaciji.
                </p>
              </div>

              {/* Render dynamic generated preview */}
              {renderPreview()}
            </div>
          )}

          {/* ==========================================
              NAVIGATION CONTROLS FOOTER
          ========================================== */}
          <div className="mt-8 pt-6 border-t border-slate-800/60 flex items-center justify-between">
            {/* Back button */}
            <Button
              onClick={prevStep}
              disabled={currentStep === 1}
              className={`bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-300 font-semibold px-4 py-2 rounded-xl flex items-center gap-1.5 text-xs transition-transform ${
                currentStep === 1 ? "opacity-30 cursor-not-allowed" : "hover:scale-[1.01]"
              }`}
            >
              <ChevronLeft className="w-4 h-4" />
              Prethodno
            </Button>

            {/* Next or Save Button */}
            {currentStep < 5 ? (
              <Button
                onClick={nextStep}
                className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold px-5 py-2.5 rounded-xl flex items-center gap-1.5 text-xs shadow-lg shadow-indigo-600/10 transition-transform hover:scale-[1.01]"
              >
                Sljedeće
                <ChevronRight className="w-4 h-4" />
              </Button>
            ) : (
              <Button
                onClick={saveTurnus}
                className="bg-indigo-600 hover:bg-indigo-500 text-white font-black px-6 py-3 rounded-xl flex items-center gap-2 text-xs shadow-xl shadow-indigo-600/20 hover:scale-[1.02] transition-all"
              >
                <Sparkles className="w-4 h-4 animate-pulse text-yellow-400" />
                Aktiviraj i završi
              </Button>
            )}
          </div>

        </div>
      </div>
    </AppShell>
  );
}
