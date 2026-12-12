import { Area, CheckpointName, HygieneStation } from './types';

export const SECTIONS = ['BISCUIT', 'PC', 'COMMON', 'UTILITY'] as const;

export type Shift = 'P' | 'Q' | 'R';

export const SHIFT_TIMES: Record<Shift, string> = {
  P: '6 AM–2 PM',
  Q: '2 PM–10 PM',
  R: '10 PM–6 AM',
};

// YYYY-MM-DD in the device's local time (toISOString would give the UTC date)
export const toLocalDateString = (d: Date = new Date()): string => {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
};

// Shift running at the given time, dated by the day the shift started
// (R shift between midnight and 6 AM belongs to the previous day)
export const getCurrentShift = (now: Date = new Date()): { date: string; shift: Shift } => {
  const hour = now.getHours();
  if (hour >= 6 && hour < 14) return { date: toLocalDateString(now), shift: 'P' };
  if (hour >= 14 && hour < 22) return { date: toLocalDateString(now), shift: 'Q' };
  const shiftStart = new Date(now);
  if (hour < 6) shiftStart.setDate(shiftStart.getDate() - 1);
  return { date: toLocalDateString(shiftStart), shift: 'R' };
};

export const CHECKPOINTS: { name: CheckpointName; weightage: number }[] = [
  { name: 'Manpower Skill', weightage: 0.15 },
  { name: 'Cleaning Schedule Followed', weightage: 0.30 },
  { name: 'Equipment Status', weightage: 0.15 },
  { name: 'Cobweb / Floor Cleaning & Hygiene', weightage: 0.15 },
  { name: 'Spillage', weightage: 0.15 },
  { name: 'GMP / GHP Compliance', weightage: 0.10 },
];

export const AREAS: Area[] = [
  // BISCUIT Section
  { id: 'biscuit_maida', name: 'Maida Sampling Room', weightage: 2, section: 'BISCUIT' },
  { id: 'biscuit_bulk', name: 'Bulk Handling Unit', weightage: 10, section: 'BISCUIT' },
  { id: 'biscuit_blackjac', name: 'Black Jac Preparation & Storage', weightage: 3, section: 'BISCUIT' },
  { id: 'biscuit_premix', name: 'Premixing Area', weightage: 5, section: 'BISCUIT' },
  { id: 'biscuit_molding', name: 'Moulding Area', weightage: 10, section: 'BISCUIT' },
  { id: 'biscuit_oven', name: 'Oven Area', weightage: 2, section: 'BISCUIT' },
  { id: 'biscuit_cooling', name: 'Cooling Tunnel Area', weightage: 10, section: 'BISCUIT' },
  { id: 'biscuit_lean', name: 'Biscuit Lean Area', weightage: 3, section: 'BISCUIT' },
  { id: 'biscuit_precream', name: 'Precreaming & Weighing', weightage: 5, section: 'BISCUIT' },
  { id: 'biscuit_flavour_prep', name: 'Flavour Preparation Room', weightage: 5, section: 'BISCUIT' },
  { id: 'biscuit_flavour_stor', name: 'Flavour Storage Room', weightage: 2, section: 'BISCUIT' },
  { id: 'biscuit_sandwich', name: 'Sandwich Room', weightage: 10, section: 'BISCUIT' },
  { id: 'biscuit_cream_prep', name: 'Cream Preparation Room', weightage: 5, section: 'BISCUIT' },
  { id: 'biscuit_cream_wash', name: 'Cream Utensils Wash Area', weightage: 5, section: 'BISCUIT' },
  { id: 'biscuit_sugar', name: 'Sugar Grinding Room', weightage: 3, section: 'BISCUIT' },
  { id: 'biscuit_packaging', name: 'Packaging Hall', weightage: 10, section: 'BISCUIT' },
  { id: 'biscuit_fg', name: 'FG Warehouse', weightage: 5, section: 'BISCUIT' },
  { id: 'biscuit_scrap', name: 'Scrap Room', weightage: 5, section: 'BISCUIT' },
  
  // PC Section
  { id: 'pc_unloading', name: 'Unloading Area', weightage: 5, section: 'PC' },
  { id: 'pc_cold_storage', name: 'Cold Storage', weightage: 5, section: 'PC' },
  { id: 'pc_starch_room', name: 'Starch Room', weightage: 5, section: 'PC' },
  { id: 'pc_scrap_room', name: 'Scrap Room', weightage: 10, section: 'PC' },
  { id: 'pc_dumper', name: 'Dumper', weightage: 5, section: 'PC' },
  { id: 'pc_fat_trap', name: 'Fat Trap Area', weightage: 10, section: 'PC' },
  { id: 'pc_peeler', name: 'Peeler and Trim n Pare', weightage: 5, section: 'PC' },
  { id: 'pc_slicer', name: 'Slicer', weightage: 5, section: 'PC' },
  { id: 'pc_blancher', name: 'Blancher', weightage: 5, section: 'PC' },
  { id: 'pc_fryer', name: 'Fryer', weightage: 5, section: 'PC' },
  { id: 'pc_optyx', name: 'Optyx', weightage: 10, section: 'PC' },
  { id: 'pc_seasoning', name: 'Seasoning', weightage: 5, section: 'PC' },
  { id: 'pc_packing', name: 'Packing', weightage: 10, section: 'PC' },
  { id: 'pc_taping', name: 'Taping', weightage: 5, section: 'PC' },
  { id: 'pc_ods_seasoning', name: 'ODS + Seasoning Storage', weightage: 5, section: 'PC' },
  { id: 'pc_pm_area', name: 'PM Area', weightage: 5, section: 'PC' },
  { id: 'pc_agro_lab', name: 'Agro Lab', weightage: 5, section: 'PC' },

  // COMMON Section
  { id: 'common_corridor', name: 'Main Corridor', weightage: 5, section: 'COMMON' },
  { id: 'common_rm_warehouse', name: 'RM Warehouse', weightage: 5, section: 'COMMON' },
  { id: 'common_fg_warehouse', name: 'FG Warehouse', weightage: 5, section: 'COMMON' },
  { id: 'common_qc_lab', name: 'QC Common Lab', weightage: 5, section: 'COMMON' },
  { id: 'common_gents_washroom', name: 'Gents Washroom & Lockers', weightage: 5, section: 'COMMON' },
  { id: 'common_ladies_washroom', name: 'Ladies Washroom & Lockers', weightage: 5, section: 'COMMON' },
  { id: 'common_admin_ladies_washroom', name: 'Admin Ladies Washroom', weightage: 5, section: 'COMMON' },
  { id: 'common_admin_entrance', name: 'Admin Entrance & Corridor', weightage: 5, section: 'COMMON' },
  { id: 'common_hygiene_station', name: 'Hygiene Station', weightage: 5, section: 'COMMON' },

  // UTILITY Section
  { id: 'utility_boiler', name: 'Boiler Room', weightage: 8, section: 'UTILITY' },
];

