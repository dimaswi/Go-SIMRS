/**
 * Master Plan Architectural Blueprints — Klinik Rawat Inap Utama Muhammadiyah Kedungadem
 * ViewBox: 0 0 1120 720
 * Orientation: North = Up, Jl. Raya Kedungadem - Pohwates on the West (left).
 *
 * Each floor contains:
 * - zones: non-patient architectural landmarks (corridors, nurse stations, lift, parking, poli, rooftop)
 * - slots: mappable patient room/unit zones that users can link to any SIMRS Room or RoomUnit
 */

export type FloorKey = "basement" | "lt1" | "lt2" | "lt3";

export interface BlueprintZone {
  id: string;
  label: string;
  sublabel?: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: "corridor" | "nurse" | "service" | "parking" | "outdoor" | "existing" | "poli" | "lift";
}

export interface BlueprintSlot {
  id: string;
  defaultLabel: string;
  category: "inpatient" | "ugd" | "bersalin" | "icu" | "nicu" | "ok";
  x: number;
  y: number;
  w: number;
  h: number;
  defaultBedCount?: number;
}

export interface BlueprintFloor {
  key: FloorKey;
  label: string;
  shortLabel: string;
  elevation: string;
  description: string;
  zones: BlueprintZone[];
  slots: BlueprintSlot[];
}

export const BLUEPRINT_VIEWBOX = { width: 1120, height: 720 };

