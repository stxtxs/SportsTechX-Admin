'use client';

/**
 * Playmakers · member renewals. Read-only view of the Notion Members Database
 * (GET /api/admin/playmakers/renewals): who renews when, how healthy each
 * member's year has been, and what is driving the score. Notion is the source
 * of truth; edits happen there.
 */
import { useMemo, useState } from 'react';
import useSWR from 'swr';
import { ExternalLink, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { AsyncState, PageHeader, Section, StatCard } from '@/components/atoms';
import { api } from '@/lib/api';
import { HealthStrip, PointsMix, RunwayChart, ScoreHistogram } from '@/components/playmakers/charts';
import { MembersTable } from '@/components/playmakers/members-table';
import { MemberDetail } from '@/components/playmakers/member-detail';
import { HEALTH_META, daysUntil, fmtDate, kpis, pointsMix, renewalRunway, scoreHistogram } from '@/components/playmakers/model';
import type { PlaymakersMember, PlaymakersRenewalsResponse, RenewalHealth } from '@/components/playmakers/types';

const PATH = '/api/admin/playmakers/renewals';
const DUE_WINDOWS = [{ key: 'all', label: 'Any date' }, { key: '30', label: 'Due ≤ 30 days' }, { key: '90', label: 'Due ≤ 90 days' }] as const;
type DueWindow = (typeof DUE_WINDOWS)[number]['key'];

function SetupNotice({ data }: { data: PlaymakersRenewalsResponse }) {
	const steps = data.status === 'no_access'
		? ['Open the PLAYMAKERS – Sports Tech Founders Network page in Notion (needs Full access).', '“…” → Connections → Add connection → Atlas Admin – Playmakers → Confirm.', 'Come back here and press Refresh.']
		: data.status === 'not_configured'
			? ['Add NOTION_PLAYMAKERS_KEY (the Atlas Admin – Playmakers token) to the server environment.', 'Restart the server, then press Refresh.']
			: ['Press Refresh in a minute. If it keeps failing, check the server logs.'];
	return (
		<div className="card" style={{ padding: 'var(--space-5)', display: 'grid', gap: 10, borderTop: '3px solid var(--accent)' }}>
			<div style={{ fontWeight: 700 }}>{data.status === 'error' ? 'Notion could not be reached' : 'Connect Notion to see renewals'}</div>
			{data.message && <div style={{ color: 'var(--fg-2)', fontSize: 13 }}>{data.message}</div>}
			<ol style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.7 }}>{steps.map((s) => <li key={s}>{s}</li>)}</ol>
		</div>
	);
}

