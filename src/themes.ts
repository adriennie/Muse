/**
 * Colour themes. Each one is a set of named colours that the whole app reads
 * through CSS variables, so adding a palette later means adding an entry here.
 */
export interface Theme {
  id: string;
  name: string;
  colors: {
    desk: string; // behind the page
    paper: string; // the page itself
    grid: string; // faint grid-paper lines
    line: string; // calendar lines
    ink: string; // main text
    muted: string; // secondary text
    accent: string; // checkboxes, active tabs
    accentInk: string; // text on accent
    accentSoft: string; // soft fills
    highlight: string; // today's row, hovers
    today: string; // today's date badge
    tab: string; // month tabs and week labels
    tabInk: string;
    danger: string;
  };
}

export const THEMES: Theme[] = [
  {
    id: 'paper',
    name: 'Paper',
    colors: {
      desk: '#efe9de',
      paper: '#fdfbf6',
      grid: '#efe8db',
      line: '#ddd2bf',
      ink: '#3a332b',
      muted: '#8c8172',
      accent: '#a8865f',
      accentInk: '#ffffff',
      accentSoft: '#f2e9da',
      highlight: '#f8f0e1',
      today: '#c3866a',
      tab: '#ebe1cf',
      tabInk: '#6e604d',
      danger: '#b4574a'
    }
  }
];

export function applyTheme(id: string) {
  const theme = THEMES.find((t) => t.id === id) ?? THEMES[0];
  const root = document.documentElement;
  for (const [k, v] of Object.entries(theme.colors)) {
    root.style.setProperty(`--${k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase())}`, v);
  }
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.colors.desk);
}
