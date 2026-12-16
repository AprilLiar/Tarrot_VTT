import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { LangProvider } from './i18n.jsx';
import './index.css';
import './grimoire.css';

// A double or triple click never selects text (it opened the small sheet with the whole page selected); only inside text fields does it
// still pick a word. Dragging to select text still works everywhere. See the README, "Small interface rules".
const editable = (el) => !!el?.closest?.('input, textarea, select, [contenteditable="true"]');
document.addEventListener(
  'mousedown',
  (e) => {
    if (e.detail > 1 && !editable(e.target)) e.preventDefault();
  },
  true,
);

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <LangProvider>
      <App />
    </LangProvider>
  </BrowserRouter>,
);
