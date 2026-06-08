"use client";

import React, { createContext, useContext, useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { getOrganizations } from "@/app/actions/db-actions";

export interface Organization {
  id: string;
  name: string;
  slug: string;
}

export interface Period {
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  name: string; // Npr. "Lipanj 2026"
}

interface OrganizationContextType {
  selectedOrg: Organization | null;
  setSelectedOrg: (org: Organization | null) => void;
  organizations: Organization[];
  selectedPeriod: Period;
  setSelectedPeriod: (period: Period) => void;
  periods: Period[];
  addNextMonth: () => void;
  addYear: (year: number) => void;
  isLoading: boolean;
}

const OrganizationContext = createContext<OrganizationContextType | undefined>(undefined);

const DEMO_PERIODS: Period[] = [
  { name: "Lipanj 2026", startDate: "2026-06-01", endDate: "2026-06-30" },
  { name: "Srpanj 2026", startDate: "2026-07-01", endDate: "2026-07-31" },
  { name: "Kolovoz 2026", startDate: "2026-08-01", endDate: "2026-08-31" }
];

const getPeriodForMonth = (month: number, year: number): Period => {
  const monthNames = [
    "Siječanj", "Veljača", "Ožujak", "Travanj", "Svibanj", "Lipanj",
    "Srpanj", "Kolovoz", "Rujan", "Listopad", "Studeni", "Prosinac"
  ];
  
  const startDate = `${year}-${String(month).padStart(2, "0")}-01`;
  const lastDay = new Date(year, month, 0).getDate();
  const endDate = `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
  
  return {
    name: `${monthNames[month - 1]} ${year}`,
    startDate,
    endDate
  };
};

export function OrganizationProvider({ children }: { children: React.ReactNode }) {
  const [selectedOrg, setSelectedOrg] = useState<Organization | null>(null);
  
  // Dynamic periods loaded from localStorage or initialized with demo periods
  const [periods, setPeriods] = useState<Period[]>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("turnus_periods");
      if (saved) {
        try {
          return JSON.parse(saved);
        } catch (e) {
          console.error("Greška pri učitavanju razdoblja:", e);
        }
      }
    }
    return DEMO_PERIODS;
  });

  const [selectedPeriod, setSelectedPeriod] = useState<Period>(periods[0] || DEMO_PERIODS[0]);

  // Persist periods state
  useEffect(() => {
    localStorage.setItem("turnus_periods", JSON.stringify(periods));
  }, [periods]);

  const addPeriod = (period: Period) => {
    setPeriods((prev) => {
      if (prev.some((p) => p.name === period.name)) return prev;
      const updated = [...prev, period];
      return updated.sort((a, b) => a.startDate.localeCompare(b.startDate));
    });
  };

  const addNextMonth = () => {
    if (periods.length === 0) return;
    const sorted = [...periods].sort((a, b) => a.startDate.localeCompare(b.startDate));
    const latest = sorted[sorted.length - 1];
    const latestDate = new Date(latest.startDate);
    
    latestDate.setMonth(latestDate.getMonth() + 1);
    const year = latestDate.getFullYear();
    const month = latestDate.getMonth() + 1;
    
    const nextPeriod = getPeriodForMonth(month, year);
    addPeriod(nextPeriod);
  };

  const addYear = (year: number) => {
    setPeriods((prev) => {
      const newPeriods = [...prev];
      for (let m = 1; m <= 12; m++) {
        const period = getPeriodForMonth(m, year);
        if (!newPeriods.some((p) => p.name === period.name)) {
          newPeriods.push(period);
        }
      }
      return newPeriods.sort((a, b) => a.startDate.localeCompare(b.startDate));
    });
  };

  const { data: organizations = [], isLoading } = useQuery({
    queryKey: ["organizations"],
    queryFn: () => getOrganizations(),
  });

  // Automatski odabir prve organizacije kada se učitaju podaci (ili reset ako odabrana više ne postoji)
  useEffect(() => {
    if (organizations.length > 0) {
      const exists = organizations.some(o => o.id === selectedOrg?.id);
      if (!exists) {
        setSelectedOrg(organizations[0]);
      }
    }
  }, [organizations, selectedOrg]);

  return (
    <OrganizationContext.Provider
      value={{
        selectedOrg,
        setSelectedOrg,
        organizations,
        selectedPeriod,
        setSelectedPeriod,
        periods,
        addNextMonth,
        addYear,
        isLoading
      }}
    >
      {children}
    </OrganizationContext.Provider>
  );
}

export function useOrganization() {
  const context = useContext(OrganizationContext);
  if (!context) {
    throw new Error("useOrganization must be used within an OrganizationProvider");
  }
  return context;
}
