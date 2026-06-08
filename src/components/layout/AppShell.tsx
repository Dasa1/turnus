"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useOrganization } from "@/context/organization-context";
import {
  Calendar,
  Users,
  Clock,
  RefreshCw,
  Settings,
  Menu,
  X,
  ChevronDown,
  Building,
  User,
  Bell,
  Plus
} from "lucide-react";

interface AppShellProps {
  children: React.ReactNode;
}

export default function AppShell({ children }: AppShellProps) {
  const pathname = usePathname();
  const { selectedOrg, setSelectedOrg, organizations, selectedPeriod, setSelectedPeriod, periods, addNextMonth, addYear } = useOrganization();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [orgDropdownOpen, setOrgDropdownOpen] = useState(false);
  const [periodDropdownOpen, setPeriodDropdownOpen] = useState(false);

  const navigation = [
    { name: "Rasporedi", href: "/schedules", icon: Calendar },
    { name: "Zaposlenici", href: "/employees", icon: Users },
    { name: "Odsutnosti", href: "/absences", icon: Clock },
    { name: "Turnusi", href: "/rotations", icon: RefreshCw },
    { name: "Postavke", href: "/settings", icon: Settings },
  ];

  return (
    <div className="flex h-screen bg-slate-950 text-slate-100 overflow-hidden font-sans">
      {/* Sidebar for Desktop */}
      <aside className="hidden md:flex md:flex-col md:w-60 bg-slate-900 border-r border-slate-800 flex-shrink-0">
        {/* Sidebar Header */}
        <div className="h-16 flex items-center px-6 border-b border-slate-800 bg-slate-950">
          <Link href="/" className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center font-bold text-lg text-white shadow-lg shadow-indigo-500/30">
              T
            </div>
            <span className="font-extrabold text-xl tracking-tight bg-gradient-to-r from-indigo-400 to-indigo-200 bg-clip-text text-transparent">
              Turnus<span className="text-indigo-400">.ai</span>
            </span>
          </Link>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-4 py-6 space-y-1.5 overflow-y-auto">
          {navigation.map((item) => {
            const isActive = pathname.startsWith(item.href);
            return (
              <Link
                key={item.name}
                href={item.href}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 group ${
                  isActive
                    ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/10"
                    : "text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                }`}
              >
                <item.icon
                  className={`w-5 h-5 transition-transform group-hover:scale-105 ${
                    isActive ? "text-white" : "text-slate-400 group-hover:text-slate-200"
                  }`}
                />
                {item.name}
              </Link>
            );
          })}
        </nav>

        {/* Sidebar Footer */}
        <div className="p-4 border-t border-slate-800 bg-slate-950">
          <div className="flex items-center gap-3 px-2 py-1.5">
            <div className="w-9 h-9 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center">
              <User className="w-5 h-5 text-slate-300" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-slate-200 truncate">Zlatan Schedulović</p>
              <p className="text-[10px] text-slate-500 truncate">zlatan@zastita.hr</p>
            </div>
            <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
              Admin
            </span>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* TopBar */}
        <header className="h-16 bg-slate-900 border-b border-slate-800 flex items-center justify-between px-4 md:px-8 z-10 flex-shrink-0">
          {/* Left: Mobile Menu Trigger & Organization Switcher */}
          <div className="flex items-center gap-4">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-1.5 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-200"
            >
              <Menu className="w-6 h-6" />
            </button>

            {/* Organization Dropdown */}
            <div className="relative">
              <button
                onClick={() => setOrgDropdownOpen(!orgDropdownOpen)}
                className="flex items-center gap-2 bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 px-3 py-1.5 rounded-xl text-sm font-semibold transition-all duration-200"
              >
                <Building className="w-4 h-4 text-indigo-400" />
                <span className="max-w-[140px] truncate">{selectedOrg?.name}</span>
                <ChevronDown className="w-4 h-4 text-slate-500" />
              </button>

              {orgDropdownOpen && (
                <>
                  <div className="fixed inset-0 z-20" onClick={() => setOrgDropdownOpen(false)} />
                  <div className="absolute left-0 mt-2 w-56 rounded-xl bg-slate-900 border border-slate-800 shadow-xl z-30 overflow-hidden py-1">
                    {organizations.map((org) => (
                      <button
                        key={org.id}
                        onClick={() => {
                          setSelectedOrg(org);
                          setOrgDropdownOpen(false);
                        }}
                        className={`w-full text-left px-4 py-2.5 text-xs font-medium flex items-center justify-between hover:bg-slate-800 transition-colors ${
                          selectedOrg?.id === org.id ? "text-indigo-400 bg-indigo-500/5 font-bold" : "text-slate-300"
                        }`}
                      >
                        {org.name}
                        {selectedOrg?.id === org.id && <div className="w-1.5 h-1.5 rounded-full bg-indigo-500" />}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Period Dropdown */}
            <div className="relative">
              <button
                onClick={() => setPeriodDropdownOpen(!periodDropdownOpen)}
                className="flex items-center gap-2 bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 px-3 py-1.5 rounded-xl text-sm font-semibold transition-all duration-200"
              >
                <Calendar className="w-4 h-4 text-indigo-400" />
                <span>{selectedPeriod.name}</span>
                <ChevronDown className="w-4 h-4 text-slate-500" />
              </button>

              {periodDropdownOpen && (
                <>
                  <div className="fixed inset-0 z-20" onClick={() => setPeriodDropdownOpen(false)} />
                  <div className="absolute left-0 mt-2 w-56 rounded-xl bg-slate-900 border border-slate-800 shadow-xl z-30 overflow-hidden py-1">
                    <div className="max-h-60 overflow-y-auto custom-scrollbar">
                      {periods.map((period) => (
                        <button
                          key={period.name}
                          onClick={() => {
                            setSelectedPeriod(period);
                            setPeriodDropdownOpen(false);
                          }}
                          className={`w-full text-left px-4 py-2.5 text-xs font-medium flex items-center justify-between hover:bg-slate-800 transition-colors ${
                            selectedPeriod.name === period.name ? "text-indigo-400 bg-indigo-500/5 font-bold" : "text-slate-300"
                          }`}
                        >
                          {period.name}
                          {selectedPeriod.name === period.name && <div className="w-1.5 h-1.5 rounded-full bg-indigo-500" />}
                        </button>
                      ))}
                    </div>
                    
                    <div className="border-t border-slate-800 mt-1 pt-1 bg-slate-950/40 text-[10px] space-y-0.5">
                      <button
                        onClick={() => {
                          addNextMonth();
                          setPeriodDropdownOpen(false);
                        }}
                        className="w-full text-left px-4 py-2 font-bold text-indigo-400 hover:bg-slate-800 transition-colors flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Dodaj sljedeći mjesec
                      </button>
                      <button
                        onClick={() => {
                          const yearStr = prompt("Unesite godinu za koju želite dodati mjesece (npr. 2026, 2027):", "2026");
                          if (yearStr) {
                            const year = parseInt(yearStr);
                            if (!isNaN(year) && year > 2000 && year < 2100) {
                              addYear(year);
                              alert(`Uspješno dodani svi mjeseci za ${year}. godinu!`);
                            } else {
                              alert("Nevažeći unos godine.");
                            }
                          }
                          setPeriodDropdownOpen(false);
                        }}
                        className="w-full text-left px-4 py-2 font-bold text-indigo-400 hover:bg-slate-800 transition-colors flex items-center gap-1.5 cursor-pointer"
                      >
                        <Calendar className="w-3.5 h-3.5" />
                        Dodaj cijelu godinu...
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Right: Notifications */}
          <div className="flex items-center gap-3">
            <button className="relative p-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-slate-200 transition-colors">
              <Bell className="w-5 h-5" />
              <div className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500" />
            </button>
          </div>
        </header>

        {/* Page Content Panel */}
        <main className="flex-1 overflow-auto bg-slate-950 relative pb-16 md:pb-0">
          {children}
        </main>

        {/* Bottom Navigation for Mobile */}
        <nav className="md:hidden fixed bottom-0 left-0 right-0 h-16 bg-slate-900 border-t border-slate-800 flex items-center justify-around z-30 px-2 pb-safe">
          {navigation.map((item) => {
            const isActive = pathname.startsWith(item.href);
            return (
              <Link
                key={item.name}
                href={item.href}
                className={`flex flex-col items-center justify-center gap-1 flex-1 h-full py-1 text-[10px] font-medium transition-colors ${
                  isActive ? "text-indigo-400 font-bold" : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <item.icon className="w-5 h-5" />
                <span>{item.name}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          {/* Backdrop */}
          <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={() => setMobileMenuOpen(false)} />

          {/* Sidebar Drawer */}
          <div className="relative flex flex-col w-72 max-w-xs bg-slate-900 border-r border-slate-800 pt-5 pb-4">
            <div className="absolute top-3 right-3">
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Logo */}
            <div className="flex items-center px-6 mb-6">
              <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center font-bold text-lg text-white">
                T
              </div>
              <span className="font-extrabold text-xl ml-2 bg-gradient-to-r from-indigo-400 to-indigo-200 bg-clip-text text-transparent">
                Turnus<span className="text-indigo-400">.ai</span>
              </span>
            </div>

            {/* Links */}
            <nav className="flex-1 px-4 space-y-1.5 overflow-y-auto">
              {navigation.map((item) => {
                const isActive = pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.name}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all group ${
                      isActive
                        ? "bg-indigo-600 text-white"
                        : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                    }`}
                  >
                    <item.icon className="w-5 h-5" />
                    {item.name}
                  </Link>
                );
              })}
            </nav>

            {/* Footer */}
            <div className="p-4 border-t border-slate-800 mt-auto bg-slate-950">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center">
                  <User className="w-4 h-4 text-slate-300" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-slate-200 truncate">Zlatan Schedulović</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
