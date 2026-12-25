import { beforeAll, expect, test } from "bun:test";
import { createTestDatabase } from "./rls-harness";

const A = "00000000-0000-0000-0000-00000000000a";
const B = "00000000-0000-0000-0000-00000000000b";
const C = "00000000-0000-0000-0000-00000000000c";

// Minimalkopie der Live-Tabellen (Basis-Schema entstand außerhalb der Migrationen)
const setup = `
create table public.profiles (id uuid primary key, username text, avatar_url text, coins int default 100);
create table public.bets (id uuid primary key default gen_random_uuid(), title text, description text, category text, stake int,
  creator_id uuid references public.profiles(id), opponent_id uuid references public.profiles(id), winner_id uuid, status text,
  created_at timestamptz default now(), expires_at timestamptz);
create table public.transactions (id uuid primary key default gen_random_uuid(), user_id uuid, amount int, type text, description text);
alter table public.profiles enable row level security;
alter table public.bets enable row level security;
alter table public.transactions enable row level security;
create policy "Profiles sind lesbar" on public.profiles for select using (true);
create policy "Eingeloggte Nutzer dürfen Wetten erstellen/bearbeiten" on public.bets for all using (auth.role() = 'authenticated');
create policy "Wetten sind lesbar" on public.bets for select using (true);
create policy "Eingeloggte Nutzer dürfen Transaktionen anlegen" on public.transactions for insert with check (auth.role() = 'authenticated');
create policy "Transaktionen sind lesbar" on public.transactions for select using (true);
insert into public.profiles (id, username) values ('${A}','a'), ('${B}','b'), ('${C}','c');
`;

let db: Awaited<ReturnType<typeof createTestDatabase>>;
beforeAll(async () => {
  db = await createTestDatabase({ auth: "supabase", setup, only: ["20261225000008_private_bets.sql", "20261225000010_crews.sql"] });
});

const create = (visibility: string, stake = 10) =>
  `select public.create_zest_bet('T ${visibility}', '', 'fun', ${stake}, now() + interval '1 day', '${visibility}') as r`;

test("Sichtbarkeit, Code-Beitritt, direkte Änderungen und Storno", async () => {
  await db.as({ userId: A }, async (q: any) => {
    const priv = (await q(create("private")))[0].r;
    const pub = (await q(create("public")))[0].r;
    expect(priv.invite_code).toMatch(/^ZEST-[A-Z0-9]{6}$/);
    expect(pub.invite_code).toBeNull();
    const as = async (id: string) => { await q(`select set_config('request.jwt.claims', '{"sub":"${id}","role":"authenticated"}', true)`); };
    const refused = async (sql: string, msg: RegExp) => {
      await q("savepoint s");
      await expect(q(sql)).rejects.toThrow(msg);
      await q("rollback to savepoint s");
    };

    await as(B);
    expect((await q("select title from public.bets")).map((r: any) => r.title)).toEqual(["T public"]);
    expect((await q("select * from public.transactions"))).toHaveLength(0);
    await refused(`select public.join_zest_bet('${priv.id}')`, /nicht gefunden/);
    await refused(`select public.join_zest_bet('${priv.id}', 'ZEST-FALSCH')`, /nicht gefunden/);
    await refused(`update public.bets set winner_id = '${B}'`, /permission denied/);
    await refused(`insert into public.bets (title, creator_id) values ('x', '${B}')`, /permission denied/);
    await refused(`select public.cancel_zest_bet('${pub.id}')`, /Ersteller/);
    await refused(`insert into public.transactions (user_id, amount) values ('${A}', 5)`, /row-level security/);
    await refused(create("public", 4), /Mindestens/);
    await refused(create("public", 500), /Nicht genug/);
    const found = (await q(`select public.get_bet_by_code(' ${priv.invite_code.toLowerCase()} ') as r`))[0].r;
    expect(found.id).toBe(priv.id);
    await q(`select public.join_zest_bet('${priv.id}', '${priv.invite_code}')`);
    expect((await q("select * from public.bets"))).toHaveLength(2);

    await as(C);
    expect((await q("select * from public.bets"))).toHaveLength(1);
    await refused(`select public.get_bet_by_code('${priv.invite_code}')`, /nicht mehr offen/);

    await as(A);
    await q(`select public.cancel_zest_bet('${pub.id}')`);
    expect((await q(`select coins from public.profiles where id = '${A}'`))[0].coins).toBe(90);
  });
});

test("Abgemeldete sehen keine privaten Wetten und dürfen nichts aufrufen", async () => {
  await db.admin(`insert into public.bets (title, creator_id, status, visibility, invite_code) values ('geheim', '${A}', 'pending', 'private', 'ZEST-AAAAAA')`);
  await db.as("anon", async (q: any) => {
    expect((await q("select * from public.bets"))).toHaveLength(0);
    await expect(q("select public.get_bet_by_code('ZEST-AAAAAA')")).rejects.toThrow(/permission denied/);
  });
});

test("Crews: nur Mitglieder sehen, erstellen und nehmen Crew-Wetten an", async () => {
  await db.as({ userId: A }, async (q: any) => {
    const as = async (id: string) => { await q(`select set_config('request.jwt.claims', '{"sub":"${id}","role":"authenticated"}', true)`); };
    const refused = async (sql: string, msg: RegExp) => {
      await q("savepoint s");
      await expect(q(sql)).rejects.toThrow(msg);
      await q("rollback to savepoint s");
    };
    const crew = (await q("select public.create_crew(' Jungs ') as id"))[0].id;
    const code = (await q("select invite_code from public.crews"))[0].invite_code;
    expect(code).toMatch(/^CREW-[A-Z0-9]{6}$/);
    const bet = (await q(`select public.create_zest_bet('Crewwette', '', 'fun', 10, now() + interval '1 day', 'crew', '${crew}') as r`))[0].r;
    expect(bet.invite_code).toBeNull();

    await as(B);
    expect(await q("select * from public.crews")).toHaveLength(0);
    expect(await q("select * from public.crew_members")).toHaveLength(0);
    expect(await q(`select * from public.bets where id = '${bet.id}'`)).toHaveLength(0);
    await refused(`select public.join_zest_bet('${bet.id}')`, /nicht gefunden/);
    await refused(`select public.create_zest_bet('x', '', 'fun', 10, now() + interval '1 day', 'crew', '${crew}')`, /deiner Crews/);
    await refused(`insert into public.crew_members (crew_id, user_id) values ('${crew}', '${B}')`, /permission denied/);
    await refused(`select public.join_crew('CREW-FALSCH')`, /Keine Crew/);
    await q(`select public.join_crew('${code.toLowerCase()}')`);
    expect(await q("select * from public.crew_members")).toHaveLength(2);
    await q(`select public.join_zest_bet('${bet.id}')`);

    await as(C);
    expect(await q(`select * from public.bets where id = '${bet.id}'`)).toHaveLength(0);
    await q(`select public.join_crew('${code}')`);
    expect(await q(`select * from public.bets where id = '${bet.id}'`)).toHaveLength(1);
    await q(`select public.leave_crew('${crew}')`);
    expect(await q(`select * from public.bets where id = '${bet.id}'`)).toHaveLength(0);
  });
  await db.as("anon", async (q: any) => {
    await expect(q("select * from public.crews")).rejects.toThrow(/permission denied/);
  });
});
