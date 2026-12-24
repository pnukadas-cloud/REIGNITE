import { ensureEventDatabase, getSql } from "./db";
import { isEventPinEnabled, type EventAdminSession } from "./event-auth";
import {
  DEFAULT_MAX_TEAM_SIZE,
  type AttendanceStatus,
  type EventAttendee,
  type EventOverviewPayload,
  type EventSettings,
  type EventTeam,
  type ScoreboardPayload,
  type ScoreLogEntry,
} from "./event-types";

export async function getEventSettings(): Promise<EventSettings> {
  await ensureEventDatabase();
  const sql = getSql();
  const rows = await sql`
    SELECT max_team_size, require_admin_attendance, scoreboard_live
    FROM event_settings
    WHERE id = 1
    LIMIT 1
  `;
  const row = rows[0];
  return {
    maxTeamSize: Number(row?.max_team_size ?? DEFAULT_MAX_TEAM_SIZE),
    requireAdminAttendance:
      row?.require_admin_attendance === undefined
        ? false
        : Boolean(row.require_admin_attendance),
    scoreboardLive: Boolean(row?.scoreboard_live ?? false),
  };
}

export async function getScoreboardPayload(): Promise<ScoreboardPayload> {
  await ensureEventDatabase();
  const sql = getSql();

  const [teamRows, logRows, countRows, settingsRows] = await Promise.all([
    sql`
      SELECT
        t.id, t.name, t.color_name, t.color_hex, t.table_location,
        t.score, t.sort_order,
        COUNT(a.id) FILTER (WHERE a.attendance_status = 'present')::int AS member_count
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
    sql`SELECT COUNT(*)::int AS cnt FROM attendees WHERE attendance_status = 'present' AND team_id IS NOT NULL`,
    sql`SELECT max_team_size, scoreboard_live FROM event_settings WHERE id = 1 LIMIT 1`,
  ]);

  const scoreboardLive = Boolean(settingsRows[0]?.scoreboard_live ?? false);
  const allMappedTeams = teamRows.map((row) => ({
    id: String(row.id),
    name: String(row.name),
    colorName: String(row.color_name),
    colorHex: String(row.color_hex),
    tableLocation: String(row.table_location ?? ""),
    score: Number(row.score ?? 0),
    sortOrder: Number(row.sort_order ?? 0),
    memberCount: Number(row.member_count ?? 0),
  }));

  // Teams with 0 present members are UNRANKED and never displayed on the scoreboard.
  const rankedTeams = allMappedTeams.filter((t) => t.memberCount > 0);
  const unrankedTeamCount = allMappedTeams.length - rankedTeams.length;
  const rankedTeamIds = new Set(rankedTeams.map((t) => t.id));

  return {
    // Before the admin manually starts the scoreboard, never leak teams or scores publicly.
    teams: scoreboardLive ? rankedTeams : [],
    recentLogs: scoreboardLive
      ? logRows
          .filter((row) => rankedTeamIds.has(String(row.team_id)))
          .map((row) => ({
            id: String(row.id),
            teamId: String(row.team_id),
            teamName: String(row.team_name),
            teamColorName: String(row.team_color_name),
            teamColorHex: String(row.team_color_hex),
            delta: Number(row.delta ?? 0),
            reason: String(row.reason ?? ""),
            createdAt: new Date(String(row.created_at)).toISOString(),
          }))
      : [],
    totalAttendees: Number(countRows[0]?.cnt ?? 0),
    maxTeamSize: Number(settingsRows[0]?.max_team_size ?? DEFAULT_MAX_TEAM_SIZE),
    scoreboardLive,
    unrankedTeamCount,
    updatedAt: new Date().toISOString(),
  };
}

export async function getEventOverviewPayload(
  session: EventAdminSession
): Promise<EventOverviewPayload> {
  await ensureEventDatabase();
  const sql = getSql();

  const [teamRows, attendeeRows, logRows, settingsRows] = await Promise.all([
    sql`
      SELECT id, name, color_name, color_hex, table_location, score, sort_order
      FROM teams
      ORDER BY sort_order ASC, id ASC
    `,
    sql`
      SELECT
        a.id, a.name, a.reg_number, a.year, a.branch,
        a.attendance_status, a.team_id, a.created_at, a.marked_present_at,
        t.name AS team_name, t.color_name AS team_color_name,
        t.color_hex AS team_color_hex, t.table_location
      FROM attendees a
      LEFT JOIN teams t ON t.id = a.team_id
      ORDER BY
        CASE a.attendance_status
          WHEN 'pending' THEN 0
          WHEN 'present' THEN 1
          ELSE 2
        END ASC,
        a.created_at DESC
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
    sql`
      SELECT max_team_size, require_admin_attendance, scoreboard_live
      FROM event_settings
      WHERE id = 1
      LIMIT 1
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

  let pendingCount = 0;
  let presentCount = 0;
  let presentUnassignedCount = 0;
  let assignedCount = 0;
  let absentCount = 0;

  const attendees: EventAttendee[] = attendeeRows.map((row) => {
    const rawStatus = String(row.attendance_status ?? "present");
    const attendanceStatus: AttendanceStatus =
      rawStatus === "pending" || rawStatus === "absent" ? rawStatus : "present";

    const teamId = row.team_id ? String(row.team_id) : null;
    const year = String(row.year);
    const branch = String(row.branch);

    if (attendanceStatus === "pending") {
      pendingCount += 1;
    } else if (attendanceStatus === "present") {
      presentCount += 1;
      if (teamId) assignedCount += 1;
      else presentUnassignedCount += 1;
    } else {
      absentCount += 1;
    }

    if (attendanceStatus === "present" && teamId) {
      const team = teamMap.get(teamId);
      if (team) {
        team.memberCount += 1;
        team.yearBreakdown[year] = (team.yearBreakdown[year] ?? 0) + 1;
        team.branchBreakdown[branch] = (team.branchBreakdown[branch] ?? 0) + 1;
      }
    }

    return {
      id: String(row.id),
      name: String(row.name),
      regNumber: String(row.reg_number),
      year,
      branch,
      attendanceStatus,
      teamId,
      teamName: row.team_name ? String(row.team_name) : null,
      teamColorName: row.team_color_name ? String(row.team_color_name) : null,
      teamColorHex: row.team_color_hex ? String(row.team_color_hex) : null,
      tableLocation: row.table_location ? String(row.table_location) : null,
      createdAt: new Date(String(row.created_at)).toISOString(),
      markedPresentAt: row.marked_present_at
        ? new Date(String(row.marked_present_at)).toISOString()
        : null,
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

  const settingsRow = settingsRows[0];

  return {
    teams,
    attendees,
    scoreLogs,
    settings: {
      maxTeamSize: Number(settingsRow?.max_team_size ?? DEFAULT_MAX_TEAM_SIZE),
      requireAdminAttendance:
        settingsRow?.require_admin_attendance === undefined
          ? false
          : Boolean(settingsRow.require_admin_attendance),
      scoreboardLive: Boolean(settingsRow?.scoreboard_live ?? false),
    },
    counts: {
      total: attendees.length,
      pending: pendingCount,
      present: presentCount,
      presentUnassigned: presentUnassignedCount,
      assigned: assignedCount,
      absent: absentCount,
    },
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
