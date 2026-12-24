export const YEAR_OPTIONS = [
  "1st Year",
  "2nd Year",
  "3rd Year",
  "4th Year",
] as const;

export const BRANCH_OPTIONS = [
  "CSE",
  "CSE (AI & ML)",
  "CSE (Data Science)",
  "CSE (Cyber Security)",
  "IT",
  "ECE",
  "EEE",
  "Mechanical",
  "Civil",
  "Other",
] as const;

export const TEAM_COLOR_PRESETS = [
  { name: "Blue", hex: "#2563EB" },
  { name: "Gold", hex: "#D1A450" },
  { name: "Emerald", hex: "#059669" },
  { name: "Crimson", hex: "#DC2626" },
  { name: "Violet", hex: "#7C3AED" },
  { name: "Cyan", hex: "#0891B2" },
  { name: "Orange", hex: "#EA580C" },
  { name: "Rose", hex: "#E11D48" },
  { name: "Indigo", hex: "#4F46E5" },
  { name: "Teal", hex: "#0D9488" },
  { name: "Amber", hex: "#F59E0B" },
  { name: "Lime", hex: "#65A30D" },
] as const;

export const DEFAULT_MAX_TEAM_SIZE = 8;

export const DEFAULT_TEAMS = [
  {
    id: "team-1",
    name: "Team Binary",
    colorName: "Blue",
    colorHex: "#2563EB",
    tableLocation: "Table A · Front Left",
    sortOrder: 0,
  },
  {
    id: "team-2",
    name: "Team Cipher",
    colorName: "Gold",
    colorHex: "#D1A450",
    tableLocation: "Table B · Front Right",
    sortOrder: 1,
  },
  {
    id: "team-3",
    name: "Team Kernel",
    colorName: "Emerald",
    colorHex: "#059669",
    tableLocation: "Table C · Back Left",
    sortOrder: 2,
  },
  {
    id: "team-4",
    name: "Team Vector",
    colorName: "Crimson",
    colorHex: "#DC2626",
    tableLocation: "Table D · Back Right",
    sortOrder: 3,
  },
  {
    id: "team-5",
    name: "Team Quantum",
    colorName: "Violet",
    colorHex: "#7C3AED",
    tableLocation: "Table E · Mid Left",
    sortOrder: 4,
  },
  {
    id: "team-6",
    name: "Team Matrix",
    colorName: "Cyan",
    colorHex: "#0891B2",
    tableLocation: "Table F · Mid Right",
    sortOrder: 5,
  },
  {
    id: "team-7",
    name: "Team Pulse",
    colorName: "Orange",
    colorHex: "#EA580C",
    tableLocation: "Table G · Far Left",
    sortOrder: 6,
  },
  {
    id: "team-8",
    name: "Team Nova",
    colorName: "Rose",
    colorHex: "#E11D48",
    tableLocation: "Table H · Far Right",
    sortOrder: 7,
  },
] as const;

export type AttendanceStatus = "pending" | "present" | "absent";

export interface EventSettings {
  maxTeamSize: number;
  requireAdminAttendance: boolean;
  scoreboardLive: boolean;
}

export interface EventTeam {
  id: string;
  name: string;
  colorName: string;
  colorHex: string;
  tableLocation: string;
  score: number;
  sortOrder: number;
  memberCount: number;
  yearBreakdown: Record<string, number>;
  branchBreakdown: Record<string, number>;
}

export interface EventAttendee {
  id: string;
  name: string;
  regNumber: string;
  year: string;
  branch: string;
  attendanceStatus: AttendanceStatus;
  teamId: string | null;
  teamName: string | null;
  teamColorName: string | null;
  teamColorHex: string | null;
  tableLocation: string | null;
  createdAt: string;
  markedPresentAt: string | null;
}

export interface ScoreLogEntry {
  id: string;
  teamId: string;
  teamName: string;
  teamColorName: string;
  teamColorHex: string;
  delta: number;
  reason: string;
  createdAt: string;
}

export interface CheckinTeamInfo {
  id: string;
  name: string;
  colorName: string;
  colorHex: string;
  tableLocation: string;
  score: number;
  sortOrder: number;
}

export interface CheckinResult {
  isDuplicate: boolean;
  attendee: {
    id: string;
    name: string;
    regNumber: string;
    year: string;
    branch: string;
    attendanceStatus: AttendanceStatus;
    teamId: string | null;
    createdAt: string;
    markedPresentAt: string | null;
  };
  team: CheckinTeamInfo | null;
}

export interface ScoreboardPayload {
  teams: Array<{
    id: string;
    name: string;
    colorName: string;
    colorHex: string;
    tableLocation: string;
    score: number;
    sortOrder: number;
    memberCount: number;
  }>;
  recentLogs: ScoreLogEntry[];
  totalAttendees: number;
  maxTeamSize: number;
  scoreboardLive: boolean;
  unrankedTeamCount: number;
  updatedAt: string;
}

export interface EventOverviewPayload {
  teams: EventTeam[];
  attendees: EventAttendee[];
  scoreLogs: ScoreLogEntry[];
  settings: EventSettings;
  counts: {
    total: number;
    pending: number;
    present: number;
    presentUnassigned: number;
    assigned: number;
    absent: number;
  };
  totalAttendees: number;
  pinEnabled: boolean;
  authMode: "host" | "pin";
  hostEmail: string | null;
}

/**
 * Computes black/white foreground color for high contrast against any hex background.
 */
export function getContrastTextColor(hex: string): string {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    return "#FFFFFF";
  }
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const toLin = (c: number) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  const lum = 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
  return lum > 0.42 ? "#120A02" : "#FFF8EB";
}

export function isValidHexColor(hex: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(hex.trim());
}

export function normalizeRegNumber(raw: string): string {
  return raw.trim().replace(/\s+/g, "").toUpperCase();
}
