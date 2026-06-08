"use client";

import React, { useState } from "react";
import AppShell from "@/components/layout/AppShell";
import { 
  Settings, 
  MapPin, 
  Users2, 
  Clock, 
  Plus, 
  Trash2, 
  Check, 
  Palette,
  AlertCircle,
  Sliders,
  Save,
  Info,
  HelpCircle
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useOrganization } from "@/context/organization-context";
import {
  getShiftTypes,
  createShiftType as createShiftTypeAction,
  deleteShiftType as deleteShiftTypeAction,
  getLocations,
  createLocation as createLocationAction,
  deleteLocation as deleteLocationAction,
  getTeams,
  createTeam as createTeamAction,
  deleteTeam as deleteTeamAction,
  getOptimizerSettings,
  saveOptimizerSettings
} from "@/app/actions/db-actions";
import { useEffect } from "react";

interface LocationItem {
  id: string;
  name: string;
  address: string;
}

interface TeamItem {
  id: string;
  name: string;
  description: string;
}

interface ShiftTypeItem {
  id: string;
  name: string;
  code: string;
  startTime: string;
  endTime: string;
  color: string;
}

const COLOR_OPTIONS = [
  { name: "yellow", bg: "bg-yellow-500/10 hover:bg-yellow-500/20 text-yellow-400 border-yellow-500/20", dot: "bg-yellow-400" },
  { name: "indigo", bg: "bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 border-indigo-500/20", dot: "bg-indigo-400" },
  { name: "amber", bg: "bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border-amber-500/20", dot: "bg-amber-400" },
  { name: "blue", bg: "bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 border-blue-500/20", dot: "bg-blue-400" },
  { name: "emerald", bg: "bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border-emerald-500/20", dot: "bg-emerald-400" },
  { name: "rose", bg: "bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border-rose-500/20", dot: "bg-rose-400" },
  { name: "purple", bg: "bg-purple-500/10 hover:bg-purple-500/20 text-purple-400 border-purple-500/20", dot: "bg-purple-400" },
  { name: "teal", bg: "bg-teal-500/10 hover:bg-teal-500/20 text-teal-400 border-teal-500/20", dot: "bg-teal-400" }
];

