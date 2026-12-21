import Link from "next/link";

export default function PrivacyPage() {
  return (
    <main className="privacy-page">
      <article className="privacy-card">
        <Link className="privacy-back" href="/">
          ← Back to Atelier
        </Link>
        <p className="eyebrow">Atelier · Privacy</p>
        <h1 className="serif">Privacy notice</h1>
        <p className="privacy-updated">Last updated: December 21, 2026</p>
        <div className="privacy-draft" role="note">
          This is a plain-language product notice, not legal advice. Before public
          launch, the site owner should add the operating entity, contact details,
          applicable jurisdiction, retention periods, and any legally required
          disclosures.
        </div>

        <h2>Information the app uses</h2>
        <ul>
          <li>
            Google sign-in provides an account identifier, email address, name,
            and profile image. Your editable Atelier profile may replace the
            public name and image.
          </li>
          <li>
            The app stores profile details, artwork captions and links, likes,
            comments, saved artwork, follows, job posts and applications,
            messages, block relationships, and reports you submit.
          </li>
          <li>
            Uploaded artwork and profile images are hosted by Cloudinary. Image
            files are not stored in MongoDB.
          </li>
        </ul>

        <h2>How information is used and stored</h2>
        <p>
          MongoDB stores account and community records so the app can provide
          profiles, feeds, jobs, messaging, and moderation. Authentication is
          handled by Google through Auth.js. Uploaded images are sent to
          Cloudinary using signed uploads. The app does not currently run
          advertising, process purchases, or pay creator earnings.
        </p>

        <h2>Visibility and safety</h2>
        <p>
          Profile information, posts, comments, jobs, and artwork listings are
          visible to community members. Direct messages are intended for their
          participants. Blocking hides the other account&apos;s posts, artist
          listings, jobs, market listings, and conversations from your app views
          and prevents further follows, applications, comments, reactions, or
          messages between the two accounts. Reports are available to configured
          moderators.
        </p>

        <h2>Choices and requests</h2>
        <p>
          You can edit your profile and posts in the app. Account deletion and
          automated data-export tools are not currently available. For access,
          correction, or deletion requests, contact the site operator using the
          support channel provided by the operator. Do not send sensitive
          personal information in public posts or messages.
        </p>
      </article>
    </main>
  );
}