/* ============================================================
   CHECKLIST REFERENCE DATA (per sub-area id)
   ============================================================ */

// Cleaning schedule shown under "Cleaning Schedule Followed" (keys of CLEANING_SCHEDULES in cleaningSchedule.ts)
export const AREA_CLEANING_SCHEDULE: Record<string, string> = {
  // PC
  pc_cold_storage: 'potato_cold_store', // Cold Storage
  pc_starch_room: 'starch_plant',  // Starch Room
  pc_scrap_room: 'scrap_room',     // Scrap Room
  pc_dumper: 'potato_feeder',      // Dumper
  pc_peeler: 'peeler_blancher_fryer', // Peeler and Trim n Pare
  pc_slicer: 'peeler_blancher_fryer', // Slicer
  pc_blancher: 'peeler_blancher_fryer', // Blancher
  pc_fryer: 'peeler_blancher_fryer', // Fryer
  pc_optyx: 'peeler_blancher_fryer', // Optyx
  pc_seasoning: 'seasoning',       // Seasoning
  pc_packing: 'pc_packing',        // Packing
  pc_taping: 'taping_area',        // Taping
  pc_ods_seasoning: 'seasoning_storage', // ODS + Seasoning Storage
  pc_agro_lab: 'agro_lab',         // Agro Lab
  // COMMON
  common_rm_warehouse: 'rm_warehouse', // RM Warehouse
  common_fg_warehouse: 'fg_warehouse', // FG Warehouse
  common_qc_lab: 'common_lab',     // QC Common Lab
  common_gents_washroom: 'gents_washroom', // Gents Washroom & Lockers
  common_ladies_washroom: 'ladies_washroom', // Ladies Washroom & Lockers
  common_admin_ladies_washroom: 'admin_ladies_washroom', // Admin Ladies Washroom
  common_admin_entrance: 'admin_entrance', // Admin Entrance & Corridor
  common_hygiene_station: 'hygiene_station', // Hygiene Station
};

// PC line hygiene stations: cleaning equipment checked under "Equipment Status"
export const HYGIENE_STATIONS: Record<string, HygieneStation> = {
  pc_station_1: {
    name: 'Hygiene Station 1 – Seasoning & Packaging',
    owners: ['Tripurari', 'Krishnan', 'Monika', 'Samadhan'],
    equipment: ['Vacuum Machine'],
  },
  pc_station_2: {
    name: 'Hygiene Station 2 – PC Process',
    owners: ['Sharda', 'Sailaja', 'Gautami'], // "Gawtami" on the station chart; same person as in FPR_PEOPLE
    equipment: ['Ride-on Machine', 'Scrubber Machine'],
  },
  pc_station_3: {
    name: 'Hygiene Station 3 – Potato Feeder',
    owners: ['Janani', 'Ramya', 'Shekhar', 'Shubhodip'],
    equipment: ['Vacuum Machine', 'Scrubber Machine'],
  },
};

