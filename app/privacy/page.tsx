import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Privacy policy',
  description: 'What Dux Bowling collects, why, and how to have it removed.',
};

const UPDATED = 'December 28, 2026';

export default function PrivacyPage() {
  return (
    <main>
      <section>
        <div className="wrap legal" style={{ maxWidth: 780 }}>
          <p className="eyebrow">Legal</p>
          <h1 className="stripe sec">Privacy policy</h1>
          <hr className="rule" />
          <p className="lede">Last updated {UPDATED}. This is the whole of it — we have tried to keep it in plain English.</p>

          <h2 className="stripe">Who we are</h2>
          <p>
            Dux Bowling LLC, 7113 Feldspar Ct, Middletown, MD 21769. Questions about anything below go to{' '}
            <a href="mailto:andrew@duxbowling.com">andrew@duxbowling.com</a>.
          </p>

          <h2 className="stripe">What we collect</h2>
          <p>Only what you type into one of our forms, the bowlers you save, and your scores if you play our game signed in. We do not collect anything else.</p>
          <ul>
            <li><b>Bowling alley questionnaire:</b> your name, role, email, optional phone, your alley&apos;s name and location, and your answers about your machines and your business.</li>
            <li><b>Bowler signup:</b> your name, email, optionally your home alley, how often you bowl, whether you bowl in leagues or tournaments, and any ideas you share.</li>
            <li><b>Investor enquiry:</b> your name, email, optional organization, investor type, whether you want to meet, and your questions.</li>
            <li><b>Bowler account:</b> your first and last name, email, whether you are 13 to 17 or 18 and over, optionally your home alley, and whether you want to be on the public board. We ask for the month and year you were born to work out your age group, and we do not keep them.</li>
            <li><b>Your bowlers:</b> the options that make up each one, such as hair, glasses and shirt, any name or number on the shirt, and any nickname you gave it. That is a list of cartoon options, not a picture of you.</li>
          </ul>
          <p>
            <b>Your games:</b> if you bowl in Dux Lanes while signed in, we keep each finished game (which kind, the score, strikes,
            spares and pins, and when) and the awards it earned you.
          </p>
          <p>
            You can build a bowler, and bowl, without an account. Until you save it, it exists only in your own browser.
          </p>
          <p>
            We do not use web analytics, advertising tools or tracking pixels, and nothing on this site sets a
            third-party cookie unless you play one of our videos (see YouTube, below). We do not build profiles
            on visitors, and we do not track you across other websites.
          </p>

          <h2 className="stripe">Starting your bowler from a picture</h2>
          <p>
            The bowler builder offers to start from a picture. You can say no thanks and start from one of our
            bowlers instead, and everything else works the same.
          </p>
          <p>
            If you do use a picture, your own phone or computer does all the work. It finds the face, measures its
            proportions (the face, eyes, brows, nose and mouth), and looks at skin, eye and hair color, hairstyle,
            beard and glasses. Then it picks the cartoon options that come closest. It does not work out who anyone
            is, it does not guess age, gender or race, and it is not used for anything else.
          </p>
          <p>
            The picture and the measurements never leave your device, and neither does a photo you pin beside your
            bowler to compare the two. They are not sent to us or to anyone else, we cannot see them, and we keep no
            copy because we never have one. Your device lets go of them when you save your bowler, leave the builder or
            close the page. If you save, what we store is the finished cartoon: the same list of options as any other
            bowler, which you can change at any time.
          </p>
          <p>
            The builder asks for your OK before it looks at a picture, every time you open it. Please use only a
            picture of yourself if you are 18 or older, or of a child if you are their parent or guardian.
          </p>

          <h2 className="stripe">Bowling in Dux Lanes</h2>
          <p>
            You can play without an account and without telling us anything. Your scores, awards and settings then stay in your own
            browser. Clearing its data for this site clears them.
          </p>
          <p>
            <b>Swinging your phone.</b> If you choose to bowl that way, the game reads your phone&apos;s rotation sensor while you
            hold the button down, works out one throw (how fast, which way, how much hook) and forgets the rest. The readings are
            not saved or sent anywhere.
          </p>
          <p>
            <b>Friends and TVs.</b> When you open your lane to friends or put it on a TV, the phones and TVs that have your
            lane&apos;s code see the name you typed, your bowler, and each ball. Anyone with the code can join, so share it only with
            people you know. A nickname is fine, and a good idea for kids.
          </p>
          <p>
            <b>The other lanes.</b> People you don&apos;t know may be bowling on the lanes beside you. They see a nickname from our own
            list, your bowler without the name or number on its shirt, your ball and your score. They never see your name, and the
            only thing they can send is a cheer from a short list. You can turn this off under your own bowler.
          </p>
          <p>
            All of that travels through a live connection run by Supabase, which sees your network address the way any website does.
            None of it is stored.
          </p>
          <p>
            <b>Sharing a score.</b> The Share button draws a picture on your own device: your score, your bowler and, unless you untick
            it, the name you typed. It goes only where you send it. The link that comes with it holds the game and which pins
            fell. It doesn&apos;t hold your name or your bowler, and anyone who has it can open it. The buttons for other sites are plain
            links. Nothing from those sites runs on ours, and once you post there, their rules apply.
          </p>
          <p>
            <b>Signs on the walls.</b> Like any alley, ours has signs. They are all ours for now, and some may be from sponsors starting in
            2027. Those are pictures we put there ourselves, and paid ones say Sponsor. We count how many times a sponsor&apos;s sign was
            on screen and tapped each day, and nothing about who was looking. Tapping one opens the sponsor&apos;s own website, which has
            its own policy.
          </p>

          <h2 className="stripe">Signing in</h2>
          <p>
            There are no passwords. We email you a six-digit code, and when you type it in, we set one cookie that
            keeps you signed in for up to 90 days since your last visit. It does nothing else. Your browser also
            remembers a bowler you have not finished and a small picture of your bowler for the menu; both stay on
            your device, and signing out clears them.
          </p>
          <p>
            To stop people guessing codes or flooding inboxes, we count sign-in attempts by email address and
            network address. Those counts are scrambled so they cannot be read back, and they are cleared
            automatically, usually within a day or two. If you ask for a code and never finish, your address is
            cleared the same way.
          </p>

          <h2 className="stripe">Why we collect it</h2>
          <p>
            To understand what bowling alleys and bowlers actually need so we can build the right machine and
            software, to reply to you, and to keep your bowlers for you. That is the entire purpose. We will never sell your information or
            share it for anyone else&apos;s marketing.
          </p>

          <h2 className="stripe">Confirming your email</h2>
          <p>
            When you submit a form, we email you a copy of your answers with a confirmation link. Nothing is
            passed on to us for review until you click that link. This exists so that nobody can submit a form in
            your name. If you never click it, your entry stays unconfirmed and is not acted upon. If you are signed
            in, we already know the address is yours, so your vote counts without another email.
          </p>

          <h2 className="stripe">The public bowler board</h2>
          <p>
            If you sign up as a bowler and tick the box to appear on the board, we display your first name, last
            initial, the first game you said you bowl and, if you gave one, your home alley. If you have an account
            and choose to be on the board, your main bowler appears too, without the name or number on its shirt.
            Nothing else — never your email. You are not on it unless you say so, and you can change your mind on
            the My bowler page or by writing to us. Accounts under 18 are never shown.
          </p>

          <h2 className="stripe">Who else touches your data</h2>
          <ul>
            <li><b>Supabase</b> hosts our database (United States region). Your submissions, account, bowlers and scores are stored there. It also carries the live connection between phones in Dux Lanes.</li>
            <li><b>Resend</b> sends our email, so it processes your address and the contents of those messages.</li>
            <li><b>Vercel</b> hosts this website and keeps standard server logs, including IP addresses, for security and operations.</li>
            <li>
              <b>YouTube</b> (Google) hosts our videos. Each video appears as a still picture served by this site,
              and nothing loads from YouTube until you press play. When you do, the video plays in YouTube&apos;s
              privacy-enhanced mode, YouTube receives your IP address and may set cookies, and{' '}
              <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">
                Google&apos;s privacy policy
              </a>{' '}
              applies.
            </li>
          </ul>
          <p>
            Supabase, Resend and Vercel are service providers acting on our instructions. YouTube is not: it handles
            what it receives under Google&apos;s own policy. No one else receives your information.
          </p>

          <h2 className="stripe">How long we keep it</h2>
          <p>
            For as long as we are actively building this, since early responses stay useful as the design
            evolves. Unconfirmed submissions are removed periodically. Ask us to delete yours and we will do it.
            An account and its bowlers stay until you delete them.
          </p>

          <h2 className="stripe">Your choices</h2>
          <p>
            If you have an account, the My bowler page has a button that deletes it at once, with every bowler on it,
            your games and awards, your vote and your place on the board.
          </p>
          <p>
            Email <a href="mailto:andrew@duxbowling.com">andrew@duxbowling.com</a> and we will send you a copy of
            what we hold, correct it, or delete it. No forms, no process — a person will read it and act on it.
            If you are in a place with specific data rights, such as the EU or UK or a US state privacy law, we
            will honour those requests regardless of where you live.
          </p>

          <h2 className="stripe">Children</h2>
          <p>
            Anyone can play with the bowler builder, because building one does not send us anything. Keeping one
            takes an account, and accounts are for people 13 and over. We ask when you were born before we ask for
            anything else. If the answer is under 13, we do not ask for a name or an email, and nothing is sent to us.
          </p>
          <p>
            Starting from a picture is for adults, and for parents and guardians to do for their child. Everyone else
            can say no thanks and start from one of our bowlers.
          </p>
          <p>
            A parent or guardian can keep a child&apos;s bowler on their own account, with the parent&apos;s own details.
            They can give it a nickname, which only they see. We do not knowingly collect information from anyone
            under 13. If a child has submitted something, write to us and we will remove it.
          </p>

          <h2 className="stripe">Changes</h2>
          <p>
            If this policy changes we will update the date at the top. Material changes affecting information you
            have already given us will be emailed to you directly.
          </p>
        </div>
      </section>
    </main>
  );
}
