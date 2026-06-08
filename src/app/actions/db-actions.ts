"use server";

import { db } from "@/db";
import * as schema from "@/db/schema";
import { eq, and, gte, lte, inArray, desc } from "drizzle-orm";
import { revalidatePath } from "next/cache";

// Svi mrežni i database upiti izvode se isključivo na strani poslužitelja.

// ==========================================
// 1. ORGANIZACIJE
// ==========================================
export async function getOrganizations() {
  try {
    return await db.select().from(schema.organizations);
  } catch (error) {
    console.error("Greška pri dohvaćanju organizacija:", error);
    throw new Error("Dohvaćanje organizacija nije uspjelo.");
  }
}

// ==========================================
// 2. ZAPOSLENICI
// ==========================================
export async function getEmployees(orgId: string) {
  try {
    const list = await db
      .select({
        id: schema.employees.id,
        firstName: schema.employees.firstName,
        lastName: schema.employees.lastName,
        email: schema.employees.email,
        team: schema.teams.name,
        contractHours: schema.employees.contractHoursWeekly,
        isActive: schema.employees.isActive,
        employmentStartDate: schema.employees.employmentStartDate,
        employmentEndDate: schema.employees.employmentEndDate,
      })
      .from(schema.employees)
      .leftJoin(schema.teams, eq(schema.employees.teamId, schema.teams.id))
      .where(eq(schema.employees.organizationId, orgId));

    // Mapiramo null tim u "Vatrogasci" ili prazno
    return list.map(emp => ({
      ...emp,
      team: emp.team || "Vatrogasci",
    }));
  } catch (error) {
    console.error("Greška pri dohvaćanju zaposlenika:", error);
    throw new Error("Dohvaćanje zaposlenika nije uspjelo.");
  }
}

export async function createEmployee(data: {
  organizationId: string;
  firstName: string;
  lastName: string;
  email: string;
  team: string;
  contractHours: number;
}) {
  try {
    // 1. Pronađi ili kreiraj tim
    let teamId: string | null = null;
    if (data.team) {
      const [existingTeam] = await db
        .select()
        .from(schema.teams)
        .where(
          and(
            eq(schema.teams.organizationId, data.organizationId),
            eq(schema.teams.name, data.team)
          )
        );

      if (existingTeam) {
        teamId = existingTeam.id;
      } else {
        const [newTeam] = await db
          .insert(schema.teams)
          .values({
            organizationId: data.organizationId,
            name: data.team,
            description: `Automatski kreiran tim iz forme zaposlenika`,
          })
          .returning();
        teamId = newTeam.id;
      }
    }

    // 2. Kreiraj zaposlenika
    const [inserted] = await db
      .insert(schema.employees)
      .values({
        organizationId: data.organizationId,
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        teamId,
        contractHoursWeekly: data.contractHours,
        isActive: true,
      })
      .returning();

    return inserted;
  } catch (error) {
    console.error("Greška pri kreiranju zaposlenika:", error);
    throw new Error("Kreiranje zaposlenika nije uspjelo.");
  }
}

export async function toggleEmployeeActive(id: string, isActive: boolean) {
  try {
    const [updated] = await db
      .update(schema.employees)
      .set({ isActive, updatedAt: new Date() })
      .where(eq(schema.employees.id, id))
      .returning();
    return updated;
  } catch (error) {
    console.error("Greška pri izmjeni statusa zaposlenika:", error);
    throw new Error("Izmjena statusa zaposlenika nije uspjela.");
  }
}

export async function deleteEmployee(id: string) {
  try {
    const [deleted] = await db
      .delete(schema.employees)
      .where(eq(schema.employees.id, id))
      .returning();
    return deleted;
  } catch (error) {
    console.error("Greška pri brisanju zaposlenika:", error);
    throw new Error("Brisanje zaposlenika nije uspjelo.");
  }
}

export async function updateEmployee(id: string, data: {
  firstName: string;
  lastName: string;
  email: string;
  team: string;
  contractHours: number;
}) {
  try {
    // 1. Pronađi ili kreiraj tim
    let teamId: string | null = null;
    if (data.team) {
      const [emp] = await db
        .select({ organizationId: schema.employees.organizationId })
        .from(schema.employees)
        .where(eq(schema.employees.id, id));

      if (emp) {
        const [existingTeam] = await db
          .select()
          .from(schema.teams)
          .where(
            and(
              eq(schema.teams.organizationId, emp.organizationId),
              eq(schema.teams.name, data.team)
            )
          );

        if (existingTeam) {
          teamId = existingTeam.id;
        } else {
          const [newTeam] = await db
            .insert(schema.teams)
            .values({
              organizationId: emp.organizationId,
              name: data.team,
              description: `Automatski kreiran tim iz izmjene zaposlenika`,
            })
            .returning();
          teamId = newTeam.id;
        }
      }
    }

    // 2. Ažuriraj zaposlenika
    const [updated] = await db
      .update(schema.employees)
      .set({
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        teamId,
        contractHoursWeekly: data.contractHours,
        updatedAt: new Date()
      })
      .where(eq(schema.employees.id, id))
      .returning();

    return updated;
  } catch (error) {
    console.error("Greška pri izmjeni zaposlenika:", error);
    throw new Error("Izmjena zaposlenika nije uspjela.");
  }
}


