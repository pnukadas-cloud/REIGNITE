import { ensureDatabase, getSql } from "./db";
import { isEventPinEnabled, type EventAdminSession } from "./event-auth";
import type {
  EventAttendee,
  EventOverviewPayload,
  EventTeam,
  ScoreboardPayload,
  ScoreLogEntry,
} from "./event-types";

export async function getScoreboardPayload(): Promise<ScoreboardPayload> {
  await ensureDatabase();
  const sql = getSql();

  const [teamRows, logRows, countRows] = await Promise.all([
    sql`
      SELECT
        t.id, t.name, t.color_name, t.color_hex, t.table_location,
        t.score, t.sort_order,
        COUNT(a.id)::int AS member_count
      FROM teams t
      LEFT JOIN attendees a ON a.team_id = t.id
      GROUP BY t.id
      ORDER BY t.score DESC, t.sort_order ASC, t.id ASC
    `,
    sql`
      SELECT
        sl.id, sl.team_id, sl.delta, sl.reason, sl.created_at,
        t.name AS team_name, t.color_name AS team_color_name, t.color_hex AS team_color_hex
      FROM score_logs sl
      JOIN teams t ON t.id = sl.team_id
      ORDER BY sl.created_at DESC
      LIMIT 15
    `,
    sql`SELECT COUNT(*)::int AS cnt FROM attendees`,
  ]);

  return {
    teams: teamRows.map((row) => ({
      id: String(row.id),
      name: String(row.name),
      colorName: String(row.color_name),
      colorHex: String(row.color_hex),
      tableLocation: String(row.table_location ?? ""),
      score: Number(row.score ?? 0),
      sortOrder: Number(row.sort_order ?? 0),
      memberCount: Number(row.member_count ?? 0),
    })),
    recentLogs: logRows.map((row) => ({
      id: String(row.id),
      teamId: String(row.team_id),
      teamName: String(row.team_name),
      teamColorName: String(row.team_color_name),
      teamColorHex: String(row.team_color_hex),
      delta: Number(row.delta ?? 0),
      reason: String(row.reason ?? ""),
      createdAt: new Date(String(row.created_at)).toISOString(),
    })),
    totalAttendees: Number(countRows[0]?.cnt ?? 0),
    updatedAt: new Date().toISOString(),
  };
}

export async function getEventOverviewPayload(
  session: EventAdminSession
): Promise<EventOverviewPayload> {
  await ensureDatabase();
  const sql = getSql();

  const [teamRows, attendeeRows, logRows] = await Promise.all([
    sql`
      SELECT id, name, color_name, color_hex, table_location, score, sort_order
      FROM teams
      ORDER BY sort_order ASC, id ASC
    `,
    sql`
      SELECT
        a.id, a.name, a.reg_number, a.year, a.branch, a.team_id, a.created_at,
        t.name AS team_name, t.color_name AS team_color_name,
        t.color_hex AS team_color_hex, t.table_location
      FROM attendees a
      JOIN teams t ON t.id = a.team_id
      ORDER BY a.created_at DESC
    `,
    sql`
      SELECT
        sl.id, sl.team_id, sl.delta, sl.reason, sl.created_at,
        t.name AS team_name, t.color_name AS team_color_name, t.color_hex AS team_color_hex
      FROM score_logs sl
      JOIN teams t ON t.id = sl.team_id
      ORDER BY sl.created_at DESC
      LIMIT 40
    `,
  ]);

  const teamMap = new Map<string, EventTeam>();
  const teams: EventTeam[] = teamRows.map((row) => {
    const team: EventTeam = {
      id: String(row.id),
      name: String(row.name),
      colorName: String(row.color_name),
      colorHex: String(row.color_hex),
      tableLocation: String(row.table_location ?? ""),
      score: Number(row.score ?? 0),
      sortOrder: Number(row.sort_order ?? 0),
      memberCount: 0,
      yearBreakdown: {},
      branchBreakdown: {},
    };
    teamMap.set(team.id, team);
    return team;
  });

  const attendees: EventAttendee[] = attendeeRows.map((row) => {
    const teamId = String(row.team_id);
    const year = String(row.year);
    const branch = String(row.branch);
    const team = teamMap.get(teamId);
    if (team) {
      team.memberCount += 1;
      team.yearBreakdown[year] = (team.yearBreakdown[year] ?? 0) + 1;
      team.branchBreakdown[branch] = (team.branchBreakdown[branch] ?? 0) + 1;
    }
    return {
      id: String(row.id),
      name: String(row.name),
      regNumber: String(row.reg_number),
      year,
      branch,
      teamId,
      teamName: String(row.team_name),
      teamColorName: String(row.team_color_name),
      teamColorHex: String(row.team_color_hex),
      tableLocation: String(row.table_location ?? ""),
      createdAt: new Date(String(row.created_at)).toISOString(),
    };
  });

  const scoreLogs: ScoreLogEntry[] = logRows.map((row) => ({
    id: String(row.id),
    teamId: String(row.team_id),
    teamName: String(row.team_name),
    teamColorName: String(row.team_color_name),
    teamColorHex: String(row.team_color_hex),
    delta: Number(row.delta ?? 0),
    reason: String(row.reason ?? ""),
    createdAt: new Date(String(row.created_at)).toISOString(),
  }));

  return {
    teams,
    attendees,
    scoreLogs,
    totalAttendees: attendees.length,
    pinEnabled: isEventPinEnabled(),
    authMode: session.mode,
    hostEmail: session.email,
  };
}

/**
 * Escapes CSV cell safely against quotes, newlines, and spreadsheet formula injection.
 */
export function escapeCsvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}
