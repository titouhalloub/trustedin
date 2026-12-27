# External job sources

## Jobicy

The daily external-job cron imports the public Jobicy feed. Public listings are displayed as short summaries with source attribution and a link to the original Jobicy listing. Do not restore full-description publishing without a separate permission basis.

## USAJOBS

The same cron can optionally import public U.S. federal vacancies from the official USAJOBS Search API.

### Enable the source

1. Request an API key at the [USAJOBS API Request page](https://developer.usajobs.gov/apirequest/).
2. Register TrustedIn accurately as the API consumer and use the email address entered in that application.
3. Add these Vercel **Production** environment variables:
   - `USAJOBS_API_KEY`: the API key issued by USAJOBS.
   - `USAJOBS_USER_AGENT_EMAIL`: the exact email address used in the API request.
4. Redeploy Production so the cron function receives the variables.

The cron skips USAJOBS when either variable is missing; Jobicy continues to sync normally. Once enabled, it requests currently open public-facing announcements posted in the last 60 days, up to five pages of 100 results per run. Records are deduplicated by source and announcement ID. The source link is the official USAJOBS apply/announcement URL.

### Display and eligibility

USAJOBS data is labeled as USAJOBS, and the job detail page states that TrustedIn is not affiliated with or endorsed by the U.S. Office of Personnel Management. Federal vacancies can have U.S. citizenship, residency, or hiring-path restrictions; candidates must check the official announcement before applying. TrustedIn does not collect or submit applications for these listings.

The current USAJOBS API Terms of Service describe federal job-announcement data as public data that may be copied, stored, summarized, published, redistributed, and used commercially, subject to the non-affiliation, accuracy, and other restrictions in those terms:
https://developer.usajobs.gov/guides/terms-of-service

API authentication requires the `Host`, `User-Agent` (registered email), and `Authorization-Key` headers:
https://developer.usajobs.gov/guides/authentication

Do not commit API credentials to the repository or expose them in logs or client-side code.


## Remote OK

The daily external-job cron also imports up to 500 current listings from the public Remote OK JSON feed:
https://remoteok.com/api

Remote OK's published API terms expressly allow job aggregators to use the feed when the integration:
- Links visibly to the individual Remote OK job URL using a normal follow link.
- Identifies Remote OK as the source.
- Does not use the Remote OK logo without written permission.

TrustedIn displays a concise summary rather than copying the full listing description. The original listing remains the application destination; TrustedIn does not collect applications for these external jobs. The importer stores only selected metadata and a limited set of tags in its raw payload, not the full source description.

The API feed is public and does not require an API key. It is fetched server-side by the protected daily cron, with a maximum of 500 records processed per run. If the feed is temporarily unavailable, the Jobicy and USAJOBS source results remain independent of the Remote OK failure.


## Supabase

The daily cron can read Supabase's official Ashby-hosted careers board through its public, unauthenticated posting feed:
`https://api.ashbyhq.com/posting-api/job-board/supabase`

No API key, Supabase account, or Vercel secret is required. The importer is deliberately limited to listed, fully remote roles whose location is marked Global, plus roles explicitly located in Algeria. It excludes AMER, EMEA, APAC, hybrid, and on-site roles so they are not presented as available to candidates in Algeria.

TrustedIn stores basic listing metadata and the official application URL, does not copy the full job description, attributes the source to Supabase, and expires records no longer present in a successful complete feed response.

**Reuse caveat:** Ashby's public API documentation describes this feed as a way for an organization to populate its own careers page. It does not expressly grant third-party job aggregators a redistribution licence. Public access does not by itself establish permission to republish. Confirm Supabase's permission/terms for third-party aggregation before merging this source into production.
