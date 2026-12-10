export type IslandGroup = 'luzon' | 'visayas' | 'mindanao';
export type QuizScope = 'all' | 'luzon' | 'visayas' | 'mindanao' | 'quick15';
export type GameVariation =
  | 'capitals'
  | 'provinces'
  | 'mixed-map'
  | 'pairs'
  | 'hucs'
  | 'study';
export type InputMethod = 'map' | 'type';
export type ResultStatus = 'try1' | 'try2' | 'try3' | 'missed';

export interface ProvinceInfo {
  id: string;
  capital: string;
  promptCapital?: string;
  note?: string;
  region: string;
  island: IslandGroup;
  lat: number;
  lng: number;
}

export interface HucInfo {
  id: string;
  area: string;
  region: string;
  island: IslandGroup;
  lat: number;
  lng: number;
  aliases?: string[];
}

export interface ScopeRecord {
  bestScore: number;
  bestTimeMs: number | null;
  runs: number;
}

export type RecordsMap = Record<string, ScopeRecord>;

export const MAX_TRIES = 3;
export const POINTS_BY_TRY = [100, 60, 30] as const;
export const HINT_PENALTY_FACTOR = 0.5;
export const STREAK_STEP = 5;
export const STREAK_BONUS_BASE = 50; // +50 at 5, +100 at 10, +150 at 15, ...
export const STORAGE_KEY = 'kabiseras_pixel_records_v2';
const LEGACY_STORAGE_KEY = 'kabiseras_pixel_records_v1';

export function calculateQuestionPoints(wrongCount: number, hintUsed: boolean): number {
  const raw = POINTS_BY_TRY[wrongCount] ?? 0;
  return hintUsed ? Math.round(raw * HINT_PENALTY_FACTOR) : raw;
}

export const SCOPE_LABELS: Record<QuizScope, string> = {
  all: 'All PH (82)',
  luzon: 'Luzon (38)',
  visayas: 'Visayas (16)',
  mindanao: 'Mindanao (28)',
  quick15: 'Quick 15',
};

const HUC_SCOPE_LABELS: Record<QuizScope, string> = {
  all: 'All PH (33)',
  luzon: 'Luzon (21)',
  visayas: 'Visayas (6)',
  mindanao: 'Mindanao (6)',
  quick15: 'Quick 15',
};

export function getScopeLabel(scope: QuizScope, variation: GameVariation): string {
  return variation === 'hucs' ? HUC_SCOPE_LABELS[scope] : SCOPE_LABELS[scope];
}

export const VARIATION_LABELS: Record<Exclude<GameVariation, 'study'>, string> = {
  capitals: 'Capitals (Base)',
  provinces: 'Provinces Only',
  'mixed-map': 'Mixed (Prov / Cap)',
  pairs: 'Prov <-> Capital',
  hucs: 'HUCs (33 Cities)',
};

