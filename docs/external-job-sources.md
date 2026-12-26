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
