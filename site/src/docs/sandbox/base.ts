// What every project has whatever its blocks: the look and the compiler's settings.

/** Spaces at the start of every line that has something. */
export const indent = (text: string, by: number) => text.trimEnd().replace(/^(?=.)/gm, ' '.repeat(by))

// GestureOS's theme under mastok's variable names, so the same rules serve both flavours.
const LIGHT = `--background: #FFFFFF;
--foreground: #080A0B;
--card: #FFFFFF;
--card-foreground: #080A0B;
--popover: #FFFFFF;
--popover-foreground: #080A0B;
--muted: #F4F5F5;
--muted-foreground: #6F777D;
--accent: #FAFAFA;
--border: #E4E6E8;
--ring: #9FA7AD;
--primary: #1F5FD1;
--primary-foreground: #FFFFFF;
--destructive: #D33730;
--destructive-foreground: #FBF1F0;
--chart-1: #1F5FD1;
--chart-2: #1B51B3;
--chart-3: #164496;
--chart-4: #123778;
--chart-5: #0D295B;
--glass-filter: blur(18px) saturate(160%) brightness(1.08);
--glass-shadow: 0 12px 32px rgb(0 0 0 / 0.14), inset 0 1px 0 rgb(255 255 255 / 0.5);`

const DARK = `--background: #090B0C;
--foreground: #ECEEF0;
--card: #15181A;
--card-foreground: #ECEEF0;
--popover: #1E2325;
--popover-foreground: #ECEEF0;
--muted: #1E2325;
--muted-foreground: #ABB5BB;
--accent: #242A2D;
--border: #333B3F;
--ring: #55636A;
--primary: #6FA8FF;
--primary-foreground: #04163A;
--destructive: #F1565C;
--destructive-foreground: #FFD1CE;
--chart-1: #6FA8FF;
--chart-2: #5AD151;
--chart-3: #00F4C4;
--chart-4: #F0965E;
--chart-5: #57C0F3;
--glass-filter: blur(18px) saturate(160%) brightness(0.72);
--glass-shadow: 0 12px 32px rgb(0 0 0 / 0.38), inset 0 1px 0 rgb(255 255 255 / 0.07);`

export const STYLE = `:root {
  color-scheme: light dark;
${indent(LIGHT, 2)}
}

@media (prefers-color-scheme: dark) {
  :root {
${indent(DARK, 4)}
  }
}

*,
*::before,
*::after {
  box-sizing: border-box;
}

body {
  margin: 0;
  background: var(--background);
  color: var(--foreground);
  font: 15px/1.5 system-ui, sans-serif;
}

/* One card per block. */
.zones {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr));
  gap: 16px;
  padding: 16px;
}

.zone {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 420px;
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: 16px;
  background: var(--card);
  color: var(--card-foreground);
}

.zone h2 {
  margin: 0;
  padding: 12px 16px;
  border-bottom: 1px solid var(--border);
  font-size: 15px;
}

/* What fills the card under its title. */
.zone-body {
  position: relative;
  flex: 1;
  min-height: 0;
}

.zone-note {
  margin: 0;
  padding: 10px 16px;
  border-top: 1px solid var(--border);
  color: var(--muted-foreground);
  font-size: 14px;
}

.zone button {
  min-height: 44px;
  min-width: 44px;
  font: inherit;
  cursor: pointer;
}

.empty {
  color: var(--muted-foreground);
}

/* The utility classes some mastok components use (mastok/anubis.force.json). */
.bg-popover {
  background: var(--popover) !important;
}

.text-popover-foreground {
  color: var(--popover-foreground) !important;
}

.text-muted-foreground {
  color: var(--muted-foreground) !important;
}`

export const TSCONFIG = {
  compilerOptions: {
    target: 'ES2022',
    module: 'ESNext',
    moduleResolution: 'bundler',
    lib: ['ES2022', 'DOM', 'DOM.Iterable'],
    strict: true,
    noEmit: true,
    isolatedModules: true,
    skipLibCheck: true,
    types: ['vite/client'],
  },
  include: ['src'],
}