export default function SettingsPage() {
  const { selectedOrg } = useOrganization();
  const orgId = selectedOrg?.id || "demo-org-123";

  const [activeTab, setActiveTab] = useState<"locations" | "teams" | "shifts" | "optimizer">("shifts");

  // Form states - Lokacije
  const [newLocName, setNewLocName] = useState("");
  const [newLocAddress, setNewLocAddress] = useState("");

  // Form states - Timovi
  const [newTeamName, setNewTeamName] = useState("");
  const [newTeamDesc, setNewTeamDesc] = useState("");

  // Form states - Smjene
  const [newShiftName, setNewShiftName] = useState("");
  const [newShiftCode, setNewShiftCode] = useState("");
  const [newShiftStart, setNewShiftStart] = useState("07:00");
  const [newShiftEnd, setNewShiftEnd] = useState("19:00");
  const [selectedColor, setSelectedColor] = useState("yellow");

  // Form states - Optimizator
  const [weights, setWeights] = useState<Record<string, number>>({
    longRestSplit: 30000,
    longRestExtremeSplit: 50000,
    doubleNightCorrection: 10000,
    commutePenalty: 20000,
    jShiftStackingBase: 10000,
    sundayWork: 1000,
    saturdayWork: 500,
    holidayWork: 2000,
    preferShorter: 1000,
  });

  // TanStack Queries
  const { data: shifts = [], refetch: refetchShifts } = useQuery<ShiftTypeItem[]>({
    queryKey: ["shiftTypes", orgId],
    queryFn: () => getShiftTypes(orgId),
    enabled: !!orgId
  });

  const { data: locations = [], refetch: refetchLocations } = useQuery<LocationItem[]>({
    queryKey: ["locations", orgId],
    queryFn: async () => {
      const dbLocations = await getLocations(orgId);
      return dbLocations.map(l => ({
        id: l.id,
        name: l.name,
        address: l.address || ""
      }));
    },
    enabled: !!orgId
  });

  const { data: teams = [], refetch: refetchTeams } = useQuery<TeamItem[]>({
    queryKey: ["teams", orgId],
    queryFn: async () => {
      const dbTeams = await getTeams(orgId);
      return dbTeams.map(t => ({
        id: t.id,
        name: t.name,
        description: t.description || ""
      }));
    },
    enabled: !!orgId
  });

  const { data: optimizerData, refetch: refetchOptimizer } = useQuery({
    queryKey: ["optimizerSettings", orgId],
    queryFn: () => getOptimizerSettings(orgId),
    enabled: !!orgId
  });

  useEffect(() => {
    if (optimizerData?.weights) {
      setWeights(optimizerData.weights);
    }
  }, [optimizerData]);

  const saveWeightsMutation = useMutation({
    mutationFn: (newWeights: Record<string, number>) =>
      saveOptimizerSettings(orgId, newWeights),
    onSuccess: () => {
      refetchOptimizer();
    }
  });

  const handleSaveWeights = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await saveWeightsMutation.mutateAsync(weights);
      alert("Postavke optimizatora uspješno su spremljene!");
    } catch (err: any) {
      alert("Greška pri spremanju postavki: " + err.message);
    }
  };

  // Mutations - Lokacije
  const addLocMutation = useMutation({
    mutationFn: (data: { name: string; address: string }) =>
      createLocationAction({ ...data, organizationId: orgId }),
    onSuccess: () => {
      refetchLocations();
      setNewLocName("");
      setNewLocAddress("");
    }
  });

  const deleteLocMutation = useMutation({
    mutationFn: (id: string) => deleteLocationAction(id),
    onSuccess: () => refetchLocations()
  });

  // Mutations - Timovi
  const addTeamMutation = useMutation({
    mutationFn: (data: { name: string; description: string }) =>
      createTeamAction({ ...data, organizationId: orgId }),
    onSuccess: () => {
      refetchTeams();
      setNewTeamName("");
      setNewTeamDesc("");
    }
  });

  const deleteTeamMutation = useMutation({
    mutationFn: (id: string) => deleteTeamAction(id),
    onSuccess: () => refetchTeams()
  });

  // Mutations - Smjene
  const addShiftMutation = useMutation({
    mutationFn: (data: { name: string; code: string; startTime: string; endTime: string; color: string }) =>
      createShiftTypeAction({ ...data, organizationId: orgId }),
    onSuccess: () => {
      refetchShifts();
      setNewShiftName("");
      setNewShiftCode("");
      setNewShiftStart("07:00");
      setNewShiftEnd("19:00");
      setSelectedColor("yellow");
    }
  });

  const deleteShiftMutation = useMutation({
    mutationFn: (id: string) => deleteShiftTypeAction(id),
    onSuccess: () => refetchShifts()
  });

  // Dodavanje stavki
  const addLocation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLocName.trim()) return;
    addLocMutation.mutate({
      name: newLocName.trim(),
      address: newLocAddress.trim()
    });
  };

  const addTeam = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTeamName.trim()) return;
    addTeamMutation.mutate({
      name: newTeamName.trim(),
      description: newTeamDesc.trim()
    });
  };

  const addShift = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newShiftName.trim() || !newShiftCode.trim()) return;
    addShiftMutation.mutate({
      name: newShiftName.trim(),
      code: newShiftCode.trim().toUpperCase(),
      startTime: newShiftStart,
      endTime: newShiftEnd,
      color: selectedColor
    });
  };

  // Uklanjanje stavki
  const removeLocation = (id: string) => {
    if (confirm("Jeste li sigurni da želite ukloniti ovu lokaciju?")) {
      deleteLocMutation.mutate(id);
    }
  };

  const removeTeam = (id: string) => {
    if (confirm("Jeste li sigurni da želite ukloniti ovaj tim?")) {
      deleteTeamMutation.mutate(id);
    }
  };

  const removeShift = (id: string) => {
    if (confirm("Jeste li sigurni da želite ukloniti ovu vrstu smjene?")) {
      deleteShiftMutation.mutate(id);
    }
  };


  return (
    <AppShell>
      <div className="p-4 md:p-8 max-w-7xl mx-auto min-h-full flex flex-col font-sans">
        {/* Page Header */}
        <div className="mb-8">
          <h1 className="text-2xl md:text-3xl font-extrabold text-slate-100 flex items-center gap-3">
            <Settings className="w-8 h-8 text-indigo-500" />
            Postavke Aplikacije
          </h1>
          <p className="text-slate-400 text-sm mt-1">
            Konfigurirajte osnovne gradivne blokove rasporeda: lokacije rada, radne timove te vrste smjena s trajanjem i bojama.
          </p>
        </div>

        {/* Tab Switcher */}
        <div className="flex border-b border-slate-800 gap-2 mb-8 bg-slate-900/30 p-1.5 rounded-2xl max-w-2xl">
          <button
            onClick={() => setActiveTab("shifts")}
            className={`flex-1 py-3 px-4 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-all duration-200 ${
              activeTab === "shifts" 
                ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/10" 
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Clock className="w-4 h-4" />
            Vrste smjena
          </button>
          <button
            onClick={() => setActiveTab("locations")}
            className={`flex-1 py-3 px-4 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-all duration-200 ${
              activeTab === "locations" 
                ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/10" 
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <MapPin className="w-4 h-4" />
            Lokacije
          </button>
          <button
            onClick={() => setActiveTab("teams")}
            className={`flex-1 py-3 px-4 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-all duration-200 ${
              activeTab === "teams" 
                ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/10" 
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Users2 className="w-4 h-4" />
            Timovi
          </button>
          <button
            onClick={() => setActiveTab("optimizer")}
            className={`flex-1 py-3 px-4 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-all duration-200 ${
              activeTab === "optimizer" 
                ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/10" 
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Sliders className="w-4 h-4" />
            Optimizator
          </button>
        </div>

        {/* Active Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
          {/* Left Area: Listing (2 Columns) */}
          <div className="lg:col-span-2 space-y-6">
            {activeTab === "shifts" && (
              <div className="space-y-6">
                <div className="border border-slate-800 rounded-2xl overflow-hidden bg-slate-900/10 backdrop-blur-md">
                  <div className="p-5 border-b border-slate-800 bg-slate-900/30 flex justify-between items-center">
                    <h2 className="font-bold text-slate-100 flex items-center gap-2">
                      <Clock className="w-5 h-5 text-indigo-400" />
                      Definirane vrste smjena
                    </h2>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-800 text-slate-450 border border-slate-700/50">
                      {shifts.length} smjene
                    </span>
                  </div>
                  
                  <div className="divide-y divide-slate-800/60 p-4 space-y-3">
                    {shifts.map((shift) => {
                      const matchedColor = COLOR_OPTIONS.find(c => c.name === shift.color) || COLOR_OPTIONS[0];
                      return (
                        <div key={shift.id} className="flex items-center justify-between py-3.5 px-4 rounded-xl hover:bg-slate-900/30 border border-transparent hover:border-slate-850 transition-all duration-200">
                          <div className="flex items-center gap-4">
                            {/* Visual Shift Badge representation */}
                            <div className={`w-12 h-12 rounded-xl flex flex-col items-center justify-center border font-bold text-sm shadow ${matchedColor.bg}`}>
                              {shift.code}
                            </div>
                            <div>
                              <p className="font-bold text-slate-100">{shift.name}</p>
                              <p className="text-xs text-slate-450 mt-0.5 flex items-center gap-1.5">
                                <span className="font-medium text-slate-300 bg-slate-950 px-1.5 py-0.5 rounded">
                                  {shift.startTime} – {shift.endTime}
                                </span>
                                {parseInt(shift.startTime) > parseInt(shift.endTime) && (
                                  <span className="inline-flex items-center gap-1 text-indigo-400 font-semibold">
                                    (Preko ponoći)
                                  </span>
                                )}
                              </p>
                            </div>
                          </div>

                          <button
                            onClick={() => removeShift(shift.id)}
                            className="p-2 rounded-xl text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-all"
                            title="Ukloni smjenu"
                          >
                            <Trash2 className="w-4.5 h-4.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Legenda smjena */}
                <div className="border border-slate-800/80 rounded-2xl p-6 bg-slate-900/20 backdrop-blur-md space-y-4">
                  <h3 className="font-bold text-slate-100 flex items-center gap-2 text-md">
                    <Info className="w-5 h-5 text-indigo-400" />
                    Legenda i svrha pomoćnih smjena
                  </h3>
                  <p className="text-sm text-slate-400 leading-relaxed">
                    Budući da radni dani i turnusi u vašoj organizaciji uvijek počinju u <strong>07:00</strong>, uklonili smo sve smjene koje kreću u 08:00 kako bismo pojednostavnili sučelje. Preostale pomoćne smjene služe za balansiranje sati:
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs mt-2">
                    <div className="p-3.5 rounded-xl bg-slate-950/40 border border-slate-800/80 space-y-1.5">
                      <span className="font-bold text-emerald-400">Jutarnji dio split smjene (K4 do K8)</span>
                      <p className="text-slate-400 leading-relaxed">
                        Počinju točno u <strong>07:00</strong>. Koriste se u <em>Split Swap</em> preraspodjeli (kao jutarnji dio smjene) ili za samostalno popunjavanje manjka sati zaposlenika, čime se poštuje pravilo da rad počinje u 7 ujutro.
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-slate-950/40 border border-slate-800/80 space-y-1.5">
                      <span className="font-bold text-teal-400">Popodnevni dio split smjene (P4 do P8)</span>
                      <p className="text-slate-400 leading-relaxed">
                        Završavaju točno u <strong>19:00</strong> (kraj rada D smjene). Služe kao popodnevna polovica <em>Split Swap</em> preraspodjele za drugog radnika kako bi se očuvala ukupna 12h pokrivenost dana.
                      </p>
                    </div>
                  </div>
                  <p className="text-xs text-slate-500 leading-relaxed italic">
                    Napomena: Regularne 8h smjene poput popodnevne 15:00-23:00 (P) ili jutarnje J (07:00-15:00) možete slobodno izbrisati ako ih zaposlenici ne rade izvan turnusa.
                  </p>
                </div>
              </div>
            )}

            {activeTab === "locations" && (
              <div className="border border-slate-800 rounded-2xl overflow-hidden bg-slate-900/10 backdrop-blur-md">
                <div className="p-5 border-b border-slate-800 bg-slate-900/30 flex justify-between items-center">
                  <h2 className="font-bold text-slate-100 flex items-center gap-2">
                    <MapPin className="w-5 h-5 text-indigo-400" />
                    Registrirane lokacije rada
                  </h2>
                </div>

                <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                  {locations.map((loc) => (
                    <div key={loc.id} className="p-4 rounded-xl bg-slate-900/40 border border-slate-800/80 hover:border-slate-700/80 transition-all duration-200 flex items-start justify-between gap-3 shadow shadow-slate-950/20">
                      <div>
                        <h4 className="font-bold text-slate-150 flex items-center gap-2">
                          <MapPin className="w-4 h-4 text-indigo-450" />
                          {loc.name}
                        </h4>
                        <p className="text-xs text-slate-450 mt-1.5 leading-relaxed">{loc.address}</p>
                      </div>
                      <button
                        onClick={() => removeLocation(loc.id)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-rose-450 hover:bg-rose-500/10 transition-all flex-shrink-0"
                      >
                        <Trash2 className="w-4.5 h-4.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === "teams" && (
              <div className="border border-slate-800 rounded-2xl overflow-hidden bg-slate-900/10 backdrop-blur-md">
                <div className="p-5 border-b border-slate-800 bg-slate-900/30 flex justify-between items-center">
                  <h2 className="font-bold text-slate-100 flex items-center gap-2">
                    <Users2 className="w-5 h-5 text-indigo-400" />
                    Aktivni operativni timovi
                  </h2>
                </div>

                <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                  {teams.map((t) => (
                    <div key={t.id} className="p-4 rounded-xl bg-slate-900/40 border border-slate-800/80 hover:border-slate-700/80 transition-all duration-200 flex items-start justify-between gap-3 shadow shadow-slate-950/20">
                      <div>
                        <h4 className="font-bold text-slate-150 flex items-center gap-2">
                          <Users2 className="w-4 h-4 text-indigo-450" />
                          {t.name}
                        </h4>
                        <p className="text-xs text-slate-450 mt-1.5 leading-relaxed">{t.description}</p>
                      </div>
                      <button
                        onClick={() => removeTeam(t.id)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-rose-455 hover:bg-rose-500/10 transition-all flex-shrink-0"
                      >
                        <Trash2 className="w-4.5 h-4.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === "optimizer" && (
              <form onSubmit={handleSaveWeights} className="space-y-6">
                <div className="border border-slate-800 rounded-2xl overflow-hidden bg-slate-900/10 backdrop-blur-md">
                  <div className="p-5 border-b border-slate-800 bg-slate-900/30 flex justify-between items-center">
                    <h2 className="font-bold text-slate-100 flex items-center gap-2">
                      <Sliders className="w-5 h-5 text-indigo-400" />
                      Konfiguracija kaznenih bodova (Penala)
                    </h2>
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-indigo-500/10 text-indigo-400 border border-indigo-500/25">
                      Fino podešavanje optimizatora
                    </span>
                  </div>

                  <div className="p-6 space-y-6">
                    {/* Grupa 1: Odmori i radni intervali */}
                    <div>
                      <h3 className="text-sm font-bold text-indigo-400 uppercase tracking-wider mb-4 flex items-center gap-2">
                        <span className="w-1.5 h-3 bg-indigo-500 rounded-full" />
                        Zakonska pravila (ZOR) i odmor
                      </h3>
                      <div className="space-y-5">
                        {/* longRestSplit */}
                        <div className="p-4 rounded-xl bg-slate-900/40 border border-slate-800/80 hover:border-slate-700/80 transition-all duration-200">
                          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                            <div className="space-y-1 max-w-xl">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-200">Prekidanje 48h odmora</span>
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20">Kritično</span>
                              </div>
                              <p className="text-xs text-slate-400">
                                Kazneni bodovi kada optimizator umetne dopunsku smjenu unutar 48-satnog odmora nakon noćne smjene.
                              </p>
                              <p className="text-[11px] text-slate-500 italic">
                                Primjer: Umetanje J4 smjene na dan koji je bio planiran kao dio 48h odmora radnika.
                              </p>
                            </div>
                            <div className="flex items-center gap-2 self-start md:self-center">
                              <input
                                type="number"
                                required
                                min={0}
                                max={1000000}
                                step={100}
                                value={weights.longRestSplit ?? 30000}
                                onChange={(e) => setWeights(prev => ({ ...prev, longRestSplit: Number(e.target.value) }))}
                                className="w-28 px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-slate-100 text-sm text-right focus:outline-none focus:border-indigo-500 font-mono"
                              />
                            </div>
                          </div>
                        </div>

                        {/* longRestExtremeSplit */}
                        <div className="p-4 rounded-xl bg-slate-900/40 border border-slate-800/80 hover:border-slate-700/80 transition-all duration-200">
                          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                            <div className="space-y-1 max-w-xl">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-200">Ekstremno prekidanje 48h odmora</span>
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-red-500/10 text-red-400 border border-red-500/20">Kritično</span>
                              </div>
                              <p className="text-xs text-slate-400">
                                Kazna kada prekid 48h odmora rezultira time da i odmor prije i odmor nakon dopunske smjene budu kraći od 24h.
                              </p>
                              <p className="text-[11px] text-slate-500 italic">
                                Primjer: Umetanje smjene točno u sredinu slobodna dva dana, tako da radnik nigdje nema spojenih 24h slobodno.
                              </p>
                            </div>
                            <div className="flex items-center gap-2 self-start md:self-center">
                              <input
                                type="number"
                                required
                                min={0}
                                max={1000000}
                                step={100}
                                value={weights.longRestExtremeSplit ?? 50000}
                                onChange={(e) => setWeights(prev => ({ ...prev, longRestExtremeSplit: Number(e.target.value) }))}
                                className="w-28 px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-slate-100 text-sm text-right focus:outline-none focus:border-indigo-500 font-mono"
                              />
                            </div>
                          </div>
                        </div>

                        {/* doubleNightCorrection */}
                        <div className="p-4 rounded-xl bg-slate-900/40 border border-slate-800/80 hover:border-slate-700/80 transition-all duration-200">
                          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                            <div className="space-y-1 max-w-xl">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-200">Korekcija između dvije noćne</span>
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-yellow-500/10 text-yellow-400 border border-yellow-500/20">Srednji utjecaj</span>
                              </div>
                              <p className="text-xs text-slate-400">
                                Kazneni bodovi kada se dopunska smjena ugura na slobodan dan radnika koji je točno između dva noćna dežurstva.
                              </p>
                              <p className="text-[11px] text-slate-500 italic">
                                Primjer: Planiranje J4 na dan odmora između prve i druge noćne smjene.
                              </p>
                            </div>
                            <div className="flex items-center gap-2 self-start md:self-center">
                              <input
                                type="number"
                                required
                                min={0}
                                max={1000000}
                                step={100}
                                value={weights.doubleNightCorrection ?? 10000}
                                onChange={(e) => setWeights(prev => ({ ...prev, doubleNightCorrection: Number(e.target.value) }))}
                                className="w-28 px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-slate-100 text-sm text-right focus:outline-none focus:border-indigo-500 font-mono"
                              />
                            </div>
                          </div>
                        </div>

                        {/* commutePenalty */}
                        <div className="p-4 rounded-xl bg-slate-900/40 border border-slate-800/80 hover:border-slate-700/80 transition-all duration-200">
                          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                            <div className="space-y-1 max-w-xl">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-200">Dodatni dolazak na posao (Commute)</span>
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-orange-500/10 text-orange-400 border border-orange-500/20">Visoki utjecaj</span>
                              </div>
                              <p className="text-xs text-slate-400">
                                Kazneni bodovi za planiranje dopunske smjene na dan kada radnik nema nikakav drugi rad, što ga prisiljava na dodatan dolazak (npr. putovanje za samo 4h rada).
                              </p>
                              <p className="text-[11px] text-slate-500 italic">
                                Primjer: Umetanje J4 smjene na slobodan dan umjesto spajanja s postojećom smjenom.
                              </p>
                            </div>
                            <div className="flex items-center gap-2 self-start md:self-center">
                              <input
                                type="number"
                                required
                                min={0}
                                max={1000000}
                                step={100}
                                value={weights.commutePenalty ?? 20000}
                                onChange={(e) => setWeights(prev => ({ ...prev, commutePenalty: Number(e.target.value) }))}
                                className="w-28 px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-slate-100 text-sm text-right focus:outline-none focus:border-indigo-500 font-mono"
                              />
                            </div>
                          </div>
                        </div>

                        {/* jShiftStackingBase */}
                        <div className="p-4 rounded-xl bg-slate-900/40 border border-slate-800/80 hover:border-slate-700/80 transition-all duration-200">
                          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                            <div className="space-y-1 max-w-xl">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-200">Gomilanje dopunskih smjena (Stacking)</span>
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-400 border border-indigo-500/25">Visoki utjecaj</span>
                              </div>
                              <p className="text-xs text-slate-400">
                                Dinamički penal po svakom već planiranom J-shiftu na isti kalendarski dan u cijelom timu. Služi za širenje korekcija ravnomjerno kroz mjesec.
                              </p>
                              <p className="text-[11px] text-slate-500 italic">
                                Primjer: Ako su na 3.6. već dodijeljene dvije dopunske smjene, treći radnik na taj dan dobit će dodatnih 2 x 10000 penala, pa će optimizator izabrati drugi dan.
                              </p>
                            </div>
                            <div className="flex items-center gap-2 self-start md:self-center">
                              <input
                                type="number"
                                required
                                min={0}
                                max={1000000}
                                step={100}
                                value={weights.jShiftStackingBase ?? 10000}
                                onChange={(e) => setWeights(prev => ({ ...prev, jShiftStackingBase: Number(e.target.value) }))}
                                className="w-28 px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-slate-100 text-sm text-right focus:outline-none focus:border-indigo-500 font-mono"
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Grupa 2: Vikendi i blagdani */}
                    <div className="pt-4 border-t border-slate-800/50">
                      <h3 className="text-sm font-bold text-indigo-400 uppercase tracking-wider mb-4 flex items-center gap-2">
                        <span className="w-1.5 h-3 bg-indigo-500 rounded-full" />
                        Kalendarski uvjeti i preferencije
                      </h3>
                      <div className="space-y-5">
                        {/* sundayWork */}
                        <div className="p-4 rounded-xl bg-slate-900/40 border border-slate-800/80 hover:border-slate-700/80 transition-all duration-200">
                          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                            <div className="space-y-1 max-w-xl">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-200">Rad nedjeljom</span>
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-500/10 text-blue-400 border border-blue-500/20">Niski utjecaj</span>
                              </div>
                              <p className="text-xs text-slate-400">
                                Kazneni bodovi za planiranje dopunske smjene nedjeljom (optimizator će preferirati druge dane u tjednu).
                              </p>
                            </div>
                            <div className="flex items-center gap-2 self-start md:self-center">
                              <input
                                type="number"
                                required
                                min={0}
                                max={1000000}
                                step={100}
                                value={weights.sundayWork ?? 1000}
                                onChange={(e) => setWeights(prev => ({ ...prev, sundayWork: Number(e.target.value) }))}
                                className="w-28 px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-slate-100 text-sm text-right focus:outline-none focus:border-indigo-500 font-mono"
                              />
                            </div>
                          </div>
                        </div>

                        {/* saturdayWork */}
                        <div className="p-4 rounded-xl bg-slate-900/40 border border-slate-800/80 hover:border-slate-700/80 transition-all duration-200">
                          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                            <div className="space-y-1 max-w-xl">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-200">Rad subotom</span>
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-500/10 text-blue-400 border border-blue-500/20">Niski utjecaj</span>
                              </div>
                              <p className="text-xs text-slate-400">
                                Kazneni bodovi za planiranje dopunske smjene subotom.
                              </p>
                            </div>
                            <div className="flex items-center gap-2 self-start md:self-center">
                              <input
                                type="number"
                                required
                                min={0}
                                max={1000000}
                                step={100}
                                value={weights.saturdayWork ?? 500}
                                onChange={(e) => setWeights(prev => ({ ...prev, saturdayWork: Number(e.target.value) }))}
                                className="w-28 px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-slate-100 text-sm text-right focus:outline-none focus:border-indigo-500 font-mono"
                              />
                            </div>
                          </div>
                        </div>

                        {/* holidayWork */}
                        <div className="p-4 rounded-xl bg-slate-900/40 border border-slate-800/80 hover:border-slate-700/80 transition-all duration-200">
                          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                            <div className="space-y-1 max-w-xl">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-200">Rad blagdanom</span>
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-yellow-500/10 text-yellow-400 border border-yellow-500/20">Srednji utjecaj</span>
                              </div>
                              <p className="text-xs text-slate-400">
                                Kazneni bodovi kada se dopunska smjena planira na državni praznik ili blagdan.
                              </p>
                            </div>
                            <div className="flex items-center gap-2 self-start md:self-center">
                              <input
                                type="number"
                                required
                                min={0}
                                max={1000000}
                                step={100}
                                value={weights.holidayWork ?? 2000}
                                onChange={(e) => setWeights(prev => ({ ...prev, holidayWork: Number(e.target.value) }))}
                                className="w-28 px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-slate-100 text-sm text-right focus:outline-none focus:border-indigo-500 font-mono"
                              />
                            </div>
                          </div>
                        </div>

                        {/* preferShorter */}
                        <div className="p-4 rounded-xl bg-slate-900/40 border border-slate-800/80 hover:border-slate-700/80 transition-all duration-200">
                          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                            <div className="space-y-1 max-w-xl">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-200">Preferiranje kraćih smjena (Bonus)</span>
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/25">Povoljno (Bonus)</span>
                              </div>
                              <p className="text-xs text-slate-400">
                                Bodovi koji se ODUZIMAJU od ukupne kazne ako optimizator izabere kraću smjenu (npr. J4 od 4 sata umjesto J8 od 8 sati) pri kršenju 48h odmora.
                              </p>
                            </div>
                            <div className="flex items-center gap-2 self-start md:self-center">
                              <input
                                type="number"
                                required
                                min={0}
                                max={1000000}
                                step={100}
                                value={weights.preferShorter ?? 1000}
                                onChange={(e) => setWeights(prev => ({ ...prev, preferShorter: Number(e.target.value) }))}
                                className="w-28 px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-slate-100 text-sm text-right focus:outline-none focus:border-indigo-500 font-mono"
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end">
                  <Button
                    type="submit"
                    disabled={saveWeightsMutation.isPending}
                    className="py-6 px-8 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold shadow-lg shadow-indigo-600/15 transition-all hover:scale-[1.01] flex items-center gap-2"
                  >
                    <Save className="w-5 h-5" />
                    {saveWeightsMutation.isPending ? "Spremanje..." : "Spremi postavke optimizatora"}
                  </Button>
                </div>
              </form>
            )}
          </div>

          {/* Right Area: Form Panel (1 Column) */}
          <div className="bg-slate-900/40 border border-slate-800 p-6 rounded-2xl backdrop-blur-md shadow-xl">
            {activeTab === "shifts" && (
              <form onSubmit={addShift} className="space-y-5">
                <h3 className="font-bold text-slate-100 flex items-center gap-2 text-md mb-2">
                  <Plus className="w-5 h-5 text-indigo-400" />
                  Nova vrsta smjene
                </h3>

                {/* Naziv smjene */}
                <div>
                  <label className="block text-xs font-semibold text-slate-350 uppercase tracking-wider">Naziv smjene</label>
                  <input
                    type="text"
                    required
                    value={newShiftName}
                    onChange={(e) => setNewShiftName(e.target.value)}
                    placeholder="Npr. Dnevna smjena (12h)"
                    className="mt-2 block w-full px-4 py-2.5 bg-slate-950/60 border border-slate-800 rounded-xl text-slate-200 placeholder-slate-550 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-sm"
                  />
                </div>

                {/* Kratki kod */}
                <div>
                  <label className="block text-xs font-semibold text-slate-350 uppercase tracking-wider">Kratki kod (Max 3 znaka)</label>
                  <input
                    type="text"
                    required
                    maxLength={3}
                    value={newShiftCode}
                    onChange={(e) => setNewShiftCode(e.target.value)}
                    placeholder="Npr. D"
                    className="mt-2 block w-full px-4 py-2.5 bg-slate-950/60 border border-slate-800 rounded-xl text-slate-200 placeholder-slate-550 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-sm font-bold uppercase"
                  />
                </div>

                {/* Trajanje (Sati) */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-350 uppercase tracking-wider">Početak</label>
                    <input
                      type="time"
                      required
                      value={newShiftStart}
                      onChange={(e) => setNewShiftStart(e.target.value)}
                      className="mt-2 block w-full px-4 py-2.5 bg-slate-950/60 border border-slate-800 rounded-xl text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-sm font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-350 uppercase tracking-wider">Kraj</label>
                    <input
                      type="time"
                      required
                      value={newShiftEnd}
                      onChange={(e) => setNewShiftEnd(e.target.value)}
                      className="mt-2 block w-full px-4 py-2.5 bg-slate-950/60 border border-slate-800 rounded-xl text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-sm font-bold"
                    />
                  </div>
                </div>

                {/* Boja (Color Picker) */}
                <div>
                  <label className="block text-xs font-semibold text-slate-350 uppercase tracking-wider flex items-center gap-1">
                    <Palette className="w-3.5 h-3.5 text-indigo-400" />
                    Boja smjene (UI)
                  </label>
                  <div className="mt-2.5 grid grid-cols-4 gap-2">
                    {COLOR_OPTIONS.map((c) => (
                      <button
                        key={c.name}
                        type="button"
                        onClick={() => setSelectedColor(c.name)}
                        className={`py-2 px-1 border rounded-lg flex items-center justify-center gap-1.5 transition-all duration-200 hover:scale-[1.03] ${
                          selectedColor === c.name 
                            ? "bg-slate-950 border-indigo-500/50 scale-[1.02]" 
                            : "bg-slate-950/50 border-slate-850"
                        }`}
                      >
                        <span className={`w-3 h-3 rounded-full ${c.dot}`} />
                      </button>
                    ))}
                  </div>
                </div>

                {/* Submit button */}
                <div className="pt-2">
                  <Button
                    type="submit"
                    className="w-full py-6 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold shadow-lg shadow-indigo-600/10 hover:scale-[1.01]"
                  >
                    Kreiraj smjenu
                  </Button>
                </div>
              </form>
            )}

            {activeTab === "locations" && (
              <form onSubmit={addLocation} className="space-y-5">
                <h3 className="font-bold text-slate-100 flex items-center gap-2 text-md mb-2">
                  <Plus className="w-5 h-5 text-indigo-400" />
                  Nova lokacija rada
                </h3>

                {/* Naziv */}
                <div>
                  <label className="block text-xs font-semibold text-slate-350 uppercase tracking-wider">Naziv lokacije</label>
                  <input
                    type="text"
                    required
                    value={newLocName}
                    onChange={(e) => setNewLocName(e.target.value)}
                    placeholder="Npr. Objekt Beta"
                    className="mt-2 block w-full px-4 py-2.5 bg-slate-950/60 border border-slate-800 rounded-xl text-slate-200 placeholder-slate-550 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-sm"
                  />
                </div>

                {/* Adresa */}
                <div>
                  <label className="block text-xs font-semibold text-slate-350 uppercase tracking-wider">Adresa lokacije</label>
                  <textarea
                    rows={3}
                    value={newLocAddress}
                    onChange={(e) => setNewLocAddress(e.target.value)}
                    placeholder="Npr. Ilica 150, Zagreb"
                    className="mt-2 block w-full px-4 py-2.5 bg-slate-950/60 border border-slate-800 rounded-xl text-slate-200 placeholder-slate-550 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-sm leading-relaxed"
                  />
                </div>

                {/* Submit */}
                <div className="pt-2">
                  <Button
                    type="submit"
                    className="w-full py-6 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold shadow-lg shadow-indigo-600/10 hover:scale-[1.01]"
                  >
                    Kreiraj lokaciju
                  </Button>
                </div>
              </form>
            )}

            {activeTab === "teams" && (
              <form onSubmit={addTeam} className="space-y-5">
                <h3 className="font-bold text-slate-100 flex items-center gap-2 text-md mb-2">
                  <Plus className="w-5 h-5 text-indigo-400" />
                  Novi operativni tim
                </h3>

                {/* Naziv */}
                <div>
                  <label className="block text-xs font-semibold text-slate-350 uppercase tracking-wider">Naziv tima</label>
                  <input
                    type="text"
                    required
                    value={newTeamName}
                    onChange={(e) => setNewTeamName(e.target.value)}
                    placeholder="Npr. Tehnička dežurstva"
                    className="mt-2 block w-full px-4 py-2.5 bg-slate-950/60 border border-slate-800 rounded-xl text-slate-200 placeholder-slate-550 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-sm"
                  />
                </div>

                {/* Opis */}
                <div>
                  <label className="block text-xs font-semibold text-slate-350 uppercase tracking-wider">Opis tima</label>
                  <textarea
                    rows={3}
                    value={newTeamDesc}
                    onChange={(e) => setNewTeamDesc(e.target.value)}
                    placeholder="Npr. Tim operatera zaduženih za hitne tehničke intervencije..."
                    className="mt-2 block w-full px-4 py-2.5 bg-slate-950/60 border border-slate-800 rounded-xl text-slate-200 placeholder-slate-550 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-sm leading-relaxed"
                  />
                </div>

                {/* Submit */}
                <div className="pt-2">
                  <Button
                    type="submit"
                    className="w-full py-6 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold shadow-lg shadow-indigo-600/10 hover:scale-[1.01]"
                  >
                    Kreiraj tim
                  </Button>
                </div>
              </form>
            )}

            {activeTab === "optimizer" && (
              <div className="space-y-6">
                <div className="p-5 rounded-2xl bg-indigo-950/20 border border-indigo-900/30 text-indigo-200">
                  <h4 className="font-bold flex items-center gap-2 text-indigo-300 text-sm mb-3">
                    <Info className="w-4.5 h-4.5 text-indigo-400" />
                    Kako radi ZOR scoring sustav?
                  </h4>
                  <p className="text-xs leading-relaxed text-slate-350">
                    Kada optimizator balansira mjesečne sate i popunjava manjak kod pojedinih zaposlenika, on ne dodjeljuje smjene nasumično niti samo kronološki.
                  </p>
                  <p className="text-xs leading-relaxed text-slate-355 mt-2.5">
                    1. Sustav detektira sve slobodne intervale koji zadovoljavaju minimalni odmor (12 sati prije i poslije smjene).
                  </p>
                  <p className="text-xs leading-relaxed text-slate-355 mt-1">
                    2. Unutar svakog slobodnog intervala, optimizator generira potencijalnu korekcijsku smjenu (npr. J4 ili J8) i izračunava ukupnu kaznu (score) na temelju pravila lijevo.
                  </p>
                  <p className="text-xs leading-relaxed text-slate-355 mt-1">
                    3. Odabire se kandidat s <strong>najnižim ukupnim brojem kaznenih bodova</strong>.
                  </p>
                </div>

                <div className="p-5 rounded-2xl bg-slate-900/30 border border-slate-800 text-slate-300 space-y-3">
                  <h4 className="font-bold flex items-center gap-2 text-slate-200 text-sm">
                    <HelpCircle className="w-4.5 h-4.5 text-slate-400" />
                    Uobičajeni scenariji podešavanja
                  </h4>
                  
                  <div className="space-y-3 divide-y divide-slate-800/60">
                    <div className="pt-2 text-xs">
                      <span className="font-semibold text-slate-200 block mb-0.5">Izbjegavanje gomilanja na isti dan</span>
                      Povećajte <code className="text-indigo-450 bg-slate-950 px-1 py-0.5 rounded text-[10px]">Stacking (jShiftStackingBase)</code> na npr. 20000 ili više. Optimizator će tada radije raspršiti dopunske smjene kroz cijeli mjesec.
                    </div>
                    
                    <div className="pt-2.5 text-xs">
                      <span className="font-semibold text-slate-200 block mb-0.5">Izbjegavanje kraćih smjena (npr. J4)</span>
                      Smanjite <code className="text-indigo-455 bg-slate-950 px-1 py-0.5 rounded text-[10px]">Bonus (preferShorter)</code> na 0 ili postavite visoki penal na commute. Sustav će preferirati spajanje u 8-satne blokove.
                    </div>

                    <div className="pt-2.5 text-xs">
                      <span className="font-semibold text-slate-200 block mb-0.5">Strogo čuvanje 48-satnog odmora</span>
                      Povećajte <code className="text-indigo-455 bg-slate-950 px-1 py-0.5 rounded text-[10px]">Prekidanje odmora (longRestSplit)</code> na 80000. Sustav će prekidati odmor samo ako je to apsolutno jedini način da se dosegne mjesečni fond radnih sati.
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
