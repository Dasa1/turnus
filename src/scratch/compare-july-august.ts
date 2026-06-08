// @ts-nocheck
import { calculatePeriodWorkHourFund } from "../lib/scheduling-engine";
import { CROATIAN_HOLIDAYS_2026 } from "../lib/holidays";

function main() {
  const julyFund = calculatePeriodWorkHourFund("2026-07-01", "2026-07-31", { holidays: CROATIAN_HOLIDAYS_2026 });
  const augustFund = calculatePeriodWorkHourFund("2026-08-01", "2026-08-31", { holidays: CROATIAN_HOLIDAYS_2026 });

  console.log(`July 2026 (Srpanj): Fund = ${julyFund}h`);
  console.log(`August 2026 (Kolovoz): Fund = ${augustFund}h`);

  console.log("\nHolidays in July 2026:");
  CROATIAN_HOLIDAYS_2026.filter(h => h.startsWith("2026-07")).forEach(h => console.log(` - ${h}`));

  console.log("\nHolidays in August 2026:");
  CROATIAN_HOLIDAYS_2026.filter(h => h.startsWith("2026-08")).forEach(h => console.log(` - ${h}`));
}

main();
