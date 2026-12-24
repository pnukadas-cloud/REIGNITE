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

  // Event Check-in, Automated Team Assignment & Live Scoreboard schema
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
      team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE RESTRICT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS idx_attendees_team_mix
    ON attendees (team_id, year, branch)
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
    CREATE OR REPLACE FUNCTION assign_attendee_atomic(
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
      attendee_created_at TIMESTAMPTZ,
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
    #variable_conflict use_column
    DECLARE
      v_reg TEXT := UPPER(TRIM(p_reg_number));
      v_chosen_team_id TEXT;
      v_existing RECORD;
      v_inserted RECORD;
    BEGIN
      PERFORM pg_advisory_xact_lock(728391045);

      SELECT
        a.id, a.name, a.reg_number, a.year, a.branch, a.created_at,
        t.id AS t_id, t.name AS t_name, t.color_name AS t_color_name,
        t.color_hex AS t_color_hex, t.table_location AS t_table_location,
        t.score AS t_score, t.sort_order AS t_sort_order
      INTO v_existing
      FROM attendees a
      JOIN teams t ON t.id = a.team_id
      WHERE a.reg_number = v_reg
      LIMIT 1;

      IF FOUND THEN
        RETURN QUERY SELECT
          TRUE,
          v_existing.id,
          v_existing.name,
          v_existing.reg_number,
          v_existing.year,
          v_existing.branch,
          v_existing.created_at,
          v_existing.t_id,
          v_existing.t_name,
          v_existing.t_color_name,
          v_existing.t_color_hex,
          v_existing.t_table_location,
          v_existing.t_score,
          v_existing.t_sort_order;
        RETURN;
      END IF;

      SELECT t.id
      INTO v_chosen_team_id
      FROM teams t
      LEFT JOIN attendees a ON a.team_id = t.id
      GROUP BY t.id, t.sort_order
      ORDER BY
        COUNT(*) FILTER (WHERE a.year = p_year AND a.branch = p_branch) ASC,
        COUNT(a.id) ASC,
        t.sort_order ASC,
        t.id ASC
      LIMIT 1;

      IF v_chosen_team_id IS NULL THEN
        RAISE EXCEPTION 'NO_TEAMS_CONFIGURED';
      END IF;

      INSERT INTO attendees (id, name, reg_number, year, branch, team_id)
      VALUES (p_id, TRIM(p_name), v_reg, p_year, p_branch, v_chosen_team_id)
      RETURNING attendees.id, attendees.name, attendees.reg_number, attendees.year, attendees.branch, attendees.created_at, attendees.team_id
      INTO v_inserted;

      RETURN QUERY
      SELECT
        FALSE,
        v_inserted.id,
        v_inserted.name,
        v_inserted.reg_number,
        v_inserted.year,
        v_inserted.branch,
        v_inserted.created_at,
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
    $fn$;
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