export const BLUEPRINT_FLOORS: BlueprintFloor[] = [
  // =========================================================================
  // BASEMENT (Elv. -2.80)
  // =========================================================================
  {
    key: "basement",
    label: "Lantai Basement",
    shortLabel: "Basement",
    elevation: "Elv. -2.80",
    description: "Area Rawat Inap Basement (9 kamar), Ruang Perawat, Depo, Farmasi, dan Area Parkir.",
    zones: [
      { id: "b-existing", label: "Area Eksisting", x: 115, y: 65, w: 300, h: 215, kind: "existing" },
      { id: "b-parkir-u", label: "Area Parkir Basement", sublabel: "Akses Naik / In-Out", x: 430, y: 65, w: 465, h: 215, kind: "parking" },
      { id: "b-parkir-t", label: "Parkir Timur", x: 910, y: 295, w: 145, h: 350, kind: "parking" },
      { id: "b-lift", label: "Lift & Panel", sublabel: "R. IT", x: 325, y: 300, w: 92, h: 112, kind: "lift" },
      { id: "b-depo", label: "R. Depo", x: 423, y: 300, w: 72, h: 112, kind: "service" },
      { id: "b-perawat", label: "R. Perawat", sublabel: "Nurse Station", x: 501, y: 300, w: 90, h: 112, kind: "nurse" },
      { id: "b-farmasi", label: "R. Farmasi", sublabel: "Pendaftaran", x: 816, y: 300, w: 80, h: 112, kind: "service" },
      { id: "b-koridor", label: "KORIDOR AREA RAWAT INAP BASEMENT", x: 325, y: 418, w: 571, h: 52, kind: "corridor" },
      { id: "b-tangga", label: "Tangga", sublabel: "Naik", x: 840, y: 476, w: 56, h: 165, kind: "lift" },
      { id: "b-ipal", label: "IPAL", x: 515, y: 662, w: 72, h: 38, kind: "outdoor" },
    ],
    slots: [
      // Baris utara koridor (3 kamar)
      { id: "B-U1", defaultLabel: "Kamar B-1", category: "inpatient", x: 598, y: 300, w: 68, h: 112, defaultBedCount: 1 },
      { id: "B-U2", defaultLabel: "Kamar B-2", category: "inpatient", x: 671, y: 300, w: 68, h: 112, defaultBedCount: 1 },
      { id: "B-U3", defaultLabel: "Kamar B-3", category: "inpatient", x: 744, y: 300, w: 66, h: 112, defaultBedCount: 1 },
      // Baris selatan koridor (6 kamar utama + 1 ruang ujung)
      { id: "B-S1", defaultLabel: "Kamar B-4", category: "inpatient", x: 325, y: 476, w: 68, h: 165, defaultBedCount: 2 },
      { id: "B-S2", defaultLabel: "Kamar B-5", category: "inpatient", x: 398, y: 476, w: 68, h: 165, defaultBedCount: 2 },
      { id: "B-S3", defaultLabel: "Kamar B-6", category: "inpatient", x: 471, y: 476, w: 68, h: 165, defaultBedCount: 2 },
      { id: "B-S4", defaultLabel: "Kamar B-7", category: "inpatient", x: 544, y: 476, w: 68, h: 165, defaultBedCount: 2 },
      { id: "B-S5", defaultLabel: "Kamar B-8", category: "inpatient", x: 617, y: 476, w: 68, h: 165, defaultBedCount: 2 },
      { id: "B-S6", defaultLabel: "Kamar B-9", category: "inpatient", x: 690, y: 476, w: 68, h: 165, defaultBedCount: 2 },
      { id: "B-S7", defaultLabel: "Kamar B-10", category: "inpatient", x: 763, y: 476, w: 71, h: 165, defaultBedCount: 2 },
    ],
  },

  // =========================================================================
  // LANTAI 1 (Elv. +1.20)
  // =========================================================================
  {
    key: "lt1",
    label: "Lantai 1",
    shortLabel: "Lantai 1",
    elevation: "Elv. +1.20",
    description: "UGD, Lobby & Poliklinik 1–9, Apotik, Ruang Bidan, Ruang Bersalin (VK), dan Kamar Nifas/Ranap Lt. 1.",
    zones: [
      { id: "l1-existing", label: "Area Eksisting", x: 115, y: 65, w: 280, h: 215, kind: "existing" },
      { id: "l1-halaman", label: "Halaman & Parkir Depan", sublabel: "Akses Ambulans", x: 115, y: 295, w: 155, h: 350, kind: "parking" },
      { id: "l1-depo", label: "Depo & Gudang", sublabel: "Loading Dock", x: 405, y: 120, w: 125, h: 160, kind: "service" },
      { id: "l1-lobby", label: "Lobby & Administrasi", sublabel: "R. Tunggu Poliklinik", x: 538, y: 120, w: 292, h: 160, kind: "service" },
      { id: "l1-selasar", label: "SELASAR UTAMA", x: 425, y: 288, w: 405, h: 36, kind: "corridor" },
      { id: "l1-lift", label: "Lift", x: 425, y: 332, w: 68, h: 118, kind: "lift" },
      { id: "l1-apotik", label: "R. Apotik", sublabel: "R. Tunggu", x: 499, y: 332, w: 78, h: 118, kind: "service" },
      { id: "l1-bidan", label: "R. Bidan", sublabel: "Nurse Station", x: 583, y: 332, w: 72, h: 118, kind: "nurse" },
      { id: "l1-linen", label: "Linen & Pantri", x: 789, y: 332, w: 41, h: 118, kind: "service" },
      { id: "l1-koridor", label: "KORIDOR BERSALIN & RANAP LT. 1", x: 425, y: 456, w: 405, h: 42, kind: "corridor" },
      // Sayap Timur: Poliklinik 1-9
      { id: "l1-rtunggu-p", label: "R. Tunggu Poli", x: 842, y: 90, w: 60, h: 555, kind: "corridor" },
      { id: "l1-poli-1", label: "Poli 1", x: 908, y: 90, w: 148, h: 50, kind: "poli" },
      { id: "l1-poli-2", label: "Poli 2", x: 908, y: 145, w: 148, h: 48, kind: "poli" },
      { id: "l1-poli-3", label: "Poli 3", x: 908, y: 198, w: 148, h: 48, kind: "poli" },
      { id: "l1-poli-4", label: "Poli 4", x: 908, y: 251, w: 148, h: 48, kind: "poli" },
      { id: "l1-poli-5", label: "Poli 5", x: 908, y: 304, w: 148, h: 48, kind: "poli" },
      { id: "l1-toilet", label: "Toilet Pria / Wanita", x: 908, y: 357, w: 148, h: 46, kind: "service" },
      { id: "l1-poli-6", label: "Poli 6", x: 908, y: 408, w: 148, h: 54, kind: "poli" },
      { id: "l1-poli-7", label: "Poli 7", x: 908, y: 467, w: 148, h: 54, kind: "poli" },
      { id: "l1-poli-8", label: "Poli 8", x: 908, y: 526, w: 148, h: 54, kind: "poli" },
      { id: "l1-poli-9", label: "Poli 9", x: 908, y: 585, w: 148, h: 60, kind: "poli" },
      { id: "l1-ipal", label: "IPAL", x: 515, y: 662, w: 72, h: 38, kind: "outdoor" },
    ],
    slots: [
      { id: "L1-UGD", defaultLabel: "UGD", category: "ugd", x: 278, y: 295, w: 136, h: 350, defaultBedCount: 4 },
      { id: "L1-U1", defaultLabel: "Kamar 1A", category: "inpatient", x: 661, y: 332, w: 60, h: 118, defaultBedCount: 2 },
      { id: "L1-U2", defaultLabel: "Kamar 1B", category: "inpatient", x: 725, y: 332, w: 60, h: 118, defaultBedCount: 2 },
      { id: "L1-VK", defaultLabel: "R. Bersalin (VK)", category: "bersalin", x: 425, y: 504, w: 102, h: 141, defaultBedCount: 2 },
      { id: "L1-S1", defaultLabel: "Kamar 1C", category: "inpatient", x: 533, y: 504, w: 72, h: 141, defaultBedCount: 2 },
      { id: "L1-S2", defaultLabel: "Kamar 1D", category: "inpatient", x: 611, y: 504, w: 72, h: 141, defaultBedCount: 2 },
      { id: "L1-S3", defaultLabel: "Kamar 1E", category: "inpatient", x: 689, y: 504, w: 72, h: 141, defaultBedCount: 2 },
      { id: "L1-S4", defaultLabel: "Kamar 1F / Observasi", category: "bersalin", x: 767, y: 504, w: 63, h: 141, defaultBedCount: 1 },
    ],
  },

  // =========================================================================
  // LANTAI 2 (Elv. +5.20)
  // =========================================================================
  {
    key: "lt2",
    label: "Lantai 2",
    shortLabel: "Lantai 2",
    elevation: "Elv. +5.20",
    description: "16 Kamar Rawat Inap (Utara & Timur) dengan 2 Nurse Station, ICU, NICU, Isolasi, dan 2 Ruang OK.",
    zones: [
      { id: "l2-existing", label: "Area Eksisting", x: 115, y: 65, w: 280, h: 215, kind: "existing" },
      { id: "l2-direksi", label: "Void UGD & Direksi", x: 245, y: 300, w: 148, h: 345, kind: "service" },
      { id: "l2-linen", label: "Linen & Tangga", x: 405, y: 72, w: 80, h: 218, kind: "service" },
      { id: "l2-ns-u", label: "Nurse Station Utara", x: 493, y: 242, w: 185, h: 48, kind: "nurse" },
      { id: "l2-koridor-u", label: "KORIDOR RAWAT INAP LANTAI 2", x: 405, y: 298, w: 502, h: 36, kind: "corridor" },
      { id: "l2-lift", label: "Lift & Panel", x: 405, y: 342, w: 96, h: 92, kind: "lift" },
      { id: "l2-steril", label: "Sterilisasi & Linen OK", x: 507, y: 342, w: 122, h: 92, kind: "service" },
      { id: "l2-ns-t", label: "Nurse Station Timur", sublabel: "R. Perawat", x: 916, y: 334, w: 142, h: 52, kind: "nurse" },
      { id: "l2-perawat-icu", label: "R. Perawat / Konsul", x: 635, y: 565, w: 126, h: 80, kind: "nurse" },
      { id: "l2-ipal", label: "IPAL", x: 515, y: 662, w: 72, h: 38, kind: "outdoor" },
    ],
    slots: [
      // Blok Barat-Utara (4 kamar @ 3 bed)
      { id: "L2-NW1", defaultLabel: "Kamar 2A-1", category: "inpatient", x: 493, y: 72, w: 90, h: 80, defaultBedCount: 3 },
      { id: "L2-NW2", defaultLabel: "Kamar 2A-2", category: "inpatient", x: 588, y: 72, w: 90, h: 80, defaultBedCount: 3 },
      { id: "L2-NW3", defaultLabel: "Kamar 2A-3", category: "inpatient", x: 493, y: 158, w: 90, h: 78, defaultBedCount: 3 },
      { id: "L2-NW4", defaultLabel: "Kamar 2A-4", category: "inpatient", x: 588, y: 158, w: 90, h: 78, defaultBedCount: 3 },
      // Blok Tengah-Utara (4 kamar @ 3 bed)
      { id: "L2-NC1", defaultLabel: "Kamar 2B-1", category: "inpatient", x: 696, y: 72, w: 102, h: 106, defaultBedCount: 3 },
      { id: "L2-NC2", defaultLabel: "Kamar 2B-2", category: "inpatient", x: 804, y: 72, w: 102, h: 106, defaultBedCount: 3 },
      { id: "L2-NC3", defaultLabel: "Kamar 2B-3", category: "inpatient", x: 696, y: 184, w: 102, h: 106, defaultBedCount: 3 },
      { id: "L2-NC4", defaultLabel: "Kamar 2B-4", category: "inpatient", x: 804, y: 184, w: 102, h: 106, defaultBedCount: 3 },
      // Sayap Timur Utara (4 kamar @ 3 bed)
      { id: "L2-E1", defaultLabel: "Kamar 2C-1", category: "inpatient", x: 916, y: 72, w: 142, h: 60, defaultBedCount: 3 },
      { id: "L2-E2", defaultLabel: "Kamar 2C-2", category: "inpatient", x: 916, y: 137, w: 142, h: 60, defaultBedCount: 3 },
      { id: "L2-E3", defaultLabel: "Kamar 2C-3", category: "inpatient", x: 916, y: 202, w: 142, h: 60, defaultBedCount: 3 },
      { id: "L2-E4", defaultLabel: "Kamar 2C-4", category: "inpatient", x: 916, y: 267, w: 142, h: 60, defaultBedCount: 3 },
      // Sayap Timur Selatan (4 kamar @ 3 bed)
      { id: "L2-E5", defaultLabel: "Kamar 2D-1", category: "inpatient", x: 916, y: 392, w: 142, h: 60, defaultBedCount: 3 },
      { id: "L2-E6", defaultLabel: "Kamar 2D-2", category: "inpatient", x: 916, y: 457, w: 142, h: 60, defaultBedCount: 3 },
      { id: "L2-E7", defaultLabel: "Kamar 2D-3", category: "inpatient", x: 916, y: 522, w: 142, h: 60, defaultBedCount: 3 },
      { id: "L2-E8", defaultLabel: "Kamar 2D-4", category: "inpatient", x: 916, y: 587, w: 142, h: 58, defaultBedCount: 3 },
      // Zona Bedah & Kritis (Tengah Selatan)
      { id: "L2-POSTOP", defaultLabel: "Post-OP / Pemulihan", category: "ok", x: 405, y: 442, w: 224, h: 90, defaultBedCount: 2 },
      { id: "L2-OK1", defaultLabel: "Ruang OK 1", category: "ok", x: 405, y: 538, w: 109, h: 107, defaultBedCount: 1 },
      { id: "L2-OK2", defaultLabel: "Ruang OK 2", category: "ok", x: 520, y: 538, w: 109, h: 107, defaultBedCount: 1 },
      { id: "L2-NICU", defaultLabel: "NICU", category: "nicu", x: 635, y: 342, w: 126, h: 106, defaultBedCount: 3 },
      { id: "L2-NICU-ISO", defaultLabel: "NICU Isolasi", category: "nicu", x: 767, y: 342, w: 139, h: 106, defaultBedCount: 2 },
      { id: "L2-ISO", defaultLabel: "R. Isolasi", category: "icu", x: 635, y: 454, w: 126, h: 105, defaultBedCount: 2 },
      { id: "L2-ICU", defaultLabel: "ICU", category: "icu", x: 767, y: 454, w: 139, h: 191, defaultBedCount: 4 },
    ],
  },

  // =========================================================================
  // LANTAI 3 (Elv. +9.20)
  // =========================================================================
  {
    key: "lt3",
    label: "Lantai 3",
    shortLabel: "Lantai 3",
    elevation: "Elv. +9.20",
    description: "16 Kamar Rawat Inap Lantai 3 (Utara & Timur) dengan 2 Nurse Station, Aula, dan Rooftop Taman.",
    zones: [
      { id: "l3-existing", label: "Area Eksisting", x: 115, y: 65, w: 280, h: 215, kind: "existing" },
      { id: "l3-aula", label: "Aula", sublabel: "Elv. +9.20", x: 245, y: 300, w: 148, h: 345, kind: "service" },
      { id: "l3-linen", label: "Linen & Akses Darurat", x: 405, y: 72, w: 80, h: 218, kind: "service" },
      { id: "l3-ns-u", label: "Nurse Station Utara", x: 493, y: 242, w: 185, h: 48, kind: "nurse" },
      { id: "l3-koridor-u", label: "KORIDOR RAWAT INAP LANTAI 3", x: 405, y: 298, w: 502, h: 36, kind: "corridor" },
      { id: "l3-lift", label: "Lift, Panel & Arsip", x: 405, y: 342, w: 148, h: 125, kind: "lift" },
      { id: "l3-rooftop-taman", label: "Rooftop & Taman", sublabel: "Elv. +9.17", x: 405, y: 475, w: 148, h: 170, kind: "outdoor" },
      { id: "l3-rooftop-cuci", label: "Area Cuci & Jemur", sublabel: "Atap Semipermanen", x: 562, y: 342, w: 344, h: 303, kind: "outdoor" },
      { id: "l3-ns-t", label: "Nurse Station Timur", sublabel: "R. Perawat", x: 916, y: 334, w: 142, h: 52, kind: "nurse" },
      { id: "l3-ipal", label: "IPAL", x: 515, y: 662, w: 72, h: 38, kind: "outdoor" },
    ],
    slots: [
      // Blok Barat-Utara (4 kamar @ 3 bed)
      { id: "L3-NW1", defaultLabel: "Kamar 3A-1", category: "inpatient", x: 493, y: 72, w: 90, h: 80, defaultBedCount: 3 },
      { id: "L3-NW2", defaultLabel: "Kamar 3A-2", category: "inpatient", x: 588, y: 72, w: 90, h: 80, defaultBedCount: 3 },
      { id: "L3-NW3", defaultLabel: "Kamar 3A-3", category: "inpatient", x: 493, y: 158, w: 90, h: 78, defaultBedCount: 3 },
      { id: "L3-NW4", defaultLabel: "Kamar 3A-4", category: "inpatient", x: 588, y: 158, w: 90, h: 78, defaultBedCount: 3 },
      // Blok Tengah-Utara (4 kamar @ 3 bed)
      { id: "L3-NC1", defaultLabel: "Kamar 3B-1", category: "inpatient", x: 696, y: 72, w: 102, h: 106, defaultBedCount: 3 },
      { id: "L3-NC2", defaultLabel: "Kamar 3B-2", category: "inpatient", x: 804, y: 72, w: 102, h: 106, defaultBedCount: 3 },
      { id: "L3-NC3", defaultLabel: "Kamar 3B-3", category: "inpatient", x: 696, y: 184, w: 102, h: 106, defaultBedCount: 3 },
      { id: "L3-NC4", defaultLabel: "Kamar 3B-4", category: "inpatient", x: 804, y: 184, w: 102, h: 106, defaultBedCount: 3 },
      // Sayap Timur Utara (4 kamar @ 3 bed)
      { id: "L3-E1", defaultLabel: "Kamar 3C-1", category: "inpatient", x: 916, y: 72, w: 142, h: 60, defaultBedCount: 3 },
      { id: "L3-E2", defaultLabel: "Kamar 3C-2", category: "inpatient", x: 916, y: 137, w: 142, h: 60, defaultBedCount: 3 },
      { id: "L3-E3", defaultLabel: "Kamar 3C-3", category: "inpatient", x: 916, y: 202, w: 142, h: 60, defaultBedCount: 3 },
      { id: "L3-E4", defaultLabel: "Kamar 3C-4", category: "inpatient", x: 916, y: 267, w: 142, h: 60, defaultBedCount: 3 },
      // Sayap Timur Selatan (4 kamar @ 3 bed)
      { id: "L3-E5", defaultLabel: "Kamar 3D-1", category: "inpatient", x: 916, y: 392, w: 142, h: 60, defaultBedCount: 3 },
      { id: "L3-E6", defaultLabel: "Kamar 3D-2", category: "inpatient", x: 916, y: 457, w: 142, h: 60, defaultBedCount: 3 },
      { id: "L3-E7", defaultLabel: "Kamar 3D-3", category: "inpatient", x: 916, y: 522, w: 142, h: 60, defaultBedCount: 3 },
      { id: "L3-E8", defaultLabel: "Kamar 3D-4", category: "inpatient", x: 916, y: 587, w: 142, h: 58, defaultBedCount: 3 },
    ],
  },
];
