'use client';

/**
 * Playmakers renewals · small self-rendering charts (HTML/CSS, theme variables),
 * matching the admin's hand-built chart primitives rather than a chart library.
 */
import { useState } from 'react';
import {
	GREEN_MIN, HEALTH_META, HEALTH_ORDER, POINT_META, SCORE_MAX, YELLOW_MIN,
	type MonthBucket, type PointKey, type ScoreBucket,
} from './model';
import type { PlaymakersMember, RenewalHealth } from './types';

const mono: React.CSSProperties = { fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--fg-muted)', letterSpacing: '0.04em' };

export function Legend({ items }: { items: Array<{ label: string; color: string; value?: React.ReactNode }> }) {
	return (
		<div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px', fontSize: 12 }}>
			{items.map((it) => (
				<span key={it.label} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--fg-2)' }}>
					<span aria-hidden style={{ width: 9, height: 9, borderRadius: 2, background: it.color }} />
					{it.label}{it.value !== undefined && <strong style={{ color: 'var(--fg)' }}>{it.value}</strong>}
				</span>
			))}
		</div>
	);
}

/** One bar for the whole membership, split by health; click a segment to filter. */
export function HealthStrip({ counts, total, active, onPick }: {
	counts: Record<RenewalHealth, number>; total: number; active: RenewalHealth | null; onPick: (h: RenewalHealth | null) => void;
}) {
	const present = HEALTH_ORDER.filter((h) => counts[h] > 0);
	return (
		<div style={{ display: 'grid', gap: 10 }}>
			<div style={{ display: 'flex', height: 14, borderRadius: 7, overflow: 'hidden', background: 'var(--border)' }} role="group" aria-label="Members by renewal health">
				{present.map((h) => (
					<button key={h} type="button" title={`${HEALTH_META[h].label}: ${counts[h]}`} aria-pressed={active === h}
						onClick={() => onPick(active === h ? null : h)}
						style={{ width: `${(counts[h] / Math.max(total, 1)) * 100}%`, background: HEALTH_META[h].color, border: 0, padding: 0, cursor: 'pointer',
							opacity: active && active !== h ? 0.3 : 1, transition: 'opacity .15s' }} />
				))}
			</div>
			<Legend items={present.map((h) => ({ label: HEALTH_META[h].label, color: HEALTH_META[h].color, value: `${counts[h]} · ${Math.round((counts[h] / Math.max(total, 1)) * 100)}%` }))} />
		</div>
	);
}

