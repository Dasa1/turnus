"use client";

import React, { useState, useEffect } from "react";
import AppShell from "@/components/layout/AppShell";
import EmptyState from "@/components/ui/empty-state";
import { 
  Clock, 
  Calendar, 
  User, 
  Plus, 
  Trash2, 
  CheckCircle2, 
  AlertCircle,
  FileText,
  X,
  PlusCircle,
  Stethoscope,
  Plane
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useOrganization } from "@/context/organization-context";
import { 
  getEmployees, 
  getAbsences, 
  createAbsence as createAbsenceAction, 
  deleteAbsence as deleteAbsenceAction 
} from "@/app/actions/db-actions";

interface Absence {
  id: string;
  employeeId: string;
  employeeName: string;
  type: "VACATION" | "SICK" | "OTHER";
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  status: "APPROVED" | "PENDING";
  note: string;
}

interface SimpleEmployee {
  id: string;
  fullName: string;
}

export default function AbsencesPage() {
  const { selectedOrg } = useOrganization();
  const orgId = selectedOrg?.id || "demo-org-123";

  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  // Form states
  const [selectedEmpId, setSelectedEmpId] = useState("");
  const [absenceType, setAbsenceType] = useState<"VACATION" | "SICK" | "OTHER">("VACATION");
  const [startDate, setStartDate] = useState("2026-06-01");
  const [endDate, setEndDate] = useState("2026-06-07");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  // TanStack Queries - Zaposlenici
  const { data: employees = [] } = useQuery({
    queryKey: ["employees-simple", orgId],
    queryFn: async () => {
      const list = await getEmployees(orgId);
      return list
        .filter(emp => emp.isActive)
        .map(emp => ({
          id: emp.id,
          fullName: `${emp.firstName} ${emp.lastName}`,
          isActive: emp.isActive
        }));
    },
    enabled: !!orgId
  });

  // Postavi prvu selekciju zaposlenika nakon učitavanja
  useEffect(() => {
    if (employees.length > 0 && !selectedEmpId) {
      setSelectedEmpId(employees[0].id);
    }
  }, [employees, selectedEmpId]);

  // TanStack Queries - Odsutnosti
  const { data: absences = [], refetch: refetchAbsences } = useQuery<Absence[]>({
    queryKey: ["absences", orgId],
    queryFn: async () => {
      const dbAbsences = await getAbsences(orgId);
      return dbAbsences.map(abs => {
        const emp = employees.find(e => e.id === abs.employeeId);
        return {
          id: abs.id,
          employeeId: abs.employeeId,
          employeeName: emp ? emp.fullName : "Nepoznati zaposlenik",
          type: abs.type as "VACATION" | "SICK" | "OTHER",
          startDate: abs.startDate,
          endDate: abs.endDate,
          status: (abs.status || "APPROVED") as "APPROVED" | "PENDING",
          note: abs.note || ""
        };
      });
    },
    enabled: !!orgId && employees.length > 0
  });

  // Mutations
  const createMutation = useMutation({
    mutationFn: (data: { employeeId: string; startDate: string; endDate: string; type: string; note: string }) =>
      createAbsenceAction({ ...data, organizationId: orgId }),
    onSuccess: () => {
      refetchAbsences();
      // Reset fields & Close
      if (employees.length > 0) {
        setSelectedEmpId(employees[0].id);
      }
      setAbsenceType("VACATION");
      setStartDate("2026-06-01");
      setEndDate("2026-06-07");
      setNote("");
      setIsDrawerOpen(false);
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteAbsenceAction(id),
    onSuccess: () => refetchAbsences()
  });

  const handleAddAbsence = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!startDate || !endDate) {
      setError("Datumi početka i završetka su obavezni.");
      return;
    }

    if (new Date(startDate) > new Date(endDate)) {
      setError("Datum početka mora biti prije ili jednak datumu završetka.");
      return;
    }

    if (!selectedEmpId) {
      setError("Zaposlenik mora biti odabran.");
      return;
    }

    createMutation.mutate({
      employeeId: selectedEmpId,
      startDate,
      endDate,
      type: absenceType,
      note: note.trim()
    });
  };

  const removeAbsence = (id: string) => {
    if (confirm("Jeste li sigurni da želite obrisati ovu odsutnost?")) {
      deleteMutation.mutate(id);
    }
  };


  // Stats calculation
  const totalSick = absences.filter((a) => a.type === "SICK").length;
  const totalVacation = absences.filter((a) => a.type === "VACATION").length;

  return (
    <AppShell>
      <div className="p-4 md:p-8 max-w-7xl mx-auto min-h-full flex flex-col font-sans">
        {/* Header Action Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl md:text-3xl font-extrabold text-slate-100 flex items-center gap-3">
              <Clock className="w-8 h-8 text-indigo-500" />
              Odsutnosti Zaposlenika
            </h1>
            <p className="text-slate-400 text-sm mt-1">
              Evidencija godišnjih odmora, bolovanja i ostalih opravdanih odsutnosti koje sustav automatski poštuje pri generiranju smjena.
            </p>
          </div>

          <div>
            <Button
              onClick={() => setIsDrawerOpen(true)}
              className="bg-indigo-600 hover:bg-indigo-500 text-white font-semibold px-4 py-2.5 rounded-xl flex items-center gap-2 text-sm shadow-lg shadow-indigo-600/10 hover:scale-[1.01]"
            >
              <Plus className="w-4 h-4" />
              Prijavi odsutnost
            </Button>
          </div>
        </div>

        {/* Stats Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mb-8">
          <div className="p-4 bg-slate-900/40 border border-slate-800 p-5 rounded-2xl flex items-center justify-between shadow shadow-slate-950/20 backdrop-blur-md">
            <div>
              <p className="text-xs font-semibold text-slate-450 uppercase tracking-wider">Aktivnih bolovanja</p>
              <h3 className="text-3xl font-extrabold text-rose-450 mt-1">{totalSick}</h3>
            </div>
            <div className="w-12 h-12 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center">
              <Stethoscope className="w-6 h-6 text-rose-400" />
            </div>
          </div>

          <div className="p-4 bg-slate-900/40 border border-slate-800 p-5 rounded-2xl flex items-center justify-between shadow shadow-slate-950/20 backdrop-blur-md">
            <div>
              <p className="text-xs font-semibold text-slate-450 uppercase tracking-wider">Aktivnih godišnjih</p>
              <h3 className="text-3xl font-extrabold text-emerald-450 mt-1">{totalVacation}</h3>
            </div>
            <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
              <Plane className="w-6 h-6 text-emerald-400" />
            </div>
          </div>

          <div className="p-4 bg-slate-900/40 border border-slate-800 p-5 rounded-2xl flex items-center justify-between shadow shadow-slate-950/20 backdrop-blur-md">
            <div>
              <p className="text-xs font-semibold text-slate-450 uppercase tracking-wider">Ukupno odsutnosti</p>
              <h3 className="text-3xl font-extrabold text-slate-100 mt-1">{absences.length}</h3>
            </div>
            <div className="w-12 h-12 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center">
              <Calendar className="w-6 h-6 text-indigo-400" />
            </div>
          </div>
        </div>

        {absences.length === 0 ? (
          <div className="flex-1 flex flex-col justify-center py-12">
            <EmptyState
              title="Nema zabilježenih odsutnosti"
              description="Upišite bolovanja, godišnje odmore ili druge planirane odsutnosti zaposlenika kako bi ih generator automatski izuzeo iz rasporeda."
              icon={Clock}
              actionText="Unesi odsutnost"
              onActionClick={() => setIsDrawerOpen(true)}
            />
          </div>
        ) : (
          <div className="border border-slate-800/80 rounded-2xl overflow-hidden shadow-xl bg-slate-900/10 backdrop-blur-md">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800/80 bg-slate-900/30 text-xs font-semibold text-slate-400 uppercase tracking-wider">
                    <th className="py-4 px-6">Zaposlenik</th>
                    <th className="py-4 px-6">Vrsta odsutnosti</th>
                    <th className="py-4 px-6">Početak</th>
                    <th className="py-4 px-6">Završetak</th>
                    <th className="py-4 px-6">Status</th>
                    <th className="py-4 px-6">Napomena</th>
                    <th className="py-4 px-6 text-right">Akcije</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/50 text-sm text-slate-300">
                  {absences.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-900/20 transition-colors">
                      <td className="py-4 px-6 font-bold text-slate-100 flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center font-bold">
                          <User className="w-4 h-4" />
                        </div>
                        {item.employeeName}
                      </td>
                      <td className="py-4 px-6">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                          item.type === "SICK"
                            ? "bg-rose-500/5 text-rose-400 border-rose-500/10"
                            : item.type === "VACATION"
                            ? "bg-emerald-500/5 text-emerald-400 border-emerald-500/10"
                            : "bg-slate-500/5 text-slate-400 border-slate-500/10"
                        }`}>
                          {item.type === "SICK" ? "Bolovanje" : item.type === "VACATION" ? "Godišnji odmor" : "Ostalo"}
                        </span>
                      </td>
                      <td className="py-4 px-6 font-semibold">{item.startDate}</td>
                      <td className="py-4 px-6 font-semibold">{item.endDate}</td>
                      <td className="py-4 px-6">
                        <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                          Odobreno
                        </span>
                      </td>
                      <td className="py-4 px-6 text-slate-450 max-w-[240px] truncate" title={item.note}>
                        {item.note || "—"}
                      </td>
                      <td className="py-4 px-6 text-right">
                        <button
                          onClick={() => removeAbsence(item.id)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-rose-450 hover:bg-rose-500/10 transition-all"
                          title="Ukloni odsutnost"
                        >
                          <Trash2 className="w-4.5 h-4.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Add Absence Drawer Slider */}
        {isDrawerOpen && (
          <div className="fixed inset-0 z-50 flex justify-end">
            <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm" onClick={() => setIsDrawerOpen(false)} />
            
            <div className="relative w-full max-w-md bg-slate-900 border-l border-slate-800 shadow-2xl flex flex-col h-full z-10">
              <div className="h-16 border-b border-slate-800 px-6 flex items-center justify-between bg-slate-950">
                <h3 className="font-bold text-lg text-slate-100 flex items-center gap-2">
                  <PlusCircle className="w-5 h-5 text-indigo-400" />
                  Prijava nove odsutnosti
                </h3>
                <button
                  onClick={() => setIsDrawerOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleAddAbsence} className="flex-1 overflow-y-auto p-6 space-y-6">
                {/* Zaposlenik */}
                <div>
                  <label className="block text-xs font-semibold text-slate-350 uppercase tracking-wider">Zaposlenik</label>
                  <select
                    value={selectedEmpId}
                    onChange={(e) => setSelectedEmpId(e.target.value)}
                    className="mt-2 block w-full px-4 py-3 bg-slate-950/60 border border-slate-800 rounded-xl text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-sm font-semibold"
                  >
                    {employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.fullName}
                      </option>
                    ))}

                  </select>
                </div>

                {/* Vrsta odsutnosti */}
                <div>
                  <label className="block text-xs font-semibold text-slate-350 uppercase tracking-wider">Vrsta odsutnosti</label>
                  <select
                    value={absenceType}
                    onChange={(e) => setAbsenceType(e.target.value as "VACATION" | "SICK" | "OTHER")}
                    className="mt-2 block w-full px-4 py-3 bg-slate-950/60 border border-slate-800 rounded-xl text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-sm font-semibold"
                  >
                    <option value="VACATION">Godišnji odmor</option>
                    <option value="SICK">Bolovanje</option>
                    <option value="OTHER">Ostalo / Privatno</option>
                  </select>
                </div>

                {/* Datumi */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-350 uppercase tracking-wider">Početak</label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="mt-2 block w-full px-4 py-2.5 bg-slate-950/60 border border-slate-800 rounded-xl text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-sm font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-350 uppercase tracking-wider">Završetak</label>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="mt-2 block w-full px-4 py-2.5 bg-slate-950/60 border border-slate-800 rounded-xl text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-sm font-bold"
                    />
                  </div>
                </div>

                {/* Napomena */}
                <div>
                  <label className="block text-xs font-semibold text-slate-350 uppercase tracking-wider">Napomena / Obrazloženje</label>
                  <textarea
                    rows={3}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Unesite razlog odsutnosti ili medicinsku uputu..."
                    className="mt-2 block w-full px-4 py-2.5 bg-slate-950/60 border border-slate-800 rounded-xl text-slate-200 placeholder-slate-550 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-sm leading-relaxed"
                  />
                </div>

                {error && (
                  <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-rose-400 text-xs font-medium flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 flex-shrink-0" />
                    {error}
                  </div>
                )}

                {/* Submit Action */}
                <div className="pt-4">
                  <Button
                    type="submit"
                    className="w-full py-6 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold shadow-lg shadow-indigo-600/10 transition-all hover:scale-[1.01]"
                  >
                    Odobri i spremi
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
