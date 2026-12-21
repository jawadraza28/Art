# Atelier

Atelier is an art-community MVP built with Next.js, MongoDB, Auth.js Google sign-in, and Cloudinary. Artists can publish artwork, discover and follow artists, like and save posts, comment, maintain a profile, post or apply for creative jobs, exchange direct messages, and list artwork in a separate market for buyer inquiries. Video files are not uploaded; posts may link to YouTube or Instagram.

The app does not seed fake artists, posts, or jobs. Configure MongoDB and Google sign-in to use accounts and persistent community features. Cloudinary is additionally required for artwork image uploads. Market checkout, advertising, and creator payouts are not implemented.

## Run locally

1. Install Node.js 20.9 or newer.
2. From the project folder run:

   ```bash
   npm install
   npm run dev
   ```

3. Open `http://localhost:3000`.
4. Configure the services below in the root `.env.local` file and restart the development server. Without credentials, the app displays an empty/setup state and database-backed features cannot be used.

Use `.env.example` as the variable reference. Real credentials belong only in `.env.local` or your deployment provider's secret settings.

## Set up MongoDB Atlas

1. Create a MongoDB Atlas account and a project.
2. Create a free shared database deployment, if the free tier is available for your region/account.
3. Create a database user with a strong password. This is separate from your Atlas website login.
4. In Network Access, allow connections from your development machine. For production, follow Atlas's current guidance for your hosting provider rather than exposing the database broadly.
5. In the database's Connect flow, copy the Node.js connection string. Replace the username, password, and database name. URL-encode special characters in the username or password.
6. Put the result in `MONGODB_URI`. Set `MONGODB_DB=atelier` (or your chosen database name).

MongoDB stores artist profiles, posts, jobs, applications, market listings, and direct messages. Auth.js keeps browser sessions in signed, encrypted cookies. Uploaded image files are stored by Cloudinary, not MongoDB.

## Set up Cloudinary image storage

1. Create a Cloudinary account and open its Console/Dashboard.
2. Copy the cloud name, API key, and API secret into `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`.
3. In the Cloudinary settings, create an upload preset with **signed** uploads. Set the allowed formats to JPG, PNG, WebP, and AVIF, and set a maximum file size of 15 MB. Copy its preset name into `CLOUDINARY_UPLOAD_PRESET`.
4. Keep the API secret private. It is used only by the server to sign authenticated image uploads.

The app sends image files directly to Cloudinary using short-lived signed upload parameters. It stores only the resulting image URL in MongoDB. YouTube and Instagram posts are links; no video file is stored here. Cloudinary free-plan quotas and terms can change, so check the current dashboard before launching publicly.

## Set up Google sign-in

1. Create or choose a project in Google Cloud Console.
2. Configure the OAuth consent screen / Google Auth Platform. Add the app name and developer contact details; while testing, add test users if the app is in testing mode.
3. Create an OAuth client ID for a **Web application**.
4. Add an authorized JavaScript origin:
   - Local: `http://localhost:3000`
   - Production: your deployed site origin, such as `https://your-domain.example`
5. Add authorized redirect URIs:
   - Local: `http://localhost:3000/api/auth/callback/google`
   - Production: `https://your-domain.example/api/auth/callback/google`
6. Copy the client ID to `AUTH_GOOGLE_ID` and client secret to `AUTH_GOOGLE_SECRET`.
7. Generate an Auth.js secret with Node.js:

   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
   ```

   Put the output in `AUTH_SECRET`. Use the same secret for local sessions, and a separate protected secret for production.
8. Set `AUTH_URL` to the canonical app origin: `http://localhost:3000` locally and your HTTPS production domain in deployment settings. If using a different local host or port, match it here and in Google's redirect URI. For a self-hosted production deployment behind a trusted proxy, `AUTH_TRUST_HOST=true` is an alternative; only enable it when the proxy controls forwarded host headers.

Google sign-in requires a working MongoDB connection. Add your production domain and exact callback URL to the Google OAuth client before deploying.

## Environment variables

