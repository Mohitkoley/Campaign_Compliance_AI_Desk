# Apify Facebook Posts Scraper setup

Use Apify's maintained `apify/facebook-posts-scraper` Actor for the first
Public Content Integrity Monitor source. It returns post URLs, captions,
publication times, images or video records, and aggregate engagement fields
that the monitor imports directly.

The task should only list public Facebook Pages that the organization has a
documented reason to monitor. Add each Page URL to `startUrls`.

```json
{
  "startUrls": [
    { "url": "https://www.facebook.com/EXAMPLE_PUBLIC_PAGE" }
  ],
  "resultsLimit": 50,
  "onlyPostsNewerThan": "7 days",
  "captionText": true
}
```

Use a daily schedule. Set `onlyPostsNewerThan` to a window slightly longer
than the run interval so a delayed run does not leave a gap. The monitor
deduplicates records by task and post ID.

In the Apify task webhook settings, select `ACTOR.RUN.SUCCEEDED` and enter:

```text
https://YOUR_APP_DOMAIN/api/apify/webhook
```

Set the header template to:

```json
{
  "Authorization": "Bearer YOUR_APIFY_WEBHOOK_SECRET"
}
```

When adding the source at `/monitoring`, copy the resulting Apify **task ID**
into the `Apify task ID` field. Do not enter the Actor ID
`apify/facebook-posts-scraper` there: a task ID links the app to one specific
configuration and its webhook dataset.

After the first successful run, open `/monitoring`. The post text is shown as
an unassessed claim with the source URL and public Page name. A reviewer can
then add a conclusion, review notes, and evidence URLs.
