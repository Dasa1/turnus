export const CROATIAN_HOLIDAYS_2026 = [
  "2026-01-01", // Nova godina
  "2026-01-06", // Sveta tri kralja
  "2026-04-05", // Uskrs
  "2026-04-06", // Uskrsni ponedjeljak
  "2026-05-01", // Praznik rada
  "2026-05-30", // Dan državnosti
  "2026-06-04", // Tijelovo
  "2026-06-22", // Dan antifašističke borbe
  "2026-08-05", // Dan pobjede i domovinske zahvalnosti
  "2026-08-15", // Velika Gospa
  "2026-11-01", // Svi sveti
  "2026-11-18", // Dan sjećanja na žrtve Domovinskog rata
  "2026-12-25", // Božić
  "2026-12-26"  // Sveti Stjepan
];

export const CROATIAN_HOLIDAY_NAMES_2026: Record<string, string> = {
  "2026-01-01": "Nova godina",
  "2026-01-06": "Sveta tri kralja",
  "2026-04-05": "Uskrs",
  "2026-04-06": "Uskrsni ponedjeljak",
  "2026-05-01": "Praznik rada",
  "2026-05-30": "Dan državnosti",
  "2026-06-04": "Tijelovo",
  "2026-06-22": "Dan antifašističke borbe",
  "2026-08-05": "Dan pobjede i domovinske zahvalnosti",
  "2026-08-15": "Velika Gospa",
  "2026-11-01": "Svi sveti",
  "2026-11-18": "Dan sjećanja na žrtve Domovinskog rata",
  "2026-12-25": "Božić",
  "2026-12-26": "Sveti Stjepan"
};

export function getHolidays(): string[] {
  return CROATIAN_HOLIDAYS_2026;
}

