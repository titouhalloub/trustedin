-- A starter list of skills, levels and roles in English, French and Arabic, so the platform works before the full
-- ESCO list is imported (scripts/import-esco.mjs). First job family: French and English customer support.
-- Each line: slug | kind | half-life in months | English | French | Arabic | other names, separated by commas
do $seed$
declare line text; f text[]; v uuid; extra text;
begin
  foreach line in array string_to_array($list$
french|language|60|French|Français|الفرنسية|langue française,اللغة الفرنسية,frances
english|language|60|English|Anglais|الإنجليزية|langue anglaise,اللغة الإنجليزية,انجليزي
arabic|language|60|Arabic|Arabe|العربية|langue arabe,اللغة العربية,arabic language
spanish|language|60|Spanish|Espagnol|الإسبانية|اللغة الإسبانية
german|language|60|German|Allemand|الألمانية|اللغة الألمانية
italian|language|60|Italian|Italien|الإيطالية|اللغة الإيطالية
tamazight|language|60|Tamazight|Tamazight|الأمازيغية|berber,kabyle
customer-service|skill|48|Customer support|Service client|خدمة العملاء|customer service,support client,relation client,خدمة الزبائن,دعم العملاء,client service
complaint-handling|skill|48|Complaint handling|Traitement des réclamations|معالجة الشكاوى|complaints,gestion des réclamations,conflict resolution
phone-support|skill|48|Phone support|Assistance téléphonique|الدعم الهاتفي|call center,call centre,centre d'appels,telephone support,مركز اتصال
chat-support|skill|36|Chat and email support|Assistance par chat et e-mail|الدعم عبر المحادثة والبريد|live chat,email support,support par chat
active-listening|skill|60|Active listening|Écoute active|الاستماع الفعال|listening
written-communication|skill|60|Written communication|Communication écrite|التواصل الكتابي|business writing,rédaction professionnelle
crm|tool|24|CRM software|Logiciel CRM|برامج إدارة علاقات العملاء|crm,customer relationship management,gestion de la relation client,salesforce,hubspot
ticketing|tool|24|Ticketing tools|Outils de gestion de tickets|أدوات إدارة التذاكر|zendesk,freshdesk,helpdesk,ticketing system
product-knowledge|knowledge|12|Product knowledge|Connaissance du produit|معرفة المنتج|
first-line-technical-support|skill|24|First-line technical support|Support technique niveau 1|الدعم الفني من المستوى الأول|technical support,it support,support technique,دعم فني
quality-monitoring|skill|36|Call quality monitoring|Contrôle qualité des appels|مراقبة جودة المكالمات|quality assurance calls
team-leadership|skill|48|Team leadership|Encadrement d'équipe|قيادة الفريق|team management,leadership,management d'équipe,إدارة الفريق
coaching|skill|48|Coaching|Coaching|التوجيه|mentoring,mentorat
workforce-scheduling|skill|36|Shift planning|Planification des équipes|تخطيط الورديات|workforce management,wfm,scheduling
time-management|skill|60|Time management|Gestion du temps|إدارة الوقت|organisation
problem-solving|skill|60|Problem solving|Résolution de problèmes|حل المشكلات|troubleshooting
teamwork|skill|60|Teamwork|Travail d'équipe|العمل الجماعي|collaboration
prospecting|skill|36|Sales prospecting|Prospection commerciale|البحث عن عملاء محتملين|prospecting,lead generation,prospection
cold-calling|skill|36|Cold calling|Démarchage téléphonique|الاتصال البارد|telemarketing,téléprospection
negotiation|skill|60|Negotiation|Négociation|التفاوض|négociation commerciale
b2b-sales|skill|48|B2B sales|Vente B2B|المبيعات بين الشركات|sales,vente,مبيعات,b2b
data-entry|skill|36|Data entry|Saisie de données|إدخال البيانات|saisie
excel|tool|24|Microsoft Excel|Microsoft Excel|مايكروسوفت إكسل|excel,ms excel,إكسل,اكسل,spreadsheets,tableur
invoicing|skill|36|Invoicing|Facturation|إعداد الفواتير|billing
accounting|knowledge|48|Accounting|Comptabilité|المحاسبة|bookkeeping,محاسبة
administration|skill|48|Office administration|Administration de bureau|الإدارة المكتبية|administration,back office,secrétariat
order-processing|skill|36|Order processing|Traitement des commandes|معالجة الطلبات|
reporting|skill|36|Reporting|Reporting|إعداد التقارير|rapports
data-protection|knowledge|24|Personal data protection|Protection des données personnelles|حماية البيانات الشخصية|gdpr,rgpd,data privacy
recruitment|skill|48|Recruitment|Recrutement|التوظيف|recruiting,talent acquisition,توظيف
training-delivery|skill|48|Training delivery|Animation de formations|تقديم التدريب|training,formation,trainer
project-management|skill|48|Project management|Gestion de projet|إدارة المشاريع|chef de projet
digital-marketing|skill|24|Digital marketing|Marketing digital|التسويق الرقمي|online marketing,marketing numérique
javascript|tool|30|JavaScript|JavaScript|جافا سكريبت|js,ecmascript
typescript|tool|30|TypeScript|TypeScript|تايب سكريبت|ts
java|tool|36|Java|Java|جافا|
python|tool|30|Python|Python|بايثون|py,python3
sql|tool|48|SQL|SQL|لغة SQL|structured query language
react|tool|24|React|React|رياكت|reactjs,react.js
nodejs|tool|24|Node.js|Node.js|نود جي إس|node,nodejs
postgresql|tool|30|PostgreSQL|PostgreSQL|بوستجريسكيول|postgres,psql
docker|tool|24|Docker|Docker|دوكر|
git|tool|36|Git|Git|جيت|github,version control
api-design|skill|30|API design|Conception d'API|تصميم واجهات برمجية|rest api,rest apis,restful
software-testing|skill|36|Software testing|Tests logiciels|اختبار البرمجيات|qa,quality assurance,test automation
ux-design|skill|36|User experience design|Conception UX|تصميم تجربة المستخدم|ux design,ux,ui/ux
figma|tool|24|Figma|Figma|فيجما|
data-analysis|skill|30|Data analysis|Analyse de données|تحليل البيانات|data analytics,analyse des données
power-bi|tool|24|Power BI|Power BI|باور بي آي|powerbi
machine-learning|knowledge|24|Machine learning|Apprentissage automatique|تعلم الآلة|ml
cybersecurity|knowledge|24|Cybersecurity|Cybersécurité|الأمن السيبراني|information security,sécurité informatique
$list$, E'\n') loop
    if btrim(line) = '' then continue; end if;
    f := string_to_array(btrim(line, E' \r'), '|');
    insert into public.skill_nodes (slug, kind, half_life_months) values (f[1], f[2], f[3]::int) on conflict (slug) do nothing;
    select id into v from public.skill_nodes where slug = f[1];
    insert into public.skill_labels (skill_id, lang, label, preferred) values (v, 'en', f[4], true), (v, 'fr', f[5], true), (v, 'ar', f[6], true) on conflict do nothing;
    foreach extra in array string_to_array(coalesce(f[7], ''), ',') loop
      if btrim(extra) <> '' then
        insert into public.skill_labels (skill_id, lang, label) values (v, case when ascii(extra) between 1536 and 1791 then 'ar' else 'en' end, btrim(extra)) on conflict do nothing;
      end if;
    end loop;
  end loop;

  -- from | to | kind | weight. "needed_before": learn the first before the second. "similar": gives part of the credit.
  foreach line in array string_to_array('phone-support|customer-service|similar|0.7
chat-support|customer-service|similar|0.7
customer-service|complaint-handling|needed_before|1
customer-service|team-leadership|needed_before|0.5
complaint-handling|quality-monitoring|needed_before|0.7
prospecting|cold-calling|similar|0.6
cold-calling|b2b-sales|needed_before|0.7
data-entry|excel|similar|0.3
javascript|typescript|similar|0.7
javascript|react|needed_before|1
sql|postgresql|similar|0.7
sql|data-analysis|needed_before|0.7
excel|data-analysis|needed_before|0.5
coaching|training-delivery|similar|0.5
invoicing|accounting|similar|0.4
ticketing|crm|similar|0.5', E'\n') loop
    f := string_to_array(btrim(line, E' \r'), '|');
    insert into public.skill_edges (from_id, to_id, kind, weight, source)
    select a.id, b.id, f[3], f[4]::numeric, 'starter' from public.skill_nodes a, public.skill_nodes b where a.slug = f[1] and b.slug = f[2] on conflict do nothing;
  end loop;

  -- role | English | French | Arabic | family | skill:level:importance:must ...
  foreach line in array string_to_array($roles$
support-agent-fr-en|Customer support agent (French and English)|Conseiller client (français et anglais)|موظف خدمة عملاء (فرنسية وإنجليزية)|support|french:4:5:1 english:3:4:1 customer-service:3:5:1 active-listening:3:3:0 crm:2:3:0 ticketing:2:2:0 complaint-handling:2:3:0
support-senior|Senior support agent|Conseiller client senior|موظف خدمة عملاء أول|support|french:4:5:1 english:4:4:0 customer-service:4:5:1 complaint-handling:4:4:1 crm:3:3:0 coaching:2:2:0
support-team-lead|Support team lead|Superviseur service client|قائد فريق خدمة العملاء|support|customer-service:4:4:1 team-leadership:3:5:1 coaching:3:4:0 quality-monitoring:3:4:0 workforce-scheduling:2:3:0 reporting:3:3:0 french:4:4:0
sales-development|Sales development representative|Chargé de prospection|مندوب تطوير مبيعات|sales|prospecting:3:5:1 cold-calling:3:4:0 negotiation:2:3:0 crm:2:3:0 english:3:4:0
back-office-assistant|Back-office assistant|Assistant administratif|مساعد إداري|backoffice|administration:3:5:1 data-entry:3:4:0 excel:3:4:0 invoicing:2:3:0 written-communication:3:3:0
web-developer|Web developer|Développeur web|مطور ويب|technical|javascript:4:5:1 react:3:4:0 git:3:3:0 sql:2:3:0 api-design:2:3:0 software-testing:2:2:0
data-analyst|Data analyst|Analyste de données|محلل بيانات|technical|data-analysis:4:5:1 sql:3:5:1 excel:3:3:0 power-bi:3:3:0 reporting:3:3:0
recruiter|Recruiter|Chargé de recrutement|مسؤول توظيف|people|recruitment:3:5:1 active-listening:3:3:0 written-communication:3:3:0 data-protection:2:3:0
$roles$, E'\n') loop
    if btrim(line) = '' then continue; end if;
    f := string_to_array(btrim(line, E' \r'), '|');
    insert into public.role_profiles (slug, name, name_fr, name_ar, family)
    select f[1], f[2], f[3], f[4], f[5] where not exists (select 1 from public.role_profiles where slug = f[1] and organization_id is null);
    insert into public.role_requirements (role_profile_id, skill_id, min_level, importance, must_have)
    select r.id, n.id, split_part(x, ':', 2)::numeric, split_part(x, ':', 3)::smallint, split_part(x, ':', 4) = '1'
      from public.role_profiles r, unnest(string_to_array(f[6], ' ')) x join public.skill_nodes n on n.slug = split_part(x, ':', 1)
     where r.slug = f[1] and r.organization_id is null on conflict do nothing;
  end loop;

  foreach line in array string_to_array($levels$
skill|0|No experience yet|Pas encore d'expérience|لا توجد خبرة بعد
skill|1|Knows the basics and needs step-by-step help|Connaît les bases, a besoin d'aide à chaque étape|يعرف الأساسيات ويحتاج إلى مساعدة في كل خطوة
skill|2|Does simple tasks with some help|Réalise des tâches simples avec un peu d'aide|ينجز المهام البسيطة ببعض المساعدة
skill|3|Works alone on normal tasks|Travaille seul sur les tâches courantes|يعمل بمفرده في المهام المعتادة
skill|4|Handles difficult cases and helps others|Traite les cas difficiles et aide les autres|يتعامل مع الحالات الصعبة ويساعد الآخرين
skill|5|Sets the way others work|Définit les méthodes de travail des autres|يحدد أسلوب عمل الآخرين
language|0|Cannot use the language yet|N'utilise pas encore la langue|لا يستخدم اللغة بعد
language|1|A1: very simple phrases|A1 : phrases très simples|A1: عبارات بسيطة جدا
language|2|A2: everyday topics|A2 : sujets du quotidien|A2: مواضيع يومية
language|3|B1: most work situations|B1 : la plupart des situations de travail|B1: أغلب مواقف العمل
language|4|B2: fluent with clients|B2 : à l'aise avec les clients|B2: بطلاقة مع العملاء
language|5|C1 or higher: complex topics with ease|C1 ou plus : sujets complexes avec aisance|C1 فأعلى: مواضيع معقدة بسهولة
$levels$, E'\n') loop
    if btrim(line) = '' then continue; end if;
    f := string_to_array(btrim(line, E' \r'), '|');
    insert into public.skill_level_guides (kind, level, lang, description) values (f[1], f[2]::smallint, 'en', f[3]), (f[1], f[2]::smallint, 'fr', f[4]), (f[1], f[2]::smallint, 'ar', f[5]) on conflict do nothing;
  end loop;
end $seed$;
