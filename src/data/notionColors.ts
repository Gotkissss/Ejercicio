/** Colores de Notion, en la paleta de la app. */
const COLORS: Record<string, string> = {
  gray: '#cfcfd4',
  default: '#cfcfd4',
  brown: '#d9b99b',
  orange: '#ffb27a',
  yellow: '#ffd35c',
  green: '#aef4dd',
  blue: '#8cc8ff',
  purple: '#c8acf0',
  pink: '#efb1e7',
  red: '#ff9a8f',
};

export const notionColor = (name: string) => COLORS[name] ?? COLORS.default;
