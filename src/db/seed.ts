import { db } from "./index";
import * as schema from "./schema";

async function main() {
  console.log("=== ČIŠĆENJE BAZE PODATAKA ===");
  await db.delete(schema.shiftAssignments);
  await db.delete(schema.absences);
  await db.delete(schema.rotationMemberships);
  await db.delete(schema.rotationSteps);
  await db.delete(schema.rotationGroups);
  await db.delete(schema.rotationTemplates);
  await db.delete(schema.employees);
  await db.delete(schema.teams);
  await db.delete(schema.locations);
  await db.delete(schema.rulesetVersions);
  await db.delete(schema.memberships);
  await db.delete(schema.users);
  await db.delete(schema.organizations);
  console.log("=== BAZA OČIŠĆENA ===");

  console.log("=== POČETAK SEEDINGA (JVP Vatrogasci) ===");

  // 1. Organizacija
  console.log("Seeding organization...");
  const [org] = await db
    .insert(schema.organizations)
    .values({
      name: "Javna vatrogasna postrojba (JVP) Zagreb",
      slug: "jvp-zagreb",
    })
    .returning();

  // 2. Korisnici (Admin/Owner)
  console.log("Seeding users...");
  const [adminUser] = await db
    .insert(schema.users)
    .values({
      email: "zlatan@vatrogasci-zagreb.hr",
      fullName: "Zlatan Schedulović",
    })
    .returning();

  // 3. Članstvo (Membership)
  console.log("Seeding membership...");
  await db.insert(schema.memberships).values({
    organizationId: org.id,
    userId: adminUser.id,
    role: "OWNER",
  });

  // 4. Timovi
  console.log("Seeding teams...");
  const [teamOps] = await db
    .insert(schema.teams)
    .values({
      organizationId: org.id,
      name: "Operativna postrojba",
      description: "Vatrogasci spasioci u operativnom sastavu (24/7 intervencije)",
    })
    .returning();

  const [teamDuty] = await db
    .insert(schema.teams)
    .values({
      organizationId: org.id,
      name: "Vatrogasni dojavni centar",
      description: "Dispečeri i operateri zaduženi za zaprimanje dojava o požarima",
    })
    .returning();

  // 5. Lokacije
  console.log("Seeding locations...");
  const [locHQ] = await db
    .insert(schema.locations)
    .values({
      organizationId: org.id,
      name: "Vatrogasna postaja Centar",
      address: "Savska cesta 1, Zagreb",
    })
    .returning();

  // 6. Zaposlenici (točno 16 Vatrogasaca)
  console.log("Seeding employees (exactly 16 firefighters)...");
  const firefightersData = [
    // Smjena A
    { firstName: "Marko", lastName: "Horvat", email: "marko.horvat@jvp-zg.hr" },
    { firstName: "Ivan", lastName: "Kovač", email: "ivan.kovac@jvp-zg.hr" },
    { firstName: "Josip", lastName: "Babić", email: "josip.babic@jvp-zg.hr" },
    { firstName: "Stjepan", lastName: "Marić", email: "stjepan.maric@jvp-zg.hr" },
    
    // Smjena B
    { firstName: "Luka", lastName: "Kralj", email: "luka.kralj@jvp-zg.hr" },
    { firstName: "Ante", lastName: "Novak", email: "ante.novak@jvp-zg.hr" },
    { firstName: "Filip", lastName: "Tomić", email: "filip.tomic@jvp-zg.hr" },
    { firstName: "Nikola", lastName: "Kovačić", email: "nikola.kovacic@jvp-zg.hr" },
    
    // Smjena C
    { firstName: "Marin", lastName: "Knežević", email: "marin.knezevic@jvp-zg.hr" },
    { firstName: "Domagoj", lastName: "Vuković", email: "domagoj.vukovic@jvp-zg.hr" },
    { firstName: "Karlo", lastName: "Jurić", email: "karlo.juric@jvp-zg.hr" },
    { firstName: "Robert", lastName: "Pavlović", email: "robert.pavlovic@jvp-zg.hr" },
    
    // Smjena D
    { firstName: "David", lastName: "Blažević", email: "david.blazevic@jvp-zg.hr" },
    { firstName: "Ana", lastName: "Kralj", email: "ana.kralj@jvp-zg.hr" },
    { firstName: "Marija", lastName: "Babić", email: "marija.babic@jvp-zg.hr" },
    { firstName: "Leon", lastName: "Filipović", email: "leon.filipovic@jvp-zg.hr" },
  ];

  const firefighters: any[] = [];
  for (const emp of firefightersData) {
    const [inserted] = await db
      .insert(schema.employees)
      .values({
        organizationId: org.id,
        firstName: emp.firstName,
        lastName: emp.lastName,
        email: emp.email,
        teamId: teamOps.id,
        contractHoursWeekly: 40,
        isActive: true,
      })
      .returning();
    firefighters.push(inserted);
  }

  // 7. Vrste smjena (Shift Types)
  console.log("Seeding shift types...");
  const [shiftD] = await db
    .insert(schema.shiftTypes)
    .values({
      organizationId: org.id,
      name: "Dnevna smjena (12h)",
      code: "D",
      startTime: "07:00",
      endTime: "19:00",
      color: "yellow",
    })
    .returning();

  const [shiftN] = await db
    .insert(schema.shiftTypes)
    .values({
      organizationId: org.id,
      name: "Noćna smjena (12h)",
      code: "N",
      startTime: "19:00",
      endTime: "07:00",
      color: "indigo",
    })
    .returning();

  const [shiftJ] = await db
    .insert(schema.shiftTypes)
    .values({
      organizationId: org.id,
      name: "Jutarnja smjena (8h)",
      code: "J",
      startTime: "07:00",
      endTime: "15:00",
      color: "amber",
    })
    .returning();

  const [shiftP] = await db
    .insert(schema.shiftTypes)
    .values({
      organizationId: org.id,
      name: "Popodnevna smjena (8h)",
      code: "P",
      startTime: "15:00",
      endTime: "23:00",
      color: "blue",
    })
    .returning();

  const [shiftK8] = await db
    .insert(schema.shiftTypes)
    .values({
      organizationId: org.id,
      name: "Korekcija (8h)",
      code: "K8",
      startTime: "07:00",
      endTime: "15:00",
      color: "emerald",
    })
    .returning();

  const [shiftK4] = await db
    .insert(schema.shiftTypes)
    .values({
      organizationId: org.id,
      name: "Korekcija (4h)",
      code: "K4",
      startTime: "07:00",
      endTime: "11:00",
      color: "teal",
    })
    .returning();

  // 8. Turnusi (Rotation Templates)
  console.log("Seeding rotation templates (Turnus)...");
  const [rotation12h] = await db
    .insert(schema.rotationTemplates)
    .values({
      organizationId: org.id,
      name: "Turnus 12/24/12/48",
      description: "Dnevna (12h) - Slobodno (24h) - Noćna (12h) - Slobodno (48h)",
      cycleLengthDays: 4,
      isActive: true,
    })
    .returning();

  // Rotation Steps
  console.log("Seeding rotation steps...");
  await db.insert(schema.rotationSteps).values([
    { rotationTemplateId: rotation12h.id, dayIndex: 0, shiftTypeId: shiftD.id, isDayOff: false, label: "Dnevna (12h)" },
    { rotationTemplateId: rotation12h.id, dayIndex: 1, shiftTypeId: shiftN.id, isDayOff: false, label: "Noćna (12h)" },
    { rotationTemplateId: rotation12h.id, dayIndex: 2, shiftTypeId: null, isDayOff: true, label: "Slobodno (nakon noćne)" },
    { rotationTemplateId: rotation12h.id, dayIndex: 3, shiftTypeId: null, isDayOff: true, label: "Slobodno" },
  ]);

  // Rotation Groups
  console.log("Seeding rotation groups...");
  const groupsData = [
    { name: "Smjena A (Grupa A)", offsetDays: 0 },
    { name: "Smjena B (Grupa B)", offsetDays: 1 },
    { name: "Smjena C (Grupa C)", offsetDays: 2 },
    { name: "Smjena D (Grupa D)", offsetDays: 3 },
  ];

  const groups: any[] = [];
  for (const gd of groupsData) {
    const [grp] = await db
      .insert(schema.rotationGroups)
      .values({
        organizationId: org.id,
        rotationTemplateId: rotation12h.id,
        name: gd.name,
        offsetDays: gd.offsetDays,
      })
      .returning();
    groups.push(grp);
  }

  // Pridruži 16 vatrogasaca grupama (Rotation Memberships) - 4 vatrogasca po grupi
  console.log("Seeding rotation memberships for 16 firefighters...");
  for (let i = 0; i < 16; i++) {
    const groupIndex = Math.floor(i / 4);
    await db.insert(schema.rotationMemberships).values({
      employeeId: firefighters[i].id,
      rotationGroupId: groups[groupIndex].id,
      startsOn: "2026-06-01",
    });
  }

  // 9. Ruleset (ZOR Core 2026)
  console.log("Seeding ruleset versions...");
  await db.insert(schema.rulesetVersions).values({
    versionCode: "HR-CORE-2026",
    effectiveFrom: "2026-01-01",
    isActive: true,
  });

  console.log("=== SEEDING USPJEŠNO ZAVRŠEN ===");
}

main().catch((err) => {
  console.error("Greška pri seedingu baze:", err);
  process.exit(1);
});
