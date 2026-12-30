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
            -webkit-user-select: none !important;
            user-select: none !important;
          }

          /* React Native Web Text nodes must not become click targets. */
          body [class*="css-text"] {
            pointer-events: none !important;
            cursor: default !important;
            -webkit-user-select: none !important;
            user-select: none !important;
          }

          /* Never show the I-beam on ordinary page content. */
          body, body * {
            cursor: default !important;
          }

          /* Keep actual controls interactive and visually identifiable. */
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
