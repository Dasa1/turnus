"use client";

import React, { useState } from "react";
import AppShell from "@/components/layout/AppShell";
import EmptyState from "@/components/ui/empty-state";
import { 
  Users, 
  UserPlus, 
  FileSpreadsheet, 
  Search, 
  Trash2, 
  Edit3, 
  Check, 
  X, 
  SlidersHorizontal,
  Mail,
  Clock,
  Briefcase
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useOrganization } from "@/context/organization-context";
import { 
  getEmployees, 
  createEmployee as createEmployeeAction, 
  toggleEmployeeActive as toggleEmployeeActiveAction, 
  deleteEmployee as deleteEmployeeAction, 
  importEmployeesCSV as importEmployeesCSVAction,
  updateEmployee as updateEmployeeAction
} from "@/app/actions/db-actions";

interface Employee {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  team: string;
  contractHours: number;
  isActive: boolean;
}

const TEAMS = ["Vatrogasci", "Tehnički odjel", "Administracija"];

export default function EmployeesPage() {
  const { selectedOrg } = useOrganization();
  const orgId = selectedOrg?.id || "demo-org-123";

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTeamFilter, setSelectedTeamFilter] = useState("Svi");

  // Modals state
  const [isAddDrawerOpen, setIsAddDrawerOpen] = useState(false);
  const [isCsvModalOpen, setIsCsvModalOpen] = useState(false);
  const [editingEmployeeId, setEditingEmployeeId] = useState<string | null>(null);

  // Form state
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [team, setTeam] = useState(TEAMS[0]);
  const [contractHours, setContractHours] = useState(40);
  const [errors, setErrors] = useState<{ [key: string]: string }>({});

  // CSV State
  const [csvText, setCsvText] = useState("");
  const [csvError, setCsvError] = useState("");

  // TanStack Query za dohvat zaposlenika
  const { data: employees = [], refetch, isLoading } = useQuery<Employee[]>({
    queryKey: ["employees", orgId],
    queryFn: async () => {
      const dbEmployees = await getEmployees(orgId);
      return dbEmployees.map(emp => ({
        id: emp.id,
        firstName: emp.firstName,
        lastName: emp.lastName,
        email: emp.email,
        team: emp.team,
        contractHours: emp.contractHours,
        isActive: emp.isActive
      }));
    },
    enabled: !!orgId
  });

  // Mutations
  const createMutation = useMutation({
    mutationFn: (data: { firstName: string; lastName: string; email: string; team: string; contractHours: number }) =>
      createEmployeeAction({ ...data, organizationId: orgId }),
    onSuccess: () => {
      refetch();
      // Reset & Close
      setFirstName("");
      setLastName("");
      setEmail("");
      setTeam(TEAMS[0]);
      setContractHours(40);
      setErrors({});
      setEditingEmployeeId(null);
      setIsAddDrawerOpen(false);
    }
  });

  const updateMutation = useMutation({
    mutationFn: (data: { id: string; firstName: string; lastName: string; email: string; team: string; contractHours: number }) =>
      updateEmployeeAction(data.id, {
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        team: data.team,
        contractHours: data.contractHours
      }),
    onSuccess: () => {
      refetch();
      // Reset & Close
      setFirstName("");
      setLastName("");
      setEmail("");
      setTeam(TEAMS[0]);
      setContractHours(40);
      setErrors({});
      setEditingEmployeeId(null);
      setIsAddDrawerOpen(false);
    }
  });

  const toggleActiveMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => toggleEmployeeActiveAction(id, isActive),
    onSuccess: () => refetch()
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteEmployeeAction(id),
    onSuccess: () => refetch()
  });

  const csvImportMutation = useMutation({
    mutationFn: (list: Array<{ firstName: string; lastName: string; email: string; team: string; contractHours: number }>) =>
      importEmployeesCSVAction(orgId, list),
    onSuccess: () => {
      refetch();
      setCsvText("");
      setCsvError("");
      setIsCsvModalOpen(false);
    }
  });

  const handleAddEmployee = (e: React.FormEvent) => {
    e.preventDefault();
    const newErrors: { [key: string]: string } = {};

    if (!firstName.trim()) newErrors.firstName = "Ime je obavezno";
    if (!lastName.trim()) newErrors.lastName = "Prezime je obavezno";
    if (email && !/\S+@\S+\.\S+/.test(email)) newErrors.email = "E-mail format je neispravan";

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    if (editingEmployeeId) {
      updateMutation.mutate({
        id: editingEmployeeId,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        team,
        contractHours
      });
    } else {
      createMutation.mutate({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        team,
        contractHours
      });
    }
  };

  const handleCsvImport = () => {
    if (!csvText.trim()) {
      setCsvError("Tekstualno polje je prazno.");
      return;
    }

    const lines = csvText.split("\n");
    const newEmployees: Array<{ firstName: string; lastName: string; email: string; team: string; contractHours: number }> = [];
    let parsedCount = 0;

    lines.forEach((line) => {
      if (!line.trim()) return;
      const parts = line.split(/[;,]/); // Split po zarezu ili točka-zarezu
      if (parts.length >= 2) {
        const fName = parts[0]?.trim();
        const lName = parts[1]?.trim();
        const mail = parts[2]?.trim() || "";
        const t = parts[3]?.trim() || TEAMS[0];
        const hours = parseInt(parts[4]?.trim() || "40", 10) || 40;

        if (fName && lName) {
          newEmployees.push({
            firstName: fName,
            lastName: lName,
            email: mail,
            team: TEAMS.includes(t) ? t : TEAMS[0],
            contractHours: hours
          });
          parsedCount++;
        }
      }
    });

    if (parsedCount === 0) {
      setCsvError("Nije prepoznat ispravan format. Koristite: Ime, Prezime, E-mail, Tim, Sati");
      return;
    }

    csvImportMutation.mutate(newEmployees);
  };

  const toggleEmployeeActive = (id: string) => {
    const emp = employees.find(e => e.id === id);
    if (emp) {
      toggleActiveMutation.mutate({ id, isActive: !emp.isActive });
    }
  };

  const deleteEmployee = (id: string) => {
    if (confirm("Jeste li sigurni da želite ukloniti ovog zaposlenika?")) {
      deleteMutation.mutate(id);
    }
  };

  // Filter & Search Logic
  const filteredEmployees = employees.filter((emp) => {
    const fullName = `${emp.firstName} ${emp.lastName}`.toLowerCase();
    const query = searchQuery.toLowerCase();
    const matchesSearch = fullName.includes(query) || (emp.email && emp.email.toLowerCase().includes(query));
    const matchesTeam = selectedTeamFilter === "Svi" || emp.team === selectedTeamFilter;
    return matchesSearch && matchesTeam;
  });

  return (
    <AppShell>
      <div className="p-4 md:p-8 max-w-7xl mx-auto min-h-full flex flex-col">
        {/* Header Action Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl md:text-3xl font-extrabold text-slate-100 flex items-center gap-3">
              <Users className="w-8 h-8 text-indigo-500" />
              Zaposlenici
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 border border-slate-700/50">
                {employees.length} ukupno
              </span>
            </h1>
            <p className="text-slate-400 text-sm mt-1">
              Upravljanje zaposlenicima, ugovorenim satima i raspoređivanje po timovima.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Button
              onClick={() => setIsCsvModalOpen(true)}
              className="bg-slate-900 border border-slate-800 hover:border-slate-700 hover:bg-slate-800 text-slate-300 font-semibold px-4 py-2.5 rounded-xl flex items-center gap-2 text-sm shadow-md"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
              Uvoz iz CSV-a
            </Button>
            <Button 
              onClick={() => {
                setEditingEmployeeId(null);
                setFirstName("");
                setLastName("");
                setEmail("");
                setTeam(TEAMS[0]);
                setContractHours(40);
                setErrors({});
                setIsAddDrawerOpen(true);
              }}
              className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold px-4 py-2.5 rounded-xl flex items-center gap-2 text-xs shadow-lg shadow-indigo-600/10 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              Novi zaposlenik
            </Button>
          </div>
        </div>

        {employees.length === 0 ? (
          <div className="flex-1 flex flex-col justify-center py-12">
            <EmptyState
              title="Zaposlenici nisu uneseni"
              description="Da biste kreirali rasporede, najprije morate dodati svoje zaposlenike. Uvezite ih iz CSV datoteke ili ih unesite ručno."
              icon={Users}
              actionText="Uvezi zaposlenike (CSV)"
              onActionClick={() => setIsCsvModalOpen(true)}
            />
          </div>
        ) : (
          <div className="flex-1 flex flex-col gap-6">
            {/* Filters Row */}
            <div className="flex flex-col sm:flex-row gap-4 bg-slate-900/40 border border-slate-800/80 p-4 rounded-2xl backdrop-blur-md">
              {/* Search */}
              <div className="relative flex-1 rounded-xl shadow-sm max-w-md">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                  <Search className="h-4 w-4" />
                </div>
                <input
                  type="text"
                  placeholder="Pretraži zaposlenike po imenu ili e-mailu..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="block w-full pl-9 pr-4 py-2 bg-slate-950/60 border border-slate-800 rounded-xl text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-sm"
                />
              </div>

              {/* Team Filter */}
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-slate-400" />
                <select
                  value={selectedTeamFilter}
                  onChange={(e) => setSelectedTeamFilter(e.target.value)}
                  className="bg-slate-950 border border-slate-800 text-slate-300 px-3 py-2 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
                >
                  <option value="Svi">Svi timovi</option>
                  {TEAMS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Data Table */}
            <div className="border border-slate-800/80 rounded-2xl overflow-hidden shadow-xl bg-slate-900/10 backdrop-blur-md">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800/80 bg-slate-900/30 text-xs font-semibold text-slate-400 uppercase tracking-wider">
                      <th className="py-4 px-6">Ime i Prezime</th>
                      <th className="py-4 px-6">E-mail</th>
                      <th className="py-4 px-6">Tim</th>
                      <th className="py-4 px-6">Sati tjedno</th>
                      <th className="py-4 px-6">Status</th>
                      <th className="py-4 px-6 text-right">Akcije</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/50 text-sm text-slate-300">
                    {filteredEmployees.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="text-center py-12 text-slate-500 font-medium">
                          Nije pronađen niti jedan zaposlenik koji odgovara kriterijima.
                        </td>
                      </tr>
                    ) : (
                      filteredEmployees.map((emp) => (
                        <tr key={emp.id} className="hover:bg-slate-900/20 transition-colors">
                          <td className="py-4 px-6 font-bold text-slate-100 flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center font-bold">
                              {emp.firstName[0]}
                              {emp.lastName[0]}
                            </div>
                            {emp.firstName} {emp.lastName}
                          </td>
                          <td className="py-4 px-6 text-slate-400">{emp.email}</td>
                          <td className="py-4 px-6 font-semibold">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${
                              emp.team === "Tehnički odjel"
                                ? "bg-amber-500/5 text-amber-400 border-amber-500/10"
                                : emp.team === "Vatrogasci"
                                ? "bg-indigo-500/5 text-indigo-400 border-indigo-500/10"
                                : "bg-slate-500/5 text-slate-400 border-slate-500/10"
                            }`}>
                              {emp.team}
                            </span>
                          </td>
                          <td className="py-4 px-6 font-semibold">{emp.contractHours} h</td>
                          <td className="py-4 px-6">
                            <button
                              onClick={() => toggleEmployeeActive(emp.id)}
                              className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold border transition-all duration-200 ${
                                emp.isActive
                                  ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20 hover:bg-emerald-500/20"
                                  : "bg-slate-800 text-slate-500 border-slate-700 hover:bg-slate-750"
                              }`}
                            >
                              {emp.isActive ? "Aktivno" : "Neaktivno"}
                            </button>
                          </td>
                          <td className="py-4 px-6 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button 
                                onClick={() => {
                                  setEditingEmployeeId(emp.id);
                                  setFirstName(emp.firstName);
                                  setLastName(emp.lastName);
                                  setEmail(emp.email || "");
                                  setTeam(emp.team);
                                  setContractHours(emp.contractHours);
                                  setErrors({});
                                  setIsAddDrawerOpen(true);
                                }}
                                className="p-1.5 rounded-lg text-slate-450 hover:text-slate-200 hover:bg-slate-800 transition-all"
                                title="Uredi"
                              >
                                <Edit3 className="w-4.5 h-4.5" />
                              </button>
                              <button
                                onClick={() => deleteEmployee(emp.id)}
                                className="p-1.5 rounded-lg text-slate-450 hover:text-rose-400 hover:bg-rose-500/10 transition-all"
                                title="Ukloni"
                              >
                                <Trash2 className="w-4.5 h-4.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Add Employee Drawer */}
        {isAddDrawerOpen && (
          <div className="fixed inset-0 z-50 flex justify-end">
            <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm" onClick={() => setIsAddDrawerOpen(false)} />
            
            <div className="relative w-full max-w-md bg-slate-900 border-l border-slate-800 shadow-2xl flex flex-col h-full z-10">
              <div className="h-16 border-b border-slate-800 px-6 flex items-center justify-between bg-slate-950">
                <h3 className="font-bold text-lg text-slate-100 flex items-center gap-2">
                  <UserPlus className="w-5 h-5 text-indigo-400" />
                  {editingEmployeeId ? "Uredi zaposlenika" : "Novi zaposlenik"}
                </h3>
                <button
                  onClick={() => setIsAddDrawerOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleAddEmployee} className="flex-1 overflow-y-auto p-6 space-y-6">
                {/* Ime */}
                <div>
                  <label className="block text-xs font-semibold text-slate-350 uppercase tracking-wider">Ime *</label>
                  <input
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="Npr. Ivan"
                    className="mt-2 block w-full px-4 py-3 bg-slate-950/60 border border-slate-800 rounded-xl text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-sm"
                  />
                  {errors.firstName && <p className="text-xs text-rose-400 mt-1 font-medium">{errors.firstName}</p>}
                </div>

                {/* Prezime */}
                <div>
                  <label className="block text-xs font-semibold text-slate-350 uppercase tracking-wider">Prezime *</label>
                  <input
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Npr. Horvat"
                    className="mt-2 block w-full px-4 py-3 bg-slate-950/60 border border-slate-800 rounded-xl text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-sm"
                  />
                  {errors.lastName && <p className="text-xs text-rose-400 mt-1 font-medium">{errors.lastName}</p>}
                </div>

                {/* E-mail */}
                <div>
                  <label className="block text-xs font-semibold text-slate-350 uppercase tracking-wider">E-mail adresa</label>
                  <div className="mt-2 relative rounded-xl shadow-sm">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                      <Mail className="h-4.5 w-4.5" />
                    </div>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="ivan.horvat@zastita.hr"
                      className="block w-full pl-10 pr-4 py-3 bg-slate-950/60 border border-slate-800 rounded-xl text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-sm"
                    />
                  </div>
                  {errors.email && <p className="text-xs text-rose-400 mt-1 font-medium">{errors.email}</p>}
                </div>

                {/* Tim */}
                <div>
                  <label className="block text-xs font-semibold text-slate-350 uppercase tracking-wider">Tim</label>
                  <div className="mt-2 relative rounded-xl shadow-sm">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                      <Briefcase className="h-4.5 w-4.5" />
                    </div>
                    <select
                      value={team}
                      onChange={(e) => setTeam(e.target.value)}
                      className="block w-full pl-10 pr-4 py-3 bg-slate-950/60 border border-slate-800 rounded-xl text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-sm font-semibold"
                    >
                      {TEAMS.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Sati tjedno */}
                <div>
                  <label className="block text-xs font-semibold text-slate-350 uppercase tracking-wider">Ugovoreni sati tjedno</label>
                  <div className="mt-2 relative rounded-xl shadow-sm">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                      <Clock className="h-4.5 w-4.5" />
                    </div>
                    <input
                      type="number"
                      value={contractHours}
                      onChange={(e) => setContractHours(parseInt(e.target.value, 10) || 40)}
                      placeholder="40"
                      min="1"
                      max="60"
                      className="block w-full pl-10 pr-4 py-3 bg-slate-950/60 border border-slate-800 rounded-xl text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-sm font-semibold"
                    />
                  </div>
                </div>

                {/* Submit Action */}
                <div className="pt-4">
                  <Button
                    type="submit"
                    className="w-full py-6 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold shadow-lg shadow-indigo-600/10 transition-all hover:scale-[1.01]"
                  >
                    {editingEmployeeId ? "Spremi izmjene" : "Spremi zaposlenika"}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* CSV Import Modal */}
        {isCsvModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm" onClick={() => setIsCsvModalOpen(false)} />
            
            <div className="relative w-full max-w-lg bg-slate-900 border border-slate-800 shadow-2xl rounded-2xl flex flex-col overflow-hidden z-10 max-h-[90vh]">
              <div className="h-16 border-b border-slate-800 px-6 flex items-center justify-between bg-slate-950">
                <h3 className="font-bold text-lg text-slate-100 flex items-center gap-2">
                  <FileSpreadsheet className="w-5 h-5 text-emerald-400" />
                  Grupni uvoz iz CSV-a
                </h3>
                <button
                  onClick={() => setIsCsvModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-4 overflow-y-auto flex-1">
                <p className="text-xs text-slate-400 leading-relaxed">
                  Zalijepite podatke zaposlenika. Svaki red predstavlja jednog zaposlenika u formatu:<br />
                  <code className="text-indigo-400 bg-slate-950 px-1.5 py-0.5 rounded font-mono block mt-1.5 text-[10px]">
                    Ime, Prezime, E-mail (neobavezno), Tim (neobavezno), Sati tjedno (neobavezno)
                  </code>
                </p>

                <textarea
                  rows={8}
                  placeholder={`Ivan, Horvat, ivan@zastita.hr, Fizička zaštita, 40\nMarko, Marić, marko@zastita.hr, Fizička zaštita, 40\nAna, Kralj, ana@zastita.hr, Dežurni centar, 40`}
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  className="w-full p-4 bg-slate-950/80 border border-slate-800 rounded-xl text-slate-200 placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-mono text-xs leading-relaxed"
                />

                {csvError && <p className="text-xs text-rose-400 font-semibold">{csvError}</p>}
              </div>

              <div className="p-6 border-t border-slate-800 bg-slate-950/50 flex items-center justify-end gap-3 flex-shrink-0">
                <Button
                  onClick={() => setIsCsvModalOpen(false)}
                  className="bg-slate-900 border border-slate-850 hover:bg-slate-800 text-slate-400 font-semibold px-4 py-2 rounded-xl text-sm"
                >
                  Odustani
                </Button>
                <Button
                  onClick={handleCsvImport}
                  className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold px-5 py-2 rounded-xl text-sm shadow-lg shadow-indigo-600/10"
                >
                  Uvezi zaposlenike
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
