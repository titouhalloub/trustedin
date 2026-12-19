// Ready-made role searches for outsourcing / BPO teams. Language is a key criterion:
// it carries real weight and a candidate who does not speak it is held below the match threshold.
export type RoleTemplate = { id: string; label: string; blurb: string; criteria: { skills: string[]; keywords: string[]; min_years: number } };

export const ROLE_TEMPLATES: RoleTemplate[] = [
  { id: 'sales', label: 'Sales (SDR / BDR)', blurb: 'Prospecting, cold calling and booking meetings',
    criteria: { skills: ['crm', 'prospecting', 'cold calling'], keywords: ['sdr', 'bdr', 'sales', 'lead generation', 'b2b', 'appointment setting'], min_years: 1 } },
  { id: 'support', label: 'Customer support / CS', blurb: 'Tickets, chat and phone support, after-sales',
    criteria: { skills: ['customer support', 'zendesk', 'crm'], keywords: ['customer service', 'helpdesk', 'ticket', 'chat support', 'after-sales', 'call center'], min_years: 1 } },
  { id: 'backoffice', label: 'Back-office / admin', blurb: 'Data entry, order processing, invoicing, reporting',
    criteria: { skills: ['excel', 'data entry', 'administration'], keywords: ['back office', 'invoicing', 'order processing', 'reporting', 'accounting'], min_years: 1 } },
  { id: 'technical', label: 'Technical / developer', blurb: 'Web and software developers',
    criteria: { skills: ['javascript', 'typescript', 'sql'], keywords: ['developer', 'software engineer', 'api', 'backend', 'frontend'], min_years: 2 } },
];

export const TEMPLATE_LANGUAGES = ['French', 'English', 'Arabic', 'Spanish', 'German'];

/** Criteria sent to smart_search_candidates: the chosen language is required and weighs 30 points. */
export function templateCriteria(t: RoleTemplate, language: string) {
  return { ...t.criteria, languages: [language], language_weight: 30, require_language: true };
}
