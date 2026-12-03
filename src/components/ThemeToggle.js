import React, { useState } from 'react';
import { html } from '../lib/html.js';
import { getInitialTheme, setTheme } from '../lib/theme.js';
import { IconSun, IconMoon } from '../lib/icons.js';

export function ThemeToggle() {
  const [theme, setThemeState] = useState(getInitialTheme);

  const toggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    setThemeState(next);
  };

  return html`
    <button class="icon-btn" title=${theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} onClick=${toggle}>
      ${theme === 'dark' ? html`<${IconMoon} />` : html`<${IconSun} />`}
    </button>
  `;
}