export default function PlaymakersRenewalsPage() {
	const { data, error, isLoading, mutate } = useSWR<PlaymakersRenewalsResponse>(PATH, { dedupingInterval: 60_000, revalidateOnFocus: false });
	const [refreshing, setRefreshing] = useState(false);
	const [health, setHealth] = useState<RenewalHealth | null>(null);
	const [region, setRegion] = useState('');
	const [group, setGroup] = useState('');
	const [due, setDue] = useState<DueWindow>('all');
	const [q, setQ] = useState('');
	const [open, setOpen] = useState<PlaymakersMember | null>(null);

	const members = useMemo(() => data?.members ?? [], [data]);
	const groupNames = useMemo(() => new Map((data?.coreGroups ?? []).map((g) => [g.id, g.name])), [data]);
	const groupName = (m: PlaymakersMember): string | null => m.coreGroupIds.map((id) => groupNames.get(id)).filter(Boolean).join(', ') || null;
	const regions = useMemo(() => [...new Set(members.map((m) => m.region).filter((r): r is string => !!r))].sort(), [members]);

	const k = useMemo(() => kpis(members), [members]);
	const runway = useMemo(() => renewalRunway(members), [members]);
	const histogram = useMemo(() => scoreHistogram(members), [members]);
	const mix = useMemo(() => pointsMix(members), [members]);

	const filtered = useMemo(() => {
		const needle = q.trim().toLowerCase();
		return members.filter((m) => {
			if (health && m.health !== health) return false;
			if (region && m.region !== region) return false;
			if (group && !m.coreGroupIds.includes(group)) return false;
			if (due !== 'all') {
				const d = daysUntil(m.renewalDate);
				if (d === null || d < 0 || d > Number(due)) return false;
			}
			return !needle || `${m.startup} ${m.founder ?? ''}`.toLowerCase().includes(needle);
		});
	}, [members, health, region, group, due, q]);

	const refresh = async () => {
		setRefreshing(true);
		try {
			const fresh = await api<PlaymakersRenewalsResponse>('GET', `${PATH}?refresh=1`);
			await mutate(fresh, { revalidate: false });
			toast.success(fresh.status === 'ok' ? `Read ${fresh.members.length} members from Notion` : 'Notion is not connected yet');
		} catch (e) {
			toast.error(e instanceof Error ? e.message : 'Refresh failed');
		} finally {
			setRefreshing(false);
		}
	};

	const ok = data?.status === 'ok';
	const filtersOn = !!(health || region || group || due !== 'all' || q);
	const kicker = ok
		? `Playmakers · scores as of ${fmtDate(data.dataAsOf)} · read ${data.fetchedAt ? new Date(data.fetchedAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : '—'}`
		: 'Playmakers';

	return (
		<div>
			<PageHeader
				kicker={kicker}
				title="Member renewals"
				subtitle="Paid, active Playmakers members: renewal health, what is driving each score, and who renews next. Read live from Notion; edit there."
				action={(
					<div style={{ display: 'flex', gap: 8 }}>
						{data?.notionUrl && <a className="btn ghost" href={data.notionUrl} target="_blank" rel="noopener noreferrer">Open in Notion <ExternalLink size={12} /></a>}
						<button className="btn" onClick={() => void refresh()} disabled={refreshing}>
							<RefreshCw size={13} /> {refreshing ? 'Refreshing…' : 'Refresh'}
						</button>
					</div>
				)}
			/>

			<AsyncState loading={isLoading} error={error} onRetry={() => void mutate()}>
				{data && !ok && <SetupNotice data={data} />}
				{ok && (
					<>
						<div className="grid-4" style={{ marginBottom: 'var(--space-4)' }}>
							<StatCard label="Active members" value={k.total} sub={k.avgScore !== null ? `Average score ${k.avgScore}` : undefined} />
							<StatCard label="At risk (red + yellow)" value={k.byHealth.red + k.byHealth.yellow} tone="rose"
								sub={`${k.byHealth.red} red · ${k.byHealth.yellow} yellow`} />
							<StatCard label="Renewing in 90 days" value={k.due90} tone="amber"
								sub={k.due90 ? `${k.atRiskDue90} at risk · ${k.due30} within 30 days` : 'None in the next 90 days'} urgent={k.atRiskDue90 > 0} />
							<StatCard label="On auto-renewal" value={k.autoRenew} tone="green"
								sub={k.total ? `${Math.round((k.autoRenew / k.total) * 100)}% of members` : undefined} />
						</div>

						<div className="card" style={{ padding: 'var(--space-4)', marginBottom: 'var(--space-4)' }}>
							<div className="co-stat-label" style={{ marginBottom: 10 }}>Renewal health · click a colour to filter the table</div>
							<HealthStrip counts={k.byHealth} total={k.total} active={health} onPick={setHealth} />
						</div>

						<div style={{ marginBottom: 'var(--space-4)' }}>
							<Section title="Renewal runway" meta={`next ${runway.buckets.length} months${runway.later ? ` · ${runway.later} later` : ''}${runway.overdue ? ` · ${runway.overdue} overdue` : ''}${runway.undated ? ` · ${runway.undated} without a date` : ''}`}>
								<RunwayChart buckets={runway.buckets} />
							</Section>
						</div>

						<div className="grid-2" style={{ marginBottom: 'var(--space-4)' }}>
							<Section title="Score distribution" meta={histogram.unscored ? `scored members · ${histogram.unscored} onboarding or unscored left out` : 'members per 10 points'}>
								<ScoreHistogram buckets={histogram.buckets} />
							</Section>
							<Section title="What drives the score" meta="average points by health" center>
								{mix.length ? <PointsMix rows={mix} /> : <div style={{ color: 'var(--fg-muted)', fontSize: 13 }}>No scored members yet.</div>}
							</Section>
						</div>

						<Section title="Members" meta={`${filtered.length} of ${members.length} · most at risk first`} padded={false}
							action={filtersOn ? <button className="btn ghost" onClick={() => { setHealth(null); setRegion(''); setGroup(''); setDue('all'); setQ(''); }}>Clear filters</button> : undefined}>
							<div className="filter-bar" style={{ padding: '12px var(--space-4)', borderBottom: '1px solid var(--border)', flexWrap: 'wrap' }}>
								<input className="search-input" placeholder="Search startup or founder" value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 220 }} />
								{(['red', 'yellow', 'green', 'onboarding'] as RenewalHealth[]).filter((h) => k.byHealth[h] > 0).map((h) => (
									<button key={h} className={`chip ${health === h ? 'on' : ''}`} onClick={() => setHealth(health === h ? null : h)}>
										{HEALTH_META[h].label} · {k.byHealth[h]}
									</button>
								))}
								{DUE_WINDOWS.map((w) => (
									<button key={w.key} className={`chip ${due === w.key ? 'on' : ''}`} onClick={() => setDue(w.key)}>{w.label}</button>
								))}
								{regions.length > 1 && (
									<select className="search-input" value={region} onChange={(e) => setRegion(e.target.value)} aria-label="Region">
										<option value="">All regions</option>
										{regions.map((r) => <option key={r} value={r}>{r}</option>)}
									</select>
								)}
								{(data.coreGroups.length > 1) && (
									<select className="search-input" value={group} onChange={(e) => setGroup(e.target.value)} aria-label="Core group">
										<option value="">All core groups</option>
										{data.coreGroups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
									</select>
								)}
							</div>
							{filtered.length
								? <MembersTable members={filtered} groupName={groupName} onOpen={setOpen} resetKey={`${health}|${region}|${group}|${due}|${q}`} />
								: <div style={{ padding: 'var(--space-5)', textAlign: 'center', color: 'var(--fg-muted)', fontSize: 13 }}>No members match these filters.</div>}
						</Section>

					</>
				)}
			</AsyncState>

			{open && <MemberDetail member={open} groupName={groupName(open)} onClose={() => setOpen(null)} />}
		</div>
	);
}
