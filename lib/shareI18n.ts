export type Lang = 'en' | 'fr' | 'ar';
export const SHARE_LANGS: [Lang, string][] = [['en', 'English'], ['fr', 'Français'], ['ar', 'العربية']];
export const parseLang = (v: unknown, fallback: Lang = 'en'): Lang => (v === 'fr' || v === 'en' || v === 'ar' ? v : fallback);

const T = {
  en: {
    verifiedProfile: 'Verified profile', identity: 'Identity verified', references: (n: number) => `${n} reference${n === 1 ? '' : 's'}`,
    credentials: 'Assessed credentials', assessedBy: 'assessed by', experience: 'Experience', education: 'Education', skills: 'Skills',
    present: 'Present', confirmedEmployer: 'Confirmed by', confirmedPlacement: 'Confirmed placement', confirmedMember: 'Confirmed by a verified member',
    confirmedEmail: 'Confirmed by email', contact: (o: string) => `Contact ${o}`, poweredBy: 'Verification by Trustedin', notFound: 'This link is not valid or has expired.',
    trust: 'Trust score',
  },
  fr: {
    verifiedProfile: 'Profil vérifié', identity: 'Identité vérifiée', references: (n: number) => `${n} référence${n === 1 ? '' : 's'}`,
    credentials: 'Compétences évaluées', assessedBy: 'évalué par', experience: 'Expériences', education: 'Formation', skills: 'Compétences',
    present: "Aujourd'hui", confirmedEmployer: 'Confirmé par', confirmedPlacement: 'Placement confirmé', confirmedMember: 'Confirmé par un membre vérifié',
    confirmedEmail: 'Confirmé par e-mail', contact: (o: string) => `Contacter ${o}`, poweredBy: 'Vérification par Trustedin', notFound: "Ce lien n'est pas valide ou a expiré.",
    trust: 'Score de confiance',
  },
  ar: {
    verifiedProfile: 'ملف موثّق', identity: 'الهوية مؤكدة', references: (n: number) => `التوصيات: ${n}`,
    credentials: 'مهارات مُقيَّمة', assessedBy: 'تقييم', experience: 'الخبرة', education: 'التعليم', skills: 'المهارات',
    present: 'الآن', confirmedEmployer: 'أكده', confirmedPlacement: 'توظيف مؤكد', confirmedMember: 'أكده عضو موثّق',
    confirmedEmail: 'تم التأكيد بالبريد الإلكتروني', contact: (o: string) => `تواصل مع ${o}`, poweredBy: 'التحقق من Trustedin', notFound: 'هذا الرابط غير صالح أو انتهت صلاحيته.',
    trust: 'درجة الثقة',
  },
};
export const t = (lang: Lang) => T[lang];