export const PROVINCES: ProvinceInfo[] = [
  // Luzon (38)
  { id: 'Abra', capital: 'Bangued', region: 'CAR', island: 'luzon', lat: 17.596, lng: 120.618 },
  { id: 'Apayao', capital: 'Kabugao', region: 'CAR', island: 'luzon', lat: 18.023, lng: 121.183 },
  { id: 'Benguet', capital: 'La Trinidad', region: 'CAR', island: 'luzon', lat: 16.455, lng: 120.588 },
  { id: 'Ifugao', capital: 'Lagawe', region: 'CAR', island: 'luzon', lat: 16.798, lng: 121.113 },
  { id: 'Kalinga', capital: 'Tabuk', region: 'CAR', island: 'luzon', lat: 17.418, lng: 121.444 },
  { id: 'Mountain Province', capital: 'Bontoc', region: 'CAR', island: 'luzon', lat: 17.089, lng: 120.976 },

  { id: 'Ilocos Norte', capital: 'Laoag', region: 'Region I (Ilocos)', island: 'luzon', lat: 18.196, lng: 120.593 },
  { id: 'Ilocos Sur', capital: 'Vigan', region: 'Region I (Ilocos)', island: 'luzon', lat: 17.575, lng: 120.387 },
  { id: 'La Union', capital: 'San Fernando', promptCapital: 'San Fernando (Ilocos)', region: 'Region I (Ilocos)', island: 'luzon', lat: 16.616, lng: 120.321 },
  { id: 'Pangasinan', capital: 'Lingayen', region: 'Region I (Ilocos)', island: 'luzon', lat: 16.021, lng: 120.232 },

  { id: 'Batanes', capital: 'Basco', region: 'Region II (Cagayan Valley)', island: 'luzon', lat: 20.449, lng: 121.970 },
  { id: 'Cagayan', capital: 'Tuguegarao', region: 'Region II (Cagayan Valley)', island: 'luzon', lat: 17.613, lng: 121.727 },
  { id: 'Isabela', capital: 'Ilagan', region: 'Region II (Cagayan Valley)', island: 'luzon', lat: 17.148, lng: 121.889 },
  { id: 'Nueva Vizcaya', capital: 'Bayombong', region: 'Region II (Cagayan Valley)', island: 'luzon', lat: 16.481, lng: 121.150 },
  { id: 'Quirino', capital: 'Cabarroguis', region: 'Region II (Cagayan Valley)', island: 'luzon', lat: 16.502, lng: 121.522 },

  { id: 'Aurora', capital: 'Baler', region: 'Region III (Central Luzon)', island: 'luzon', lat: 15.759, lng: 121.561 },
  { id: 'Bataan', capital: 'Balanga', region: 'Region III (Central Luzon)', island: 'luzon', lat: 14.676, lng: 120.536 },
  { id: 'Bulacan', capital: 'Malolos', region: 'Region III (Central Luzon)', island: 'luzon', lat: 14.843, lng: 120.811 },
  { id: 'Nueva Ecija', capital: 'Palayan', region: 'Region III (Central Luzon)', island: 'luzon', lat: 15.541, lng: 121.084 },
  { id: 'Pampanga', capital: 'San Fernando', promptCapital: 'San Fernando (Central Luzon)', region: 'Region III (Central Luzon)', island: 'luzon', lat: 15.028, lng: 120.689 },
  { id: 'Tarlac', capital: 'Tarlac City', region: 'Region III (Central Luzon)', island: 'luzon', lat: 15.480, lng: 120.598 },
  { id: 'Zambales', capital: 'Iba', region: 'Region III (Central Luzon)', island: 'luzon', lat: 15.328, lng: 119.978 },

  { id: 'Batangas', capital: 'Batangas City', region: 'Region IV-A (CALABARZON)', island: 'luzon', lat: 13.756, lng: 121.058 },
  { id: 'Cavite', capital: 'Imus', note: 'Seat: Trece Martires', region: 'Region IV-A (CALABARZON)', island: 'luzon', lat: 14.429, lng: 120.937 },
  { id: 'Laguna', capital: 'Santa Cruz', region: 'Region IV-A (CALABARZON)', island: 'luzon', lat: 14.281, lng: 121.416 },
  { id: 'Quezon', capital: 'Lucena', region: 'Region IV-A (CALABARZON)', island: 'luzon', lat: 13.937, lng: 121.617 },
  { id: 'Rizal', capital: 'Antipolo', region: 'Region IV-A (CALABARZON)', island: 'luzon', lat: 14.586, lng: 121.176 },

  { id: 'Marinduque', capital: 'Boac', region: 'Region IV-B (MIMAROPA)', island: 'luzon', lat: 13.446, lng: 121.840 },
  { id: 'Occidental Mindoro', capital: 'Mamburao', region: 'Region IV-B (MIMAROPA)', island: 'luzon', lat: 13.223, lng: 120.596 },
  { id: 'Oriental Mindoro', capital: 'Calapan', region: 'Region IV-B (MIMAROPA)', island: 'luzon', lat: 13.412, lng: 121.180 },
  { id: 'Palawan', capital: 'Puerto Princesa', region: 'Region IV-B (MIMAROPA)', island: 'luzon', lat: 9.739, lng: 118.735 },
  { id: 'Romblon', capital: 'Romblon', region: 'Region IV-B (MIMAROPA)', island: 'luzon', lat: 12.578, lng: 122.271 },

  { id: 'Albay', capital: 'Legazpi', region: 'Region V (Bicol)', island: 'luzon', lat: 13.139, lng: 123.744 },
  { id: 'Camarines Norte', capital: 'Daet', region: 'Region V (Bicol)', island: 'luzon', lat: 14.112, lng: 122.955 },
  { id: 'Camarines Sur', capital: 'Pili', region: 'Region V (Bicol)', island: 'luzon', lat: 13.555, lng: 123.274 },
  { id: 'Catanduanes', capital: 'Virac', region: 'Region V (Bicol)', island: 'luzon', lat: 13.583, lng: 124.233 },
  { id: 'Masbate', capital: 'Masbate City', region: 'Region V (Bicol)', island: 'luzon', lat: 12.371, lng: 123.624 },
  { id: 'Sorsogon', capital: 'Sorsogon City', region: 'Region V (Bicol)', island: 'luzon', lat: 12.974, lng: 124.006 },

  // Visayas (16)
  { id: 'Aklan', capital: 'Kalibo', region: 'Region VI (Western Visayas)', island: 'visayas', lat: 11.706, lng: 122.364 },
  { id: 'Antique', capital: 'San Jose de Buenavista', region: 'Region VI (Western Visayas)', island: 'visayas', lat: 10.745, lng: 121.941 },
  { id: 'Capiz', capital: 'Roxas City', region: 'Region VI (Western Visayas)', island: 'visayas', lat: 11.585, lng: 122.751 },
  { id: 'Guimaras', capital: 'Jordan', region: 'Region VI (Western Visayas)', island: 'visayas', lat: 10.648, lng: 122.596 },
  { id: 'Iloilo', capital: 'Iloilo City', region: 'Region VI (Western Visayas)', island: 'visayas', lat: 10.720, lng: 122.562 },

  { id: 'Negros Occidental', capital: 'Bacolod', region: 'Negros Island Region', island: 'visayas', lat: 10.677, lng: 122.951 },
  { id: 'Negros Oriental', capital: 'Dumaguete', region: 'Negros Island Region', island: 'visayas', lat: 9.307, lng: 123.305 },
  { id: 'Siquijor', capital: 'Siquijor', region: 'Negros Island Region', island: 'visayas', lat: 9.214, lng: 123.515 },

  { id: 'Bohol', capital: 'Tagbilaran', region: 'Region VII (Central Visayas)', island: 'visayas', lat: 9.649, lng: 123.854 },
  { id: 'Cebu', capital: 'Cebu City', region: 'Region VII (Central Visayas)', island: 'visayas', lat: 10.316, lng: 123.885 },

  { id: 'Biliran', capital: 'Naval', region: 'Region VIII (Eastern Visayas)', island: 'visayas', lat: 11.560, lng: 124.396 },
  { id: 'Eastern Samar', capital: 'Borongan', region: 'Region VIII (Eastern Visayas)', island: 'visayas', lat: 11.608, lng: 125.432 },
  { id: 'Leyte', capital: 'Tacloban', region: 'Region VIII (Eastern Visayas)', island: 'visayas', lat: 11.244, lng: 125.004 },
  { id: 'Northern Samar', capital: 'Catarman', region: 'Region VIII (Eastern Visayas)', island: 'visayas', lat: 12.499, lng: 124.637 },
  { id: 'Samar', capital: 'Catbalogan', region: 'Region VIII (Eastern Visayas)', island: 'visayas', lat: 11.775, lng: 124.886 },
  { id: 'Southern Leyte', capital: 'Maasin', region: 'Region VIII (Eastern Visayas)', island: 'visayas', lat: 10.133, lng: 124.844 },

  // Mindanao (28)
  { id: 'Zamboanga del Norte', capital: 'Dipolog', region: 'Region IX (Zamboanga)', island: 'mindanao', lat: 8.587, lng: 123.341 },
  { id: 'Zamboanga del Sur', capital: 'Pagadian', region: 'Region IX (Zamboanga)', island: 'mindanao', lat: 7.826, lng: 123.437 },
  { id: 'Zamboanga Sibugay', capital: 'Ipil', region: 'Region IX (Zamboanga)', island: 'mindanao', lat: 7.784, lng: 122.586 },

  { id: 'Bukidnon', capital: 'Malaybalay', region: 'Region X (N. Mindanao)', island: 'mindanao', lat: 8.158, lng: 125.128 },
  { id: 'Camiguin', capital: 'Mambajao', region: 'Region X (N. Mindanao)', island: 'mindanao', lat: 9.250, lng: 124.721 },
  { id: 'Lanao del Norte', capital: 'Tubod', region: 'Region X (N. Mindanao)', island: 'mindanao', lat: 8.040, lng: 123.800 },
  { id: 'Misamis Occidental', capital: 'Oroquieta', region: 'Region X (N. Mindanao)', island: 'mindanao', lat: 8.486, lng: 123.805 },
  { id: 'Misamis Oriental', capital: 'Cagayan de Oro', region: 'Region X (N. Mindanao)', island: 'mindanao', lat: 8.454, lng: 124.632 },

  { id: 'Davao de Oro', capital: 'Nabunturan', region: 'Region XI (Davao)', island: 'mindanao', lat: 7.605, lng: 125.964 },
  { id: 'Davao del Norte', capital: 'Tagum', region: 'Region XI (Davao)', island: 'mindanao', lat: 7.448, lng: 125.809 },
  { id: 'Davao del Sur', capital: 'Digos', region: 'Region XI (Davao)', island: 'mindanao', lat: 6.749, lng: 125.357 },
  { id: 'Davao Occidental', capital: 'Malita', region: 'Region XI (Davao)', island: 'mindanao', lat: 6.408, lng: 125.605 },
  { id: 'Davao Oriental', capital: 'Mati', region: 'Region XI (Davao)', island: 'mindanao', lat: 6.955, lng: 126.218 },

  { id: 'Cotabato', capital: 'Kidapawan', region: 'Region XII (SOCCSKSARGEN)', island: 'mindanao', lat: 7.008, lng: 125.089 },
  { id: 'Sarangani', capital: 'Alabel', region: 'Region XII (SOCCSKSARGEN)', island: 'mindanao', lat: 6.102, lng: 125.286 },
  { id: 'South Cotabato', capital: 'Koronadal', region: 'Region XII (SOCCSKSARGEN)', island: 'mindanao', lat: 6.503, lng: 124.847 },
  { id: 'Sultan Kudarat', capital: 'Isulan', region: 'Region XII (SOCCSKSARGEN)', island: 'mindanao', lat: 6.629, lng: 124.605 },

  { id: 'Agusan del Norte', capital: 'Cabadbaran', region: 'Region XIII (Caraga)', island: 'mindanao', lat: 9.123, lng: 125.535 },
  { id: 'Agusan del Sur', capital: 'Prosperidad', region: 'Region XIII (Caraga)', island: 'mindanao', lat: 8.600, lng: 125.915 },
  { id: 'Dinagat Islands', capital: 'San Jose', region: 'Region XIII (Caraga)', island: 'mindanao', lat: 10.006, lng: 125.595 },
  { id: 'Surigao del Norte', capital: 'Surigao City', region: 'Region XIII (Caraga)', island: 'mindanao', lat: 9.789, lng: 125.495 },
  { id: 'Surigao del Sur', capital: 'Tandag', region: 'Region XIII (Caraga)', island: 'mindanao', lat: 9.076, lng: 126.198 },

  { id: 'Basilan', capital: 'Lamitan', region: 'BARMM', island: 'mindanao', lat: 6.655, lng: 122.137 },
  { id: 'Lanao del Sur', capital: 'Marawi', region: 'BARMM', island: 'mindanao', lat: 8.000, lng: 124.292 },
  { id: 'Maguindanao del Norte', capital: 'Datu Odin Sinsuat', region: 'BARMM', island: 'mindanao', lat: 7.167, lng: 124.250 },
  { id: 'Maguindanao del Sur', capital: 'Buluan', region: 'BARMM', island: 'mindanao', lat: 6.716, lng: 124.794 },
  { id: 'Sulu', capital: 'Jolo', region: 'Sulu Archipelago', island: 'mindanao', lat: 6.052, lng: 121.002 },
  { id: 'Tawi-Tawi', capital: 'Bongao', region: 'BARMM', island: 'mindanao', lat: 5.029, lng: 119.773 },
];

