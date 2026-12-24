import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { SEED_QUIZZES } from "./seed-data";

let _sql: NeonQueryFunction<false, false> | null = null;
let _schemaPromise: Promise<void> | null = null;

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
