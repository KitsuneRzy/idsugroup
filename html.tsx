import { ScrollViewStyleReset } from 'expo-router/html';

export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <head>
        <meta charSet="utf-8" />
        <style>{`
          * {
            -webkit-user-select: none;
            user-select: none;
            cursor: default;
            -webkit-tap-highlight-color: transparent;
          }

          input,
          textarea,
          select,
          [contenteditable="true"] {
            -webkit-user-select: text;
            user-select: text;
          }

          button,
          a,
          [role="button"] {
            cursor: pointer;
          }

          input,
          textarea {
            cursor: text;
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
