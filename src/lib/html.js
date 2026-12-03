import htm from 'htm';
import React from 'react';

// JSX-like templating without a build step: html`<div>${x}</div>`
export const html = htm.bind(React.createElement);