/** Renewals per month, stacked by health, with a hover readout. */
export function RunwayChart({ buckets, height = 180 }: { buckets: MonthBucket[]; height?: number }) {
	const [hover, setHover] = useState<number | null>(null);
	const max = Math.max(1, ...buckets.map((b) => b.total));
	const shown = hover !== null ? buckets[hover] : null;
	return (
		<div>
			<div style={{ ...mono, minHeight: 16, marginBottom: 6 }}>
				{shown
					? <>{shown.label}: <strong style={{ color: 'var(--fg)' }}>{shown.total}</strong> renewal{shown.total === 1 ? '' : 's'}
						{HEALTH_ORDER.filter((h) => shown.counts[h] > 0).map((h) => ` · ${shown.counts[h]} ${HEALTH_META[h].label.toLowerCase()}`).join('')}</>
					: 'Hover a month for the breakdown'}
			</div>
			<div style={{ display: 'grid', gridTemplateColumns: `repeat(${buckets.length}, minmax(0, 1fr))`, gap: 6, alignItems: 'end', height }}>
				{buckets.map((b, i) => (
					<div key={b.key} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}
						style={{ display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', height: '100%', cursor: 'default' }}>
						{b.total > 0 && <div style={{ ...mono, textAlign: 'center', color: 'var(--fg)', fontWeight: 700, marginBottom: 3 }}>{b.total}</div>}
						<div style={{ display: 'flex', flexDirection: 'column-reverse', height: `${(b.total / max) * 82}%`, minHeight: b.total ? 4 : 0, borderRadius: 4, overflow: 'hidden',
							opacity: hover === null || hover === i ? 1 : 0.4, transition: 'opacity .15s' }}>
							{['green', 'onboarding', 'unscored', 'yellow', 'red'].map((h) => {
								const n = b.counts[h as RenewalHealth];
								return n > 0 ? <div key={h} style={{ flex: n, background: HEALTH_META[h as RenewalHealth].color }} /> : null;
							})}
						</div>
						<div style={{ height: 1, background: 'var(--grid-line, var(--border))' }} />
					</div>
				))}
			</div>
			<div style={{ display: 'grid', gridTemplateColumns: `repeat(${buckets.length}, minmax(0, 1fr))`, gap: 6, marginTop: 6 }}>
				{buckets.map((b) => <div key={b.key} style={{ ...mono, textAlign: 'center', whiteSpace: 'nowrap', overflow: 'hidden' }}>{b.label}</div>)}
			</div>
		</div>
	);
}

const bandColor = (from: number): string =>
	from >= GREEN_MIN ? HEALTH_META.green.color : from >= YELLOW_MIN ? HEALTH_META.yellow.color : HEALTH_META.red.color;

/** Members per 10-point score band, coloured by the 50 / 70 assessment bands. */
export function ScoreHistogram({ buckets, height = 160 }: { buckets: ScoreBucket[]; height?: number }) {
	const max = Math.max(1, ...buckets.map((b) => b.count));
	return (
		<div>
			<div style={{ display: 'grid', gridTemplateColumns: 'repeat(10, minmax(0, 1fr))', gap: 4, alignItems: 'end', height }}>
				{buckets.map((b) => (
					<div key={b.from} title={`${b.from}–${b.to}: ${b.count} member${b.count === 1 ? '' : 's'}`}
						style={{ display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', height: '100%' }}>
						{b.count > 0 && <div style={{ ...mono, textAlign: 'center', color: 'var(--fg)', fontWeight: 700, marginBottom: 3 }}>{b.count}</div>}
						<div style={{ height: `${(b.count / max) * 82}%`, minHeight: b.count ? 4 : 0, background: bandColor(b.from), borderRadius: '4px 4px 0 0' }} />
					</div>
				))}
			</div>
			<div style={{ display: 'grid', gridTemplateColumns: 'repeat(10, minmax(0, 1fr))', gap: 4, borderTop: '1px solid var(--grid-line, var(--border))', paddingTop: 5 }}>
				{buckets.map((b) => <div key={b.from} style={{ ...mono, textAlign: 'center' }}>{b.from}</div>)}
			</div>
			<div style={{ display: 'grid', gridTemplateColumns: '5fr 2fr 3fr', gap: 4, marginTop: 8 }}>
				{[{ l: `Red · under ${YELLOW_MIN}`, c: HEALTH_META.red.color }, { l: `Yellow · ${YELLOW_MIN}–${GREEN_MIN - 1}`, c: HEALTH_META.yellow.color }, { l: `Green · ${GREEN_MIN}+`, c: HEALTH_META.green.color }].map((z) => (
					<div key={z.l} style={{ ...mono, borderTop: `2px solid ${z.c}`, paddingTop: 4, textAlign: 'center' }}>{z.l}</div>
				))}
			</div>
		</div>
	);
}

/** Average points per component by health group: what green members do that red ones don't. */
export function PointsMix({ rows }: { rows: Array<{ health: RenewalHealth; n: number; avg: Record<PointKey, number>; total: number }> }) {
	const max = Math.max(SCORE_MAX * 0.5, ...rows.map((r) => r.total));
	return (
		<div style={{ display: 'grid', gap: 14 }}>
			{rows.map((r) => (
				<div key={r.health} style={{ display: 'grid', gridTemplateColumns: '108px minmax(0, 1fr) 44px', alignItems: 'center', gap: 10 }}>
					<div style={{ fontSize: 12.5 }}>
						<span aria-hidden style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 4, background: HEALTH_META[r.health].color, marginRight: 6 }} />
						{HEALTH_META[r.health].label} <span style={{ color: 'var(--fg-muted)' }}>({r.n})</span>
					</div>
					<div style={{ display: 'flex', height: 16, borderRadius: 4, overflow: 'hidden', background: 'var(--border)' }}>
						{POINT_META.map((p) => r.avg[p.key] > 0 && (
							<div key={p.key} title={`${p.label}: ${r.avg[p.key].toFixed(1)} pts on average`}
								style={{ width: `${(r.avg[p.key] / max) * 100}%`, background: p.color }} />
						))}
					</div>
					<div style={{ ...mono, textAlign: 'right', color: 'var(--fg)', fontSize: 12, fontWeight: 700 }}>{r.total.toFixed(0)}</div>
				</div>
			))}
			<Legend items={POINT_META.map((p) => ({ label: p.label, color: p.color }))} />
		</div>
	);
}

/** A member's score as stacked component points on a 0–100 track, with the 50 / 70 marks. */
export function ScoreBar({ member, width = 150 }: { member: PlaymakersMember; width?: number }) {
	const { points, score } = member;
	if (score === null) return <span style={{ color: 'var(--fg-muted)', fontSize: 12 }}>Not scored</span>;
	const tip = POINT_META.map((p) => `${p.label} ${points[p.key] ?? 0}`).join(' · ');
	return (
		<div style={{ display: 'flex', alignItems: 'center', gap: 8 }} title={tip}>
			<div style={{ position: 'relative', width, height: 10, borderRadius: 5, background: 'var(--border)', overflow: 'hidden' }}>
				<div style={{ display: 'flex', height: '100%' }}>
					{POINT_META.map((p) => (points[p.key] ?? 0) > 0 && (
						<div key={p.key} style={{ width: `${((points[p.key] ?? 0) / SCORE_MAX) * 100}%`, background: p.color }} />
					))}
				</div>
				{[YELLOW_MIN, GREEN_MIN].map((t) => (
					<div key={t} aria-hidden style={{ position: 'absolute', top: 0, bottom: 0, left: `${t}%`, width: 1, background: 'var(--fg)', opacity: 0.35 }} />
				))}
			</div>
			<span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: 12.5, minWidth: 24 }}>{Math.round(score)}</span>
		</div>
	);
}

/** Last core sessions as dots (filled = attended), newest last. */
export function SessionDots({ sessions }: { sessions: PlaymakersMember['recentCore'] }) {
	if (sessions.length === 0) return <span style={{ color: 'var(--fg-muted)' }}>—</span>;
	return (
		<span style={{ display: 'inline-flex', gap: 4 }} title={sessions.map((s) => `${s.session} ${s.attended ? 'attended' : 'missed'}`).join(' · ')}>
			{sessions.map((s) => (
				<span key={s.session} aria-label={`${s.session} ${s.attended ? 'attended' : 'missed'}`}
					style={{ width: 9, height: 9, borderRadius: 5, background: s.attended ? HEALTH_META.green.color : 'transparent',
						border: `1.5px solid ${s.attended ? HEALTH_META.green.color : HEALTH_META.red.color}` }} />
			))}
		</span>
	);
}
