import { config } from "dotenv";
config({ path: ".env.local" });
import { neon } from "@neondatabase/serverless";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("Missing DATABASE_URL in .env.local");
  process.exit(1);
}

const sql = neon(url);

async function run() {
  await sql`ALTER TABLE quizzes ADD COLUMN IF NOT EXISTS banner_url TEXT NOT NULL DEFAULT ''`;
  await sql`ALTER TABLE rooms ADD COLUMN IF NOT EXISTS host_version INT NOT NULL DEFAULT 1`;
  await sql`ALTER TABLE players ADD COLUMN IF NOT EXISTS last_response_ms INT`;
  await sql`ALTER TABLE players ADD COLUMN IF NOT EXISTS prev_rank INT NOT NULL DEFAULT 0`;
  await sql`ALTER TABLE players ADD COLUMN IF NOT EXISTS avatar TEXT NOT NULL DEFAULT 'bot'`;
  await sql`ALTER TABLE players ADD COLUMN IF NOT EXISTS left_at TIMESTAMPTZ`;
  await sql`ALTER TABLE players ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`;
  await sql`
    CREATE INDEX IF NOT EXISTS idx_players_room_seen
    ON players (room_pin, left_at, last_seen_at)
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS sparks (
      id TEXT PRIMARY KEY,
      room_pin TEXT NOT NULL REFERENCES rooms(pin) ON DELETE CASCADE,
      nickname TEXT NOT NULL,
      avatar TEXT NOT NULL DEFAULT 'bot',
      kind TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  await sql`ALTER TABLE sparks ADD COLUMN IF NOT EXISTS avatar TEXT NOT NULL DEFAULT 'bot'`;
  await sql`
    CREATE INDEX IF NOT EXISTS idx_sparks_room_time
    ON sparks (room_pin, created_at DESC)
  `;

  // Event Check-in, Admin Attendance Gate, Diverse Team Assignment & Live Scoreboard schema
  await sql`
    CREATE TABLE IF NOT EXISTS event_settings (
      id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
      max_team_size INT NOT NULL DEFAULT 8 CHECK (max_team_size >= 2 AND max_team_size <= 200),
      require_admin_attendance BOOLEAN NOT NULL DEFAULT FALSE,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  await sql`ALTER TABLE event_settings ALTER COLUMN require_admin_attendance SET DEFAULT FALSE`;
  await sql`ALTER TABLE event_settings DROP CONSTRAINT IF EXISTS event_settings_max_team_size_check`;
  await sql`ALTER TABLE event_settings ADD CONSTRAINT event_settings_max_team_size_check CHECK (max_team_size >= 2 AND max_team_size <= 200)`;
  await sql`
    INSERT INTO event_settings (id, max_team_size, require_admin_attendance)
    VALUES (1, 8, FALSE)
    ON CONFLICT (id) DO NOTHING
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS teams (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      color_name TEXT NOT NULL,
      color_hex TEXT NOT NULL,
      table_location TEXT NOT NULL DEFAULT '',
      score INT NOT NULL DEFAULT 0,
      sort_order INT NOT NULL DEFAULT 0
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS attendees (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      reg_number TEXT NOT NULL UNIQUE,
      year TEXT NOT NULL,
      branch TEXT NOT NULL,
      attendance_status TEXT NOT NULL DEFAULT 'pending',
      team_id TEXT REFERENCES teams(id) ON DELETE RESTRICT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      marked_present_at TIMESTAMPTZ
    )
  `;
  await sql`ALTER TABLE attendees ALTER COLUMN team_id DROP NOT NULL`;
  await sql`ALTER TABLE attendees ADD COLUMN IF NOT EXISTS attendance_status TEXT NOT NULL DEFAULT 'present'`;
  await sql`ALTER TABLE attendees ADD COLUMN IF NOT EXISTS marked_present_at TIMESTAMPTZ`;
  await sql`
    CREATE INDEX IF NOT EXISTS idx_attendees_team_mix
    ON attendees (team_id, year, branch)
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS idx_attendees_status
    ON attendees (attendance_status, created_at ASC)
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS score_logs (
      id TEXT PRIMARY KEY,
      team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
      delta INT NOT NULL,
      reason TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS idx_score_logs_created
    ON score_logs (created_at DESC)
  `;

  await sql`
    CREATE OR REPLACE FUNCTION pick_diverse_team_id(
      p_year TEXT,
      p_branch TEXT,
      p_max_team_size INT
    )
    RETURNS TEXT
    LANGUAGE sql
    AS $fn$
      SELECT t.id
      FROM teams t
      LEFT JOIN attendees a
        ON a.team_id = t.id
       AND a.attendance_status = 'present'
      GROUP BY t.id, t.sort_order
      HAVING COUNT(a.id) < p_max_team_size
      ORDER BY
        COUNT(a.id) ASC,
        COUNT(*) FILTER (WHERE a.year = p_year AND a.branch = p_branch) ASC,
        COUNT(*) FILTER (WHERE a.branch = p_branch) ASC,
        COUNT(*) FILTER (WHERE a.year = p_year) ASC,
        t.sort_order ASC,
        t.id ASC
      LIMIT 1
    $fn$
  `;

  await sql`
    CREATE OR REPLACE FUNCTION register_attendee_atomic(
      p_id TEXT,
      p_name TEXT,
      p_reg_number TEXT,
      p_year TEXT,
      p_branch TEXT
    )
    RETURNS TABLE (
      is_duplicate BOOLEAN,
      attendee_id TEXT,
      attendee_name TEXT,
      attendee_reg_number TEXT,
      attendee_year TEXT,
      attendee_branch TEXT,
      attendee_status TEXT,
      attendee_created_at TIMESTAMPTZ,
      attendee_marked_present_at TIMESTAMPTZ,
      team_id TEXT,
      team_name TEXT,
      team_color_name TEXT,
      team_color_hex TEXT,
      team_table_location TEXT,
      team_score INT,
      team_sort_order INT
    )
    LANGUAGE plpgsql
    AS $fn$
    DECLARE
      v_reg TEXT := UPPER(TRIM(p_reg_number));
      v_require_admin BOOLEAN := FALSE;
      v_max_size INT := 8;
      v_chosen_team_id TEXT := NULL;
      v_team_count INT := 0;
      v_existing RECORD;
      v_inserted RECORD;
    BEGIN
      PERFORM pg_advisory_xact_lock(728391045);

      SELECT es.require_admin_attendance, es.max_team_size
      INTO v_require_admin, v_max_size
      FROM event_settings es
      WHERE es.id = 1;

      IF v_require_admin IS NULL THEN
        v_require_admin := FALSE;
      END IF;
      IF v_max_size IS NULL OR v_max_size < 2 THEN
        v_max_size := 8;
      END IF;

      SELECT
        a.id, a.name, a.reg_number, a.year, a.branch,
        a.attendance_status, a.team_id, a.created_at, a.marked_present_at,
        t.id AS t_id, t.name AS t_name, t.color_name AS t_color_name,
        t.color_hex AS t_color_hex, t.table_location AS t_table_location,
        t.score AS t_score, t.sort_order AS t_sort_order
      INTO v_existing
      FROM attendees a
      LEFT JOIN teams t ON t.id = a.team_id
      WHERE a.reg_number = v_reg
      LIMIT 1;

      IF FOUND THEN
        IF v_existing.team_id IS NULL AND v_existing.attendance_status = 'pending' AND NOT v_require_admin THEN
          SELECT COUNT(*)::int INTO v_team_count FROM teams;
          IF v_team_count = 0 THEN
            RAISE EXCEPTION 'NO_TEAMS_CONFIGURED';
          END IF;
          SELECT pick_diverse_team_id(v_existing.year, v_existing.branch, v_max_size)
          INTO v_chosen_team_id;
          IF v_chosen_team_id IS NULL THEN
            RAISE EXCEPTION 'ALL_TEAMS_FULL';
          END IF;
          UPDATE attendees
          SET attendance_status = 'present', team_id = v_chosen_team_id, marked_present_at = NOW()
          WHERE id = v_existing.id
          RETURNING
            attendees.id, attendees.name, attendees.reg_number,
            attendees.year, attendees.branch, attendees.attendance_status,
            attendees.created_at, attendees.marked_present_at
          INTO v_inserted;
          RETURN QUERY
          SELECT
            TRUE,
            v_inserted.id,
            v_inserted.name,
            v_inserted.reg_number,
            v_inserted.year,
            v_inserted.branch,
            v_inserted.attendance_status,
            v_inserted.created_at,
            v_inserted.marked_present_at,
            t.id,
            t.name,
            t.color_name,
            t.color_hex,
            t.table_location,
            t.score,
            t.sort_order
          FROM teams t
          WHERE t.id = v_chosen_team_id;
          RETURN;
        END IF;

        RETURN QUERY SELECT
          TRUE,
          v_existing.id,
          v_existing.name,
          v_existing.reg_number,
          v_existing.year,
          v_existing.branch,
          v_existing.attendance_status,
          v_existing.created_at,
          v_existing.marked_present_at,
          v_existing.t_id,
          v_existing.t_name,
          v_existing.t_color_name,
          v_existing.t_color_hex,
          v_existing.t_table_location,
          v_existing.t_score,
          v_existing.t_sort_order;
        RETURN;
      END IF;

      IF v_require_admin THEN
        INSERT INTO attendees (
          id, name, reg_number, year, branch,
          attendance_status, team_id, marked_present_at
        )
        VALUES (
          p_id, TRIM(p_name), v_reg, p_year, p_branch,
          'pending', NULL, NULL
        )
        RETURNING
          attendees.id, attendees.name, attendees.reg_number,
          attendees.year, attendees.branch, attendees.attendance_status,
          attendees.created_at, attendees.marked_present_at
        INTO v_inserted;

        RETURN QUERY SELECT
          FALSE,
          v_inserted.id,
          v_inserted.name,
          v_inserted.reg_number,
          v_inserted.year,
          v_inserted.branch,
          v_inserted.attendance_status,
          v_inserted.created_at,
          v_inserted.marked_present_at,
          NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::INT, NULL::INT;
        RETURN;
      END IF;

      SELECT COUNT(*)::int INTO v_team_count FROM teams;
      IF v_team_count = 0 THEN
        RAISE EXCEPTION 'NO_TEAMS_CONFIGURED';
      END IF;

      SELECT pick_diverse_team_id(p_year, p_branch, v_max_size)
      INTO v_chosen_team_id;

      IF v_chosen_team_id IS NULL THEN
        RAISE EXCEPTION 'ALL_TEAMS_FULL';
      END IF;

      INSERT INTO attendees (
        id, name, reg_number, year, branch,
        attendance_status, team_id, marked_present_at
      )
      VALUES (
        p_id, TRIM(p_name), v_reg, p_year, p_branch,
        'present', v_chosen_team_id, NOW()
      )
      RETURNING
        attendees.id, attendees.name, attendees.reg_number,
        attendees.year, attendees.branch, attendees.attendance_status,
        attendees.created_at, attendees.marked_present_at
      INTO v_inserted;

      RETURN QUERY
      SELECT
        FALSE,
        v_inserted.id,
        v_inserted.name,
        v_inserted.reg_number,
        v_inserted.year,
        v_inserted.branch,
        v_inserted.attendance_status,
        v_inserted.created_at,
        v_inserted.marked_present_at,
        t.id,
        t.name,
        t.color_name,
        t.color_hex,
        t.table_location,
        t.score,
        t.sort_order
      FROM teams t
      WHERE t.id = v_chosen_team_id;
    END;
    $fn$
  `;

  await sql`
    CREATE OR REPLACE FUNCTION mark_attendee_present_atomic(
      p_attendee_id TEXT
    )
    RETURNS TABLE (
      attendee_id TEXT,
      attendee_name TEXT,
      attendee_reg_number TEXT,
      attendee_year TEXT,
      attendee_branch TEXT,
      attendee_status TEXT,
      attendee_created_at TIMESTAMPTZ,
      attendee_marked_present_at TIMESTAMPTZ,
      team_id TEXT,
      team_name TEXT,
      team_color_name TEXT,
      team_color_hex TEXT,
      team_table_location TEXT,
      team_score INT,
      team_sort_order INT
    )
    LANGUAGE plpgsql
    AS $fn$
    DECLARE
      v_max_size INT := 8;
      v_team_count INT := 0;
      v_chosen_team_id TEXT := NULL;
      v_row RECORD;
      v_updated RECORD;
    BEGIN
      PERFORM pg_advisory_xact_lock(728391045);

      SELECT
        a.id, a.name, a.reg_number, a.year, a.branch,
        a.attendance_status, a.team_id, a.created_at, a.marked_present_at
      INTO v_row
      FROM attendees a
      WHERE a.id = p_attendee_id
      LIMIT 1;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'ATTENDEE_NOT_FOUND';
      END IF;

      IF v_row.team_id IS NOT NULL THEN
        UPDATE attendees
        SET
          attendance_status = 'present',
          marked_present_at = COALESCE(marked_present_at, NOW())
        WHERE id = p_attendee_id
        RETURNING
          attendees.id, attendees.name, attendees.reg_number,
          attendees.year, attendees.branch, attendees.attendance_status,
          attendees.created_at, attendees.marked_present_at, attendees.team_id
        INTO v_updated;

        RETURN QUERY
        SELECT
          v_updated.id, v_updated.name, v_updated.reg_number,
          v_updated.year, v_updated.branch, v_updated.attendance_status,
          v_updated.created_at, v_updated.marked_present_at,
          t.id, t.name, t.color_name, t.color_hex, t.table_location,
          t.score, t.sort_order
        FROM teams t
        WHERE t.id = v_updated.team_id;
        RETURN;
      END IF;

      SELECT es.max_team_size INTO v_max_size
      FROM event_settings es
      WHERE es.id = 1;
      IF v_max_size IS NULL OR v_max_size < 2 THEN
        v_max_size := 8;
      END IF;

      SELECT COUNT(*)::int INTO v_team_count FROM teams;
      IF v_team_count = 0 THEN
        RAISE EXCEPTION 'NO_TEAMS_CONFIGURED';
      END IF;

      SELECT pick_diverse_team_id(v_row.year, v_row.branch, v_max_size)
      INTO v_chosen_team_id;

      IF v_chosen_team_id IS NULL THEN
        RAISE EXCEPTION 'ALL_TEAMS_FULL';
      END IF;

      UPDATE attendees
      SET
        attendance_status = 'present',
        team_id = v_chosen_team_id,
        marked_present_at = NOW()
      WHERE id = p_attendee_id
      RETURNING
        attendees.id, attendees.name, attendees.reg_number,
        attendees.year, attendees.branch, attendees.attendance_status,
        attendees.created_at, attendees.marked_present_at
      INTO v_updated;

      RETURN QUERY
      SELECT
        v_updated.id, v_updated.name, v_updated.reg_number,
        v_updated.year, v_updated.branch, v_updated.attendance_status,
        v_updated.created_at, v_updated.marked_present_at,
        t.id, t.name, t.color_name, t.color_hex, t.table_location,
        t.score, t.sort_order
      FROM teams t
      WHERE t.id = v_chosen_team_id;
    END;
    $fn$
  `;

  const existingTeams = await sql`SELECT COUNT(*)::int AS cnt FROM teams`;
  if ((existingTeams[0]?.cnt ?? 0) === 0) {
    const defaults = [
      ["team-1", "Team Binary", "Blue", "#2563EB", "Table A · Front Left", 0],
      ["team-2", "Team Cipher", "Gold", "#D1A450", "Table B · Front Right", 1],
      ["team-3", "Team Kernel", "Emerald", "#059669", "Table C · Back Left", 2],
      ["team-4", "Team Vector", "Crimson", "#DC2626", "Table D · Back Right", 3],
    ];
    for (const [id, name, colorName, colorHex, tableLocation, sortOrder] of defaults) {
      await sql`
        INSERT INTO teams (id, name, color_name, color_hex, table_location, score, sort_order)
        VALUES (${id}, ${name}, ${colorName}, ${colorHex}, ${tableLocation}, 0, ${sortOrder})
        ON CONFLICT (id) DO NOTHING
      `;
    }
  }
  console.log("Database schema upgraded cleanly.");
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Schema migration error:", err);
    process.exit(1);
  });
