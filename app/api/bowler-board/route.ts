import { after, NextResponse } from 'next/server';
import { rpc, selectRows, supabaseReady } from '../../lib/supabase';
import { publicRecipe, type Recipe } from '../../lib/avatar';
import { GAME_KEYS } from '../../lib/games';

export const dynamic = 'force-dynamic';

type Row = { display_name: string; home_alley: string | null; created_at: string; games_bowled: string[] | null; recipe: Recipe | null };
type Vote = { games_want: string[] | null };

const empty = () => Object.fromEntries(GAME_KEYS.map((k) => [k, 0])) as Record<string, number>;

export async function GET() {
  if (!supabaseReady()) return NextResponse.json({ ok: true, board: [], count: 0, tally: empty(), voters: 0 });
  after(() => rpc('dux_tidy', {}).catch((e) => console.error('[tidy]', e))); // clears old sign-in codes and counts, once the page has its answer
  const [board, votes] = await Promise.all([
    // Confirmed names from the form, plus adults who chose to show their bowler (dux_board in supabase-accounts.sql).
    // If that file has not been run yet, nobody has an account, so the form's own list is the whole board.
    rpc<Row[]>('dux_board', { p_limit: 200 }).catch(async (e) => {
      console.error('[board]', e);
      if (!String(e).includes('PGRST202')) return [];
      return (await selectRows<Row>('bowler_signups', 'select=display_name,home_alley,created_at,games_bowled&show_on_board=eq.true&status=eq.confirmed&order=created_at.desc&limit=200')).rows;
    }),
    // Every confirmed vote counts toward the tally, including people who chose not to show their name.
    selectRows<Vote>('bowler_signups', 'select=games_want&status=eq.confirmed&limit=5000'),
  ]);
  const tally = empty();
  let voters = 0;
  if (votes.ok) {
    for (const v of votes.rows) {
      const list = (v.games_want ?? []).filter((k) => k in tally);
      if (list.length) voters++;
      for (const k of list) tally[k]++;
    }
  }
  const rows = board.map((b) => ({ ...b, recipe: b.recipe ? publicRecipe(b.recipe) : null }));
  return NextResponse.json({ ok: true, board: rows, count: rows.length, tally, voters });
}