export const PROVINCE_BY_ID = new Map<string, ProvinceInfo>(
  PROVINCES.map((p) => [p.id, p]),
);

// Official 33 Highly Urbanized Cities (HUCs) of the Philippines
export const HUCS: HucInfo[] = [
  // NCR (16)
  { id: 'Manila', area: 'NCR · 1st District', region: 'NCR (Metro Manila)', island: 'luzon', lat: 14.5995, lng: 120.9842 },
  { id: 'Mandaluyong', area: 'NCR · 2nd District', region: 'NCR (Metro Manila)', island: 'luzon', lat: 14.5794, lng: 121.0359 },
  { id: 'Marikina', area: 'NCR · 2nd District', region: 'NCR (Metro Manila)', island: 'luzon', lat: 14.6507, lng: 121.1029 },
  { id: 'Pasig', area: 'NCR · 2nd District', region: 'NCR (Metro Manila)', island: 'luzon', lat: 14.5764, lng: 121.0851 },
  { id: 'Quezon City', area: 'NCR · 2nd District', region: 'NCR (Metro Manila)', island: 'luzon', lat: 14.6760, lng: 121.0437, aliases: ['qc', 'quezon'] },
  { id: 'San Juan', area: 'NCR · 2nd District', region: 'NCR (Metro Manila)', island: 'luzon', lat: 14.6019, lng: 121.0355 },
  { id: 'Caloocan', area: 'NCR · 3rd District', region: 'NCR (Metro Manila)', island: 'luzon', lat: 14.6571, lng: 120.9841 },
  { id: 'Malabon', area: 'NCR · 3rd District', region: 'NCR (Metro Manila)', island: 'luzon', lat: 14.6681, lng: 120.9570 },
  { id: 'Navotas', area: 'NCR · 3rd District', region: 'NCR (Metro Manila)', island: 'luzon', lat: 14.6667, lng: 120.9417 },
  { id: 'Valenzuela', area: 'NCR · 3rd District', region: 'NCR (Metro Manila)', island: 'luzon', lat: 14.7011, lng: 120.9830 },
  { id: 'Las Piñas', area: 'NCR · 4th District', region: 'NCR (Metro Manila)', island: 'luzon', lat: 14.4445, lng: 120.9939 },
  { id: 'Makati', area: 'NCR · 4th District', region: 'NCR (Metro Manila)', island: 'luzon', lat: 14.5547, lng: 121.0244 },
  { id: 'Muntinlupa', area: 'NCR · 4th District', region: 'NCR (Metro Manila)', island: 'luzon', lat: 14.4081, lng: 121.0415 },
  { id: 'Parañaque', area: 'NCR · 4th District', region: 'NCR (Metro Manila)', island: 'luzon', lat: 14.4793, lng: 121.0198 },
  { id: 'Pasay', area: 'NCR · 4th District', region: 'NCR (Metro Manila)', island: 'luzon', lat: 14.5378, lng: 121.0014 },
  { id: 'Taguig', area: 'NCR · 4th District', region: 'NCR (Metro Manila)', island: 'luzon', lat: 14.5176, lng: 121.0509 },

  // Luzon outside NCR (5)
  { id: 'Baguio', area: 'Benguet', region: 'CAR', island: 'luzon', lat: 16.4023, lng: 120.5960 },
  { id: 'Angeles', area: 'Pampanga', region: 'Region III (Central Luzon)', island: 'luzon', lat: 15.1450, lng: 120.5887 },
  { id: 'Olongapo', area: 'Zambales', region: 'Region III (Central Luzon)', island: 'luzon', lat: 14.8292, lng: 120.2828 },
  { id: 'Lucena', area: 'Quezon', region: 'Region IV-A (CALABARZON)', island: 'luzon', lat: 13.9372, lng: 121.6172 },
  { id: 'Puerto Princesa', area: 'Palawan', region: 'Region IV-B (MIMAROPA)', island: 'luzon', lat: 9.7392, lng: 118.7353 },

  // Visayas (6)
  { id: 'Iloilo City', area: 'Iloilo', region: 'Region VI (Western Visayas)', island: 'visayas', lat: 10.7202, lng: 122.5621 },
  { id: 'Bacolod', area: 'Negros Occidental', region: 'Negros Island Region', island: 'visayas', lat: 10.6765, lng: 122.9509 },
  { id: 'Cebu City', area: 'Cebu', region: 'Region VII (Central Visayas)', island: 'visayas', lat: 10.3157, lng: 123.8854 },
  { id: 'Mandaue', area: 'Cebu', region: 'Region VII (Central Visayas)', island: 'visayas', lat: 10.3236, lng: 123.9223 },
  { id: 'Lapu-Lapu', area: 'Cebu (Mactan)', region: 'Region VII (Central Visayas)', island: 'visayas', lat: 10.3103, lng: 123.9494, aliases: ['lapulapu'] },
  { id: 'Tacloban', area: 'Leyte', region: 'Region VIII (Eastern Visayas)', island: 'visayas', lat: 11.2445, lng: 125.0038 },

  // Mindanao (6)
  { id: 'Zamboanga City', area: 'Zamboanga del Sur', region: 'Region IX (Zamboanga)', island: 'mindanao', lat: 6.9214, lng: 122.0790 },
  { id: 'Cagayan de Oro', area: 'Misamis Oriental', region: 'Region X (N. Mindanao)', island: 'mindanao', lat: 8.4542, lng: 124.6319, aliases: ['cdo'] },
  { id: 'Iligan', area: 'Lanao del Norte', region: 'Region X (N. Mindanao)', island: 'mindanao', lat: 8.2280, lng: 124.2452 },
  { id: 'Davao City', area: 'Davao del Sur', region: 'Region XI (Davao)', island: 'mindanao', lat: 7.0731, lng: 125.6128 },
  { id: 'General Santos', area: 'South Cotabato', region: 'Region XII (SOCCSKSARGEN)', island: 'mindanao', lat: 6.1164, lng: 125.1716, aliases: ['gensan', 'gen san'] },
  { id: 'Butuan', area: 'Agusan del Norte', region: 'Region XIII (Caraga)', island: 'mindanao', lat: 8.9475, lng: 125.5406 },
];

