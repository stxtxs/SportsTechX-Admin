/** Shapes returned by GET /api/admin/playmakers/renewals (server: modules/admin/playmakers). */

export type RenewalHealth = 'green' | 'yellow' | 'red' | 'onboarding' | 'unscored';

export interface RenewalPoints {
	core: number | null;
	masterclass: number | null;
	inPerson: number | null;
	intro: number | null;
	feature: number | null;
}

export interface PlaymakersMember {
	id: string;
	notionUrl: string | null;
	startup: string;
	founder: string | null;
	region: string | null;
	website: string | null;
	coreGroupIds: string[];
	memberSince: string | null;
	yearStart: string | null;
	renewalDate: string | null;
	dataAsOf: string | null;
	autoRenewal: boolean | null;
	health: RenewalHealth;
	assessedHealth: RenewalHealth;
	overridden: boolean;
	assessment: string | null;
	assessmentBasis: string | null;
	score: number | null;
	points: RenewalPoints;
	coreHeld: number | null;
	coreAttended: number | null;
	coreAttendancePct: number | null;
	consecutiveCoreMisses: number | null;
	recentCore: Array<{ session: string; attended: boolean }>;
	masterclassesHeld: number | null;
	masterclassesAttended: number | null;
	inPersonAttended: number | null;
	inPersonSummary: string | null;
	introsThisYear: number | null;
	introTarget: number | null;
	completedIntros: number | null;
	openIntros: number | null;
	currentYearFeature: string | null;
	memberFeature: string | null;
	renewalNotes: string | null;
	notes: string | null;
}

export interface PlaymakersRenewalsResponse {
	status: 'ok' | 'not_configured' | 'no_access' | 'error';
	message: string | null;
	notionUrl: string;
	fetchedAt: string | null;
	dataAsOf: string | null;
	members: PlaymakersMember[];
	coreGroups: Array<{ id: string; name: string }>;
}
