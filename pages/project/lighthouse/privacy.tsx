import { serverSideTranslations } from 'next-i18next/serverSideTranslations'
import Link from 'next/link'

import TextPage from 'components/Layout/TextPage/TextPage'

// Unlisted privacy policy for the Project Lighthouse game, linked only from inside the game. Not in the
// sitemap, noindex. English only, hard-coded rather than in i18nexus, so translators aren't notified.
// Covers the game only; the website's own policy is /privacy.

const LighthousePrivacyPage = () => {
  return (
    <TextPage
      title="Project Lighthouse Privacy Policy"
      description="How Project Lighthouse handles bug reports and closed beta gameplay data."
      url="/project/lighthouse/privacy"
      noindex
    >
      <div dir="ltr" style={{ textAlign: 'left' }}>
        <h1>Privacy Policy</h1>
        <p>
          This policy applies only to <Link href="/project/lighthouse">Project Lighthouse</Link>, the game. For our
          website, see the <Link href="/privacy">Poly Haven Privacy Policy</Link>.
        </p>

        <h2>What we collect</h2>
        <p>
          <strong>Bug reports:</strong> When you submit a bug report, we receive your report and the gameplay and
          technical data attached to it.
        </p>
        <p>
          <strong>Play testing:</strong> If you consent, the game periodically sends us gameplay data about how you play
          through puzzles.
        </p>

        <h2>Why</h2>
        <p>To fix bugs and improve the game.</p>

        <h2>Sharing</h2>
        <p>We share this data only with service providers that help us run the game, or where the law requires it.</p>

        <h2>Retention</h2>
        <p>We keep this data only as long as we need it for these purposes.</p>

        <h2>Your rights</h2>
        <p>
          Depending on where you live, you may have the right to access, correct or delete your data, to withdraw
          consent, and to complain to a data protection authority. To make a request,{' '}
          <Link href="/about-contact">contact us</Link>.
        </p>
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

export default LighthousePrivacyPage
