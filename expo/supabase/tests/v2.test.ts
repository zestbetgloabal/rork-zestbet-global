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
      .concat("20261226000012_v2_honor_pools.sql", "20261226000013_push_avatars_moderation.sql"),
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

test("Streit: nur der unbeteiligte Admin entscheidet, Gewinner bekommt 100 %", async () => {
  await db.as({ userId: A }, async (q: Q) => {
    const { h, crew } = await crewOf3(q);
    await h.as(B);
    const id = (await h.one(make("", "crew", crew))).r.id;
    await h.as(C);
    await q(`select public.join_zest_bet('${id}')`);
    await q(`select public.report_result('${id}','opponent_won')`);
    await h.as(B);
    expect((await h.one(`select public.report_result('${id}','creator_won') as s`)).s).toBe("disputed");
    await h.refused(`select public.admin_decide('${id}','creator_won')`, /Admin/);
    await h.refused(`select public.finish_duel('${id}','creator_won')`, /permission denied/);
    await h.as(A);
    await h.refused(`select public.report_result('${id}','creator_won')`, /Teilnehmer/);
    await q(`select public.admin_decide('${id}','creator_won')`);
    expect([await h.coins(B), await h.coins(C)]).toEqual([110, 90]);
    await h.refused(`select public.admin_decide('${id}','opponent_won')`, /nichts zu entscheiden/);
  });
});

test("Fristen: ohne Gegner und im Streit gibt es die Coins zurück", async () => {
  await db.as({ userId: A }, async (q: Q) => {
    const h = helpers(q);
    const open = (await h.one(make("", "public"))).r.id;
    const duel = (await h.one(make("", "public"))).r.id;
    await h.as(B);
    await q(`select public.join_zest_bet('${duel}')`);
    await q(`select public.report_result('${duel}','opponent_won')`);
    expect((await h.one("select public.settle_due_bets() as n")).n).toBe(0);
    await h.shift(`update public.bets set expires_at = now() - interval '1 hour' where id='${open}'`);
    await h.shift(`update public.bets set claimed_at = now() - interval '49 hours' where id='${duel}'`);
    await q("select public.settle_due_bets()");
    expect((await h.one(`select status from public.bets where id='${duel}'`)).status).toBe("disputed");
    await h.shift(`update public.bets set disputed_at = now() - interval '49 hours' where id='${duel}'`);
    await q("select public.settle_due_bets()");
    expect([await h.coins(A), await h.coins(B)]).toEqual([100, 100]);
  });
});

test("Gruppentopf: Aufteilung, nur Admin entscheidet, Şeref-Schulden und Rangliste", async () => {
  await db.as({ userId: A }, async (q: Q) => {
    const { h, crew } = await crewOf3(q);
    const opts = "'coins',null,'pool',array['X','Y'],'X'";
    await h.as(B);
    const pot = (await h.one(make(`,${opts}`, "crew", crew))).r.id;
    const honor = (await h.one(make(`,'honor_stake','Döner','pool',array['X','Y'],'X'`, "crew", crew))).r.id;
    for (const [u, tip] of [[C, "X"], [A, "Y"]] as const) {
      await h.as(u);
      await q(`select public.join_pool('${pot}','${tip}')`);
      await q(`select public.join_pool('${honor}','${tip}')`);
    }
    await h.refused(`select public.join_pool('${pot}','X')`, /schon getippt/);
    await h.refused(`select public.decide_pool('${pot}','X')`, /Erst nach Ablauf/);
    await h.shift("update public.bets set expires_at = now() - interval '1 minute'");
    await h.as(B);
    await h.refused(`select public.decide_pool('${pot}','X')`, /nicht entscheiden/);
    await h.as(A);
    await q(`select public.decide_pool('${pot}','X')`);
    await q(`select public.decide_pool('${honor}','X')`);
    expect([await h.coins(A), await h.coins(B), await h.coins(C)]).toEqual([90, 105, 105]);
    const debt = await h.one("select * from public.honor_debts");
    expect([debt.debtor_id, debt.creditor_id, debt.item]).toEqual([A, B, "Döner"]);
    await h.refused(`select public.redeem_honor_debt('${debt.id}')`, /Gewinner/);
    await h.as(B);
    await q(`select public.redeem_honor_debt('${debt.id}')`);
    const rank = await q(`select * from public.crew_ranking(${crew}, true)`);
    expect(rank.map((r: any) => [r.username, r.wins, r.honor_wins, r.net_coins])).toEqual([
      ["b", 2, 1, 5], ["c", 2, 1, 5], ["a", 0, 0, -10],
    ]);
  });
});

test("Crew-Admin, Ehre ohne Coins und Tagesbonus", async () => {
  await db.as({ userId: A }, async (q: Q) => {
    const { h, crew, code } = await crewOf3(q);
    await h.as(B);
    await q(make("", "crew", crew));
    await q(make(",'honor'", "crew", crew));
    expect(await h.coins(B)).toBe(90);
    await h.refused(`select public.remove_member(${crew}, '${C}')`, /Admin/);
    await h.refused(`select public.regenerate_crew_code(${crew})`, /Admin/);
    await h.as(A);
    await q(`select public.remove_member(${crew}, '${B}')`);
    expect(await h.coins(B)).toBe(100);
    const next = (await h.one(`select public.regenerate_crew_code(${crew}) as c`)).c;
    expect(next).not.toBe(code);
    await h.as(B);
    await h.refused(`select public.join_crew('${code}')`, /Keine Crew/);
    expect((await h.one("select public.claim_daily_bonus() as n")).n).toBe(50);
    expect((await h.one("select public.claim_daily_bonus() as n")).n).toBe(0);
    expect(await h.coins(B)).toBe(150);
    await h.refused("update public.profiles set last_daily_bonus = null", /permission denied/);
  });
  await db.as("anon", async (q: Q) => {
    const h = helpers(q);
    await h.refused("select public.claim_daily_bonus()", /permission denied/);
    await h.refused("select public.settle_due_bets()", /permission denied/);
    expect(await q("select * from public.bets")).toHaveLength(0);
  });
});
