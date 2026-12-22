// One place that knows what each form collects, how to render it in an email,
// and where it lives in the database.
import { gameName } from './games';

export type Kind = 'alley' | 'bowler' | 'investor';

export const TABLE: Record<Kind, string> = {
  alley: 'alley_interest',
  bowler: 'bowler_signups',
  investor: 'investor_interest',
};

export const NAME_FIELD: Record<Kind, string> = {
  alley: 'contact_name',
  bowler: 'name',
  investor: 'name',
};

/** Field order and labels used when echoing answers back in an email. */
export const LABELS: Record<Kind, [string, string][]> = {
  alley: [
    ['contact_name', 'Your name'],
    ['role', 'Role'],
    ['role_other', 'Role (other)'],
    ['email', 'Email'],
    ['phone', 'Phone'],
    ['alley_name', 'Alley'],
    ['location', 'City / state'],
    ['games_now', 'Games and lanes today'],
    ['games_now_other', 'Other games or notes'],
    ['years', 'Years as owner or operator'],
    ['satisfaction', 'Pinsetter satisfaction (1-10)'],
    ['machines_now', 'Pinsetters they run'],
    ['third_party', 'Third-party entertainment or scoring system'],
    ['maintenance', 'Servicing and maintenance'],
    ['like_dislike', 'Likes and dislikes about their pinsetters'],
    ['one_feature', 'One feature they would add'],
    ['games_add', 'Games they would offer'],
    ['first_add', 'Game they would add first'],
    ['switch_use', 'How they would use switching lanes'],
    ['switch_concerns', 'What would make switching worth it, or worry them'],
    ['experience', 'Experience running the alley'],
    ['downtime', 'Downtime'],
    ['leagues', 'Leagues and tournaments'],
    ['startup', 'Replacing or expanding, and trying a startup'],
    ['replace_timing', 'When they would replace'],
    ['price_expectation', 'What they would pay'],
    ['software_interest', 'Interest in the software'],
    ['feedback_culture', 'Whether current vendors take feedback'],
    ['meet', 'Willing to meet'],
    ['anything_else', 'Anything else'],
  ],
  bowler: [
    ['name', 'Name'],
    ['email', 'Email'],
    ['home_alley', 'Home alley'],
    ['games_bowled', 'Games they bowl'],
    ['games_want', 'Games they want on their lane'],
    ['frequency', 'How often they bowl'],
    ['leagues', 'Bowls in leagues'],
    ['tournaments', 'Bowls in tournaments'],
    ['ideas', 'Ideas for a Dux lane'],
    ['show_on_board', 'Show on the public board'],
  ],
  investor: [
    ['name', 'Name'],
    ['email', 'Email'],
    ['organization', 'Firm or organization'],
    ['investor_type', 'Investor type'],
    ['meet', 'Would like to meet'],
    ['ideas', 'Questions, ideas or things they want to see'],
  ],
};

export const SUBJECT: Record<Kind, string> = {
  alley: 'Confirm your Dux Bowling response',
  bowler: 'Confirm your Dux Bowling signup',
  investor: 'Confirm your message to Dux Bowling',
};

export const esc = (v: unknown) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

const GAME_FIELDS = new Set(['games_add', 'games_bowled', 'games_want', 'first_add']);

const pretty = (v: unknown, key?: string) => {
  if (v === true) return 'Yes';
  if (v === false) return 'No';
  if (key === 'first_add' && v === 'none') return 'None, would keep current games';
  if (Array.isArray(v)) return esc(v.map((x) => (key && GAME_FIELDS.has(key) ? gameName(String(x)) : String(x))).join(', '));
  if (key === 'first_add') return esc(gameName(String(v)));
  if (v && typeof v === 'object') {
    // games_now: { duckpin: 12, tenpin: 24 } -> "Duckpin: 12 lanes, Tenpin: 24 lanes"
    return esc(
      Object.entries(v as Record<string, unknown>)
        .map(([k, n]) => `${gameName(k)}: ${n} lane${Number(n) === 1 ? '' : 's'}`)
        .join(', ')
    );
  }
  return esc(v).replace(/\n/g, '<br/>');
};

/** Renders the submitted answers as an HTML block. */
export function renderAnswers(kind: Kind, row: Record<string, unknown>): string {
  const rows = LABELS[kind]
    .filter(([k]) => {
      const v = row[k];
      if (Array.isArray(v) && !v.length) return false;
      return v !== null && v !== undefined && v !== '' && !(typeof v === 'number' && Number.isNaN(v));
    })
    .map(
      ([k, label]) =>
        `<tr>
           <td style="padding:8px 14px 8px 0;vertical-align:top;color:#5a6285;font-size:12px;width:210px">${label}</td>
           <td style="padding:8px 0;vertical-align:top;color:#141a30;font-size:14px">${pretty(row[k], k)}</td>
         </tr>`
    )
    .join('');
  return `<table style="border-collapse:collapse;width:100%">${rows}</table>`;
}

