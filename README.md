# Career Archive Skill

A reusable ChatGPT / Codex skill for building and maintaining a private career workspace. It helps turn job listings into a structured, evidence-based career archive rather than a collection of bookmarks.

The included site template uses an **English-first**, minimal black-on-white interface. Job descriptions, notes, résumé evidence and recruiter messages can be entered in any language. The matching logic recognizes common English and Chinese job-description terms. The source template starts empty, with no personal records or live account credentials.

## What it includes

- Opportunity tracking and application status history
- Job description research and evidence-based fit assessment
- Side-by-side comparison and career learning priorities
- Employer and interview preparation, résumé tailoring and research notes
- Editable career profile and skill evidence
- Private cloud persistence, authenticated record-level tools, and JSON backup/import
- Conflict-aware syncing, so routine job updates do not require redeploying the site

The evidence coverage score is a simple heuristic, not a prediction of hiring decisions.

## Use the skill

1. Install or copy the `career-archive-skill` directory into the skills directory supported by your ChatGPT / Codex environment. Its `SKILL.md` describes how to select the task, research, archive, and protect personal data.
2. Invoke it with a request like:

   > Use Career Archive to build my private career workspace. Start with an empty profile and no jobs. Use a cloud database and a record-level management interface, so adding each new role does not require a new site deployment.

3. Provide only the résumé evidence and job information you choose to store. Verify the archive's access policy before publishing.

For a simple analysis, ask for a job assessment without saving it. To archive a role, supply the listing and say to add it to your existing archive. The skill does not contact recruiters or submit applications unless separately authorized.

## Template and deployment

The starter is in `assets/site-template/`. Use the hosting and setup instructions in `references/site-workflow.md` when creating a private ChatGPT Site. The provided Worker template uses Cloudflare D1 and an MCP endpoint; it does not include an existing site ID, authentication credential, or database. Register your own private site and bind its own database before deploying. If your hosting environment differs, adapt the storage/authentication layer rather than removing access controls.

From the template directory, using Node.js 24:

```sh
node scripts/build.mjs
node scripts/test.mjs
```

The tests exercise an empty seed, served assets, a fictional legacy archive migration, record creation, duplicate prevention, status updates, conflict handling, backups, and authentication checks. They use an in-memory database and do not modify any live archive.

To customize another language, ask the skill to localize the HTML and the interface labels/messages in `client/app.js`, and keep canonical application statuses and job-family values consistent with `worker/index.js`. These are the public English defaults; entered data may use any language. Re-run the tests after modifying the interface.

## Privacy

This repository contains an anonymized, reusable template, not a live career archive. Do not commit real résumés, application records, personal identifiers, API keys, database exports, credentials, hosted site IDs, local storage or deployment output. Keep any new archive private by default. The hosting provider's authenticated gate is required; the starter is not intended to run as an unauthenticated public backend.

## Structure

```text
SKILL.md
agents/
assets/
  site-template/
    client/
    worker/
    drizzle/
    scripts/
references/
```

## License

Released under the [MIT License](LICENSE).
