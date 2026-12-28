import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Terms and conditions',
  description: 'The terms for using the Dux Bowling website.',
};

const UPDATED = 'December 28, 2026';

export default function TermsPage() {
  return (
    <main>
      <section>
        <div className="wrap legal" style={{ maxWidth: 780 }}>
          <p className="eyebrow">Legal</p>
          <h1 className="stripe sec">Terms and conditions</h1>
          <hr className="rule" />
          <p className="lede">Last updated {UPDATED}. These cover this website. They are not a purchase agreement.</p>

          <h2 className="stripe">Who these are with</h2>
          <p>
            This site is operated by Dux Bowling LLC, 7113 Feldspar Ct, Middletown, MD 21769. By using it you
            agree to what follows. If you do not agree, please do not use the site.
          </p>

          <h2 className="stripe">What this site is</h2>
          <p>
            An informational website about a bowling pinsetter and software platform that are still in
            development. Nothing here is an offer to sell, a price quote, a delivery commitment, or a guarantee
            that any described feature will ship as shown. Timelines are our current expectations and will move.
          </p>

          <h2 className="stripe">Not an investment offer</h2>
          <p>
            The investor section exists to share market context and let you start a conversation. It is not an
            offer to sell or a solicitation to buy any security, and the figures shown are drawn from public
            industry sources for context only. They are not projections or forecasts of our results. Any actual
            investment would happen through separate documents, with its own disclosures.
          </p>

          <h2 className="stripe">Submitting information</h2>
          <p>
            When you fill in a form, please give accurate information and only submit your own details or your
            organization&apos;s. Do not submit anything confidential that you are not free to share. By sending
            us ideas or feedback, you allow us to use them to improve the product without any obligation to you —
            we say that plainly rather than burying it, because several of our best ideas have come from bowlers
            and operators, and we would rather be honest about how we treat them.
          </p>

          <h2 className="stripe">Your account</h2>
          <p>
            Bowler accounts are free and for people 13 and over. If you are under 18, please make one only with a
            parent or guardian&apos;s OK. Parents and guardians may keep their children&apos;s bowlers on their own account.
            Use your own name and an email address that is yours: whoever can open that inbox can sign in. You can
            delete your account whenever you like, and we may close one that breaks these terms or is used to
            bother other people.
          </p>

          <h2 className="stripe">Your bowler</h2>
          <p>
            Have fun with it, and keep it friendly: nothing hateful, obscene or threatening in names or on shirts, and
            no passing yourself off as somebody else. If you start from a picture, use one of yourself if you are 18 or
            older, or of a child if you are their parent or guardian, and never of anybody else. You are welcome to use pictures of your bowler for anything
            personal. The builder and the artwork behind it stay ours. You let us store your bowler and show it where
            you choose to have it shown, such as the public board, and on Dux lanes you play on once there are some. It
            is a free extra on a site that is still being built, so its looks and features may change.
          </p>

          <h2 className="stripe">Dux Lanes</h2>
          <p>
            The game is free and for all ages. If you bowl by swinging your phone, make sure you have room, keep a firm
            grip, and never let go of the phone: what happens to phones, TVs and people nearby is up to you. Names you type
            are seen by everyone on your lane, so keep them friendly. Points, awards, balls, other unlocked items and the play money in our board games are for fun. They have no
            cash value, can&apos;t be traded, and may change as the game does. Sponsors&apos; signs are advertising, and a sign on our wall is
            not our recommendation.
          </p>

          <h2 className="stripe">The public board</h2>
          <p>
            If you opt in to the bowler board, you agree that your first name, last initial, home alley and bowler may
            be displayed publicly. We may remove any entry at our discretion, including anything impersonating
            someone else.
          </p>

          <h2 className="stripe">Our content</h2>
          <p>
            The Dux Bowling name, the duck, the machine designs, drawings, animations and the contents of this
            site belong to Dux Bowling LLC. Provisional patent applications covering the machine and its use across forms of
            bowling were filed with the United States Patent and Trademark Office in October and November 2026;
            patent protection is pending. You may view
            and share the site, but not reproduce its content commercially or use our branding without written
            permission. Other company and product names shown for comparison belong to their owners; those
            references are for identification and do not imply endorsement or any affiliation.
          </p>

          <h2 className="stripe">Links out</h2>
          <p>
            We link to third-party sites, including competitors, for reference. We do not control them and are
            not responsible for their content or their privacy practices.
          </p>

          <h2 className="stripe">The site as it is</h2>
          <p>
            We provide this site as it is, without warranties of any kind. We do not promise it will always be
            available or error-free. To the extent the law allows, Dux Bowling LLC is not liable for indirect or
            consequential losses arising from your use of the site.
          </p>

          <h2 className="stripe">Governing law</h2>
          <p>These terms are governed by the laws of the State of Maryland.</p>

          <h2 className="stripe">Contact</h2>
          <p>
            Anything at all: <a href="mailto:andrew@duxbowling.com">andrew@duxbowling.com</a>.
          </p>
        </div>
      </section>
    </main>
  );
}
