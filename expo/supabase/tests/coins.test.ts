import { beforeAll, expect, test } from "bun:test";
import { createTestDatabase } from "./rls-harness";

const A = "00000000-0000-0000-0000-00000000000a";
const B = "00000000-0000-0000-0000-00000000000b";

const setup = `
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
create policy "Nutzer dürfen eigenes Profil bearbeiten" on public.profiles for all using (auth.uid() = id);
insert into public.profiles (id, username) values ('${A}','a'), ('${B}','b');
`;

let db: Awaited<ReturnType<typeof createTestDatabase>>;
beforeAll(async () => {
  db = await createTestDatabase({
    auth: "supabase",
    setup,
    only: [
      "20261225000000_zestbet_backend.sql",
      "20261225000008_private_bets.sql",
      "20261225000010_crews.sql",
      "20261225000011_lock_coins.sql",
    ],
  });
});

type Q = <T = any>(sql: string) => Promise<T[]>;
const refused = async (q: Q, sql: string, msg: RegExp) => {
  await q("savepoint s");
  await expect(q(sql)).rejects.toThrow(msg);
  await q("rollback to savepoint s");
};

test("Coins und Verlauf sind nicht direkt änderbar, Profilfelder schon", async () => {
  await db.as({ userId: A }, async (q: Q) => {
    await refused(q, `update public.profiles set coins = 999999 where id = '${A}'`, /permission denied/);
    await refused(q, `update public.profiles set wins = 99 where id = '${A}'`, /permission denied/);
    await refused(q, `delete from public.profiles where id = '${A}'`, /permission denied/);
    await refused(q, `insert into public.profiles (id, coins) values (gen_random_uuid(), 999)`, /permission denied/);
    await refused(q, `insert into public.transactions (user_id, amount) values ('${A}', 5)`, /permission denied/);
    await q(`update public.profiles set username = 'neu', bio = 'hi', avatar_url = 'x'`);
    const names = await q("select username from public.profiles order by username");
    expect(names.map((r) => r.username)).toEqual(["b", "neu"]);
  });
});

test("Kauf nur mit festen Paketen und nur angemeldet", async () => {
  await db.as({ userId: A }, async (q: Q) => {
    expect((await q("select public.buy_coin_package('pkg-2') as c"))[0].c).toBe(650);
    expect((await q("select amount from public.transactions")).map((r) => r.amount)).toEqual([550]);
    await refused(q, "select public.buy_coin_package('pkg-99')", /Unbekanntes Paket/);
  });
  await db.as("anon", async (q: Q) => {
    await refused(q, "select public.buy_coin_package('pkg-4')", /permission denied/);
    await refused(q, "select public.submit_zest_result(gen_random_uuid(), 'creator_won')", /permission denied/);
    await refused(q, "select public.confirm_zest_result(gen_random_uuid())", /permission denied/);
  });
});

test("Auszahlung nur einmal und nur für das gesehene Ergebnis", async () => {
  await db.as({ userId: A }, async (q: Q) => {
    const as = (id: string) => q(`select set_config('request.jwt.claims', '{"sub":"${id}","role":"authenticated"}', true)`);
    const id = (await q("select public.create_zest_bet('T', '', 'fun', 10, now() + interval '1 day', 'public') as r"))[0].r.id;
    await as(B);
    await q(`select public.join_zest_bet('${id}')`);
    await as(A);
    await q(`select public.submit_zest_result('${id}', 'creator_won')`);
    await as(B);
    await refused(q, `select public.confirm_zest_result('${id}', 'opponent_won')`, /inzwischen geändert/);
    await q(`select public.confirm_zest_result('${id}', 'creator_won')`);
    await refused(q, `select public.confirm_zest_result('${id}', 'creator_won')`, /Kein Ergebnis/);
    await refused(q, `select public.submit_zest_result('${id}', 'opponent_won')`, /nicht aktiv/);
    expect((await q(`select coins from public.profiles where id = '${A}'`))[0].coins).toBe(108);
  });
});
