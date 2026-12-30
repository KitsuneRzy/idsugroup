import { ScrollViewStyleReset } from 'expo-router/html';
import type { ReactNode } from 'react';

export default function Root({ children }: { children: ReactNode }) {
  return (
    <html lang="id">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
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
            pointer-events: none !important;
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

          button, a, input, textarea, select,
          [role="button"], [role="link"], [role="switch"],
          [role="checkbox"], [role="radio"],
          [contenteditable="true"],
          [tabindex]:not([tabindex="-1"]) {
            pointer-events: auto !important;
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
        <ScrollViewStyleReset />
        {children}
      </body>
    </html>
  );
}