export async function importEmployeesCSV(orgId: string, employeesList: Array<{
  firstName: string;
  lastName: string;
  email: string;
  team: string;
  contractHours: number;
}>) {
  try {
    const insertedEmployees = [];

    for (const emp of employeesList) {
      // 1. Pronađi ili kreiraj tim
      let teamId: string | null = null;
      if (emp.team) {
        const [existingTeam] = await db
          .select()
          .from(schema.teams)
          .where(
            and(
              eq(schema.teams.organizationId, orgId),
              eq(schema.teams.name, emp.team)
            )
          );

        if (existingTeam) {
          teamId = existingTeam.id;
        } else {
          const [newTeam] = await db
            .insert(schema.teams)
            .values({
              organizationId: orgId,
              name: emp.team,
              description: `Automatski kreiran tim iz uvoza`,
            })
            .returning();
          teamId = newTeam.id;
        }
      }

      // 2. Kreiraj zaposlenika
      const [inserted] = await db
        .insert(schema.employees)
        .values({
          organizationId: orgId,
          firstName: emp.firstName,
          lastName: emp.lastName,
          email: emp.email,
          teamId,
          contractHoursWeekly: emp.contractHours,
          isActive: true,
        })
        .returning();
      insertedEmployees.push(inserted);
    }

    return insertedEmployees;
  } catch (error) {
    console.error("Greška pri uvozu zaposlenika:", error);
    throw new Error("Uvoz zaposlenika iz CSV-a nije uspio.");
  }
}

// ==========================================
// 3. VRSTE SMJENA & TIMOVI & LOKACIJE
// ==========================================
export async function getShiftTypes(orgId: string) {
  try {
    const list = await db
      .select()
      .from(schema.shiftTypes)
      .where(eq(schema.shiftTypes.organizationId, orgId));
    
    // Provjeri nedostaju li korekcijske i split smjene
    const requiredCodes = [
      "K4", "K5", "K6", "K7", "K8",
      "P4", "P5", "P6", "P7", "P8"
    ];
    const existingCodes = list.map(st => st.code);
    const missingCodes = requiredCodes.filter(c => !existingCodes.includes(c));

    if (missingCodes.length > 0) {
      const toInsert = [];
      
      // Jutarnji dijelovi split smjene (07:00)
      if (missingCodes.includes("K4")) {
        toInsert.push({
          organizationId: orgId,
          name: "Split smjena - Jutarnji dio (4h)",
          code: "K4",
          startTime: "07:00",
          endTime: "11:00",
          color: "emerald",
        });
      }
      if (missingCodes.includes("K5")) {
        toInsert.push({
          organizationId: orgId,
          name: "Split smjena - Jutarnji dio (5h)",
          code: "K5",
          startTime: "07:00",
          endTime: "12:00",
          color: "emerald",
        });
      }
      if (missingCodes.includes("K6")) {
        toInsert.push({
          organizationId: orgId,
          name: "Split smjena - Jutarnji dio (6h)",
          code: "K6",
          startTime: "07:00",
          endTime: "13:00",
          color: "emerald",
        });
      }
      if (missingCodes.includes("K7")) {
        toInsert.push({
          organizationId: orgId,
          name: "Split smjena - Jutarnji dio (7h)",
          code: "K7",
          startTime: "07:00",
          endTime: "14:00",
          color: "emerald",
        });
      }
      if (missingCodes.includes("K8")) {
        toInsert.push({
          organizationId: orgId,
          name: "Split smjena - Jutarnji dio (8h)",
          code: "K8",
          startTime: "07:00",
          endTime: "15:00",
          color: "emerald",
        });
      }

      // Popodnevni dijelovi split smjene (završavaju u 19:00)
      if (missingCodes.includes("P4")) {
        toInsert.push({
          organizationId: orgId,
          name: "Split smjena - Popodnevni dio (4h)",
          code: "P4",
          startTime: "15:00",
          endTime: "19:00",
          color: "teal",
        });
      }
      if (missingCodes.includes("P5")) {
        toInsert.push({
          organizationId: orgId,
          name: "Split smjena - Popodnevni dio (5h)",
          code: "P5",
          startTime: "14:00",
          endTime: "19:00",
          color: "teal",
        });
      }
      if (missingCodes.includes("P6")) {
        toInsert.push({
          organizationId: orgId,
          name: "Split smjena - Popodnevni dio (6h)",
          code: "P6",
          startTime: "13:00",
          endTime: "19:00",
          color: "teal",
        });
      }
      if (missingCodes.includes("P7")) {
        toInsert.push({
          organizationId: orgId,
          name: "Split smjena - Popodnevni dio (7h)",
          code: "P7",
          startTime: "12:00",
          endTime: "19:00",
          color: "teal",
        });
      }
      if (missingCodes.includes("P8")) {
        toInsert.push({
          organizationId: orgId,
          name: "Split smjena - Popodnevni dio (8h)",
          code: "P8",
          startTime: "11:00",
          endTime: "19:00",
          color: "teal",
        });
      }

      await db.insert(schema.shiftTypes).values(toInsert);
      
      // Ponovno dohvati ažuriranu listu
      return await db
        .select()
        .from(schema.shiftTypes)
        .where(eq(schema.shiftTypes.organizationId, orgId));
    }

    return list;
  } catch (error) {
    console.error("Greška pri dohvaćanju vrsta smjena:", error);
    throw new Error("Dohvaćanje vrsta smjena nije uspjelo.");
  }
}

export async function createShiftType(data: {
  organizationId: string;
  name: string;
  code: string;
  startTime: string;
  endTime: string;
  color: string;
}) {
  try {
    const [inserted] = await db
      .insert(schema.shiftTypes)
      .values({
        organizationId: data.organizationId,
        name: data.name,
        code: data.code,
        startTime: data.startTime,
        endTime: data.endTime,
        color: data.color,
      })
      .returning();
    return inserted;
  } catch (error) {
    console.error("Greška pri kreiranju vrste smjene:", error);
    throw new Error("Kreiranje vrste smjene nije uspjelo.");
  }
}