export const HUC_BY_ID = new Map<string, HucInfo>(
  HUCS.map((h) => [h.id, h]),
);

const ALIASES: Record<string, string> = {
  'north cotabato': 'Cotabato',
  'cotabato (north cotabato)': 'Cotabato',
  'compostela valley': 'Davao de Oro',
  'davao de oro (compostela valley)': 'Davao de Oro',
  'western samar': 'Samar',
  'samar (western samar)': 'Samar',
  'mt. province': 'Mountain Province',
  'mindoro occidental': 'Occidental Mindoro',
  'mindoro oriental': 'Oriental Mindoro',
};

const HUC_TO_PROVINCE: Record<string, string> = {
  'city of baguio': 'Benguet',
  'baguio city': 'Benguet',
  'city of dagupan': 'Pangasinan',
  'dagupan city': 'Pangasinan',
  'city of santiago': 'Isabela',
  'santiago city': 'Isabela',
  'city of angeles': 'Pampanga',
  'angeles city': 'Pampanga',
  'city of olongapo': 'Zambales',
  'olongapo city': 'Zambales',
  'city of lucena': 'Quezon',
  'lucena city': 'Quezon',
  'city of naga': 'Camarines Sur',
  'naga city': 'Camarines Sur',
  'city of puerto princesa': 'Palawan',
  'puerto princesa city': 'Palawan',
  'city of iloilo': 'Iloilo',
  'iloilo city': 'Iloilo',
  'city of bacolod': 'Negros Occidental',
  'bacolod city': 'Negros Occidental',
  'city of cebu': 'Cebu',
  'cebu city': 'Cebu',
  'city of mandaue': 'Cebu',
  'mandaue city': 'Cebu',
  'city of lapu-lapu': 'Cebu',
  'lapu-lapu city': 'Cebu',
  'city of tacloban': 'Leyte',
  'tacloban city': 'Leyte',
  'city of ormoc': 'Leyte',
  'ormoc city': 'Leyte',
  'city of zamboanga': 'Zamboanga del Sur',
  'zamboanga city': 'Zamboanga del Sur',
  'city of isabela': 'Basilan',
  'isabela city': 'Basilan',
  'city of cagayan de oro': 'Misamis Oriental',
  'cagayan de oro city': 'Misamis Oriental',
  'city of iligan': 'Lanao del Norte',
  'iligan city': 'Lanao del Norte',
  'city of davao': 'Davao del Sur',
  'davao city': 'Davao del Sur',
  'city of general santos': 'South Cotabato',
  'general santos city': 'South Cotabato',
  'city of butuan': 'Agusan del Norte',
  'butuan city': 'Agusan del Norte',
};

