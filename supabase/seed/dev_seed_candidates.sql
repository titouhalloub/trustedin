-- DEV ONLY: 50 invented candidate profiles for testing search (no passwords, cannot log in).
-- Remove with:  delete from auth.users where email like 'seed.%@seed.trustedin.invalid';
do $seed$
declare
  arch text[] := array['Frontend Engineer','Backend Engineer','Full-Stack Developer','Data Scientist','DevOps Engineer','Mobile Developer','UI/UX Designer','QA Engineer','Product Manager','Cybersecurity Analyst','Blockchain Developer','Finance Analyst'];
  sk jsonb := '{
   "Frontend Engineer":["React","TypeScript","Next.js","CSS","JavaScript","Tailwind","Redux","Jest","Figma","Accessibility"],
   "Backend Engineer":["Node.js","Python","PostgreSQL","Docker","REST APIs","Redis","Go","Kubernetes","GraphQL","Microservices"],
   "Full-Stack Developer":["React","Node.js","TypeScript","PostgreSQL","Next.js","Supabase","Docker","Git","MongoDB","AWS"],
   "Data Scientist":["Python","Pandas","Machine Learning","SQL","TensorFlow","Statistics","scikit-learn","Data Visualization","NLP","Jupyter"],
   "DevOps Engineer":["AWS","Docker","Kubernetes","Terraform","CI/CD","Linux","Ansible","Prometheus","Bash","GitHub Actions"],
   "Mobile Developer":["Flutter","Dart","React Native","Kotlin","Swift","Firebase","Android","iOS","REST APIs","Git"],
   "UI/UX Designer":["Figma","User Research","Prototyping","Design Systems","Wireframing","Adobe XD","Usability Testing","Illustration","HTML","CSS"],
   "QA Engineer":["Selenium","Cypress","Test Automation","Jest","Postman","JIRA","Python","API Testing","CI/CD","Playwright"],
   "Product Manager":["Roadmapping","Agile","Scrum","User Stories","Analytics","Stakeholder Management","JIRA","A/B Testing","SQL","Market Research"],
   "Cybersecurity Analyst":["Network Security","Penetration Testing","SIEM","Linux","Python","OWASP","Incident Response","Wireshark","ISO 27001","Cryptography"],
   "Blockchain Developer":["Solidity","Ethereum","Web3.js","Hardhat","Smart Contracts","Rust","TypeScript","IPFS","DeFi","Node.js"],
   "Finance Analyst":["Excel","IFRS","Financial Reporting","Sage","Budgeting","Auditing","SAP","Power BI","Tax","Forecasting"]}'::jsonb;
  field jsonb := '{"Frontend Engineer":"Computer Science","Backend Engineer":"Software Engineering","Full-Stack Developer":"Computer Science","Data Scientist":"Data Science","DevOps Engineer":"Information Systems","Mobile Developer":"Computer Science","UI/UX Designer":"Graphic Design","QA Engineer":"Software Engineering","Product Manager":"Information Systems","Cybersecurity Analyst":"Cybersecurity","Blockchain Developer":"Computer Science","Finance Analyst":"Finance and Accounting"}'::jsonb;
  ind jsonb := '{"Data Scientist":"Technology","UI/UX Designer":"Design","Cybersecurity Analyst":"Security","Blockchain Developer":"Fintech","Finance Analyst":"Finance"}'::jsonb;
  fm text[] := array['Yacine','Karim','Amine','Sofiane','Mehdi','Walid','Anis','Rachid','Omar','Hamza','Nabil','Samir','Adel','Bilal','Fouad','Tarek','Youssef','Ilyes','Reda','Lotfi'];
  ff text[] := array['Amel','Nadia','Lina','Sarah','Imane','Meriem','Yasmine','Salima','Rania','Dounia','Kenza','Hiba','Asma','Soraya','Ines','Lamia','Fatima','Nesrine','Maya','Chaima'];
  ln text[] := array['Benali','Haddad','Messaoudi','Bouzid','Cherif','Mansouri','Taleb','Boukhari','Zerrouki','Amrani','Kaci','Slimani','Belkacem','Djebbar','Ferhat','Guerroudj','Hamidi','Idir','Khelifi','Larbi','Meziane','Naili','Ouali','Rahmani','Saadi','Toumi','Yahiaoui','Zidane','Bensalem','Chikhi'];
  locs text[] := array['Algiers, Algeria','Algiers, Algeria','Oran, Algeria','Constantine, Algeria','Annaba, Algeria','Setif, Algeria','Tlemcen, Algeria','Casablanca, Morocco','Tunis, Tunisia','Cairo, Egypt','Dubai, UAE','Riyadh, Saudi Arabia','Paris, France','Montreal, Canada','Berlin, Germany','Remote'];
  cos text[] := array['Sonatrach Digital','Djezzy','Ooredoo','Algerie Telecom','Yassir','Ouedkniss','Condor Electronics','Cevital','Capgemini','Atos','Orange Labs','Careem','Talabat','OCP Group','Inwi','Vermeg','Proxym','Telnet','Fawry','Sopra Steria','Freelance','Stealth startup','BNP Paribas','Dataiku'];
  schools text[] := array['USTHB','ESI Alger','University of Oran 1','University of Constantine 2','University of Tlemcen','ENSIA','INSAT Tunis','Cairo University','Mohammed V University','Universite Paris-Saclay','Concordia University'];
  degs text[] := array['BSc','MSc','Engineer''s degree','Licence'];
  notes text[] := array['Shipped features used by thousands of users.','Owned delivery of core modules end to end.','Collaborated with product and design on weekly releases.','Improved reliability and cut incident count.','Mentored junior teammates and reviewed code.','Migrated legacy systems to a modern stack.'];
  closers text[] := array['Open to new challenges.','Looking for product teams with real users.','Enjoys clean code and clear communication.','Passionate about learning and mentoring.'];
  yrs_pool int[] := array[0,1,2,2,3,3,4,5,5,6,7,8,10,12,15];
  langs text[] := array['Arabic,French','Arabic,French,English','Arabic,English','French,English','Arabic,French,English,German'];
  i int; uid uuid; a text; s jsonb; y int; n int; lvl int; fn text; nm text; loc text; mine text[]; titles text[]; t1 text; t2 text;
  grad int; mid int; otw text;