export async function deleteShiftType(id: string) {
  try {
    const [deleted] = await db
      .delete(schema.shiftTypes)
      .where(eq(schema.shiftTypes.id, id))
      .returning();
    return deleted;
  } catch (error) {
    console.error("Greška pri brisanju vrste smjene:", error);
    throw new Error("Brisanje vrste smjene nije uspjelo.");
  }
}

export async function getLocations(orgId: string) {
  try {
    return await db
      .select()
      .from(schema.locations)
      .where(eq(schema.locations.organizationId, orgId));
  } catch (error) {
    console.error("Greška pri dohvaćanju lokacija:", error);
    throw new Error("Dohvaćanje lokacija nije uspjelo.");
  }
}

export async function createLocation(data: {
  organizationId: string;
  name: string;
  address: string;
}) {
  try {
    const [inserted] = await db
      .insert(schema.locations)
      .values({
        organizationId: data.organizationId,
        name: data.name,
        address: data.address,
      })
      .returning();
    return inserted;
  } catch (error) {
    console.error("Greška pri kreiranju lokacije:", error);
    throw new Error("Kreiranje lokacije nije uspjelo.");
  }
}

export async function getTeams(orgId: string) {
  try {
    return await db
      .select()
      .from(schema.teams)
      .where(eq(schema.teams.organizationId, orgId));
  } catch (error) {
    console.error("Greška pri dohvaćanju timova:", error);
    throw new Error("Dohvaćanje timova nije uspjelo.");
  }
}

export async function createTeam(data: {
  organizationId: string;
  name: string;
  description: string;
}) {
  try {
    const [inserted] = await db
      .insert(schema.teams)
      .values({
        organizationId: data.organizationId,
        name: data.name,
        description: data.description,
      })
      .returning();
    return inserted;
  } catch (error) {
    console.error("Greška pri kreiranju tima:", error);
    throw new Error("Kreiranje tima nije uspjelo.");
  }
}

export async function deleteLocation(id: string) {
  try {
    const [deleted] = await db
      .delete(schema.locations)
      .where(eq(schema.locations.id, id))
      .returning();
    return deleted;
  } catch (error) {
    console.error("Greška pri brisanju lokacije:", error);
    throw new Error("Brisanje lokacije nije uspjelo.");
  }
}

export async function deleteTeam(id: string) {
  try {
    const [deleted] = await db
      .delete(schema.teams)
      .where(eq(schema.teams.id, id))
      .returning();
    return deleted;
  } catch (error) {
    console.error("Greška pri brisanju tima:", error);
    throw new Error("Brisanje tima nije uspjelo.");
  }
}


// ==========================================
// 4. ODSUTNOSTI
// ==========================================
export async function getAbsences(orgId: string) {
  try {
    return await db
      .select({
        id: schema.absences.id,
        employeeId: schema.absences.employeeId,
        startDate: schema.absences.startDate,
        endDate: schema.absences.endDate,
        type: schema.absences.type,
        status: schema.absences.status,
        note: schema.absences.note,
      })
      .from(schema.absences)
      .where(eq(schema.absences.organizationId, orgId));
  } catch (error) {
    console.error("Greška pri dohvaćanju odsutnosti:", error);
    throw new Error("Dohvaćanje odsutnosti nije uspjelo.");
  }
}

export async function createAbsence(data: {
  organizationId: string;
  employeeId: string;
  startDate: string;
  endDate: string;
  type: string;
  note?: string;
}) {
  try {
    const [inserted] = await db
      .insert(schema.absences)
      .values({
        organizationId: data.organizationId,
        employeeId: data.employeeId,
        startDate: data.startDate,
        endDate: data.endDate,
        type: data.type,
        status: "APPROVED",
        note: data.note || "",
      })
      .returning();
    return inserted;
  } catch (error) {
    console.error("Greška pri kreiranju odsutnosti:", error);
    throw new Error("Kreiranje odsutnosti nije uspjelo.");
  }
}

export async function deleteAbsence(id: string) {
  try {
    const [deleted] = await db
      .delete(schema.absences)
      .where(eq(schema.absences.id, id))
      .returning();
    return deleted;
  } catch (error) {
    console.error("Greška pri brisanju odsutnosti:", error);
    throw new Error("Brisanje odsutnosti nije uspjelo.");
  }
}

// ==========================================
// 5. RASPOREDI (PERIODS, VERSIONS, ASSIGNMENTS)
// ==========================================
export async function getOrCreateSchedulePeriod(
  orgId: string,
  name: string,
  start: string,
  end: string
) {
  try {
    // 1. Potraži postojeće razdoblje
    let [period] = await db
      .select()
      .from(schema.schedulePeriods)
      .where(
        and(
          eq(schema.schedulePeriods.organizationId, orgId),
          eq(schema.schedulePeriods.name, name)
        )
      );

    if (!period) {
      [period] = await db
        .insert(schema.schedulePeriods)
        .values({
          organizationId: orgId,
          name,
          periodStart: start,
          periodEnd: end,
          status: "DRAFT",
        })
        .returning();
    }

    // 2. Potraži aktivnu verziju (najnoviju)
    let [version] = await db
      .select()
      .from(schema.scheduleVersions)
      .where(eq(schema.scheduleVersions.schedulePeriodId, period.id))
      .orderBy(schema.scheduleVersions.versionNumber);

    if (!version) {
      [version] = await db
        .insert(schema.scheduleVersions)
        .values({
          schedulePeriodId: period.id,
          versionNumber: 1,
          status: "DRAFT",
        })
        .returning();
    }

    return {
      period,
      version,
    };
  } catch (error) {
    console.error("Greška pri dohvaćanju/kreiranju razdoblja rasporeda:", error);
    throw new Error("Dohvaćanje razdoblja rasporeda nije uspjelo.");
  }
}

