import type { SupabaseClient } from '@supabase/supabase-js';

/** Only these prove who someone is. An approved job or degree document must not mark an identity as verified. */
export const IDENTITY_TYPES = ['identity', 'didit'];
export const SUBMISSION_TYPES = ['identity', 'experience', 'education'];

export type SubmissionStatus = 'pending' | 'approved' | 'rejected' | 'declined' | 'abandoned' | 'expired';
export type VerificationLevel = 'unverified' | 'pending' | 'verified';

/**
 * Decides a member's identity level after one of their submissions changes.
 * A verified member loses the level only when the submission that earned it is withdrawn and no other approved one is left.
 */
export function nextVerificationLevel({ current, previousStatus, newStatus, others }: {
  current: string | null | undefined;
  previousStatus: string;
  newStatus: SubmissionStatus;
  others: string[]; // statuses of the member's other identity submissions
}): VerificationLevel {
  if (newStatus === 'approved' || others.includes('approved')) return 'verified';
  if (current === 'verified' && previousStatus !== 'approved') return 'verified';
  if (newStatus === 'pending' || others.includes('pending')) return 'pending';
  return 'unverified';
}

/**
 * Statuses of the other submissions that still count. A Didit check that was only opened stays "pending" in the table
 * but nobody is reviewing it, so it must not keep the member from trying again.
 */
export function countingStatuses(rows: { status: string; verification_type?: string | null; provider_event_id?: string | null }[]): string[] {
  return rows.filter((row) => !(row.verification_type === 'didit' && row.status === 'pending' && !row.provider_event_id)).map((row) => row.status);
}

/** Recalculates and saves the member's level. Needs a service-role client. */
export async function applyIdentityOutcome(
  admin: SupabaseClient,
  submission: { id: string | number; user_id: string; status: string },
  newStatus: SubmissionStatus,
) {
  // Two decisions can arrive together. The level is saved only if it is still the one that was read, otherwise it is worked out again.
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const { data: profile, error: profileError } = await admin.from('profiles').select('verification_level').eq('id', submission.user_id).single();
    if (profileError) throw profileError;
    const { data: rows, error: rowsError } = await admin.from('verification_submissions')
      .select('status, verification_type, provider_event_id').eq('user_id', submission.user_id)
      .in('verification_type', IDENTITY_TYPES).neq('id', submission.id);
    if (rowsError) throw rowsError;
    const current = profile.verification_level;
    const level = nextVerificationLevel({ current, previousStatus: submission.status, newStatus, others: countingStatuses(rows || []) });
    if (level === current) return;
    const update = admin.from('profiles').update({ verification_level: level }).eq('id', submission.user_id);
    const { data: saved, error } = await (current === null ? update.is('verification_level', null) : update.eq('verification_level', current)).select('id');
    if (error) throw error;
    if (saved?.length) return;
  }
  throw new Error('The verification level kept changing.');
}

/** After the decision only the result and the day are kept (identity_checks), never the picture of the document. */
export async function removeIdentityDocument(admin: SupabaseClient, submission: { id: string | number; document_url: string | null }) {
  if (!submission.document_url) return;
  const { error } = await admin.storage.from('verification-documents').remove([submission.document_url]);
  // The address is kept when the file could not be removed, so it can still be found and removed later.
  if (error) { console.error('Identity document not removed:', error.message); return; }
  const { error: clearError } = await admin.from('verification_submissions').update({ document_url: null }).eq('id', submission.id);
  if (clearError) console.error('Identity document address not cleared:', clearError.message);
}

/** An admin's decision. The member and the document type come from the stored submission, never from the request. */
export async function reviewSubmission(
  admin: SupabaseClient,
  { submissionId, decision, notes, reviewerId }: { submissionId: string; decision: 'approved' | 'rejected'; notes?: unknown; reviewerId: string },
): Promise<{ status: number; body: { message?: string; error?: string } }> {
  const { data: submission, error } = await admin.from('verification_submissions')
    .select('id, user_id, status, verification_type, document_url').eq('id', submissionId).maybeSingle();
  if (error) throw error;
  if (!submission) return { status: 404, body: { error: 'Submission not found.' } };
  if (submission.user_id === reviewerId) return { status: 403, body: { error: 'Another admin must review your own submission.' } };

  // The status condition stops two admins from deciding the same submission.
  const { data: updated, error: updateError } = await admin.from('verification_submissions')
    .update({
      status: decision,
      reviewed_at: new Date().toISOString(),
      ...(decision === 'rejected' && typeof notes === 'string' && notes.trim() ? { notes: notes.trim().slice(0, 1000) } : {}),
    })
    .eq('id', submission.id).eq('status', 'pending').select('id');
  if (updateError) throw updateError;
  if (!updated?.length) return { status: 409, body: { error: 'This submission has already been reviewed.' } };

  if (IDENTITY_TYPES.includes(submission.verification_type)) {
    // Also when the level could not be saved. A file that could not be removed now is removed by the daily job.
    try { await applyIdentityOutcome(admin, submission, decision); } finally { await removeIdentityDocument(admin, submission); }
  }
  return { status: 200, body: { message: decision === 'approved' ? 'Verification approved.' : 'Verification rejected.' } };
}
