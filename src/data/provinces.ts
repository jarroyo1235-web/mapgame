export type IslandGroup = 'luzon' | 'visayas' | 'mindanao';
export type QuizScope = 'all' | 'luzon' | 'visayas' | 'mindanao' | 'quick15';
export type ResultStatus = 'try1' | 'try2' | 'try3' | 'missed';

export interface ProvinceInfo {
  id: string;
  capital: string;
  promptCapital?: string;
  note?: string;
  region: string;
  island: IslandGroup;
}

export interface ScopeRecord {
  bestScore: number;
  bestTimeMs: number | null;
  runs: number;
}

export type RecordsMap = Partial<Record<QuizScope, ScopeRecord>>;

export const MAX_TRIES = 3;
export const POINTS_BY_TRY = [100, 60, 30] as const;
export const STORAGE_KEY = 'kabiseras_pixel_records_v1';

export const SCOPE_LABELS: Record<QuizScope, string> = {
  all: 'All Philippines (82)',
  luzon: 'Luzon (38)',
  visayas: 'Visayas (16)',
  mindanao: 'Mindanao (28)',
  quick15: 'Quick 15',
};

export const PROVINCES: ProvinceInfo[] = [
  // Luzon (38)
  { id: 'Abra', capital: 'Bangued', region: 'CAR', island: 'luzon' },
  { id: 'Apayao', capital: 'Kabugao', region: 'CAR', island: 'luzon' },
  { id: 'Benguet', capital: 'La Trinidad', region: 'CAR', island: 'luzon' },
  { id: 'Ifugao', capital: 'Lagawe', region: 'CAR', island: 'luzon' },
  { id: 'Kalinga', capital: 'Tabuk', region: 'CAR', island: 'luzon' },
  { id: 'Mountain Province', capital: 'Bontoc', region: 'CAR', island: 'luzon' },

  { id: 'Ilocos Norte', capital: 'Laoag', region: 'Region I (Ilocos)', island: 'luzon' },
  { id: 'Ilocos Sur', capital: 'Vigan', region: 'Region I (Ilocos)', island: 'luzon' },
  { id: 'La Union', capital: 'San Fernando', promptCapital: 'San Fernando (Ilocos)', region: 'Region I (Ilocos)', island: 'luzon' },
  { id: 'Pangasinan', capital: 'Lingayen', region: 'Region I (Ilocos)', island: 'luzon' },

  { id: 'Batanes', capital: 'Basco', region: 'Region II (Cagayan Valley)', island: 'luzon' },
  { id: 'Cagayan', capital: 'Tuguegarao', region: 'Region II (Cagayan Valley)', island: 'luzon' },
  { id: 'Isabela', capital: 'Ilagan', region: 'Region II (Cagayan Valley)', island: 'luzon' },
  { id: 'Nueva Vizcaya', capital: 'Bayombong', region: 'Region II (Cagayan Valley)', island: 'luzon' },
  { id: 'Quirino', capital: 'Cabarroguis', region: 'Region II (Cagayan Valley)', island: 'luzon' },

  { id: 'Aurora', capital: 'Baler', region: 'Region III (Central Luzon)', island: 'luzon' },
  { id: 'Bataan', capital: 'Balanga', region: 'Region III (Central Luzon)', island: 'luzon' },
  { id: 'Bulacan', capital: 'Malolos', region: 'Region III (Central Luzon)', island: 'luzon' },
  { id: 'Nueva Ecija', capital: 'Palayan', region: 'Region III (Central Luzon)', island: 'luzon' },
  { id: 'Pampanga', capital: 'San Fernando', promptCapital: 'San Fernando (Central Luzon)', region: 'Region III (Central Luzon)', island: 'luzon' },
  { id: 'Tarlac', capital: 'Tarlac City', region: 'Region III (Central Luzon)', island: 'luzon' },
  { id: 'Zambales', capital: 'Iba', region: 'Region III (Central Luzon)', island: 'luzon' },

  { id: 'Batangas', capital: 'Batangas City', region: 'Region IV-A (CALABARZON)', island: 'luzon' },
  { id: 'Cavite', capital: 'Imus', note: 'Seat: Trece Martires', region: 'Region IV-A (CALABARZON)', island: 'luzon' },
  { id: 'Laguna', capital: 'Santa Cruz', region: 'Region IV-A (CALABARZON)', island: 'luzon' },
  { id: 'Quezon', capital: 'Lucena', region: 'Region IV-A (CALABARZON)', island: 'luzon' },
  { id: 'Rizal', capital: 'Antipolo', region: 'Region IV-A (CALABARZON)', island: 'luzon' },

  { id: 'Marinduque', capital: 'Boac', region: 'Region IV-B (MIMAROPA)', island: 'luzon' },
  { id: 'Occidental Mindoro', capital: 'Mamburao', region: 'Region IV-B (MIMAROPA)', island: 'luzon' },
  { id: 'Oriental Mindoro', capital: 'Calapan', region: 'Region IV-B (MIMAROPA)', island: 'luzon' },
  { id: 'Palawan', capital: 'Puerto Princesa', region: 'Region IV-B (MIMAROPA)', island: 'luzon' },
  { id: 'Romblon', capital: 'Romblon', region: 'Region IV-B (MIMAROPA)', island: 'luzon' },

  { id: 'Albay', capital: 'Legazpi', region: 'Region V (Bicol)', island: 'luzon' },
  { id: 'Camarines Norte', capital: 'Daet', region: 'Region V (Bicol)', island: 'luzon' },
  { id: 'Camarines Sur', capital: 'Pili', region: 'Region V (Bicol)', island: 'luzon' },
  { id: 'Catanduanes', capital: 'Virac', region: 'Region V (Bicol)', island: 'luzon' },
  { id: 'Masbate', capital: 'Masbate City', region: 'Region V (Bicol)', island: 'luzon' },
  { id: 'Sorsogon', capital: 'Sorsogon City', region: 'Region V (Bicol)', island: 'luzon' },

  // Visayas (16)
  { id: 'Aklan', capital: 'Kalibo', region: 'Region VI (Western Visayas)', island: 'visayas' },
  { id: 'Antique', capital: 'San Jose de Buenavista', region: 'Region VI (Western Visayas)', island: 'visayas' },
  { id: 'Capiz', capital: 'Roxas City', region: 'Region VI (Western Visayas)', island: 'visayas' },
  { id: 'Guimaras', capital: 'Jordan', region: 'Region VI (Western Visayas)', island: 'visayas' },
  { id: 'Iloilo', capital: 'Iloilo City', region: 'Region VI (Western Visayas)', island: 'visayas' },

  { id: 'Negros Occidental', capital: 'Bacolod', region: 'Negros Island Region', island: 'visayas' },
  { id: 'Negros Oriental', capital: 'Dumaguete', region: 'Negros Island Region', island: 'visayas' },
  { id: 'Siquijor', capital: 'Siquijor', region: 'Negros Island Region', island: 'visayas' },

  { id: 'Bohol', capital: 'Tagbilaran', region: 'Region VII (Central Visayas)', island: 'visayas' },
  { id: 'Cebu', capital: 'Cebu City', region: 'Region VII (Central Visayas)', island: 'visayas' },

  { id: 'Biliran', capital: 'Naval', region: 'Region VIII (Eastern Visayas)', island: 'visayas' },
  { id: 'Eastern Samar', capital: 'Borongan', region: 'Region VIII (Eastern Visayas)', island: 'visayas' },
  { id: 'Leyte', capital: 'Tacloban', region: 'Region VIII (Eastern Visayas)', island: 'visayas' },
  { id: 'Northern Samar', capital: 'Catarman', region: 'Region VIII (Eastern Visayas)', island: 'visayas' },
  { id: 'Samar', capital: 'Catbalogan', region: 'Region VIII (Eastern Visayas)', island: 'visayas' },
  { id: 'Southern Leyte', capital: 'Maasin', region: 'Region VIII (Eastern Visayas)', island: 'visayas' },

  // Mindanao (28)
  { id: 'Zamboanga del Norte', capital: 'Dipolog', region: 'Region IX (Zamboanga)', island: 'mindanao' },
  { id: 'Zamboanga del Sur', capital: 'Pagadian', region: 'Region IX (Zamboanga)', island: 'mindanao' },
  { id: 'Zamboanga Sibugay', capital: 'Ipil', region: 'Region IX (Zamboanga)', island: 'mindanao' },

  { id: 'Bukidnon', capital: 'Malaybalay', region: 'Region X (N. Mindanao)', island: 'mindanao' },
  { id: 'Camiguin', capital: 'Mambajao', region: 'Region X (N. Mindanao)', island: 'mindanao' },
  { id: 'Lanao del Norte', capital: 'Tubod', region: 'Region X (N. Mindanao)', island: 'mindanao' },
  { id: 'Misamis Occidental', capital: 'Oroquieta', region: 'Region X (N. Mindanao)', island: 'mindanao' },
  { id: 'Misamis Oriental', capital: 'Cagayan de Oro', region: 'Region X (N. Mindanao)', island: 'mindanao' },

  { id: 'Davao de Oro', capital: 'Nabunturan', region: 'Region XI (Davao)', island: 'mindanao' },
  { id: 'Davao del Norte', capital: 'Tagum', region: 'Region XI (Davao)', island: 'mindanao' },
  { id: 'Davao del Sur', capital: 'Digos', region: 'Region XI (Davao)', island: 'mindanao' },
  { id: 'Davao Occidental', capital: 'Malita', region: 'Region XI (Davao)', island: 'mindanao' },
  { id: 'Davao Oriental', capital: 'Mati', region: 'Region XI (Davao)', island: 'mindanao' },

  { id: 'Cotabato', capital: 'Kidapawan', region: 'Region XII (SOCCSKSARGEN)', island: 'mindanao' },
  { id: 'Sarangani', capital: 'Alabel', region: 'Region XII (SOCCSKSARGEN)', island: 'mindanao' },
  { id: 'South Cotabato', capital: 'Koronadal', region: 'Region XII (SOCCSKSARGEN)', island: 'mindanao' },
  { id: 'Sultan Kudarat', capital: 'Isulan', region: 'Region XII (SOCCSKSARGEN)', island: 'mindanao' },

  { id: 'Agusan del Norte', capital: 'Cabadbaran', region: 'Region XIII (Caraga)', island: 'mindanao' },
  { id: 'Agusan del Sur', capital: 'Prosperidad', region: 'Region XIII (Caraga)', island: 'mindanao' },
  { id: 'Dinagat Islands', capital: 'San Jose', region: 'Region XIII (Caraga)', island: 'mindanao' },
  { id: 'Surigao del Norte', capital: 'Surigao City', region: 'Region XIII (Caraga)', island: 'mindanao' },
  { id: 'Surigao del Sur', capital: 'Tandag', region: 'Region XIII (Caraga)', island: 'mindanao' },

  { id: 'Basilan', capital: 'Lamitan', region: 'BARMM', island: 'mindanao' },
  { id: 'Lanao del Sur', capital: 'Marawi', region: 'BARMM', island: 'mindanao' },
  { id: 'Maguindanao del Norte', capital: 'Datu Odin Sinsuat', region: 'BARMM', island: 'mindanao' },
  { id: 'Maguindanao del Sur', capital: 'Buluan', region: 'BARMM', island: 'mindanao' },
  { id: 'Sulu', capital: 'Jolo', region: 'Sulu Archipelago', island: 'mindanao' },
  { id: 'Tawi-Tawi', capital: 'Bongao', region: 'BARMM', island: 'mindanao' },
];

export const PROVINCE_BY_ID = new Map<string, ProvinceInfo>(
  PROVINCES.map((p) => [p.id, p]),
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

export function formatMs(ms: number): string {
  const totalTenths = Math.floor(ms / 100);
  const tenths = totalTenths % 10;
  const totalSecs = Math.floor(totalTenths / 10);
  const s = (totalSecs % 60).toString().padStart(2, '0');
  const m = Math.floor(totalSecs / 60).toString().padStart(2, '0');
  return `${m}:${s}.${tenths}`;
}

export function loadRecords(): RecordsMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as RecordsMap) : {};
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
  } catch {
    // Ignore
  }
}
