/**
 * Playmakers renewals · pure derivations for the dashboard. Health itself comes
 * from Notion (assessment, or the manual override); nothing here re-scores a
 * member. These helpers only count, bucket and sort what Notion says.
 */
import { STAT_TONES } from '@/components/atoms';
import type { PlaymakersMember, RenewalHealth, RenewalPoints } from './types';

/** Score bands used by the Notion renewal assessment: 70+ green, 50–69 yellow, below 50 red. */
export const GREEN_MIN = 70;
export const YELLOW_MIN = 50;
export const SCORE_MAX = 100;

export const HEALTH_ORDER: RenewalHealth[] = ['red', 'yellow', 'green', 'onboarding', 'unscored'];

export const HEALTH_META: Record<RenewalHealth, { label: string; color: string }> = {
	red: { label: 'Red', color: STAT_TONES.rose },
	yellow: { label: 'Yellow', color: STAT_TONES.amber },
	green: { label: 'Green', color: STAT_TONES.green },
	onboarding: { label: 'Onboarding', color: STAT_TONES.blue },
	unscored: { label: 'Unscored', color: 'var(--fg-muted)' },
};

export type PointKey = keyof RenewalPoints;
export const POINT_META: Array<{ key: PointKey; label: string; color: string }> = [
	{ key: 'core', label: 'Core group', color: STAT_TONES.teal },
	{ key: 'masterclass', label: 'Masterclasses', color: STAT_TONES.indigo },
	{ key: 'inPerson', label: 'In-person', color: STAT_TONES.purple },
	{ key: 'intro', label: 'Intros', color: STAT_TONES.blue },
	{ key: 'feature', label: 'Feature', color: STAT_TONES.amber },
];

const DAY_MS = 86_400_000;

/** Whole days from today to an ISO date (negative = past). */
export function daysUntil(iso: string | null, today: Date = new Date()): number | null {
	if (!iso) return null;
	const t = Date.parse(`${iso.slice(0, 10)}T00:00:00`);
	if (Number.isNaN(t)) return null;
	const start = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
	return Math.round((t - start) / DAY_MS);
}

/** Onboarding members carry a provisional score; it isn't counted in score stats. */
export const isScored = (m: PlaymakersMember): boolean => m.score !== null && m.health !== 'onboarding';

/** How a member's health was decided when it wasn't the score band ("Rule 3: …"). */
export const healthRule = (m: PlaymakersMember): string | null =>
	m.assessmentBasis && /^rule\b/i.test(m.assessmentBasis) ? m.assessmentBasis : null;

export const isAtRisk = (m: PlaymakersMember): boolean => m.health === 'red' || m.health === 'yellow';

export interface Kpis {
	total: number;
	byHealth: Record<RenewalHealth, number>;
	due30: number;
	due90: number;
	atRiskDue90: number;
	autoRenew: number;
	avgScore: number | null;
}

export function kpis(members: PlaymakersMember[], today: Date = new Date()): Kpis {
	const byHealth = { red: 0, yellow: 0, green: 0, onboarding: 0, unscored: 0 } as Record<RenewalHealth, number>;
	let due30 = 0, due90 = 0, atRiskDue90 = 0, autoRenew = 0, scoreSum = 0, scored = 0;
	for (const m of members) {
		byHealth[m.health] += 1;
		const d = daysUntil(m.renewalDate, today);
		if (d !== null && d >= 0 && d <= 30) due30 += 1;
		if (d !== null && d >= 0 && d <= 90) {
			due90 += 1;
			if (isAtRisk(m)) atRiskDue90 += 1;
		}
		if (m.autoRenewal) autoRenew += 1;
		if (isScored(m)) { scoreSum += m.score as number; scored += 1; }
	}
	return { total: members.length, byHealth, due30, due90, atRiskDue90, autoRenew, avgScore: scored ? Math.round(scoreSum / scored) : null };
}

export interface MonthBucket { key: string; label: string; counts: Record<RenewalHealth, number>; total: number }

const MIN_RUNWAY_MONTHS = 12;
const MAX_RUNWAY_MONTHS = 24;

