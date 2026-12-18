# Seedly v1.3

Mobile business ledger for one provider and two operating partners per business. Accounts can participate in multiple independent businesses. Serve the repository root from GitHub Pages over HTTPS. No build step or paid backend is needed for the app code.

## Setup and upgrade

1. In Firebase project seedly-124c4, open the default Firestore database and publish the complete firestore.rules file. Keep other applications’ rules if the database is shared. GitHub Pages does not publish Firebase rules. Update all devices before recording transactions. Older clients cannot interpret multi-line sales or reversals.
2. In Firebase Authentication enable Email/Password and Google and authorize darylmilanes.com. Serve main at /seedly/. Open the site online and check the v1.3 label. Use Refresh from the menu. On iPhone use Safari → Share → Add to Home Screen.
3. The original ledger stays at its existing path. New businesses use generated document IDs and an owner field. No manual data migration. Closed cycles stay locked. Do not revert to a v1.1 writer after entering new data. Back up the database before any rollback. The CSV is a transaction log, not a restorable database backup.
4. Test with a spare business and separate accounts before using live money. Check access denial for an unrelated account, code expiry and revocation, partner write restrictions, approval history, sales, and settlement. Run node test.mjs for local arithmetic checks.

## Workspaces and roles

Use Menu → Add business, or Businesses to switch. Each workspace has separate inventory, cycles, savings, and access. Provider → Partner access → Generate code. Share the eight characters privately. Codes expire in seven days or on revocation. The partner signs in and submits the code in Join a business. The provider verifies identity and assigns a free partner slot. After approval the partner opens Businesses. Revoking a code stops new requests. Remove existing access separately.

Providers alone manage membership, approve or reject requests, issue and recover capital, reconcile funds, export reports, manage savings and close cycles. Providers confirm their own adjustments directly. Partners record stock, expenses, sales and collections. They can request a void of their own active entry, a stock write-off or withdrawal of their own savings. The provider reviews requests in Approvals. Only approval changes balances. Activity preserves original entries and review notes. Voids reverse complete transactions. Reverse dependent collections before voiding a credit sale. Opening carryovers and closed cycles cannot be voided.

Dashboard visibility is role-specific. Firestore restricts privileged writes and membership. Ledger documents are shared with both authorized partners, so hidden figures are not confidential from them. For small trusted teams. Entry arithmetic, available inventory, payout calculations and settlement checks run in the client. Timestamps use the device clock. A single active cycle must fit within the Firestore document size limit. Online access required. The worker caches only the app shell.

## Recording and settlement

Use + to enter stock and costs. For sales choose the product and enter the whole quantity per line, up to 12 lines, with a fixed peso or percentage discount on the entire ticket. The app rounds the discount once to centavos. Enter digital receipt references or a customer name for credit. Record partial collections from Receivables. Funds on hand include digital balances and exclude uncollected sales. Reports use the transaction device's local calendar and expense recognition at entry. Activity includes voided events. Reports omit their financial effect. Credit collections never count as a second sale.

When all stock is accounted for, resolve requests and credit, then confirm actual returns or carry outstanding capital into the next cycle. A shortfall requires the provider to return available funds and acknowledge the loss. Savings take priority up to the configured per-person contribution, limited to half of profit. The remaining profit is split equally with an odd centavo going to the first partner. Withdrawals use previously settled savings and do not affect operating cash. No automatic money movement.

## Release contents

Changed index.html, app.js, ledger.mjs, ui.js, styles.css, sw.js, test.mjs and README.md. The v1.2 Firestore rules, manifest and icons remain unchanged.

Suggested commit message — Seedly v1.3 automatic pricing, touch-friendly sale entry and sold-out settlement review

## v1.3

If the v1.2 rules are already published, use Refresh. Add stock requires a selling price. Earlier price estimates become selling prices. The latest active price for the exact product name applies to remaining units in the current cycle. Check these prices before selling. The provider can use Stock → Set selling price for old stock, recorded as a zero-unit entry. Historical sales keep their recorded amounts.

Select a product and enter quantity. Add product advances to the next available unselected product. After a saved sale brings all stock to zero, the app shows confetti unless reduced motion is enabled and opens Review settlement. Only the provider can close. Pending approvals or unpaid credit require resolution. Closing remains manual. Touch interactions suppress outlines. Tab navigation retains a keyboard indicator.
