import { ScrollViewStyleReset } from 'expo-router/html';
import type { ReactNode } from 'react';

export default function Root({ children }: { children: ReactNode }) {
  return (
    <html lang="id">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="theme-color" content="#0B3FCB" />
        <meta name="description" content="Sistem absensi dan administrasi karyawan IDSU Group." />
        <link rel="manifest" href="/manifest.webmanifest" />
        <link rel="icon" href="/idsu-icon.svg" type="image/svg+xml" />
        <link rel="apple-touch-icon" href="/idsu-icon.svg" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <style>{`
          html, body {
            cursor: default !important;
            -webkit-user-select: none !important;
            user-select: none !important;
          }

          /* Ordinary text is never an independent pointer target. */
          body span,
          body p,
          body h1, body h2, body h3, body h4, body h5, body h6,
          body small, body strong, body em, body b, body i,
          body blockquote, body figcaption,
          body [class*="css-text"],
          body [role="text"] {
            cursor: default !important;
            -webkit-user-select: none !important;
            user-select: none !important;
          }

          /* Default cursor everywhere except real controls. */
          body * {
            cursor: default !important;
            -webkit-user-select: none !important;
            user-select: none !important;
          }

          button, a, select,
          [role="button"], [role="link"], [role="switch"],
          [role="checkbox"], [role="radio"],
          [tabindex]:not([tabindex="-1"]) {
            cursor: pointer !important;
          }

          input, textarea, [contenteditable="true"] {
            cursor: text !important;
            -webkit-user-select: text !important;
            user-select: text !important;
          }
        `}</style>
      </head>
      <body>
        <script>
          if (typeof window !== "undefined" && "serviceWorker" in navigator && window.isSecureContext) {
            window.addEventListener("load", function () {
              navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(function (error) {
                console.warn("IDSU PWA service worker registration failed:", error);
              });
            });
          }
        </script>
        <ScrollViewStyleReset />
        {children}
      </body>
    </html>
  );
}
