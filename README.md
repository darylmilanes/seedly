# Seedly v1.0

Publish firestore.rules in the default Firestore database of seedly-124c4. Enable Email/Password and Google in Authentication and add the hosting hostname to Authorized domains. Serve the root of main with GitHub Pages. No build required. Use HTTPS and an internet connection. On iPhone use Safari → Share → Add to Home Screen.

The provider creates a business. Each partner signs in, chooses Join and shares their account ID privately with the provider. In Menu → Partner access the provider saves the IDs in the correct slots and shares the workspace ID. Partners then enter it under Join.

Record funding, expenses and quantities produced. Enter the total collected per sale, not the unit price. Use write-offs for damaged or free units. Record actual capital returns including unused cash. When stock reaches zero the provider reviews and confirms the payouts and starts a fresh cycle. Profit equals collected sales minus expenses. Savings take priority up to the configured amount each. Odd remaining centavos go to partner one. A shortfall requires explicit acceptance by the provider after available cash is returned.

For small trusted teams. Each cycle fits in one Firestore document. Rules restrict partner writes to appending entries. Inventory and cash checks run in the client, and the provider controls the active document. Verify entries before saving. No editing, credit sales, withdrawals or automatic money transfers. Lifetime savings show contributions. Run node test.mjs to check arithmetic.
