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
            -webkit-user-select: none;
            user-select: none;
          }
          body, body * {
            cursor: default;
          }
          button, a, [role="button"], [role="link"], [role="switch"],
          [role="checkbox"], [role="radio"], [tabindex]:not([tabindex="-1"]) {
            cursor: pointer;
          }
          input, textarea, [contenteditable="true"] {
            cursor: text;
            -webkit-user-select: text;
            user-select: text;
          }
          select {
            cursor: pointer;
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
