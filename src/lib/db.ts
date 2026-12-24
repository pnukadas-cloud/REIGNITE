import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { SEED_QUIZZES } from "./seed-data";
import { DEFAULT_TEAMS } from "./event-types";

let _sql: NeonQueryFunction<false, false> | null = null;
let _schemaPromise: Promise<void> | null = null;
let _eventSchemaPromise: Promise<void> | null = null;

/**
 * Lazy Neon serverless SQL client initialization (build-time safe).
 */
export function getSql(): NeonQueryFunction<false, false> {
  if (!_sql) {
    const url = process.env.DATABASE_URL;
    if (!url) {
      throw new Error(
        "DATABASE_URL is missing. Connect Neon via Vercel Marketplace and run `vercel env pull .env.local`."
      );
    }
    _sql = neon(url);
  }
  return _sql;
}

/**
 * Idempotently creates quiz platform tables, upgrades columns, and seeds starter quizzes if empty.
 */
export async function ensureDatabase(): Promise<void> {
  if (!_schemaPromise) {
    _schemaPromise = (async () => {
      const sql = getSql();
      await sql`
        CREATE TABLE IF NOT EXISTS quizzes (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          category TEXT NOT NULL DEFAULT 'General',
          banner_url TEXT NOT NULL DEFAULT '',
          is_default BOOLEAN NOT NULL DEFAULT FALSE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      await sql`ALTER TABLE quizzes ADD COLUMN IF NOT EXISTS banner_url TEXT NOT NULL DEFAULT ''`;
      await sql`
        CREATE TABLE IF NOT EXISTS questions (
          id TEXT PRIMARY KEY,
          quiz_id TEXT NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
          order_idx INT NOT NULL,
          prompt TEXT NOT NULL,
          question_type TEXT NOT NULL DEFAULT 'mcq',
          options_json JSONB NOT NULL,
          correct_index INT NOT NULL,
          time_limit_sec INT NOT NULL DEFAULT 20,
          points INT NOT NULL DEFAULT 1000,
          double_points BOOLEAN NOT NULL DEFAULT FALSE,
          explanation TEXT NOT NULL DEFAULT ''
        )
      `;
      await sql`
        CREATE INDEX IF NOT EXISTS idx_questions_quiz_order
        ON questions (quiz_id, order_idx)
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS rooms (
          pin TEXT PRIMARY KEY,
          quiz_id TEXT NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
          host_secret TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'lobby',
          current_q_idx INT NOT NULL DEFAULT -1,
          question_started_at TIMESTAMPTZ,
          locked BOOLEAN NOT NULL DEFAULT FALSE,
          show_mascot BOOLEAN NOT NULL DEFAULT FALSE,
          version INT NOT NULL DEFAULT 1,
          host_version INT NOT NULL DEFAULT 1,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      await sql`ALTER TABLE rooms ADD COLUMN IF NOT EXISTS host_version INT NOT NULL DEFAULT 1`;
      await sql`
        CREATE TABLE IF NOT EXISTS players (
          id TEXT PRIMARY KEY,
          room_pin TEXT NOT NULL REFERENCES rooms(pin) ON DELETE CASCADE,
          nickname TEXT NOT NULL,
          avatar TEXT NOT NULL DEFAULT 'bot',
          score INT NOT NULL DEFAULT 0,
          streak INT NOT NULL DEFAULT 0,
          best_streak INT NOT NULL DEFAULT 0,
          last_delta INT NOT NULL DEFAULT 0,
          last_correct BOOLEAN,
          last_response_ms INT,
          prev_rank INT NOT NULL DEFAULT 0,
          kicked BOOLEAN NOT NULL DEFAULT FALSE,
          left_at TIMESTAMPTZ,
          last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          last_answered_at TIMESTAMPTZ,
          UNIQUE (room_pin, nickname)
        )
      `;
      await sql`ALTER TABLE players ADD COLUMN IF NOT EXISTS last_response_ms INT`;
      await sql`ALTER TABLE players ADD COLUMN IF NOT EXISTS prev_rank INT NOT NULL DEFAULT 0`;
      await sql`ALTER TABLE players ADD COLUMN IF NOT EXISTS avatar TEXT NOT NULL DEFAULT 'bot'`;
      await sql`ALTER TABLE players ADD COLUMN IF NOT EXISTS left_at TIMESTAMPTZ`;
      await sql`ALTER TABLE players ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`;
      await sql`ALTER TABLE players ADD COLUMN IF NOT EXISTS reg_number TEXT`;
      await sql`
        CREATE INDEX IF NOT EXISTS idx_players_room_score
        ON players (room_pin, score DESC, joined_at ASC)
      `;
      await sql`
        CREATE INDEX IF NOT EXISTS idx_players_room_seen
        ON players (room_pin, left_at, last_seen_at)
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS answers (
          id TEXT PRIMARY KEY,
          room_pin TEXT NOT NULL REFERENCES rooms(pin) ON DELETE CASCADE,
          q_idx INT NOT NULL,
          player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
          choice_idx INT NOT NULL,
          is_correct BOOLEAN NOT NULL,
          response_ms INT NOT NULL,
          points_awarded INT NOT NULL,
          answered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          UNIQUE (room_pin, q_idx, player_id)
        )
      `;
      await sql`
        CREATE INDEX IF NOT EXISTS idx_answers_room_q
        ON answers (room_pin, q_idx)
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

      const existing = await sql`SELECT COUNT(*)::int AS cnt FROM quizzes`;
      if ((existing[0]?.cnt ?? 0) === 0) {
        for (const qz of SEED_QUIZZES) {
          await sql`
            INSERT INTO quizzes (id, title, description, category, is_default)
            VALUES (${qz.id}, ${qz.title}, ${qz.description}, ${qz.category}, ${qz.isDefault})
            ON CONFLICT (id) DO NOTHING
          `;
          for (const q of qz.questions) {
            const qId = `${qz.id}-q${q.orderIndex}`;
            await sql`
              INSERT INTO questions (
                id, quiz_id, order_idx, prompt, question_type,
                options_json, correct_index, time_limit_sec, points,
                double_points, explanation
              )
              VALUES (
                ${qId}, ${qz.id}, ${q.orderIndex}, ${q.prompt}, ${q.questionType},
                ${JSON.stringify(q.options)}::jsonb, ${q.correctIndex}, ${q.timeLimitSec},
                ${q.points}, ${q.doublePoints}, ${q.explanation}
              )
              ON CONFLICT (id) DO NOTHING
            `;
          }
        }
      }
    })().catch((err) => {
      _schemaPromise = null;
      throw err;
    });
  }
  return _schemaPromise;
}

/**
 * Isolated idempotent schema setup for Event Check-in, Team Assignment & Live Scoreboard.
 * Kept separate from ensureDatabase() so event DDL never blocks core quiz operations.
 */
export async function ensureEventDatabase(): Promise<void> {
  if (!_eventSchemaPromise) {
    _eventSchemaPromise = (async () => {
      const sql = getSql();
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
      // Safe upgrades for tables created under the previous single-step schema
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

      // Helper: arrival-order stratified round-robin assignment.
      // Guarantees every team stays balanced in total size (±1) AND attendee mix
      // (Year + Branch, then Branch, then Year), breaking ties deterministically by team sort_order.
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

      // Atomic registration function:
      // - Never duplicates an existing reg_number (returns existing status/team).
      // - If require_admin_attendance = FALSE (default): assigns a balanced team immediately.
      // - If require_admin_attendance = TRUE: saves as 'pending' with team_id = NULL until admin approves.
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
            -- If student previously registered as 'pending' and instant mode is now active, assign them a team once.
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

      // Atomic admin approval: marks attendee present and assigns a diverse random team (<= max_team_size).
      // Idempotent if the attendee already has a team assigned.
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

      // Backward-compatible wrapper kept in case any external script invokes it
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
        DECLARE
          v_reg TEXT := UPPER(TRIM(p_reg_number));
          v_max_size INT := 8;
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
          LEFT JOIN teams t ON t.id = a.team_id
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

          SELECT es.max_team_size INTO v_max_size
          FROM event_settings es
          WHERE es.id = 1;
          IF v_max_size IS NULL OR v_max_size < 2 THEN
            v_max_size := 8;
          END IF;

          SELECT pick_diverse_team_id(p_year, p_branch, v_max_size)
          INTO v_chosen_team_id;

          IF v_chosen_team_id IS NULL THEN
            RAISE EXCEPTION 'ALL_TEAMS_FULL';
          END IF;

          INSERT INTO attendees (id, name, reg_number, year, branch, attendance_status, team_id, marked_present_at)
          VALUES (p_id, TRIM(p_name), v_reg, p_year, p_branch, 'present', v_chosen_team_id, NOW())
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
        $fn$
      `;

      const existingTeams = await sql`SELECT COUNT(*)::int AS cnt FROM teams`;
      if ((existingTeams[0]?.cnt ?? 0) === 0) {
        for (const t of DEFAULT_TEAMS) {
          await sql`
            INSERT INTO teams (id, name, color_name, color_hex, table_location, score, sort_order)
            VALUES (${t.id}, ${t.name}, ${t.colorName}, ${t.colorHex}, ${t.tableLocation}, 0, ${t.sortOrder})
            ON CONFLICT (id) DO NOTHING
          `;
        }
      }
    })().catch((err) => {
      _eventSchemaPromise = null;
      throw err;
    });
  }
  return _eventSchemaPromise;
}