/** The frame every Dux email shares. */
const SHELL = (title: string, intro: string, inner: string, cta?: { href: string; label: string }, label = 'WHAT YOU SENT') => `
<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;background:#f2ede4;padding:26px">
  <div style="max-width:640px;margin:0 auto;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e0d8c8">
    <div style="background:#141a30;padding:22px 26px">
      <div style="color:#e8834a;font-size:26px;font-weight:700;letter-spacing:4px">DUX BOWLING</div>
      <div style="color:#8b93b8;font-size:11px;letter-spacing:2px;margin-top:4px">ONE PINSETTER. EVERY WAY TO BOWL.</div>
    </div>
    <div style="padding:26px">
      <h1 style="margin:0 0 10px;font-size:20px;color:#141a30">${title}</h1>
      <p style="margin:0 0 18px;font-size:14px;line-height:1.65;color:#4a5270">${intro}</p>
      ${
        cta
          ? `<p style="margin:0 0 22px">
               <a href="${cta.href}" style="display:inline-block;background:#e8834a;color:#1a0f06;text-decoration:none;
                  font-size:14px;font-weight:600;padding:14px 24px;border-radius:10px">${cta.label}</a>
             </p>
             <p style="margin:0 0 22px;font-size:11.5px;color:#8b93b8;word-break:break-all">
               Or paste this into your browser:<br/>${cta.href}
             </p>`
          : ''
      }
      ${inner ? `<div style="border-top:1px solid #e6e0d4;padding-top:16px">
        <div style="font-size:11px;letter-spacing:2px;color:#8b93b8;margin-bottom:8px">${label}</div>
        ${inner}
      </div>` : ''}
    </div>
    <div style="padding:16px 26px;background:#faf7f1;border-top:1px solid #e6e0d4;font-size:11px;color:#8b93b8">
      Dux Bowling LLC &middot; Middletown, Maryland &middot; andrew@duxbowling.com
    </div>
  </div>
</div>`;

/** Email sent to the person who filled the form, containing their answers + the confirm link. */
export function confirmEmail(kind: Kind, row: Record<string, unknown>, link: string): string {
  const intro =
    kind === 'bowler'
      ? 'Thanks for signing up. Please confirm your email so we can add you to the list — your answers are below for your records.'
      : 'Thanks for taking the time. Please confirm your email so we know it is really you, and your response will be sent along to Andrew. Everything you submitted is below for your records.';
  return SHELL(
    kind === 'bowler' ? 'Confirm your signup' : 'Confirm your response',
    intro,
    renderAnswers(kind, row),
    { href: link, label: kind === 'bowler' ? 'Confirm my signup' : 'Confirm my response' }
  );
}

/** Email sent to Andrew once the submitter has confirmed. */
export function notifyEmail(kind: Kind, row: Record<string, unknown>): string {
  const who =
    kind === 'alley'
      ? `${esc(row.contact_name)} — ${esc(row.alley_name)}`
      : `${esc(row.name)}${row.organization ? ` — ${esc(row.organization)}` : ''}`;
  const label = kind === 'alley' ? 'Alley response' : kind === 'bowler' ? 'Bowler signup' : 'Investor enquiry';
  return SHELL(
    `${label}: ${who}`,
    `Confirmed by email at ${new Date().toISOString().replace('T', ' ').slice(0, 16)} UTC. Reply straight to this address to reach them.`,
    renderAnswers(kind, row)
  );
}

/* ---- bowler accounts ---- */

/** The six digits, big enough to read off a lock screen. The code is in the subject too, so most people never open this. */
export const codeEmail = (code: string, minutes: number) => ({
  subject: `${code} is your Dux Bowling code`,
  html: SHELL(
    'Here is your code',
    `Type it on the page where you asked for it. It works once, for ${minutes} minutes.
     </p><p style="margin:0 0 18px;font-size:38px;font-weight:700;letter-spacing:9px;color:#141a30">${code}</p>
     <p style="margin:0 0 18px;font-size:14px;line-height:1.65;color:#4a5270">Didn't ask for it? You can ignore this email. Nobody can get in without the code, and we will never call or write to ask you for it.`,
    ''
  ),
  text: `${code} is your Dux Bowling code.\n\nType it on the page where you asked for it. It works once, for ${minutes} minutes.\n\nDidn't ask for it? You can ignore this email.`,
});

/** Someone tried to sign in with an address that has no account. Said here, not on the page, so the page never reveals who has one. */
export const noAccountEmail = (site: string) => ({
  subject: 'No Dux Bowling account here yet',
  html: SHELL(
    'There is no account for this address yet',
    'Someone, probably you, just tried to sign in to Dux Bowling with this email. You may have used a different address before. If you are new, build your bowler first and the account comes with it.',
    '',
    { href: `${site}/build`, label: 'Build my bowler' }
  ),
  text: `There is no Dux Bowling account for this address yet. You may have used a different one before. If you are new, build your bowler first and the account comes with it: ${site}/build`,
});

/** To Andrew, when someone finishes making an account. */
export const newAccountEmail = (who: { name: string; email: string; home: string | null; age: string }) =>
  SHELL(
    `New bowler account: ${esc(who.name)}`,
    'They built a bowler and proved their email address. Reply straight to this to reach them.',
    `<table style="border-collapse:collapse;width:100%">${[['Name', who.name], ['Email', who.email], ['Home alley', who.home || ''], ['Age group', who.age === 'adult' ? '18 or over' : '13 to 17']]
      .filter(([, v]) => v)
      .map(([k, v]) => `<tr><td style="padding:8px 14px 8px 0;color:#5a6285;font-size:12px;width:120px">${k}</td><td style="padding:8px 0;color:#141a30;font-size:14px">${esc(v)}</td></tr>`)
      .join('')}</table>`,
    undefined,
    'WHO JOINED'
  );
