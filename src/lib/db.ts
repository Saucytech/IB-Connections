import { Pool } from "pg";
import { defaultRounds, sanitizeRounds, type Round } from "./rounds";

let pool: Pool | undefined;
let ready: Promise<void> | undefined;

function getPool() {
  if (!pool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL is not configured.");
    }

    pool = new Pool({
      connectionString,
      ssl: { rejectUnauthorized: false },
    });
  }

  return pool;
}

async function ensureSchema() {
  ready ??= (async () => {
    const db = getPool();
    await db.query(`
      create table if not exists rounds (
        id bigserial primary key,
        position integer not null,
        title text not null,
        subtitle text not null default '',
        groups jsonb not null,
        updated_at timestamptz not null default now()
      )
    `);

    const count = await db.query<{ count: string }>("select count(*) from rounds");
    if (Number(count.rows[0]?.count ?? 0) === 0) {
      await replaceRounds(defaultRounds);
    }
  })();

  return ready;
}

export async function getRounds(): Promise<Round[]> {
  await ensureSchema();
  const result = await getPool().query<{
    title: string;
    subtitle: string;
    groups: Round["groups"];
  }>("select title, subtitle, groups from rounds order by position asc, id asc");

  return sanitizeRounds(result.rows);
}

export async function replaceRounds(rounds: Round[]) {
  const cleanRounds = sanitizeRounds(rounds);
  const db = getPool();
  const client = await db.connect();

  try {
    await client.query("begin");
    await client.query("delete from rounds");

    for (const [index, round] of cleanRounds.entries()) {
      await client.query(
        "insert into rounds (position, title, subtitle, groups) values ($1, $2, $3, $4::jsonb)",
        [index + 1, round.title, round.subtitle, JSON.stringify(round.groups)],
      );
    }

    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }

  return cleanRounds;
}

export function isTeacherPassword(password: string | null) {
  return password === (process.env.TEACHER_PASSWORD ?? "tyriandog");
}
