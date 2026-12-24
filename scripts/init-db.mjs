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
  console.log("Database schema upgraded cleanly.");
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Schema migration error:", err);
    process.exit(1);
  });