| Variable | Required for | Keep secret? |
| --- | --- | --- |
| `MONGODB_URI` | Accounts, posts, jobs, applications | Yes |
| `MONGODB_DB` | Optional database name (defaults to `atelier`) | No |
| `AUTH_GOOGLE_ID` | Google sign-in | Treat as configuration |
| `AUTH_GOOGLE_SECRET` | Google sign-in | Yes |
| `AUTH_SECRET` | Auth.js session security | Yes |
| `AUTH_URL` | Canonical app URL and production host trust | No |
| `ADMIN_EMAILS` | Comma-separated Google account emails allowed to moderate content | Keep private |
| `CLOUDINARY_CLOUD_NAME` | Artwork image uploads | No |
| `CLOUDINARY_API_KEY` | Artwork image uploads | Treat as configuration |
| `CLOUDINARY_API_SECRET` | Signed artwork uploads | Yes |
| `CLOUDINARY_UPLOAD_PRESET` | Restricts signed artwork uploads | Treat as configuration |

Do not prefix secrets with `NEXT_PUBLIC_`; that would expose them to browsers.
Set `ADMIN_EMAILS` in the deployment environment to grant moderator access. Leave it empty to disable the moderation dashboard; do not make a client-side role check the source of authorization.

## Included in this starter

- Responsive desktop and mobile layouts, reduced-motion support, and a small set of UI animations.
- MongoDB-backed artwork feed and Explore search across artwork captions, artists, and hashtags, with latest/popular sorting and availability filters.
- Post owners can edit captions and tags or delete artwork; deletion also removes related comments, saved records, market listings, and notifications.
- Signed-in artists can report artwork; configured moderators can dismiss reports or remove reported artwork from the report queue.
- Blocking hides profiles, posts, jobs, listings, and conversations between the accounts, removes their follow relationship, and prevents new messages.
- A public privacy notice explains the app's current data use and clearly identifies details the operator must add before launch.
- Artist profiles with editable photos, creative titles, pronouns, bios, skills, locations, portfolios, and availability.
- Auth.js Google sign-in with duplicate-email profile prevention, first-login and returning-user greetings, and signed Cloudinary artwork and profile-photo uploads.
- A Jobs board with posting, applying, and applicant viewing for the job owner.
- Authenticated one-to-one messages with automatic live updates while a conversation is open, rich artwork previews, contact buttons, and in-app unread indicators.
- An artist market for listing portfolio artwork, searching listings, contacting sellers, and closing a listing.
- External YouTube/Instagram links instead of video uploads.

Market listings currently support price/quote information and buyer-to-artist inquiries; Atelier does not collect payments, deliver digital files, or manage orders. Message notifications are in-app only; browser push and email delivery are not configured. There is no browser-only preview data. The privacy notice is a product summary, not a substitute for a jurisdiction-specific legal policy. Marketplace checkout/payouts, advertising integrations, and creator ad-revenue sharing still require provider accounts, policy setup, and private credentials.

## Recommended next features before public launch

1. **Trust and safety:** moderator staffing, appeal handling, rate limits, and abuse controls for direct messages.
2. **Account controls:** account deletion with a documented data-retention policy and a full legal privacy policy for the operator's jurisdiction.
3. **Notifications and messaging safety:** browser push/email delivery and abuse controls for direct messages.
4. **Monetization:** choose a supported ad provider and its eligibility/privacy requirements first. Add marketplace payments and artist payouts only after choosing a payment provider and deciding fees, refunds, tax handling, and creator verification.

Do not advertise creator earnings until an ad or payment provider is integrated and its requirements are met. Ads, creator payouts, and marketplace checkout are not currently functional. Moderator access is disabled until `ADMIN_EMAILS` is configured.

## Build and checks

```bash
npm test
npm run lint
npx tsc --noEmit
npm run build
npm audit --omit=dev
```

The automated tests cover content URL validation, Cloudinary account matching, tags, profile handles, MongoDB health reporting, post edit/delete/report authorization, and API authentication/validation responses. Google OAuth consent and Cloudinary uploads still need end-to-end testing in a private development deployment before launch.

Free hosting, MongoDB, and image-storage quotas are useful for early testing but are not a guarantee of zero cost at scale. A domain is only a web address; hosting and image storage have separate plans and limits.
#   A r t  
 