export async function getShiftAssignments(versionId: string) {
  try {
    const list = await db
      .select({
        id: schema.shiftAssignments.id,
        employeeId: schema.shiftAssignments.employeeId,
        date: schema.shiftAssignments.localDate,
        shiftTypeId: schema.shiftAssignments.shiftTypeId,
        locked: schema.shiftAssignments.locked,
        source: schema.shiftAssignments.source,
        reason: schema.shiftAssignments.reason,
      })
      .from(schema.shiftAssignments)
      .where(eq(schema.shiftAssignments.scheduleVersionId, versionId));

    return list;
  } catch (error) {
    console.error("Greška pri dohvaćanju dodjela smjena:", error);
    throw new Error("Dohvaćanje dodjela smjena nije uspjelo.");
  }
}

export async function saveShiftAssignments(
  versionId: string,
  orgId: string,
  assignmentsList: Array<{
    employeeId: string;
    date: string;
    shiftTypeId: string;
    locked: boolean;
    source?: string;
    reason?: string;
  }>,
  holidays: string[] = [],
  regenerateFromDate?: string
) {
  try {
    // 1. Obriši otključane smjene (od regenerateFromDate nadalje, ako je zadano)
    const deleteConditions = [
      eq(schema.shiftAssignments.scheduleVersionId, versionId),
      eq(schema.shiftAssignments.locked, false)
    ];

    if (regenerateFromDate) {
      deleteConditions.push(gte(schema.shiftAssignments.localDate, regenerateFromDate));
    }

    await db
      .delete(schema.shiftAssignments)
      .where(and(...deleteConditions));

    // 2. Učitaj vrste smjena za računanje UTC vremena
    const shiftTypes = await db
      .select()
      .from(schema.shiftTypes)
      .where(eq(schema.shiftTypes.organizationId, orgId));

    const shiftTypesMap = new Map(shiftTypes.map(st => [st.id, st]));

    // Učitaj sve trenutno zaključane smjene za ovu verziju u jednom upitu (Optimizacija)
    const lockedAssignments = await db
      .select({
        employeeId: schema.shiftAssignments.employeeId,
        localDate: schema.shiftAssignments.localDate,
      })
      .from(schema.shiftAssignments)
      .where(
        and(
          eq(schema.shiftAssignments.scheduleVersionId, versionId),
          eq(schema.shiftAssignments.locked, true)
        )
      );

    const lockedKeys = new Set(lockedAssignments.map(la => `${la.employeeId}_${la.localDate}`));

    // 3. Pripremi podatke za unos
    const toInsert = [];
    for (const item of assignmentsList) {
      if (item.shiftTypeId === "DAY_OFF" || item.shiftTypeId === "DAY_OFF_ROTATION") {
        continue; // Ne upisujemo slobodne dane kao dodjele (slobodni dani su nedostatak dodjele)
      }

      // Ako je zadana smart regeneracija, NE UNOSIMO smjene prije tog datuma jer već postoje u bazi
      if (regenerateFromDate && item.date < regenerateFromDate) {
        continue;
      }

      const st = shiftTypesMap.get(item.shiftTypeId);
      if (!st) continue;

      const startsAt = new Date(`${item.date}T${st.startTime}:00`);
      const endsAt = new Date(`${item.date}T${st.endTime}:00`);
      if (endsAt < startsAt) {
        endsAt.setDate(endsAt.getDate() + 1); // Prelazak preko ponoći (noćna)
      }

      // Provjeri postoji li već zaključana smjena na taj dan za tog zaposlenika in-memory (Optimizacija)
      if (lockedKeys.has(`${item.employeeId}_${item.date}`)) {
        continue; // Izbjegavamo dupliranje s već zaključanom smjenom
      }

      toInsert.push({
        organizationId: orgId,
        scheduleVersionId: versionId,
        employeeId: item.employeeId,
        shiftTypeId: item.shiftTypeId,
        localDate: item.date,
        startsAtUtc: startsAt,
        endsAtUtc: endsAt,
        source: item.source || "GENERATED",
        reason: item.reason || null,
        locked: item.locked || false,
      });
    }

    if (toInsert.length > 0) {
      await db.insert(schema.shiftAssignments).values(toInsert);
    }

    // 4. Izračunaj i spremi segmente smjena u bazu
    const allAssignmentsInDb = await db
      .select()
      .from(schema.shiftAssignments)
      .where(eq(schema.shiftAssignments.scheduleVersionId, versionId));

    if (allAssignmentsInDb.length > 0) {
      const tempAsgsForSegmenting = allAssignmentsInDb.map(a => {
        const st = shiftTypesMap.get(a.shiftTypeId);
        return {
          id: a.id,
          employeeId: a.employeeId,
          employeeName: "Zaposlenik",
          shiftTypeId: a.shiftTypeId,
          shiftCode: st ? st.code : "",
          shiftName: st ? st.name : "",
          startTime: st ? st.startTime : "",
          endTime: st ? st.endTime : "",
          date: a.localDate,
          locked: a.locked
        };
      });

      const { segmentShifts } = await import("@/lib/rules-engine");
      const newSegments = segmentShifts(tempAsgsForSegmenting, holidays);

      const assignmentIds = allAssignmentsInDb.map(a => a.id);
      await db.delete(schema.shiftSegments).where(inArray(schema.shiftSegments.shiftAssignmentId, assignmentIds));

      if (newSegments.length > 0) {
        const segmentsToInsert = newSegments.map(seg => ({
          shiftAssignmentId: seg.shiftAssignmentId,
          workerId: seg.workerId,
          localDate: seg.localDate,
          startsAtUtc: seg.startAt,
          endsAtUtc: seg.endAt,
          minutes: seg.minutes,
          monthKey: seg.monthKey,
          weekKey: seg.weekKey,
          tags: seg.tags,
        }));
        await db.insert(schema.shiftSegments).values(segmentsToInsert);
      }
    }

    return { success: true, count: toInsert.length };
  } catch (error) {
    console.error("Greška pri spremanju smjena:", error);
    throw new Error("Spremanje smjena nije uspjelo.");
  }
}