begin
  if exists (select 1 from auth.users where email like 'seed.%@seed.trustedin.invalid') then raise exception 'seed already loaded'; end if;
  perform setseed(0.42);
  for i in 1..50 loop
    uid := gen_random_uuid();
    a := arch[1 + (i-1) % 12]; s := sk->a;
    y := case i when 1 then 1 when 2 then 6 when 3 then 12 else yrs_pool[1 + floor(random()*15)::int] end;
    lvl := case when y<=2 then 1 when y<7 then 2 else 3 end;
    fn := case when random()<0.5 then fm[1+floor(random()*20)::int] else ff[1+floor(random()*20)::int] end;
    nm := fn||' '||ln[1+floor(random()*30)::int];
    loc := locs[1+floor(random()*16)::int];
    select array_agg(x order by random()) into mine from (select jsonb_array_elements_text(s) x order by random() limit 5+floor(random()*4)::int) q;
    titles := case a when 'Frontend Engineer' then array['Frontend Developer','UI Engineer','Senior Frontend Engineer']
      when 'Backend Engineer' then array['Backend Developer','Software Engineer','Senior Backend Engineer']
      when 'Full-Stack Developer' then array['Web Developer','Full-Stack Developer','Senior Full-Stack Developer']
      when 'Data Scientist' then array['Data Analyst','Data Scientist','Senior Data Scientist']
      when 'DevOps Engineer' then array['Systems Administrator','DevOps Engineer','Senior DevOps Engineer']
      when 'Mobile Developer' then array['Android Developer','Mobile Developer','Senior Mobile Developer']
      when 'UI/UX Designer' then array['Graphic Designer','UI Designer','Senior Product Designer']
      when 'QA Engineer' then array['QA Tester','QA Engineer','Test Automation Lead']
      when 'Product Manager' then array['Business Analyst','Product Owner','Senior Product Manager']
      when 'Cybersecurity Analyst' then array['Network Administrator','Security Analyst','Senior Security Engineer']
      when 'Blockchain Developer' then array['Software Developer','Smart Contract Developer','Senior Blockchain Engineer']
      else array['Accounting Assistant','Accountant','Senior Financial Analyst'] end;
    otw := (array['remote','hybrid','on-site',null,null])[1+floor(random()*5)::int];
    insert into auth.users (instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
    values ('00000000-0000-0000-0000-000000000000',uid,'authenticated','authenticated',format('seed.%s@seed.trustedin.invalid',lpad(i::text,2,'0')),'',now(),'{"provider":"email","providers":["email"]}'::jsonb,jsonb_build_object('full_name',nm),now(),now());
    insert into profiles (id) values (uid) on conflict (id) do nothing;
    update profiles set full_name=nm, username='seed_'||lower(replace(nm,' ','_'))||'_'||i,
      headline=(array['Junior','Mid-level','Senior'])[lvl]||' '||a||' | '||mine[1]||', '||mine[2]||', '||mine[3],
      bio=case when y=0 then 'Recent graduate interested in '||lower(a)||' roles. Learning '||mine[1]||', '||mine[2]||'.'
           else y||' years of experience as a '||lower(a)||'. Strong with '||mine[1]||', '||mine[2]||', '||mine[3]||', '||mine[4]||'. Based in '||split_part(loc,',',1)||'. '||closers[1+floor(random()*4)::int] end,
      location=loc, industry=coalesce(ind->>a,'Technology'), languages=string_to_array(langs[1+floor(random()*5)::int],','),
      years_experience=y, open_to_work=otw, verification_level=(array['verified','verified','pending','unverified'])[1+floor(random()*4)::int],
      is_veteran=false where id=uid;
    insert into skills (user_id,name) select uid, unnest(mine);
    grad := 2026 - y - (case when y=0 then 0 else floor(random()*2)::int end);
    if y<=2 then
      insert into experiences (user_id,title,company,start_date,end_date,is_current,description)
      values (uid,titles[1],cos[1+floor(random()*24)::int],make_date(2026-greatest(y,1),3,1),null,true,'Worked with '||mine[1]||', '||mine[2]||'. '||notes[1+floor(random()*6)::int]);
    else
      mid := 2026 - y/2;
      insert into experiences (user_id,title,company,start_date,end_date,is_current,description)
      values (uid,titles[case when y<7 then 1 else 2 end],cos[1+floor(random()*24)::int],make_date(2026-y,2,1),make_date(mid,4,1),false,'Worked with '||mine[1]||', '||mine[2]||'. '||notes[1+floor(random()*6)::int]),
             (uid,titles[case when y<7 then 2 else 3 end],cos[1+floor(random()*24)::int],make_date(mid,4,1),null,true,'Worked with '||mine[3]||', '||mine[4]||'. '||notes[1+floor(random()*6)::int]);
    end if;
    insert into education (user_id,school,degree,field_of_study,start_date,end_date)
    values (uid,schools[1+floor(random()*11)::int],degs[1+floor(random()*4)::int],field->>a,make_date(grad-4,9,1),make_date(grad,6,30));
  end loop;
end $seed$;
