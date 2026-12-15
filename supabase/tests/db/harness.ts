/**
 * Harness de testes de banco: cria um banco isolado, aplica a réplica do
 * Supabase + todas as migrations e oferece helpers para agir como cada papel.
 *
 * Requer Postgres acessível em TEST_DATABASE_ADMIN_URL
 * (padrão: postgres://postgres@localhost:54322/postgres).
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import pg from "pg";

const ADMIN_URL =
  process.env.TEST_DATABASE_ADMIN_URL ?? "postgres://postgres@localhost:54322/postgres";

const ROOT = join(__dirname, "..", "..", "..");

export type Actor =
  | { kind: "anon" }
  | { kind: "service" }
  | { kind: "user"; id: string; mfa?: boolean };

export interface TestDb {
  /** Superusuário: apenas para fixtures que o sistema real faria via Auth. */
  admin: pg.Client;
  name: string;
  /** Executa fn numa transação como o ator indicado e faz COMMIT. */
  as<T>(actor: Actor, fn: (c: pg.Client) => Promise<T>): Promise<T>;
  /** Igual a `as`, mas sempre faz ROLLBACK (para tentativas que devem falhar). */
  attempt<T>(actor: Actor, fn: (c: pg.Client) => Promise<T>): Promise<T>;
  createUser(email: string, roles?: string[]): Promise<string>;
  close(): Promise<void>;
}

function adminUrlFor(db: string): string {
  const url = new URL(ADMIN_URL);
  url.pathname = `/${db}`;
  return url.toString();
}

export async function createTestDb(): Promise<TestDb> {
  const name = `doacoes_t_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
  const bootstrap = new pg.Client({ connectionString: ADMIN_URL });
  await bootstrap.connect();
  await bootstrap.query(`create database ${name}`);
  await bootstrap.end();

  const admin = new pg.Client({ connectionString: adminUrlFor(name) });
  await admin.connect();

  await admin.query(readFileSync(join(ROOT, "supabase/tests/supabase-shim.sql"), "utf8"));
  const migrationsDir = join(ROOT, "supabase/migrations");
  for (const file of readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort()) {
    const sql = readFileSync(join(migrationsDir, file), "utf8");
    await admin.query("begin");
    try {
      await admin.query(sql);
      await admin.query("commit");
    } catch (error) {
      await admin.query("rollback");
      throw new Error(`Falha na migration ${file}: ${(error as Error).message}`);
    }
  }

  async function run<T>(actor: Actor, fn: (c: pg.Client) => Promise<T>, commit: boolean) {
    const client = new pg.Client({ connectionString: adminUrlFor(name) });
    await client.connect();
    try {
      await client.query("begin");
      if (actor.kind === "anon") {
        await client.query("set local role anon");
        await client.query(`select set_config('request.jwt.claims', '{"role":"anon"}', true)`);
      } else if (actor.kind === "service") {
        await client.query("set local role service_role");
        await client.query(`select set_config('request.jwt.claims', '{"role":"service_role"}', true)`);
      } else {
        await client.query("set local role authenticated");
        const claims = JSON.stringify({
          sub: actor.id,
          role: "authenticated",
          aal: actor.mfa ? "aal2" : "aal1",
        });
        await client.query(`select set_config('request.jwt.claims', $1, true)`, [claims]);
      }
      const result = await fn(client);
      await client.query(commit ? "commit" : "rollback");
      return result;
    } catch (error) {
      await client.query("rollback").catch(() => undefined);
      throw error;
    } finally {
      await client.end();
    }
  }

  return {
    admin,
    name,
    as: (actor, fn) => run(actor, fn, true),
    attempt: (actor, fn) => run(actor, fn, false),
    async createUser(email, roles = []) {
      const id = randomUUID();
      await admin.query(
        `insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`,
        [id, email, { full_name: email.split("@")[0] }],
      );
      for (const role of roles) {
        await admin.query(
          `insert into public.user_roles (user_id, role_id)
           select $1, id from public.roles where code = $2`,
          [id, role],
        );
      }
      return id;
    },
    async close() {
      await admin.end();
      const drop = new pg.Client({ connectionString: ADMIN_URL });
      await drop.connect();
      await drop.query(`drop database if exists ${name} with (force)`);
      await drop.end();
    },
  };
}

/** Espera que a promessa falhe com mensagem contendo `fragment`. */
export async function expectDbError(promise: Promise<unknown>, fragment: string | RegExp) {
  try {
    await promise;
  } catch (error) {
    const message = (error as Error).message;
    const ok = typeof fragment === "string" ? message.includes(fragment) : fragment.test(message);
    if (!ok) {
      throw new Error(`Erro inesperado: "${message}" (esperava ${String(fragment)})`);
    }
    return;
  }
  throw new Error(`A operação deveria ter falhado (${String(fragment)}), mas passou.`);
}