// Which hygiene station serves each sub-area
export const AREA_HYGIENE_STATION: Record<string, string> = {
  // PC
  pc_unloading: 'pc_station_3',    // Unloading Area
  pc_cold_storage: 'pc_station_3', // Cold Storage
  pc_starch_room: 'pc_station_2',  // Starch Room
  pc_scrap_room: 'pc_station_2',   // Scrap Room
  pc_dumper: 'pc_station_3',       // Dumper
  pc_fat_trap: 'pc_station_2',     // Fat Trap Area
  pc_peeler: 'pc_station_2',       // Peeler and Trim n Pare
  pc_slicer: 'pc_station_2',       // Slicer
  pc_blancher: 'pc_station_2',     // Blancher
  pc_fryer: 'pc_station_2',        // Fryer
  pc_optyx: 'pc_station_2',        // Optyx
  pc_seasoning: 'pc_station_1',    // Seasoning
  pc_packing: 'pc_station_1',      // Packing
  pc_taping: 'pc_station_1',       // Taping
  pc_ods_seasoning: 'pc_station_1', // ODS + Seasoning Storage
  pc_pm_area: 'pc_station_1',      // PM Area
};

// Extra machines/items inside a sub-area to check under "Equipment Status", e.g. ['Mixer M1', 'Conveyor C2']
export const AREA_EQUIPMENT: Record<string, string[]> = {
  // BISCUIT
  biscuit_maida: [],               // Maida Sampling Room
  biscuit_bulk: [],                // Bulk Handling Unit
  biscuit_blackjac: [],            // Black Jac Preparation & Storage
  biscuit_premix: [],              // Premixing Area
  biscuit_molding: [],             // Moulding Area
  biscuit_oven: [],                // Oven Area
  biscuit_cooling: [],             // Cooling Tunnel Area
  biscuit_lean: [],                // Biscuit Lean Area
  biscuit_precream: [],            // Precreaming & Weighing
  biscuit_flavour_prep: [],        // Flavour Preparation Room
  biscuit_flavour_stor: [],        // Flavour Storage Room
  biscuit_sandwich: [],            // Sandwich Room
  biscuit_cream_prep: [],          // Cream Preparation Room
  biscuit_cream_wash: [],          // Cream Utensils Wash Area
  biscuit_sugar: [],               // Sugar Grinding Room
  biscuit_packaging: [],           // Packaging Hall
  biscuit_fg: [],                  // FG Warehouse
  biscuit_scrap: [],               // Scrap Room
  // PC
  pc_unloading: [],                // Unloading Area
  pc_cold_storage: [],             // Cold Storage
  pc_starch_room: [],              // Starch Room
  pc_scrap_room: [],               // Scrap Room
  pc_dumper: [],                   // Dumper
  pc_fat_trap: [],                 // Fat Trap Area
  pc_peeler: [],                   // Peeler and Trim n Pare
  pc_slicer: [],                   // Slicer
  pc_blancher: [],                 // Blancher
  pc_fryer: [],                    // Fryer
  pc_optyx: [],                    // Optyx
  pc_seasoning: [],                // Seasoning
  pc_packing: [],                  // Packing
  pc_taping: [],                   // Taping
  pc_ods_seasoning: [],            // ODS + Seasoning Storage
  pc_pm_area: [],                  // PM Area
  pc_agro_lab: [],                 // Agro Lab
  // COMMON
  common_corridor: [],             // Main Corridor
  common_rm_warehouse: [],         // RM Warehouse
  common_fg_warehouse: [],         // FG Warehouse
  common_qc_lab: [],               // QC Common Lab
  common_gents_washroom: [],       // Gents Washroom & Lockers
  common_ladies_washroom: [],      // Ladies Washroom & Lockers
  common_admin_ladies_washroom: [], // Admin Ladies Washroom
  common_admin_entrance: [],       // Admin Entrance & Corridor
  common_hygiene_station: [],      // Hygiene Station
  // UTILITY
  utility_boiler: [],              // Boiler Room
};

/* ============================================================
   FPR (First Person Responsible)
   ============================================================ */
export const FPR_PEOPLE = ['Ramya', 'Gautami', 'Janisha', 'Janani', 'Sharda', 'Prashanti'];

// Owners of the hygiene station serving a sub-area; the first is the suggested FPR
export const getAreaOwners = (areaId: string): string[] =>
  HYGIENE_STATIONS[AREA_HYGIENE_STATION[areaId]]?.owners ?? [];

export const getAreaStationName = (areaId: string): string | undefined =>
  HYGIENE_STATIONS[AREA_HYGIENE_STATION[areaId]]?.name;

// Suggested target date: FAIL → tomorrow, PARTIAL → in 3 days
export const defaultTargetDate = (status: string, from: Date = new Date()): string => {
  const d = new Date(from);
  d.setDate(d.getDate() + (status === 'FAIL' ? 1 : 3));
  return toLocalDateString(d);
};

// Checkpoint an FPR is about; older FPRs only have it as the "<checkpoint> - <reason>" issue prefix
export const getFprCheckpoint = (fpr: { checkpointName?: string; issue: string }): string =>
  fpr.checkpointName || fpr.issue.split(' - ')[0] || 'Unknown';
