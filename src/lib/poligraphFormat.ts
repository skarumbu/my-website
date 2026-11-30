import type { Action, ActionKind, Contact, DistrictOffice, Freshness, IndexRow, Official, SocialLink } from './poligraphTypes.ts';

const ACTION_LABELS: Record<ActionKind, string> = {
  signed: 'Signed',
  vetoed: 'Vetoed',
  line_item_veto: 'Line-item veto',
  pocket_veto: 'Pocket veto',
  law_without_signature: 'Became law without signature',
  executive_order: 'Executive order',
  sponsored: 'Sponsored',
  cosponsored: 'Co-sponsored',
  vote_yes: 'Voted yes',
  vote_no: 'Voted no',
  vote_present: 'Voted present',
  vote_not_voting: 'Did not vote',
};

export function actionLabel(kind: ActionKind): string {
  return ACTION_LABELS[kind];
}

const ITEM_PREFIXES: Record<string, string> = {
  hr: 'H.R.',
  s: 'S.',
  hjres: 'H.J.Res.',
  sjres: 'S.J.Res.',
  hconres: 'H.Con.Res.',
  sconres: 'S.Con.Res.',
  hres: 'H.Res.',
  sres: 'S.Res.',
  eo: 'E.O.',
};

/** "us-119-hr-1234" -> "H.R. 1234". Unknown types fall back to the uppercased type. */
export function itemNumber(itemId: string): string {
  const parts = itemId.split('-');
  if (parts.length < 4) return itemId;
  const type = parts[2];
  const number = parts.slice(3).join('-');
  return `${ITEM_PREFIXES[type] ?? type.toUpperCase()} ${number}`;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

// Built from the ISO string's own parts, never new Date(iso), so a timezone can't shift the month.
function monthLabel(month: string): string {
  const [year, mm] = month.split('-');
  return `${MONTH_NAMES[Number(mm) - 1]} ${year}`;
}

export function groupByMonth(
  actions: Action[],
): { month: string; label: string; actions: Action[] }[] {
  const groups: { month: string; label: string; actions: Action[] }[] = [];
  for (const action of actions) {
    const month = action.date.slice(0, 7);
    const last = groups[groups.length - 1];
    if (last && last.month === month) {
      last.actions.push(action);
    } else {
      groups.push({ month, label: monthLabel(month), actions: [action] });
    }
  }
  return groups;
}

const STATE_NAMES: Record<string, string> = {
  al: 'alabama', ak: 'alaska', az: 'arizona', ar: 'arkansas', ca: 'california',
  co: 'colorado', ct: 'connecticut', de: 'delaware', dc: 'district of columbia',
  fl: 'florida', ga: 'georgia', hi: 'hawaii', id: 'idaho', il: 'illinois',
  in: 'indiana', ia: 'iowa', ks: 'kansas', ky: 'kentucky', la: 'louisiana',
  me: 'maine', md: 'maryland', ma: 'massachusetts', mi: 'michigan', mn: 'minnesota',
  ms: 'mississippi', mo: 'missouri', mt: 'montana', ne: 'nebraska', nv: 'nevada',
  nh: 'new hampshire', nj: 'new jersey', nm: 'new mexico', ny: 'new york',
  nc: 'north carolina', nd: 'north dakota', oh: 'ohio', ok: 'oklahoma', or: 'oregon',
  pa: 'pennsylvania', ri: 'rhode island', sc: 'south carolina', sd: 'south dakota',
  tn: 'tennessee', tx: 'texas', ut: 'utah', vt: 'vermont', va: 'virginia',
  wa: 'washington', wv: 'west virginia', wi: 'wisconsin', wy: 'wyoming',
  as: 'american samoa', gu: 'guam', mp: 'northern mariana islands', pr: 'puerto rico',
  vi: 'u.s. virgin islands',
};

/** "or" -> "Oregon". Unknown codes fall back to the uppercased code. */
export function stateName(code: string): string {
  const name = STATE_NAMES[code.toLowerCase()];
  if (!name) return code.toUpperCase();
  return name
    .split(' ')
    .map((w) => (w === 'of' ? w : w === 'u.s.' ? 'U.S.' : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');
}

function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  const suffix = ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th';
  return `${n}${suffix}`;
}

/**
 * Title plus location for a congressional office, from its office_id:
 * ("U.S. Senator", "us-senate-or") -> "U.S. Senator, Oregon";
 * ("U.S. Representative", "us-house-or-3") -> "U.S. Representative, Oregon 3rd";
 * "us-house-ak-at-large" -> "U.S. Representative, Alaska at-large". Other offices are unchanged.
 */
export function officeLabel(title: string, officeId: string | null | undefined): string {
  const m = /^us-(senate|house)-([a-z]{2})(?:-(.+))?$/i.exec(officeId ?? '');
  if (!m) return title;
  const state = stateName(m[2]);
  const district = m[1].toLowerCase() === 'house' ? m[3] : undefined;
  if (!district) return `${title}, ${state}`;
  const n = Number(district);
  return `${title}, ${state} ${Number.isInteger(n) && n > 0 ? ordinal(n) : district}`;
}

function matchesToken(row: IndexRow, token: string): boolean {
  const state = (row.state ?? '').toLowerCase();
  const district = (row.district ?? '').toLowerCase();
  return (
    row.name.toLowerCase().includes(token) ||
    state === token ||
    // Short tokens ("or", "wa") are state codes: exact match only, never a substring of an office or state name.
    (token.length >= 3 &&
      ((row.office ?? '').toLowerCase().includes(token) || (STATE_NAMES[state] ?? '').includes(token))) ||
    district === token ||
    (token.length > 1 && district.includes(token))
  );
}

export function searchOfficials(index: IndexRow[], query: string, limit = 10): IndexRow[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const tokens = q.split(/[\s-]+/).filter(Boolean);
  // An exact state-code token ("or") outranks a name that merely contains it.
  const stateCode = (row: IndexRow) => tokens.some((t) => t.length === 2 && (row.state ?? '').toLowerCase() === t);
  const rank = (row: IndexRow) =>
    (row.current ? 0 : 4) + (stateCode(row) ? 0 : 2) + (row.name.toLowerCase().startsWith(q) ? 0 : 1);
  return index
    .filter((row) => tokens.every((t) => matchesToken(row, t)))
    .map((row, i) => ({ row, i, rank: rank(row) }))
    .sort((a, b) => a.rank - b.rank || a.i - b.i)
    .slice(0, limit)
    .map((x) => x.row);
}

const SOURCE_NAMES: Record<string, string> = {
  congress: 'Congress.gov',
  house_votes: 'House votes',
  senate_votes: 'Senate votes',
  federal_register: 'Federal Register',
  contacts: 'Contact details',
};

export function freshnessSummary(f: Freshness[]): { updated: string | null; stale: string[] } {
  let updated: string | null = null;
  for (const entry of f) {
    if (entry.last_success && (updated === null || Date.parse(entry.last_success) < Date.parse(updated))) {
      updated = entry.last_success;
    }
  }
  const stale = f.filter((e) => e.stale).map((e) => SOURCE_NAMES[e.source] ?? e.source);
  return { updated, stale };
}

export function officeAt(official: Official, officeId: string): string {
  const term = official.terms.find((t) => t.office_id === officeId);
  return term ? officeLabel(term.title, term.office_id) : officeId;
}

export function isExecutive(official: Official): boolean {
  return latestTerm(official)?.kind === 'executive';
}

const MONTH_ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function dateParts(iso: string): { year: string; month: number; day: number } {
  const [year, mm, dd] = iso.slice(0, 10).split('-');
  return { year, month: Number(mm), day: Number(dd) };
}

/** "2026-03-02" -> "Mar 2". Built from the string parts so a timezone can't shift the day. */
export function shortDate(iso: string): string {
  const { month, day } = dateParts(iso);
  return `${MONTH_ABBR[month - 1]} ${day}`;
}

/** "2026-04-01" or "2026-04-01T07:00:00+00:00" -> "Apr 1, 2026" (the date part only). */
export function longDate(iso: string): string {
  const { year, month, day } = dateParts(iso);
  return `${MONTH_ABBR[month - 1]} ${day}, ${year}`;
}

export function latestTerm(official: Official): Official['terms'][number] | null {
  return official.terms.reduce<Official['terms'][number] | null>(
    (acc, t) => (acc === null || t.start >= acc.start ? t : acc),
    null,
  );
}

/**
 * Start year of the unbroken run of terms in the latest term's office. Congress stores one
 * term per Congress, so the latest term's own start would understate a long-serving member.
 */
export function sinceYear(official: Official): string | null {
  const sorted = [...official.terms].sort((a, b) => b.start.localeCompare(a.start));
  if (sorted.length === 0) return null;
  let earliest = sorted[0];
  for (const term of sorted.slice(1)) {
    if (term.office_id !== earliest.office_id) break;
    if (term.end !== null && term.end < earliest.start) break;
    earliest = term;
  }
  return earliest.start.slice(0, 4);
}

/** Only absolute http(s) URLs are ever rendered as links. */
export function safeUrl(value: string | null | undefined): string | null {
  return typeof value === 'string' && /^https?:\/\/\S+$/i.test(value.trim()) ? value.trim() : null;
}

/** "(202) 224-6542" -> "tel:2022246542". Null when the string has no usable digits. */
export function telHref(phone: string | null | undefined): string | null {
  const digits = (phone ?? '').replace(/\D/g, '');
  return digits.length >= 7 ? `tel:${digits}` : null;
}

/** "https://www.sanders.senate.gov/" -> "sanders.senate.gov". Drops protocol, www., query, hash and trailing slash. */
export function displayHost(url: string): string {
  const bare = url.trim().replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').replace(/^[^/?#@]*@/, '');
  return bare.replace(/[?#].*$/, '').replace(/^www\./i, '').replace(/\/+$/, '');
}

const PLATFORM_NAMES: Record<string, string> = {
  x: 'X',
  facebook: 'Facebook',
  youtube: 'YouTube',
  instagram: 'Instagram',
  bluesky: 'Bluesky',
  mastodon: 'Mastodon',
};

export function platformName(platform: string): string | null {
  return PLATFORM_NAMES[platform.toLowerCase()] ?? null;
}

export interface ContactView {
  phone: string | null;
  phoneHref: string | null;
  address: string | null;
  website: string | null;
  contactForm: string | null;
  offices: DistrictOffice[];
  officesAsOf: string | null;
  social: (SocialLink & { url: string; label: string })[];
}

function text(value: string | null | undefined): string | null {
  const t = typeof value === 'string' ? value.trim() : '';
  return t === '' ? null : t;
}

/** Normalizes contact-shaped data: drops empty parts and unsafe URLs. Null when nothing is left to show. */
export function contactView(contact: Contact | null | undefined): ContactView | null {
  if (!contact) return null;
  const phone = text(contact.phone);
  const phoneHref = telHref(phone);
  const offices = (contact.district_offices ?? []).filter((o) =>
    [o.city, o.address, o.suite, o.zip, o.phone].some((v) => text(v)),
  );
  const social = (contact.social ?? []).flatMap((s) => {
    const url = safeUrl(s.url);
    const label = platformName(s.platform ?? '');
    return url && label ? [{ ...s, url, label }] : [];
  });
  const view: ContactView = {
    phone: phoneHref ? phone : null,
    phoneHref,
    address: text(contact.address),
    website: safeUrl(contact.website),
    contactForm: safeUrl(contact.contact_form),
    offices,
    officesAsOf: contact.district_offices_as_of && /^\d{4}-\d{2}-\d{2}/.test(contact.district_offices_as_of)
      ? contact.district_offices_as_of
      : null,
    social,
  };
  const any = view.phone || view.address || view.website || view.contactForm || offices.length || social.length;
  return any ? view : null;
}
