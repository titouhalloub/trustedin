import type { Lang } from '@/lib/shareI18n';

const accept = {
  en: {
    missingToken: 'This invitation link is missing its token.', loadFail: 'This invitation could not be loaded.', submitFail: 'Could not submit your response.',
    confirmEmail: 'Check your email to confirm your account. Your confirmation will be linked to it automatically.', authFail: 'Could not authenticate.',
    linked: (n: number, credits: number) => `Your ${n} confirmation${n === 1 ? '' : 's'} ${n === 1 ? 'is' : 'are'} now linked to your account${credits ? ` and ${credits} credits were added` : ''}.`,
    entry: 'Professional profile entry', title: 'Professional verification request',
    intro: 'No account needed. Review the claim and confirm it only if you can genuinely vouch for it. Opening this link does not verify anything by itself.',
    asks: (name: string) => `${name} asks you to verify:`, sentTo: (email: string) => `Invitation sent to ${email}`,
    confirmed: 'Verification confirmed', declined: 'Request declined', thanks: 'Thank you for helping make professional claims more trustworthy.',
    earned: (n: number) => `You earned ${n} credits.`, fullStatus: 'Want full verifier status? (optional)',
    createAccountText: (email: string, credit: number) => `Create a free Trustedin account with ${email}. Your confirmation is linked to it, you collect ${credit} credits, and your own confirmations carry more weight.`,
    password: 'Password', createFree: 'Create free account', signIn: 'Sign in', already: 'Already a member?', newTo: 'New to Trustedin?', createAccount: 'Create an account', continue: 'Continue to Trustedin',
    yourName: 'Your full name', yourRole: (name: string) => `Your role and how you know ${name} (optional)`, rolePlaceholder: 'e.g. HR manager at the company; direct manager',
    confirm: 'I confirm this claim', cannot: "I can't verify this claim",
  },
  fr: {
    missingToken: "Il manque le jeton dans ce lien d'invitation.", loadFail: "Impossible de charger cette invitation.", submitFail: "Impossible d'envoyer votre réponse.",
    confirmEmail: 'Consultez votre e-mail pour confirmer votre compte. Votre confirmation y sera rattachée automatiquement.', authFail: "Échec de l'authentification.",
    linked: (n: number, credits: number) => `${n === 1 ? 'Votre confirmation est maintenant rattachée' : `Vos ${n} confirmations sont maintenant rattachées`} à votre compte${credits ? ` et ${credits} crédits ont été ajoutés` : ''}.`,
    entry: 'Élément du profil professionnel', title: 'Demande de vérification professionnelle',
    intro: "Aucun compte nécessaire. Examinez l'information et ne la confirmez que si vous pouvez réellement en témoigner. Ouvrir ce lien ne vérifie rien à lui seul.",
    asks: (name: string) => `${name} vous demande de vérifier :`, sentTo: (email: string) => `Invitation envoyée à ${email}`,
    confirmed: 'Vérification confirmée', declined: 'Demande refusée', thanks: 'Merci de contribuer à rendre les informations professionnelles plus fiables.',
    earned: (n: number) => `Vous avez gagné ${n} crédits.`, fullStatus: 'Envie du statut de vérificateur complet ? (facultatif)',
    createAccountText: (email: string, credit: number) => `Créez un compte Trustedin gratuit avec ${email}. Votre confirmation y sera rattachée, vous gagnez ${credit} crédits et vos propres confirmations auront plus de poids.`,
    password: 'Mot de passe', createFree: 'Créer un compte gratuit', signIn: 'Se connecter', already: 'Déjà membre ?', newTo: 'Nouveau sur Trustedin ?', createAccount: 'Créer un compte', continue: 'Continuer vers Trustedin',
    yourName: 'Votre nom complet', yourRole: (name: string) => `Votre fonction et comment vous connaissez ${name} (facultatif)`, rolePlaceholder: "ex. responsable RH de l'entreprise ; supérieur direct",
    confirm: 'Je confirme cette information', cannot: 'Je ne peux pas vérifier cette information',
  },
};
export const acceptT = (l: Lang) => accept[l];

