import type { AdminError } from '@/lib/admin-api/errors';

export type LeadFailure = { title: string; error: AdminError };
export type ReportFailure = (failure: LeadFailure | null) => void;
