MAISON BELLE — BRITISH BEAUTY, BEAUTIFULLY CURATED

PROJECT FILES
- index.html: semantic storefront structure and page content
- styles.css: responsive design system, layouts, components and dark theme
- script.js: demo catalogue, filters, carousels, wishlist, cart and WhatsApp checkout

RUN LOCALLY
1. Open a terminal in this project folder.
2. Run: python3 -m http.server 8000
3. Visit http://localhost:8000 in a browser.

BEFORE ACCEPTING REAL ORDERS
1. Edit the STORE object at the top of script.js.
2. Set whatsapp to your confirmed WhatsApp number in international format, digits only (no plus sign or spaces). It is intentionally blank until you provide the business number.
3. Review freeDeliveryThreshold and deliveryCharge, and confirm the delivery terms in index.html.
4. Replace all demo product names, brands, descriptions, prices and images in the products array with verified stock and business-approved details. Product prices and discounts are examples, not current offers.
5. Add your confirmed email and official Instagram/Facebook profile URLs to STORE in script.js.
6. Confirm the authenticity, sourcing, payment, delivery, returns, privacy and terms copy in the FAQ before publishing.
7. The three testimonials are explicitly marked sample reviews. Replace them with genuine, permissioned customer reviews before presenting customer feedback as real.
8. Newsletter signup is a front-end demonstration only. Connect it to a mailing-list provider before collecting subscriptions.

Images are remotely loaded from Unsplash and typography from Google Fonts. Confirm that the selected images suit the actual products and review the current license/usage terms before launch. The site itself has no build step, backend, paid service or exposed API key.

PUBLISH WITH VERCEL
1. Push this project to a GitHub repository.
2. In Vercel, choose Add New Project and import the repository.
3. Select Other as the framework preset. Leave the build command and output directory empty; the static site is served directly from the project root.
4. Deploy, then test the live URL on desktop and mobile. Verify product filters, search, cart persistence, delivery totals and WhatsApp checkout after adding the real business number.

CHECKOUT AND DATA
- The cart and wishlist are stored in the visitor's browser using localStorage.
- Checkout gathers delivery details in the browser and composes an order in WhatsApp. It does not process payments or create a server-side order.
- Delivery is calculated from the configurable order threshold and fee in script.js.
- Do not collect card details in WhatsApp or store them yourself. Use a supported payment provider if online payments are needed.
