'use client';

/** Playmakers renewals · the risk-sorted member table (click a row for the detail panel). */
import { useMemo, useState } from 'react';
import { SortableTh, useClientPage } from '@/components/atoms';
import { ScoreBar, SessionDots } from './charts';
import { HEALTH_META, daysUntil, fmtDate, healthRule, riskSort } from './model';
import type { PlaymakersMember } from './types';

const SORTERS: Record<string, (a: PlaymakersMember, b: PlaymakersMember) => number> = {
	risk: riskSort,
	startup: (a, b) => a.startup.localeCompare(b.startup),
	score: (a, b) => (a.score ?? -1) - (b.score ?? -1),
	core: (a, b) => (a.coreAttendancePct ?? -1) - (b.coreAttendancePct ?? -1),
	intros: (a, b) => (a.introsThisYear ?? -1) - (b.introsThisYear ?? -1),
	renewal: (a, b) => (a.renewalDate ?? '9999').localeCompare(b.renewalDate ?? '9999'),
};

export function HealthTag({ member }: { member: PlaymakersMember }) {
	const meta = HEALTH_META[member.health];
	return (
		<span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}>
			<span className="tag" style={{ background: `color-mix(in oklab, ${meta.color} 16%, transparent)`, color: meta.color }}>{meta.label}</span>
			{healthRule(member) && <span title={healthRule(member) ?? ''} style={{ fontSize: 10, color: 'var(--fg-muted)', fontFamily: 'var(--font-mono)' }}>RULE</span>}
			{member.overridden && <span title={`Manual override · assessment says ${HEALTH_META[member.assessedHealth].label}`} style={{ fontSize: 10, color: 'var(--fg-muted)', fontFamily: 'var(--font-mono)' }}>OVERRIDE</span>}
		</span>
	);
}

export function RenewalWhen({ iso }: { iso: string | null }) {
	const d = daysUntil(iso);
	if (d === null) return <span style={{ color: 'var(--fg-muted)' }}>No date</span>;
	const soon = d >= 0 && d <= 30;
	return (
		<div>
			<div className="num">{fmtDate(iso)}</div>
			<div style={{ fontSize: 11, color: d < 0 ? 'var(--neg)' : soon ? 'var(--accent)' : 'var(--fg-muted)', fontWeight: soon || d < 0 ? 600 : 400 }}>
				{d < 0 ? `${-d} days overdue` : d === 0 ? 'today' : `in ${d} days`}
			</div>
		</div>
	);
}

export function MembersTable({ members, groupName, onOpen, resetKey }: {
	members: PlaymakersMember[];
	groupName: (m: PlaymakersMember) => string | null;
	onOpen: (m: PlaymakersMember) => void;
	resetKey: string;
}) {
	const [sort, setSort] = useState('risk');
	const sorted = useMemo(() => {
		const field = sort.replace(/^-/, '');
		const fn = SORTERS[field] ?? riskSort;
		const out = [...members].sort(fn);
		return sort.startsWith('-') ? out.reverse() : out;
	}, [members, sort]);
	const { rows, pager } = useClientPage(sorted, 'pm', `${resetKey}|${sort}`, 25);
	const th = (label: string, field: string, align?: 'left' | 'right') => <SortableTh label={label} field={field} sort={sort} onSort={setSort} align={align} />;

	return (
		<>
			<div className="table-scroll">
				<table className="data-table">
					<thead>
						<tr>
							{th('Member', 'startup')}
							<th style={{ cursor: 'pointer' }} onClick={() => setSort('risk')}>Health {sort === 'risk' && <span style={{ fontSize: 10 }}>▲</span>}</th>
							{th('Score', 'score')}
							{th('Core attendance', 'core')}
							{th('Intros', 'intros')}
							<th>Feature</th>
							{th('Renewal', 'renewal')}
							<th>Auto-renew</th>
						</tr>
					</thead>
					<tbody>
						{rows.map((m) => {
							const misses = m.consecutiveCoreMisses ?? 0;
							const introsShort = m.introTarget !== null && (m.introsThisYear ?? 0) < m.introTarget;
							return (
								<tr key={m.id} onClick={() => onOpen(m)} style={{ cursor: 'pointer' }}
									tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') onOpen(m); }}>
									<td>
										<div style={{ fontWeight: 600 }}>{m.startup}</div>
										<div style={{ fontSize: 11, color: 'var(--fg-muted)' }}>
											{[m.founder, m.region, groupName(m)].filter(Boolean).join(' · ')}
										</div>
									</td>
									<td><HealthTag member={m} /></td>
									<td><ScoreBar member={m} /></td>
									<td>
										<div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
											<span className="num" style={{ minWidth: 34 }}>{m.coreAttendancePct === null ? '—' : `${m.coreAttendancePct}%`}</span>
											<SessionDots sessions={m.recentCore} />
										</div>
										{misses >= 2 && <div style={{ fontSize: 11, color: 'var(--neg)', fontWeight: 600 }}>{misses} missed in a row</div>}
									</td>
									<td className="num" style={{ color: introsShort ? 'var(--fg)' : 'var(--pos)' }}>
										{m.introsThisYear ?? 0}{m.introTarget !== null && <span style={{ color: 'var(--fg-muted)' }}> / {m.introTarget}</span>}
										{(m.openIntros ?? 0) > 0 && <div style={{ fontSize: 11, color: 'var(--fg-muted)' }}>{m.openIntros} open</div>}
									</td>
									<td style={{ fontSize: 12 }}>{m.currentYearFeature ?? '—'}</td>
									<td><RenewalWhen iso={m.renewalDate} /></td>
									<td style={{ fontSize: 12, color: m.autoRenewal ? 'var(--pos)' : 'var(--fg-muted)' }}>{m.autoRenewal === null ? '—' : m.autoRenewal ? 'Yes' : 'No'}</td>
								</tr>
							);
						})}
					</tbody>
				</table>
			</div>
			{pager}
		</>
	);
}