export async function toggleAssignmentLock(id: string, locked: boolean) {
  try {
    const [updated] = await db
      .update(schema.shiftAssignments)
      .set({ locked, updatedAt: new Date() })
      .where(eq(schema.shiftAssignments.id, id))
      .returning();
    return updated;
  } catch (error) {
    console.error("Greška pri izmjeni zaključavanja smjene:", error);
    throw new Error("Izmjena zaključavanja smjene nije uspjela.");
  }
}

export async function createManualAssignment(data: {
  organizationId: string;
  scheduleVersionId: string;
  employeeId: string;
  shiftTypeId: string;
  date: string;
  locked: boolean;
}) {
  try {
    // 1. Obriši bilo kakvu postojeću smjenu na taj dan
    await db
      .delete(schema.shiftAssignments)
      .where(
        and(
          eq(schema.shiftAssignments.scheduleVersionId, data.scheduleVersionId),
          eq(schema.shiftAssignments.employeeId, data.employeeId),
          eq(schema.shiftAssignments.localDate, data.date)
        )
      );

    if (data.shiftTypeId === "DAY_OFF") {
      return { success: true, deleted: true };
    }

    // 2. Pronađi vrstu smjene
    const [st] = await db
      .select()
      .from(schema.shiftTypes)
      .where(eq(schema.shiftTypes.id, data.shiftTypeId));

    if (!st) throw new Error("Vrsta smjene nije pronađena");

    const startsAt = new Date(`${data.date}T${st.startTime}:00`);
    const endsAt = new Date(`${data.date}T${st.endTime}:00`);
    if (endsAt < startsAt) {
      endsAt.setDate(endsAt.getDate() + 1);
    }

     const [inserted] = await db
      .insert(schema.shiftAssignments)
      .values({
        organizationId: data.organizationId,
        scheduleVersionId: data.scheduleVersionId,
        employeeId: data.employeeId,
        shiftTypeId: data.shiftTypeId,
        localDate: data.date,
        startsAtUtc: startsAt,
        endsAtUtc: endsAt,
        source: "MANUAL",
        reason: "manual",
        locked: data.locked,
      })
      .returning();

    return inserted;
  } catch (error) {
    console.error("Greška pri ručnom upisu smjene:", error);
    throw new Error("Ručni upis smjene nije uspio.");
  }
}


export async function deleteAssignment(id: string) {
  try {
    const [deleted] = await db
      .delete(schema.shiftAssignments)
      .where(eq(schema.shiftAssignments.id, id))
      .returning();
    return deleted;
  } catch (error) {
    console.error("Greška pri brisanju smjene:", error);
    throw new Error("Brisanje smjene nije uspjelo.");
  }
}

/**
 * Briše raspored za zadanu verziju.
 * mode: "ALL" = briše sve smjene i segmente
 * mode: "GENERATED_ONLY" = briše samo generirane (unlocked) smjene
 */
export async function deleteSchedule(versionId: string, mode: "ALL" | "GENERATED_ONLY" = "ALL") {
  try {
    // 1. Dohvati sve assignment ID-jeve za brisanje segmenata
    const assignmentsToDelete = mode === "ALL"
      ? await db.select({ id: schema.shiftAssignments.id })
          .from(schema.shiftAssignments)
          .where(eq(schema.shiftAssignments.scheduleVersionId, versionId))
      : await db.select({ id: schema.shiftAssignments.id })
          .from(schema.shiftAssignments)
          .where(and(
            eq(schema.shiftAssignments.scheduleVersionId, versionId),
            eq(schema.shiftAssignments.locked, false)
          ));

    // 2. Obriši segmente za te assignment-e
    if (assignmentsToDelete.length > 0) {
      const ids = assignmentsToDelete.map(a => a.id);
      await db.delete(schema.shiftSegments)
        .where(inArray(schema.shiftSegments.shiftAssignmentId, ids));
    }

    // 3. Obriši assignment-e
    if (mode === "ALL") {
      await db.delete(schema.shiftAssignments)
        .where(eq(schema.shiftAssignments.scheduleVersionId, versionId));
    } else {
      await db.delete(schema.shiftAssignments)
        .where(and(
          eq(schema.shiftAssignments.scheduleVersionId, versionId),
          eq(schema.shiftAssignments.locked, false)
        ));
    }

    // 4. Resetiraj status perioda na DRAFT
    const [version] = await db.select()
      .from(schema.scheduleVersions)
      .where(eq(schema.scheduleVersions.id, versionId));
    
    if (version) {
      await db.update(schema.schedulePeriods)
        .set({ status: "DRAFT" })
        .where(eq(schema.schedulePeriods.id, version.schedulePeriodId));
    }

    return { 
      success: true, 
      deletedCount: assignmentsToDelete.length,
      mode 
    };
  } catch (error) {
    console.error("Greška pri brisanju rasporeda:", error);
    throw new Error("Brisanje rasporeda nije uspjelo.");
  }
}

