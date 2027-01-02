import { serverSideTranslations } from 'next-i18next/serverSideTranslations'
import Link from 'next/link'

import TextPage from 'components/Layout/TextPage/TextPage'

const PrivacyPage = () => {
  return (
    <TextPage
      title="Privacy Policy"
      description="Read our Privacy Policy, including information about third party services."
      url="/privacy"
    >
      <div dir="ltr" style={{ textAlign: 'left' }}>
        <h1>Privacy Policy</h1>

        <h2>UUID</h2>
        <p>
          When you first visit this site and accept the Cookie popup, we store a unique random identifier in your
          browser, which is sent to us when you download an asset (along with some information about the resolution and
          formats you downloaded). This helps us to see which assets are more popular and what people are generally
          looking for, so we can make decisions about what to create next.
        </p>
        <p>If you wish for us to delete all recorded downloads from your UUID, you can contact us.</p>

        <h2>Download Preferences</h2>
        <p>
          If you customize the resolution or format options when downloading an asset, this information is stored
          permanently in your browser so that it can be used again for subsequent downloads to save you time.
        </p>

        <h2>Patron Names in Footer</h2>
        <p>
          The user names of all active supporters on <a href="https://www.patreon.com/polyhaven">Patreon</a> are
          automatically shown in the footer of every page on this site.
        </p>
        <p>The 30 newest patrons are also shown on the home page.</p>
        <p>
          If you would like your name removed, you can visit your <Link href="/account">account page</Link> and disable
          the <strong>Footer Credit</strong> visibility.
        </p>

        <h2 id="accounts">Poly Haven Accounts</h2>
        <p>
          You don't need an account to use this site or download anything. If you do sign in, your account lives on{' '}
          <a href="https://id.polyhaven.com">id.polyhaven.com</a>, which we run ourselves.
        </p>
        <p>
          <strong>What we store:</strong> Your email address and name, and when you made your account. If you set them
          up, we also store your password (hashed, so we can't read it), your passkeys, and what we need to check the
          codes from your authenticator app.
        </p>
        <p>
          <strong>Your profile picture, name and link:</strong> Published authors and our team can add a picture to
          their account, and authors a link too. These are public: we show them with your assets and on our sites, and
          pass your name and picture on to the Poly Haven apps you sign in to. If you're an author, we review changes
          first, and until then only you and our reviewers can see them. We remove hidden information like the location
          from pictures. A picture you remove is deleted right away, and one you replace after 30 days, though browsers
          and caches can keep a copy for longer.
        </p>
        <p>
          <strong>Signing in with Patreon, Discord or Google:</strong> We receive your name, email address and account
          ID from them, and store the ID so that we recognize you next time. We don't keep any access to those accounts,
          and can't post or do anything else with them. We only use what Google tells us to sign you in and to create
          your account.
        </p>
        <p>
          <strong>Security:</strong> For every device you're signed in on, we store its IP address and browser. You can
          see that list on your <a href="https://id.polyhaven.com/account">Poly Haven account</a> and sign any of them
          out. We also keep a log of things like sign-ins and changes to your account, so that we can help if someone
          else gets in. IP addresses are removed from the log after 90 days.
        </p>
        <p>
          <strong>Cookies:</strong> Signing in sets cookies on this site and on id.polyhaven.com that keep you signed
          in. We don't use them for anything else. id.polyhaven.com also remembers in your browser which way you last
          signed in.
        </p>
        <p>
          <strong>Other companies involved:</strong> Our emails are sent through Amazon SES. Cloudflare sits in front of
          our sites, and its Turnstile check on the sign-in page tells people from bots. The companies that host our
          servers and encrypted backups store this data for us. We don't sell your data or share it with anyone else.
        </p>
        <p>
          <strong>Deleting your account:</strong> You can do this yourself on your{' '}
          <a href="https://id.polyhaven.com/account">Poly Haven account</a>. We wait 14 days in case you change your
          mind, and then remove your email address, name, password, passkeys and linked accounts. Encrypted backups are
          gone within 90 days after that. If you're a published author, your name stays with your assets. Your picture
          and link are removed.
        </p>

        <h2 id="patrons">Patreon Supporters</h2>
        <p>
          If you support us on Patreon, they send us your name, email address, membership tier and payment status. We
          use this to give you your rewards. Signing in with Patreon, or linking it to your account, is how we know
          which membership is yours.
        </p>
        <p>
          We also store the choices you make on your <Link href="/account">account page</Link>, the assets you sponsor
          and your progress in our courses. Deleting your Poly Haven account doesn't delete this, so contact us if you
          want it removed too.
        </p>

        <h2 id="community">Community Site</h2>
        <p>
          You sign in to <a href="https://community.polyhaven.com">community.polyhaven.com</a> with your Poly Haven
          account. We pass on your name, email address, and the Discord and Patreon accounts you've linked, so that you
          find the profile and assets you already have there.
        </p>
        <p>
          <strong>What we store:</strong> The above, your community profile, the assets you submit, the agreements you
          accept, your votes, and the prizes or keys you choose or claim. We also record the IP address and browser used
          when you log in, accept an agreement or change something.
        </p>
        <p>
          <strong>What others can see:</strong> Your display name, profile picture and links are shown with the assets
          you publish.
        </p>
        <p>
          <strong>Where it's stored:</strong> In Google's Firebase, which also keeps you logged in, and on our own
          server for the files you upload. If you used the community site before December 30th, 2026, Firebase also has
          the login you used then.
        </p>
        <p>
          <strong>Deleting it:</strong> When you delete your Poly Haven account, your community account is locked and we
          remove your personal data from it by hand. Assets we've already published stay online with your credit, and we
          keep the agreements you accepted for them.
        </p>

        <h2 id="newsletter">Newsletter</h2>
        <p>
          If you sign up for our <Link href="/newsletter">newsletter</Link>, we store your email address (encrypted),
          the date you signed up, which form you used and the language you were browsing in. If you sign up with an
          email form, nothing is sent until you confirm your address by clicking the link we email you. The switch on
          your account page uses your account's address, and only asks you to confirm it if your account hasn't verified
          it already.
        </p>
        <p>
          Your browser also remembers whether you've signed up, are waiting to confirm, or closed the newsletter
          suggestion, so we don't keep asking. These flags (named <code>newsletter_*</code>) stay in your browser's
          local storage and are never sent to us.
        </p>
        <p>
          The newsletter is sent through Amazon SES.
        </p>
        <p>
          You can unsubscribe at any time with the link at the bottom of every email, or from your{' '}
          <Link href="/account">account page</Link>. When you unsubscribe, your address is deleted. We keep only a
          one-way hash of it, which can't be turned back into the address, so that we never add you again without a new
          sign-up from you.
        </p>

        <hr />

        <p>Other than what's mentioned above, Poly Haven does not store any user data or cookies.</p>
      </div>
    </TextPage>
  )
}

export async function getStaticProps({ locale }) {
  return {
    props: {
      ...(await serverSideTranslations(locale, ['common'])),
    },
  }
}

export default PrivacyPage
