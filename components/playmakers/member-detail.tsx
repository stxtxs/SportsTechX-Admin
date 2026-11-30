'use client';

/** Playmakers renewals · one member's renewal picture, in the shared modal. Read-only. */
import { ExternalLink } from 'lucide-react';
import { Modal } from '@/components/modal';
import { ScoreBar, SessionDots } from './charts';
import { HealthTag, RenewalWhen } from './members-table';
import { POINT_META, fmtDate } from './model';
import type { PlaymakersMember } from './types';

const label: React.CSSProperties = { fontFamily: 'var(--font-mono)', fontSize: 10.5, color: 'var(--fg-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 6 };

function Fact({ k, v }: { k: string; v: React.ReactNode }) {
	return (
		<div>
			<div className="co-stat-label">{k}</div>
			<div style={{ fontWeight: 600, marginTop: 2 }}>{v}</div>
		</div>
	);
}

const ratio = (a: number | null, b: number | null): string => (a === null && b === null ? '—' : `${a ?? 0} / ${b ?? 0}`);

export function MemberDetail({ member: m, groupName, onClose }: { member: PlaymakersMember; groupName: string | null; onClose: () => void }) {
	return (
		<Modal title={m.startup} onClose={onClose} width={720}>
			<div style={{ display: 'grid', gap: 'var(--space-4)' }}>
				<div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
					<div style={{ color: 'var(--fg-2)', fontSize: 13 }}>{[m.founder, m.region, groupName].filter(Boolean).join(' · ')}</div>
					{m.notionUrl && (
						<a className="btn ghost" href={m.notionUrl} target="_blank" rel="noopener noreferrer">
							Open in Notion <ExternalLink size={12} />
						</a>
					)}
				</div>

				<div className="card" style={{ padding: 'var(--space-4)', display: 'grid', gap: 12 }}>
					<div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
						<HealthTag member={m} />
						<ScoreBar member={m} width={260} />
					</div>
					{m.assessment && <div style={{ fontSize: 13 }}>{m.assessment}</div>}
					{m.assessmentBasis && <div style={{ fontSize: 12.5, color: 'var(--fg-2)', lineHeight: 1.5 }}>{m.assessmentBasis}</div>}
					<div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 8 }}>
						{POINT_META.map((p) => (
							<div key={p.key} style={{ borderTop: `2px solid ${p.color}`, paddingTop: 6 }}>
								<div className="co-stat-label">{p.label}</div>
								<div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 18 }}>{m.points[p.key] ?? 0}</div>
							</div>
						))}
					</div>
				</div>

				<div>
					<div style={label}>Engagement this membership year</div>
					<div className="grid-4">
						<Fact k="Core sessions" v={<>{ratio(m.coreAttended, m.coreHeld)} {m.coreAttendancePct !== null && <span style={{ color: 'var(--fg-muted)', fontWeight: 400 }}>({m.coreAttendancePct}%)</span>}</>} />
						<Fact k="Masterclasses" v={ratio(m.masterclassesAttended, m.masterclassesHeld)} />
						<Fact k="In-person" v={m.inPersonSummary ?? (m.inPersonAttended ?? '—')} />
						<Fact k="Missed in a row" v={m.consecutiveCoreMisses ?? '—'} />
					</div>
					<div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--fg-muted)' }}>
						Recent core sessions <SessionDots sessions={m.recentCore} />
						<span>{m.recentCore.map((s) => s.session).join(' · ')}</span>
					</div>
				</div>

				<div className="grid-4">
					<Fact k="Intros this year" v={<>{m.introsThisYear ?? 0}{m.introTarget !== null && <span style={{ color: 'var(--fg-muted)', fontWeight: 400 }}> / {m.introTarget} target</span>}</>} />
					<Fact k="Open intros" v={m.openIntros ?? 0} />
					<Fact k="Feature this year" v={m.currentYearFeature ?? '—'} />
					<Fact k="Member feature" v={m.memberFeature ?? 'Not verified'} />
				</div>

				<div className="grid-4">
					<Fact k="Renewal" v={<RenewalWhen iso={m.renewalDate} />} />
					<Fact k="Auto-renewal" v={m.autoRenewal === null ? '—' : m.autoRenewal ? 'Yes' : 'No'} />
					<Fact k="Member since" v={fmtDate(m.memberSince)} />
					<Fact k="Data as of" v={fmtDate(m.dataAsOf)} />
				</div>

				{(m.renewalNotes || m.notes) && (
					<div style={{ display: 'grid', gap: 10 }}>
						{m.renewalNotes && <div><div style={label}>Renewal data notes</div><div style={{ fontSize: 12.5, lineHeight: 1.55, color: 'var(--fg-2)' }}>{m.renewalNotes}</div></div>}
						{m.notes && <div><div style={label}>Notes</div><div style={{ fontSize: 12.5, lineHeight: 1.55, color: 'var(--fg-2)' }}>{m.notes}</div></div>}
					</div>
				)}
			</div>
		</Modal>
	);
}
