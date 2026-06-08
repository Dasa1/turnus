import { validateSchedule } from "../lib/rules-engine";
import { TempAssignment } from "../lib/rules-engine";
import { CROATIAN_HOLIDAYS_2026 } from "../lib/holidays";

async function main() {
  console.log("=== POČETAK DIAGNOSTIKE ZOR TOGGLE PREKIDAČA ===");

  const employeeId = "emp-test-1";
  const employeeName = "Stjepan Testni";

  // 1. Stvori smjene koje krše dnevni odmor (D12 -> D12 s premalo odmora)
  // Smjena 1: 01.06.2026. 07:00 - 19:00
  // Smjena 2: 02.06.2026. 05:00 - 17:00 (razmak je od 19:00 do 05:00 = 10h, što je manje od 12h dnevnog odmora!)
  const dailyRestViolators: TempAssignment[] = [
    {
      id: "asg-1",
      employeeId,
      employeeName,
      shiftTypeId: "d12",
      shiftCode: "D",
      shiftName: "Dnevna",
      startTime: "07:00",
      endTime: "19:00",
      date: "2026-06-01",
      locked: false,
      source: "TEST"
    },
    {
      id: "asg-2",
      employeeId,
      employeeName,
      shiftTypeId: "d12",
      shiftCode: "D",
      shiftName: "Dnevna",
      startTime: "05:00",
      endTime: "17:00",
      date: "2026-06-02",
      locked: false,
      source: "TEST"
    }
  ];

  // 2. Stvori smjene koje krše pravilo od max 7 uzastopnih noćnih smjena (8 noćnih zaredom)
  const nightViolators: TempAssignment[] = [];
  for (let d = 1; d <= 8; d++) {
    nightViolators.push({
      id: `night-asg-${d}`,
      employeeId,
      employeeName,
      shiftTypeId: "n12",
      shiftCode: "N",
      shiftName: "Noćna",
      startTime: "19:00",
      endTime: "07:00",
      date: `2026-06-0${d}`,
      locked: false,
      source: "TEST"
    });
  }

  // --- TESTIRANJE PROVJERE DNEVNOG ODMORA ---
  console.log("\n--- Provjera Dnevnog Odmora ---");
  const violationsWithDaily = validateSchedule(
    dailyRestViolators,
    [],
    12,
    [],
    false,
    CROATIAN_HOLIDAYS_2026
  );
  console.log(`Prekršaji (Zadano - Uključeno): ${violationsWithDaily.length}`);
  violationsWithDaily.forEach(v => console.log(` - ${v.message} (Rule: ${v.ruleKey})`));

  const violationsWithoutDaily = validateSchedule(
    dailyRestViolators,
    [],
    12,
    [],
    false,
    CROATIAN_HOLIDAYS_2026,
    { checkDailyRest: false }
  );
  console.log(`Prekršaji (Isključeno): ${violationsWithoutDaily.length}`);

  // --- TESTIRANJE UZASTOPNIH NOĆNIH SMJENA ---
  console.log("\n--- Provjera Uzastopnih Noćnih Smjena ---");
  const violationsWithNights = validateSchedule(
    nightViolators,
    [],
    12,
    [],
    false,
    CROATIAN_HOLIDAYS_2026
  );
  console.log(`Prekršaji (Zadano - Uključeno): ${violationsWithNights.filter(v => v.ruleKey === "CONSECUTIVE_NIGHT_SHIFTS_EXCEEDED").length}`);
  violationsWithNights.filter(v => v.ruleKey === "CONSECUTIVE_NIGHT_SHIFTS_EXCEEDED").forEach(v => console.log(` - ${v.message} (Rule: ${v.ruleKey})`));

  const violationsWithoutNights = validateSchedule(
    nightViolators,
    [],
    12,
    [],
    false,
    CROATIAN_HOLIDAYS_2026,
    { checkConsecutiveNights: false }
  );
  console.log(`Prekršaji (Isključeno): ${violationsWithoutNights.filter(v => v.ruleKey === "CONSECUTIVE_NIGHT_SHIFTS_EXCEEDED").length}`);
  
  console.log("\n=== DIAGNOSTIKA USPJEŠNO ZAVRŠENA ===");
}

main().catch(err => {
  console.error("Greška:", err);
});
