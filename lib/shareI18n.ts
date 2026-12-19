export type Lang = 'en' | 'fr';
export const parseLang = (v: unknown, fallback: Lang = 'en'): Lang => (v === 'fr' || v === 'en' ? v : fallback);

const T = {
  en: {
    verifiedProfile: 'Verified profile', identity: 'Identity verified', references: (n: number) => `${n} reference${n === 1 ? '' : 's'}`,
    credentials: 'Assessed credentials', assessedBy: 'assessed by', experience: 'Experience', education: 'Education', skills: 'Skills',
    present: 'Present', confirmedEmployer: 'Confirmed by', confirmedPlacement: 'Confirmed placement', confirmedMember: 'Confirmed by a verified member',
    confirmedEmail: 'Confirmed by email', contact: (o: string) => `Contact ${o}`, poweredBy: 'Verification by TrustedIn', notFound: 'This link is not valid or has expired.',
    trust: 'Trust score',
  },
  fr: {
    verifiedProfile: 'Profil vérifié', identity: 'Identité vérifiée', references: (n: number) => `${n} référence${n === 1 ? '' : 's'}`,
    credentials: 'Compétences évaluées', assessedBy: 'évalué par', experience: 'Expériences', education: 'Formation', skills: 'Compétences',
    present: "Aujourd'hui", confirmedEmployer: 'Confirmé par', confirmedPlacement: 'Placement confirmé', confirmedMember: 'Confirmé par un membre vérifié',
    confirmedEmail: 'Confirmé par e-mail', contact: (o: string) => `Contacter ${o}`, poweredBy: 'Vérification par TrustedIn', notFound: "Ce lien n'est pas valide ou a expiré.",
    trust: 'Score de confiance',
  },
};
export const t = (lang: Lang) => T[lang];
