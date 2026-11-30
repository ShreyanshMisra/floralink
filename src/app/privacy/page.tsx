import Link from "next/link";

export const metadata = { title: "Privacy" };

export default function PrivacyPage() {
  return (
    <main className="content-page">
      <Link href="/" className="back-link">← Back to the map</Link>
      <p className="eyebrow">Privacy</p>
      <h1>What FloraLink collects and publishes</h1>
      <p>
        Unsubmitted drafts stay in this browser tab&apos;s session storage and
        disappear when the tab closes. Submitted reports save your reviewed
        species, time, location, location accuracy, notes, and an optional
        processed photo. FloraLink never stores agent conversations or audio.
      </p>
      <h2>Location and public coordinates</h2>
      <p>
        FloraLink only requests device location when you explicitly ask. The
        public map never receives exact coordinates: points are rounded to two
        decimal places (roughly 1 km) and approximate areas are widened to the
        same grid inside the database, before any data leaves it. Sightings of
        protected species are never shown publicly.
      </p>
      <h2>Photos and EXIF metadata</h2>
      <p>
        Photos are re-encoded in your browser, which strips GPS and other EXIF
        metadata before upload. Evidence photos are stored privately: only the
        anonymous session that submitted a report can view its photo, and it is
        never published on the map.
      </p>
      <h2>Retention and access</h2>
      <p>
        Submitted reports are kept so they can appear on the public map and
        support ecological review. Contributions use an anonymous session, so
        clearing your browser storage removes your access to the private parts
        of your past reports. To ask for a submitted report to be removed, open
        an issue on the{" "}
        <a href="https://github.com/ShreyanshMisra/floralink/issues" rel="noreferrer">
          project&apos;s GitHub tracker
        </a>{" "}
        with its receipt ID.
      </p>
    </main>
  );
}
