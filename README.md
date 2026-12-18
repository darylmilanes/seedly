# Seedly v1.5

Committing this release does not publish Firebase rules. Use an isolated test project for acceptance. Do not publish these rules against a running v1.3 app. They deliberately freeze v1.3 writes and restrict old ledgers to the original provider for import.

## Profit sharing

Capital recovery is independent of earnings. Provider cuts are based on positive net profit before savings. Returning principal before closing does not remove a provider's contributed amount from the weighting. Capital carried into the cycle counts once. Voided entries do not count.

| Order | Treatment |
| --- | --- |
| 1 | Subtract operating expenses from sales after discounts. Collect credit before settlement. |
| 2 | Option A gives providers zero additional earnings. Option B multiplies positive profit by the configured percentage. |
| 3 | Divide that pool proportionally to each provider's contributed capital during this cycle. |
| 4 | Fund the eligible partners' savings targets. If funds run short, prorate by target. |
| 5 | Split the remainder equally or using custom percentages totaling 100%. |

Example with two providers and three partners. Sales ₱2,700 less expenses ₱1,500 leave ₱1,200. At 10%, the provider pool is ₱120. Contributions of ₱1,000 and ₱500 earn ₱80 and ₱40. Three ₱100 contributions to savings leave ₱780, or ₱260 each. With option A, each takes home ₱300 after savings. No provider earnings, savings or take-home pay accrue on a loss. Losses are the remaining unrecovered balances after actual repayments. All providers must confirm settlement. Option B requires a contribution to close. The app uses integer centavos, rounds the pool once and allocates remaining centavos by largest remainder, breaking ties in member order.

## Operating instructions

- Sign in and select Add business. The creator is founder, provider and approver. Select the partner checkbox for a dual role. The founder keeps provider status.
- Use Manage members to add named providers, partners or both. Blank savings targets inherit the business amount. A zero override opts that partner out. Providers can record capital against unlinked names. Adding a name alone grants no account access.
- Generate a six-character code for a specific member. Share privately. Codes expire in seven days and may be revoked. A joiner signs in, selects Join a business and submits the code. Verify their identity before confirming. All current connected providers must agree. Once accepted the member selects Businesses. Their stable record includes earlier settled earnings and savings. Revoke unused codes. An invitation does not grant ledger access.
- Select Sharing settings to change earnings, savings and percentages. Partner changes after operating activity begins are staged for the next cycle. A new provider-only member can contribute immediately. New staged members can link when their role becomes active. For a change in custom membership, switch to equal sharing, change participants and then set the new percentages.
- Use + → Add capital or Return capital and choose the contributor. Check each provider's figures under Projected payout. Only eligible partners participate in savings and partner pay. Dual-role members participate in both calculations.
- A single connected provider confirms directly. Multiple providers must agree on capital postings, membership and roles, join requests, terms, withdrawals, voids, write-offs, reconciliation and closing. The initiating provider counts as one vote. One rejection ends a proposal. Unlinked and archived providers cannot vote. Decisions are recorded against the provider list in effect at submission. Changes to the underlying ledger make uncommitted proposals outdated. Resubmit from the refreshed dashboard. Outstanding member requests may be reviewed again. Ordinary stock, sale, collection and expense entries are direct.
- Archive instead of deleting. Settle obligations first. If an outgoing partner has a new savings contribution due, cancel the staged removal, settle the cycle, release the balance and archive before the next operating entry. Do not reassign a person's record to a replacement.
- Review approval history under Approvals. Partners see My requests, personal savings and receipts. Providers see business finances, capital, approvals, reports and CSV. Shared operations, linked display names and anonymized distribution weights are visible to business members. Do not include confidential financial details in shared notes.

## Recovery

Start with the original account's password reset or Google recovery. The Firebase UID must be retained. If permanently unavailable, freeze changes, verify the affected provider's identity and obtain documented agreement from the other providers. A trusted Firebase administrator must restore access to that same UID using the project's official account recovery procedure. Revoke old sessions and verify the restored dashboard before voting. Do not delete the account, edit historical votes or bypass quorum. If the original identity cannot be recovered, keep approvals suspended pending an administrator-led migration. No client override.

## Test and upgrade

1. Back up Firestore and Authentication using the project administrator's approved process. The CSV alone is not a backup. Never put service-account credentials in static files.
2. For testing use separate Firebase web settings in app.js. Enable email/password and Google sign-in, authorize the test hostname and publish firestore.rules in the test project. Serve this directory at an isolated HTTPS origin. No build process required. The packaged Firebase client configuration points to the existing project until replaced.
3. Run node test.mjs and node v14.test.mjs. Verify test users cannot read other businesses, provider ballots or another partner's personal documents. Test actual browser registration, invitations, approval, rejection, simultaneous sales, changed totals, mobile scroll locking, refresh and installed use before rollout.
4. For an approved cutover, pause v1.3 entries, resolve outstanding requests, back up, deploy the matching rules and app together and refresh every device. Original providers use Businesses → Import for each old workspace. Check balances and closed cycles. Raw old ledgers remain in businesses. The import copies effective financial events, keeps original account links, assigns legacy capital to the original provider and starts existing businesses on Option A. Existing history is not repriced. Historical personal receipt reconstruction assumes the two original partner slots stayed with the same people. Verify reassigned slots before import. Previously archived requests remain in the old data.
5. For rollback stop writes, retain both datasets, reconcile any post-cutover entries before restoring the previous code and rules. No changes are automatically synced back to v1.3.

## Limits and validation

This is a small-team development build. The ledger and approval snapshots must fit Firestore document and transaction limits. Each proposed version creates personal statements and a provider review snapshot. Large histories require a future paginated storage migration. Approvals and roles are checked in rules, but this is not an independently audited accounting backend. The client computes prices, stock, payouts and balances. Partner expense entry does not expose private available cash and cannot enforce that private ceiling locally. Providers must reconcile balances and review proposals. Operational activity may invalidate pending votes. All accounts require connectivity.

Local arithmetic and simulated account transitions have been tested. Firestore rules compilation, live permission tests, legacy import against production data and device tests are pending. Never run the test build against live money without these checks.

Changed app.js, index.html, sw.js, firestore.rules, README.md. Added sharing.mjs, model.mjs, v14.test.mjs. Retained v1.3 UI utilities, ledger logic for raw events and historical calculations, styles, manifest, icons and regression tests.

Release — Seedly v1.4 dynamic membership, unanimous approvals and contribution-weighted profit sharing

## v1.5 · Offline access

Keep the published v1.4 rules. Open the installed app online, refresh, sign in and open a business. Choose Menu → Offline access on a trusted device. Only the last business is saved. Test a cold start in airplane mode before relying on this feature.

The local copy is unencrypted browser storage shared by the origin. Avoid shared devices. Removing the copy or signing out clears it. Revocation cannot remotely erase offline files. Clearing browser data may destroy pending records. Use one tab and one device per offline session.

Record sales, expenses and new stock offline. Reopen Seedly online to sync sequentially. Each upload verifies the version and existing rows. If another transaction intervenes, compare Activity with the pending download, discard reviewed local entries and re-enter only missing ones. Other devices cannot see unsynced entries. Confirm all devices have synced before closing. Approvals, membership, collections and settlement require connectivity.

Duplicate receipt checks cover active entries in the current cycle and payment channel in the app. Low stock means one to five units remaining. Provider reports include cycle comparisons, approval history, CSV and a private JSON export for manual recovery. No automatic database restore. Test with node v15.test.mjs in addition to previous suites. Live device and Firestore acceptance remain pending.