export async function publishSchedulePeriod(periodId: string) {
  try {
    const [updated] = await db
      .update(schema.schedulePeriods)
      .set({ status: "PUBLISHED" })
      .where(eq(schema.schedulePeriods.id, periodId))
      .returning();
    return updated;
  } catch (error) {
    console.error("Greška pri objavi razdoblja rasporeda:", error);
    throw new Error("Objava rasporeda nije uspjela.");
  }
}

export async function getRotationData(orgId: string) {
  try {
    // 1. Dohvati grupe turnusa
    const groups = await db
      .select()
      .from(schema.rotationGroups)
      .where(eq(schema.rotationGroups.organizationId, orgId));

    if (groups.length === 0) return { groups: [], memberships: [] };

    // 2. Dohvati predloške (templates) za te grupe
    const templateIds = Array.from(new Set(groups.map(g => g.rotationTemplateId)));
    const templates = await db
      .select()
      .from(schema.rotationTemplates)
      .where(inArray(schema.rotationTemplates.id, templateIds));

    // 3. Dohvati korake (steps) za te predloške
    const steps = await db
      .select()
      .from(schema.rotationSteps)
      .where(inArray(schema.rotationSteps.rotationTemplateId, templateIds));

    // 4. Dohvati članstva (memberships) u grupama
    const groupIds = groups.map(g => g.id);
    const memberships = await db
      .select()
      .from(schema.rotationMemberships)
      .where(inArray(schema.rotationMemberships.rotationGroupId, groupIds));

    // 5. Mapiraj u formate prikladne za generator smjena
    const engineGroups = groups.map(g => {
      const t = templates.find(temp => temp.id === g.rotationTemplateId);
      const gSteps = steps
        .filter(s => s.rotationTemplateId === g.rotationTemplateId)
        .map(s => ({
          dayIndex: s.dayIndex,
          shiftTypeId: s.isDayOff ? "DAY_OFF" : s.shiftTypeId || "DAY_OFF",
          isDayOff: s.isDayOff
        }));

      return {
        id: g.id,
        templateId: g.rotationTemplateId,
        name: g.name,
        offsetDays: g.offsetDays,
        cycleLengthDays: t ? t.cycleLengthDays : 4,
        steps: gSteps
      };
    });

    const engineMemberships = memberships.map(m => ({
      employeeId: m.employeeId,
      groupId: m.rotationGroupId,
      startsOn: m.startsOn
    }));

    return {
      groups: engineGroups,
      memberships: engineMemberships
    };
  } catch (error) {
    console.error("Greška pri dohvaćanju podataka turnusa:", error);
    return { groups: [], memberships: [] };
  }
}


// ==========================================
// 7. ROTATION STATES, COVERAGE & SWAPS
// ==========================================

export async function getRotationStates(orgId: string) {
  try {
    return await db
      .select()
      .from(schema.rotationStates)
      .where(
        inArray(
          schema.rotationStates.workerId,
          db.select({ id: schema.employees.id }).from(schema.employees).where(eq(schema.employees.organizationId, orgId))
        )
      );
  } catch (error) {
    console.error("Greška pri dohvaćanju stanja rotacija:", error);
    return [];
  }
}

export async function saveRotationState(data: {
  workerId: string;
  rotationGroupId: string;
  nextShiftStartAt: Date;
  nextPatternIndex: number;
  timezone?: string;
}) {
  try {
    const existing = await db
      .select()
      .from(schema.rotationStates)
      .where(eq(schema.rotationStates.workerId, data.workerId));

    if (existing.length > 0) {
      const [updated] = await db
        .update(schema.rotationStates)
        .set({
          rotationGroupId: data.rotationGroupId,
          nextShiftStartAt: data.nextShiftStartAt,
          nextPatternIndex: data.nextPatternIndex,
          timezone: data.timezone || "Europe/Zagreb",
        })
        .where(eq(schema.rotationStates.workerId, data.workerId))
        .returning();
      return updated;
    } else {
      const [inserted] = await db
        .insert(schema.rotationStates)
        .values({
          workerId: data.workerId,
          rotationGroupId: data.rotationGroupId,
          nextShiftStartAt: data.nextShiftStartAt,
          nextPatternIndex: data.nextPatternIndex,
          timezone: data.timezone || "Europe/Zagreb",
          validFrom: new Date(),
        })
        .returning();
      return inserted;
    }
  } catch (error) {
    console.error("Greška pri spremanju stanja rotacije:", error);
    throw new Error("Spremanje stanja rotacije nije uspjelo.");
  }
}

export async function getCoverageRequirements(orgId: string) {
  try {
    return await db
      .select()
      .from(schema.coverageRequirements)
      .where(eq(schema.coverageRequirements.organizationId, orgId));
  } catch (error) {
    console.error("Greška pri dohvaćanju potreba pokrivenosti:", error);
    return [];
  }
}

export async function saveCoverageRequirement(data: {
  organizationId: string;
  locationId: string;
  startsAtUtc: Date;
  endsAtUtc: Date;
  requiredCount: number;
  priority?: "REQUIRED" | "PREFERRED";
}) {
  try {
    const [inserted] = await db
      .insert(schema.coverageRequirements)
      .values({
        organizationId: data.organizationId,
        locationId: data.locationId,
        startsAtUtc: data.startsAtUtc,
        endsAtUtc: data.endsAtUtc,
        requiredCount: data.requiredCount,
        priority: data.priority || "REQUIRED",
      })
      .returning();
    return inserted;
  } catch (error) {
    console.error("Greška pri spremanju potreba pokrivenosti:", error);
    throw new Error("Spremanje potreba pokrivenosti nije uspjelo.");
  }
}

