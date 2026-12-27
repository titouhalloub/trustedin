export const REPORT_TARGETS = ['profile', 'post', 'job', 'papo'] as const;
export type ReportTarget = (typeof REPORT_TARGETS)[number];

export const REPORT_REASONS = [
  { value: 'spam', label: 'Spam or advertising' },
  { value: 'fake', label: 'Fake person, claim or job' },
  { value: 'harassment', label: 'Harassment or hate' },
  { value: 'scam', label: 'Scam or fraud' },
  { value: 'other', label: 'Something else' },
] as const;