export interface GeoFeatureProperties {
  adm1_psgc?: number | string;
  adm2_en?: string;
  ADM2_EN?: string;
  name?: string;
  geo_level?: string;
}

export function resolveFeatureProvinceId(props: GeoFeatureProperties = {}): string | null {
  const rawName = (props.adm2_en || props.ADM2_EN || props.name || '').trim();
  const norm = rawName.toLowerCase().replace(/\s+/g, ' ');
  const geoLevel = (props.geo_level || '').toLowerCase();

  if (HUC_TO_PROVINCE[norm]) return HUC_TO_PROVINCE[norm];
  if (ALIASES[norm]) return ALIASES[norm];

  for (const p of PROVINCES) {
    if (p.id.toLowerCase() === norm && geoLevel !== 'dist' && geoLevel !== 'city') {
      return p.id;
    }
  }
  return null;
}

export function normalizeGeoAnswer(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\bsta\.?\b/g, 'santa')
    .replace(/\bsto\.?\b/g, 'santo')
    .replace(/\bmt\.?\b/g, 'mountain')
    .replace(/[-'.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isTypedAnswerMatch(
  rawInput: string,
  target: ProvinceInfo,
  answerType: 'province' | 'capital',
): boolean {
  const guess = normalizeGeoAnswer(rawInput);
  if (!guess) return false;

  const accepted = new Set<string>();

  if (answerType === 'province') {
    accepted.add(normalizeGeoAnswer(target.id));
    if (target.id === 'Cotabato') accepted.add('north cotabato');
    if (target.id === 'Davao de Oro') accepted.add('compostela valley');
    if (target.id === 'Samar') accepted.add('western samar');
    if (target.id === 'Occidental Mindoro') accepted.add('mindoro occidental');
    if (target.id === 'Oriental Mindoro') accepted.add('mindoro oriental');
  } else {
    const capNorm = normalizeGeoAnswer(target.capital);
    accepted.add(capNorm);
    if (capNorm.endsWith(' city')) {
      accepted.add(capNorm.replace(/\s+city$/, '').trim());
    } else {
      accepted.add(`${capNorm} city`);
    }
    if (target.id === 'Antique') accepted.add('san jose');
    if (target.id === 'Misamis Oriental') accepted.add('cdo');
    if (target.id === 'Cavite') accepted.add('trece martires');
    if (target.id === 'Cavite') accepted.add('trece martires city');
    if (target.id === 'La Union') accepted.add('san fernando ilocos');
    if (target.id === 'Pampanga') accepted.add('san fernando central luzon');
  }

  return accepted.has(guess);
}

export function isTypedHucMatch(rawInput: string, target: HucInfo): boolean {
  const guess = normalizeGeoAnswer(rawInput);
  if (!guess) return false;

  const accepted = new Set<string>();
  const base = normalizeGeoAnswer(target.id);
  accepted.add(base);

  if (base.endsWith(' city')) {
    const stripped = base.replace(/\s+city$/, '').trim();
    accepted.add(stripped);
    accepted.add(`city of ${stripped}`);
  } else {
    accepted.add(`${base} city`);
    accepted.add(`city of ${base}`);
  }

  for (const alias of target.aliases ?? []) {
    accepted.add(normalizeGeoAnswer(alias));
  }

  return accepted.has(guess);
}

export function formatMs(ms: number): string {
  const totalTenths = Math.floor(ms / 100);
  const tenths = totalTenths % 10;
  const totalSecs = Math.floor(totalTenths / 10);
  const s = (totalSecs % 60).toString().padStart(2, '0');
  const m = Math.floor(totalSecs / 60).toString().padStart(2, '0');
  return `${m}:${s}.${tenths}`;
}

export function makeRecordKey(
  variation: Exclude<GameVariation, 'study'>,
  inputMethod: InputMethod,
  scope: QuizScope,
  hardMode = false,
): string {
  return hardMode
    ? `${variation}__${inputMethod}__${scope}__hard`
    : `${variation}__${inputMethod}__${scope}`;
}

export function loadRecords(): RecordsMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as RecordsMap;

    // Migrate v1 records into capitals__map__<scope>
    const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacy) {
      const parsed = JSON.parse(legacy) as Record<string, ScopeRecord>;
      const migrated: RecordsMap = {};
      for (const [scope, rec] of Object.entries(parsed)) {
        migrated[`capitals__map__${scope}`] = rec;
      }
      saveRecords(migrated);
      return migrated;
    }
    return {};
  } catch {
    return {};
  }
}

export function saveRecords(records: RecordsMap): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearRecords(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // Ignore
  }
}