const trust = {
  en: {
    confirmed: 'Confirmed', pending: 'Pending review', notApproved: 'Not approved', notVerified: 'Not verified', selfReported: 'self-reported', dateNA: 'Date unavailable',
    loading: 'Loading Trust Dossier…', signInTitle: 'Sign in to view your Trust Dossier', unavailable: 'Trust Dossier unavailable', noData: 'No dossier data was returned.', loadFail: 'Could not load Trust Dossier.',
    kicker: 'Trustedin · Evidence dossier', yourDossier: 'Your Trust Dossier', transparent: 'A transparent view of available evidence. A claim is not independently confirmed unless a verification record says so.',
    storedScore: 'Trust Score', scale: 'Scale: 0–1000, not a percentage', noBadge: 'No badge recorded',
    capped: 'Verify your identity to go above 399 points.', calculatedOn: 'Calculated on',
    identity: 'Identity verification', diditOk: 'A Didit verification submission is marked approved.', someOk: 'At least one submitted verification is marked approved.', noIdentity: 'No approved identity evidence was found in the available verification records.',
    latest: 'Latest submission:', legacy: 'The profile has a legacy verified flag, but no matching approved submission was found. It is not treated as independent evidence here.',
    connected: 'Connected accounts', followers: 'Followers', repos: 'Public repositories', synced: 'Last synced:', providerNote: 'Metrics are provider-reported; they do not independently prove skill or code quality.',
    noGithub: 'No connected GitHub account record found.', linkedin: 'LinkedIn: no connected-account evidence is available in the inspected live schema, so no LinkedIn score is shown.',
    history: 'Verification history', submissionDefault: 'Verification submission', submitted: 'Submitted', reviewed: 'Reviewed', noSubmissions: 'No verification submissions recorded.',
    profRequests: 'Professional verification requests', received: 'Received', sent: 'Sent',
    experience: 'Professional experience', present: 'Present', noExperience: 'No experience records found.', selfNote: 'Items without an approved related verification remain self-reported.',
    education: 'Education', noEducation: 'No education records found.', skills: 'Skills', noSkills: 'No skills listed.', scoreHistory: 'Score history', scoreUpdate: 'Score update', newScore: 'New score:', noHistory: 'No score history recorded.',
    standardLabel: 'Evidence standard:', standard: 'connected-account metrics are provider-reported; experience, education and skills are self-reported unless a matching approved professional verification exists; identity confirmation is shown only when an approved verification submission exists. No LinkedIn score, invented endorsement total, or fabricated activity score is included.',
  },
  fr: {
    confirmed: 'Confirmé', pending: 'En cours de revue', notApproved: 'Non approuvé', notVerified: 'Non vérifié', selfReported: 'déclaré', dateNA: 'Date indisponible',
    loading: 'Chargement du dossier de confiance…', signInTitle: 'Connectez-vous pour voir votre dossier de confiance', unavailable: 'Dossier de confiance indisponible', noData: "Aucune donnée de dossier n'a été renvoyée.", loadFail: 'Impossible de charger le dossier de confiance.',
    kicker: 'Trustedin · Dossier de preuves', yourDossier: 'Votre dossier de confiance', transparent: "Une vue transparente des preuves disponibles. Une information n'est confirmée de façon indépendante que si un enregistrement de vérification le indique.",
    storedScore: 'Score de confiance', scale: 'Échelle : 0–1000, pas un pourcentage', noBadge: 'Aucun badge enregistré',
    capped: "Vérifiez votre identité pour dépasser 399 points.", calculatedOn: 'Calculé le',
    identity: "Vérification d'identité", diditOk: 'Une vérification Didit soumise est marquée comme approuvée.', someOk: 'Au moins une vérification soumise est marquée comme approuvée.', noIdentity: "Aucune preuve d'identité approuvée n'a été trouvée dans les enregistrements disponibles.",
    latest: 'Dernière soumission :', legacy: "Le profil porte un ancien indicateur « vérifié », mais aucune soumission approuvée correspondante n'a été trouvée. Il n'est pas considéré ici comme une preuve indépendante.",
    connected: 'Comptes connectés', followers: 'Abonnés', repos: 'Dépôts publics', synced: 'Dernière synchronisation :', providerNote: 'Ces chiffres sont fournis par le service ; ils ne prouvent pas à eux seuls les compétences ni la qualité du code.',
    noGithub: 'Aucun compte GitHub connecté.', linkedin: "LinkedIn : aucune preuve de compte connecté n'est disponible dans le schéma inspecté, donc aucun score LinkedIn n'est affiché.",
    history: 'Historique des vérifications', submissionDefault: 'Soumission de vérification', submitted: 'Soumise le', reviewed: 'Revue le', noSubmissions: 'Aucune soumission de vérification enregistrée.',
    profRequests: 'Demandes de vérification professionnelle', received: 'Reçue', sent: 'Envoyée',
    experience: 'Expérience professionnelle', present: "Aujourd'hui", noExperience: "Aucune expérience enregistrée.", selfNote: "Les éléments sans vérification approuvée associée restent déclaratifs.",
    education: 'Formation', noEducation: 'Aucune formation enregistrée.', skills: 'Compétences', noSkills: 'Aucune compétence indiquée.', scoreHistory: 'Historique du score', scoreUpdate: 'Mise à jour du score', newScore: 'Nouveau score :', noHistory: 'Aucun historique de score.',
    standardLabel: 'Norme de preuve :', standard: "les chiffres des comptes connectés sont fournis par le service ; l'expérience, la formation et les compétences sont déclaratives sauf s'il existe une vérification professionnelle approuvée correspondante ; l'identité n'est confirmée que s'il existe une soumission de vérification approuvée. Aucun score LinkedIn, total d'avis inventé ou score d'activité fabriqué n'est inclus.",
  },
};
export const trustT = (l: Lang) => trust[l];
