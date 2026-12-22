/** Five bowlers anyone could build, drawn by the same engine as the creator. Three on phones. */
export default function BowlerLineup() {
  return (
    <picture className="lineup-art">
      <source media="(max-width: 640px)" srcSet="/bowlers/lineup-phone.webp" width={1170} height={772} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/bowlers/lineup-wide.webp" width={1858} height={772} loading="lazy" decoding="async"
        alt="A line-up of cartoon bowlers on wooden lane stands: one gives a thumbs up, one waves, one leaps after a strike, one rolls a ball and one does a chicken dance" />
    </picture>
  );
}
