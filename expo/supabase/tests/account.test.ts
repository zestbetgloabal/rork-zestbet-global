import { beforeAll, expect, test } from "bun:test";
import { createTestDatabase } from "./rls-harness";

const A = "00000000-0000-0000-0000-00000000000a";
const B = "00000000-0000-0000-0000-00000000000b";
const C = "00000000-0000-0000-0000-00000000000c";

const setup = `
create schema net; create table public.sent (body jsonb);
create function net.http_post(url text, body jsonb) returns bigint language sql as $f$ insert into public.sent values (body) returning 1::bigint $f$;
grant usage on schema net to authenticated;
create table public.profiles (id uuid primary key, username text, avatar_url text, coins int default 100,
  wins int default 0, total_bets int default 0, charity_donated int default 0);
create table public.bets (id uuid primary key default gen_random_uuid(), title text, description text, category text, stake int,
  creator_id uuid references public.profiles(id), opponent_id uuid references public.profiles(id), winner_id uuid, status text,
  created_at timestamptz default now());
create table public.transactions (id uuid primary key default gen_random_uuid(), user_id uuid, amount int, type text);
alter table public.profiles enable row level security;
alter table public.bets enable row level security;
alter table public.transactions enable row level security;
create policy "Profiles sind lesbar" on public.profiles for select using (true);
insert into auth.users (id) values ('${A}'), ('${B}'), ('${C}');
insert into public.profiles (id, username) values ('${A}','a'), ('${B}','b'), ('${C}','c');
`;

let db: Awaited<ReturnType<typeof createTestDatabase>>;
beforeAll(async () => {
  db = await createTestDatabase({
    auth: "supabase",
    setup,
    only: ["00000_zestbet_backend", "00008_private_bets", "00010_crews", "00011_lock_coins"]
      .map((n) => `202612250${n}.sql`)
      .concat("20261226000012_v2_honor_pools.sql", "20261226000013_push_avatars_moderation.sql", "20261226000014_contact_messages.sql"),
  });
});

type Q = <T = any>(sql: string) => Promise<T[]>;
const helpers = (q: Q) => ({
  as: (id: string) => q(`select set_config('request.jwt.claims', '{"sub":"${id}","role":"authenticated"}', true)`),
  refused: async (sql: string, msg: RegExp) => {
    await q("savepoint s");
    await expect(q(sql)).rejects.toThrow(msg);
    await q("rollback to savepoint s");
  },
  one: async (sql: string) => (await q(sql))[0] as any,
  coins: async (id: string) => (await q(`select coins from public.profiles where id='${id}'`))[0].coins as number,
  /** Zeitreise als Tabellenbesitzer */
  shift: async (sql: string) => {
    await q("reset role");
    await q(sql);
    await q("set local role authenticated");
  },
});
const make = (extra = "", vis = "crew", crew = "null", stake = 10) =>
  `select public.create_zest_bet('T','','fun',${stake}, now() + interval '1 day','${vis}',${crew}${extra}) as r`;

async function crewOf3(q: Q) {
  const h = helpers(q);
  await h.as(A);
  const crew = (await h.one("select public.create_crew('Jungs') as id")).id as string;
  const code = (await h.one("select invite_code from public.crews")).invite_code as string;
  for (const u of [B, C]) {
    await h.as(u);
    await q(`select public.join_crew('${code}')`);
  }
  return { h, crew: `'${crew}'`, code };
}

const titles = async (q: Q, h: any) => {
  await h.shift("set constraints all immediate");
  await q("reset role");
  const rows = await q<any>("select m->>'to' as t, m->>'title' as title from public.sent, jsonb_array_elements(body) m");
  await q("delete from public.sent");
  await q("set local role authenticated");
  await h.shift("set constraints all deferred");
  return rows.map((r) => `${r.t}:${r.title}`).sort();
};