export async function swapShiftsTransaction(
  orgId: string,
  versionId: string,
  asgId1: string,
  asgId2: string
) {
  try {
    const { validateSchedule, segmentShifts } = await import("@/lib/rules-engine");
    return await db.transaction(async (tx) => {
      const [asg1] = await tx.select().from(schema.shiftAssignments).where(eq(schema.shiftAssignments.id, asgId1));
      const [asg2] = await tx.select().from(schema.shiftAssignments).where(eq(schema.shiftAssignments.id, asgId2));
      
      if (!asg1 || !asg2) {
        throw new Error("Smjene nisu pronađene.");
      }

      if (asg1.scheduleVersionId !== versionId || asg2.scheduleVersionId !== versionId) {
        throw new Error("Smjene ne pripadaju istoj verziji rasporeda.");
      }

      const empId1 = asg1.employeeId;
      const empId2 = asg2.employeeId;

      // Izvrši swap privremeno u transakciji
      await tx.update(schema.shiftAssignments).set({ employeeId: empId2 }).where(eq(schema.shiftAssignments.id, asgId1));
      await tx.update(schema.shiftAssignments).set({ employeeId: empId1 }).where(eq(schema.shiftAssignments.id, asgId2));

      // Učitaj sve dodjele za oba zaposlenika
      const allAsgs = await tx.select().from(schema.shiftAssignments).where(
        and(
          eq(schema.shiftAssignments.scheduleVersionId, versionId),
          inArray(schema.shiftAssignments.employeeId, [empId1, empId2])
        )
      );

      const shiftTypes = await tx.select().from(schema.shiftTypes).where(eq(schema.shiftTypes.organizationId, orgId));
      const shiftTypesMap = new Map(shiftTypes.map(st => [st.id, st]));

      const tempAsgs = allAsgs.map(a => {
        const st = shiftTypesMap.get(a.shiftTypeId);
        return {
          id: a.id,
          employeeId: a.employeeId,
          employeeName: "Zaposlenik",
          shiftTypeId: a.shiftTypeId,
          shiftCode: st ? st.code : "",
          shiftName: st ? st.name : "",
          startTime: st ? st.startTime : "",
          endTime: st ? st.endTime : "",
          date: a.localDate,
          locked: a.locked
        };
      });

      const absences = await tx.select().from(schema.absences).where(
        and(
          eq(schema.absences.organizationId, orgId),
          inArray(schema.absences.employeeId, [empId1, empId2])
        )
      );
      const tempAbsences = absences.map(abs => ({
        id: abs.id,
        employeeId: abs.employeeId,
        startDate: abs.startDate,
        endDate: abs.endDate,
        type: abs.type as "VACATION" | "SICK" | "OTHER"
      }));

      // Validacija novog stanja
      const violations = validateSchedule(tempAsgs, tempAbsences, 12, shiftTypes, false);
      const hasBlocker = violations.some(v => v.severity === "CONDITIONAL_BLOCKER" || v.severity === "ERROR");

      if (hasBlocker) {
        throw new Error("Zamjena smjena krši ZOR pravila: " + violations.map(v => v.message).join(", "));
      }

      // Ažuriraj segmente
      await tx.delete(schema.shiftSegments).where(
        inArray(schema.shiftSegments.shiftAssignmentId, [asgId1, asgId2])
      );

      const swappedTempAsgs = tempAsgs.filter(t => t.id === asgId1 || t.id === asgId2);
      const newSegments = segmentShifts(swappedTempAsgs, []);
      if (newSegments.length > 0) {
        const segmentsToInsert = newSegments.map(seg => ({
          shiftAssignmentId: seg.shiftAssignmentId,
          workerId: seg.workerId,
          localDate: seg.localDate,
          startsAtUtc: seg.startAt,
          endsAtUtc: seg.endAt,
          minutes: seg.minutes,
          monthKey: seg.monthKey,
          weekKey: seg.weekKey,
          tags: seg.tags,
        }));
        await tx.insert(schema.shiftSegments).values(segmentsToInsert);
      }

      return { success: true };
    });
  } catch (error: any) {
    console.error("Greška pri atomskoj zamjeni smjena:", error);
    return { success: false, error: error.message };
  }
}

export async function requestEmployeeShiftSwap(data: {
  organizationId: string;
  requesterId: string;
  requesterAssignmentId: string;
  receiverId: string;
  receiverAssignmentId: string;
  reason?: string;
}) {
  try {
    const [inserted] = await db
      .insert(schema.swapRequests)
      .values({
        organizationId: data.organizationId,
        requesterId: data.requesterId,
        requesterAssignmentId: data.requesterAssignmentId,
        receiverId: data.receiverId,
        receiverAssignmentId: data.receiverAssignmentId,
        status: "PENDING",
        reason: data.reason || "",
      })
      .returning();
    return { success: true, request: inserted };
  } catch (error: any) {
    console.error("Greška pri slanju zahtjeva za zamjenu:", error);
    return { success: false, error: error.message };
  }
}

export async function approveEmployeeShiftSwap(orgId: string, versionId: string, requestId: string) {
  try {
    const [req] = await db.select().from(schema.swapRequests).where(eq(schema.swapRequests.id, requestId));
    if (!req) throw new Error("Zahtjev nije pronađen.");
    if (req.status !== "PENDING") throw new Error("Zahtjev je već obrađen.");

    const res = await swapShiftsTransaction(orgId, versionId, req.requesterAssignmentId, req.receiverAssignmentId);
    if (!res.success) {
      const errMsg = (res as any).error || "Nepoznati prekršaj";
      await db.update(schema.swapRequests).set({ status: "REJECTED", reason: `ZOR prekršaj: ${errMsg}` }).where(eq(schema.swapRequests.id, requestId));
      return { success: false, error: `Odbijeno zbog kršenja pravila: ${errMsg}` };
    }

    await db.update(schema.swapRequests).set({ status: "APPROVED" }).where(eq(schema.swapRequests.id, requestId));
    revalidatePath("/schedules");
    return { success: true };
  } catch (error: any) {
    console.error("Greška pri odobrenju zahtjeva za zamjenu:", error);
    return { success: false, error: error.message };
  }
}

