import { Html, Head, Main, NextScript } from 'next/document';
import { THEME_SCRIPT } from '@/lib/theme';

export default function Document() {
  return (
    <Html lang="en" suppressHydrationWarning>
      <Head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        {/* Default charset and viewport */}
        <meta charSet="UTF-8" />

        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />

        {/* Project Info */}
        <meta name="description" content="Profiles that carry evidence: confirmed identity, confirmed experience and a Trust Score you can check." />
        <meta name="author" content="Trustedin" />

        {/* Open Graph / Facebook */}
        <meta property="og:title" content="Trustedin" />
        <meta property="og:description" content="A professional profile with a Trust Score, and the evidence behind it." />
        <meta property="og:type" content="website" />
        <meta property="og:image" content="https://trustedin.xyz/opengraph-image.png" />

        {/* Twitter */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:site" content="@trustedin" />
        <meta name="twitter:image" content="https://trustedin.xyz/opengraph-image.png" />
      </Head>
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}