/** Months from this month through the latest renewal (12 minimum, 24 maximum). */
export function runwayLength(members: PlaymakersMember[], today: Date = new Date()): number {
	const latest = members.map((m) => m.renewalDate).filter((d): d is string => !!d).sort().at(-1);
	if (!latest) return MIN_RUNWAY_MONTHS;
	const [y, mo] = latest.split('-').map(Number);
	const span = ((y ?? 0) - today.getFullYear()) * 12 + ((mo ?? 1) - 1 - today.getMonth()) + 1;
	return Math.min(MAX_RUNWAY_MONTHS, Math.max(MIN_RUNWAY_MONTHS, span));
}

/** Renewals per month from this month on (see runwayLength), split by health. */
export function renewalRunway(members: PlaymakersMember[], months = runwayLength(members), today: Date = new Date()): { buckets: MonthBucket[]; overdue: number; undated: number; later: number } {
	const buckets: MonthBucket[] = Array.from({ length: months }, (_, i) => {
		const d = new Date(today.getFullYear(), today.getMonth() + i, 1);
		return {
			key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
			label: d.toLocaleDateString(undefined, { month: 'short', year: i === 0 || d.getMonth() === 0 ? '2-digit' : undefined }),
			counts: { red: 0, yellow: 0, green: 0, onboarding: 0, unscored: 0 },
			total: 0,
		};
	});
	const index = new Map(buckets.map((b, i) => [b.key, i]));
	let overdue = 0, undated = 0, later = 0;
	for (const m of members) {
		if (!m.renewalDate) { undated += 1; continue; }
		const d = daysUntil(m.renewalDate, today);
		if (d !== null && d < 0) { overdue += 1; continue; }
		const i = index.get(m.renewalDate.slice(0, 7));
		if (i === undefined) { later += 1; continue; }
		const b = buckets[i]!;
		b.counts[m.health] += 1;
		b.total += 1;
	}
	return { buckets, overdue, undated, later };
}

export interface ScoreBucket { from: number; to: number; count: number }

/** Members per 10-point score band (0–9 … 90–100). */
export function scoreHistogram(members: PlaymakersMember[]): { buckets: ScoreBucket[]; unscored: number } {
	const buckets: ScoreBucket[] = Array.from({ length: 10 }, (_, i) => ({ from: i * 10, to: i * 10 + 9, count: 0 }));
	let unscored = 0;
	for (const m of members) {
		if (!isScored(m)) { unscored += 1; continue; }
		const i = Math.min(9, Math.max(0, Math.floor((m.score as number) / 10)));
		buckets[i]!.count += 1;
	}
	buckets[9] = { ...buckets[9]!, to: SCORE_MAX };
	return { buckets, unscored };
}

/** Average points per component for each health group with members. */
export function pointsMix(members: PlaymakersMember[]): Array<{ health: RenewalHealth; n: number; avg: Record<PointKey, number>; total: number }> {
	return HEALTH_ORDER.filter((h) => h !== 'unscored' && h !== 'onboarding')
		.map((health) => {
			const group = members.filter((m) => m.health === health && isScored(m));
			const avg = Object.fromEntries(POINT_META.map(({ key }) => {
				const sum = group.reduce((s, m) => s + (m.points[key] ?? 0), 0);
				return [key, group.length ? sum / group.length : 0];
			})) as Record<PointKey, number>;
			return { health, n: group.length, avg, total: Object.values(avg).reduce((s, v) => s + v, 0) };
		})
		.filter((r) => r.n > 0);
}

/** Default table order: most at risk first, then the soonest renewal, then the lowest score. */
export function riskSort(a: PlaymakersMember, b: PlaymakersMember): number {
	const ha = HEALTH_ORDER.indexOf(a.health), hb = HEALTH_ORDER.indexOf(b.health);
	if (ha !== hb) return ha - hb;
	const da = a.renewalDate ?? '9999', db = b.renewalDate ?? '9999';
	if (da !== db) return da < db ? -1 : 1;
	return (a.score ?? 999) - (b.score ?? 999);
}

export const fmtDate = (iso: string | null): string =>
	iso ? new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

export const fmtNum = (n: number | null, digits = 0): string => (n === null ? '—' : n.toFixed(digits));
