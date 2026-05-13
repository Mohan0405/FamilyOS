export interface Theme {
  // Backgrounds
  bg:            string;
  surface1:      string;
  surface2:      string;
  surface3:      string;
  surface4:      string;
  // Borders
  border:        string;
  border2:       string;
  // Text
  text:          string;
  text2:         string;
  text3:         string;
  // Accent colours
  gold:          string;
  blue:          string;
  teal:          string;
  green:         string;
  red:           string;
  purple:        string;
  orange:        string;
  // Tinted card surfaces
  blueSurface:   string;
  blueBorder:    string;
  greenSurface:  string;
  greenBorder:   string;
  tealSurface:   string;
  tealBorder:    string;
  goldSurface:   string;
  goldBorder:    string;
  redSurface:    string;
  redBorder:     string;
  purpleSurface: string;
  purpleBorder:  string;
  // Status badge fills
  greenBadge:    string;
  redBadge:      string;
  goldBadge:     string;
  blueBadge:     string;
  purpleBadge:   string;
}

const dark: Theme = {
  bg:            '#07090e',
  surface1:      '#0e1117',
  surface2:      '#151820',
  surface3:      '#1c2030',
  surface4:      '#242840',
  border:        'rgba(255,255,255,0.07)',
  border2:       'rgba(255,255,255,0.13)',
  text:          '#f0ece0',
  text2:         '#a8a4c0',
  text3:         '#6e6a88',
  gold:          '#f0c060',
  blue:          '#60a5fa',
  teal:          '#2dd4bf',
  green:         '#4ade80',
  red:           '#f87171',
  purple:        '#c084fc',
  orange:        '#fb923c',
  blueSurface:   '#0b1828',
  blueBorder:    'rgba(96,165,250,0.14)',
  greenSurface:  '#0a1e10',
  greenBorder:   'rgba(74,222,128,0.14)',
  tealSurface:   '#0a1c20',
  tealBorder:    'rgba(45,212,191,0.14)',
  goldSurface:   '#1e1800',
  goldBorder:    'rgba(240,192,96,0.22)',
  redSurface:    'rgba(248,113,113,0.07)',
  redBorder:     'rgba(248,113,113,0.15)',
  purpleSurface: '#110e1e',
  purpleBorder:  'rgba(192,132,252,0.15)',
  greenBadge:    'rgba(74,222,128,0.1)',
  redBadge:      'rgba(248,113,113,0.1)',
  goldBadge:     'rgba(240,192,96,0.1)',
  blueBadge:     'rgba(96,165,250,0.08)',
  purpleBadge:   'rgba(192,132,252,0.08)',
};

const light: Theme = {
  bg:            '#f5f3ee',
  surface1:      '#ffffff',
  surface2:      '#f0ede8',
  surface3:      '#e8e4dc',
  surface4:      '#ddd8cc',
  border:        'rgba(0,0,0,0.08)',
  border2:       'rgba(0,0,0,0.16)',
  text:          '#1a1820',
  text2:         '#4a4760',
  text3:         '#7a7890',
  gold:          '#c8780a',
  blue:          '#2563eb',
  teal:          '#0d9488',
  green:         '#16a34a',
  red:           '#dc2626',
  purple:        '#7c3aed',
  orange:        '#ea580c',
  blueSurface:   '#eff6ff',
  blueBorder:    'rgba(37,99,235,0.18)',
  greenSurface:  '#f0fdf4',
  greenBorder:   'rgba(22,163,74,0.2)',
  tealSurface:   '#f0fdfa',
  tealBorder:    'rgba(13,148,136,0.2)',
  goldSurface:   '#fffbeb',
  goldBorder:    'rgba(200,120,10,0.22)',
  redSurface:    'rgba(220,38,38,0.05)',
  redBorder:     'rgba(220,38,38,0.15)',
  purpleSurface: '#faf5ff',
  purpleBorder:  'rgba(124,58,237,0.18)',
  greenBadge:    'rgba(22,163,74,0.1)',
  redBadge:      'rgba(220,38,38,0.1)',
  goldBadge:     'rgba(200,120,10,0.1)',
  blueBadge:     'rgba(37,99,235,0.08)',
  purpleBadge:   'rgba(124,58,237,0.08)',
};

const themes = { dark, light } as const;
export default themes;