export async function getSwapRequests(orgId: string) {
  try {
    return await db.select().from(schema.swapRequests).where(eq(schema.swapRequests.organizationId, orgId));
  } catch (error) {
    console.error("Greška pri dohvaćanju zahtjeva za zamjenu:", error);
    return [];
  }
}

export async function rejectEmployeeShiftSwap(requestId: string) {
  try {
    await db.update(schema.swapRequests).set({ status: "REJECTED", reason: "Odbijeno od strane planera" }).where(eq(schema.swapRequests.id, requestId));
    revalidatePath("/schedules");
    return { success: true };
  } catch (error: any) {
    console.error("Greška pri odbijanju zahtjeva za zamjenu:", error);
    return { success: false, error: error.message };
  }
}

// ==========================================
// 8. AUDIT EVENTS
// ==========================================
export async function createAuditEvent(data: {
  organizationId: string;
  action: string;
  entityType: string;
  entityId?: string;
  detailsJson?: any;
}) {
  try {
    const [inserted] = await db
      .insert(schema.auditEvents)
      .values({
        organizationId: data.organizationId,
        action: data.action,
        entityType: data.entityType,
        entityId: data.entityId || null,
        detailsJson: data.detailsJson || null,
        userId: null,
      })
      .returning();
    
    revalidatePath("/schedules");
    return { success: true, auditEvent: inserted };
  } catch (error: any) {
    console.error("Greška pri kreiranju audit loga:", error);
    return { success: false, error: error.message };
  }
}

export async function getAuditEvents(orgId: string, limitVal: number = 50) {
  try {
    const list = await db
      .select()
      .from(schema.auditEvents)
      .where(eq(schema.auditEvents.organizationId, orgId))
      .orderBy(desc(schema.auditEvents.createdAt))
      .limit(limitVal);
    
    return list;
  } catch (error) {
    console.error("Greška pri dohvaćanju audit logova:", error);
    return [];
  }
}

// ==========================================
// 9. OPTIMIZER SETTINGS
// ==========================================
export async function getOptimizerSettings(orgId: string) {
  try {
    const [settings] = await db
      .select()
      .from(schema.optimizerSettings)
      .where(eq(schema.optimizerSettings.organizationId, orgId));

    if (!settings) {
      // Default optimizer weights for fallback
      return {
        id: "",
        organizationId: orgId,
        weights: {
          longRestSplit: 30000,
          longRestExtremeSplit: 50000,
          doubleNightCorrection: 10000,
          commutePenalty: 20000,
          jShiftStackingBase: 10000,
          sundayWork: 1000,
          saturdayWork: 500,
          holidayWork: 2000,
          preferShorter: 1000,
        } as Record<string, number>,
      };
    }
    return {
      ...settings,
      weights: settings.weights as Record<string, number>,
    };
  } catch (error) {
    console.error("Greška pri dohvaćanju postavki optimizatora:", error);
    throw new Error("Dohvaćanje postavki optimizatora nije uspjelo.");
  }
}

export async function saveOptimizerSettings(orgId: string, weights: Record<string, number>) {
  try {
    const existing = await db
      .select()
      .from(schema.optimizerSettings)
      .where(eq(schema.optimizerSettings.organizationId, orgId));

    if (existing.length > 0) {
      const [updated] = await db
        .update(schema.optimizerSettings)
        .set({
          weights,
          updatedAt: new Date(),
        })
        .where(eq(schema.optimizerSettings.organizationId, orgId))
        .returning();
      return {
        ...updated,
        weights: updated.weights as Record<string, number>,
      };
    } else {
      const [inserted] = await db
        .insert(schema.optimizerSettings)
        .values({
          organizationId: orgId,
          weights,
        })
        .returning();
      return {
        ...inserted,
        weights: inserted.weights as Record<string, number>,
      };
    }
  } catch (error) {
    console.error("Greška pri spremanju postavki optimizatora:", error);
    throw new Error("Spremanje postavki optimizatora nije uspjelo.");
  }
}

export async function saveRotationMemberships(
  orgId: string,
  membershipsList: Array<{ employeeId: string; rotationGroupId: string; startsOn: string }>
) {
  try {
    const groups = await db
      .select({ id: schema.rotationGroups.id })
      .from(schema.rotationGroups)
      .where(eq(schema.rotationGroups.organizationId, orgId));
    
    const groupIds = groups.map(g => g.id);

    if (groupIds.length > 0) {
      await db
        .delete(schema.rotationMemberships)
        .where(inArray(schema.rotationMemberships.rotationGroupId, groupIds));
    }

    if (membershipsList.length > 0) {
      await db
        .insert(schema.rotationMemberships)
        .values(
          membershipsList.map(m => ({
            employeeId: m.employeeId,
            rotationGroupId: m.rotationGroupId,
            startsOn: m.startsOn,
          }))
        );
    }

    return { success: true, count: membershipsList.length };
  } catch (error) {
    console.error("Greška pri spremanju članstava u grupama:", error);
    throw new Error("Spremanje članstava u grupama nije uspjelo.");
  }
}