test("Push: Crew-Wette, Annahme, Ergebnis; Token bleibt privat", async () => {
  await db.as({ userId: A }, async (q: Q) => {
    const { h, crew } = await crewOf3(q);
    for (const [u, t] of [[A, "ta"], [B, "tb"], [C, "tc"]]) {
      await h.as(u);
      await q(`select public.set_push(true, '${t}')`);
    }
    expect(await q("select token from public.push_settings")).toEqual([{ token: "tc" }]);
    await q("select public.set_push(false)");
    await h.as(A);
    const id = (await h.one(make("", "crew", crew))).r.id;
    expect(await titles(q, h)).toEqual(["tb:Neue Crew-Wette"]);
    await h.as(B);
    await q(`select public.join_zest_bet('${id}')`);
    await q(`select public.report_result('${id}','opponent_won')`);
    expect(await titles(q, h)).toEqual(["ta:Dein Ergebnis fehlt", "ta:Wette angenommen"]);
    await h.as(A);
    await q(`select public.report_result('${id}','opponent_won')`);
    expect(await titles(q, h)).toEqual(["ta:Ergebnis steht fest", "tb:Gewonnen! 🏆"]);
    await h.refused(`select public.send_push(array['${B}'::uuid],'x','y',null)`, /permission denied/);
    await h.refused(`select public.credit_store_purchase('${A}','1','zest_coins_3750')`, /permission denied/);
  });
});

test("Blockieren und Melden", async () => {
  await db.as({ userId: A }, async (q: Q) => {
    const h = helpers(q);
    const id = (await h.one(make("", "public"))).r.id;
    await q(`select public.set_block('${B}', true)`);
    await h.as(B);
    await h.refused(`select public.join_zest_bet('${id}')`, /Blockierung/);
    expect(await q("select * from public.blocks")).toHaveLength(0);
    await q(`select public.report_content('${A}','${id}','Beleidigung')`);
    await h.refused("select * from public.reports", /permission denied/);
  });
});

test("Konto löschen: Gegner bekommt Coins zurück, Admin wandert weiter", async () => {
  await db.as({ userId: A }, async (q: Q) => {
    const { h, crew } = await crewOf3(q);
    await h.as(A);
    const id = (await h.one(make("", "crew", crew))).r.id;
    await h.as(B);
    await q(`select public.join_zest_bet('${id}')`);
    await h.as(A);
    await q("select public.delete_account()");
    await q("reset role");
    expect(await h.coins(B)).toBe(100);
    expect(await q(`select 1 from public.profiles where id='${A}'`)).toHaveLength(0);
    expect(await q(`select 1 from auth.users where id='${A}'`)).toHaveLength(0);
    expect((await h.one("select creator_id from public.crews")).creator_id).toBe(B);
  });
  await db.as("anon", async (q: Q) => {
    await helpers(q).refused("select public.delete_account()", /permission denied/);
  });
});

test("Kontaktformular: nur einfügen, nie lesen, kein fremder Absender", async () => {
  const insert = "insert into public.contact_messages (name, email, subject, message) values ('A','a@b.de','S','M')";
  await db.as({ userId: A }, async (q: Q) => {
    const h = helpers(q);
    for (let i = 0; i < 5; i++) await q(insert);
    await h.refused(insert, /Zu viele/);
    await h.refused("select * from public.contact_messages", /permission denied/);
    await h.refused("delete from public.contact_messages", /permission denied/);
    await h.refused(`insert into public.contact_messages (user_id, name, email, subject, message) values ('${B}','A','a@b.de','S','M')`, /permission denied/);
    await h.as(B);
    await h.refused("insert into public.contact_messages (name, email, subject, message) values ('A','kaputt','S','M')", /check constraint/);
    await q("select public.delete_account()");
    await q("reset role");
    expect(await q("select 1 from public.contact_messages")).toHaveLength(5);
  });
  await db.as("anon", async (q: Q) => {
    await helpers(q).refused(insert, /permission denied/);
  });
});
