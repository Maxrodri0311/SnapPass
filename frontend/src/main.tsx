import { Buffer } from 'buffer';

// Polyfill Buffer on globalThis & window BEFORE any @solana/web3.js usage
(globalThis as unknown as { Buffer: typeof Buffer }).Buffer = Buffer;
if (typeof window !== 'undefined') {
  (window as unknown as { Buffer: typeof Buffer }).Buffer = Buffer;
}

import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { ThemeProvider } from './context/ThemeContext';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ThemeProvider>
      <App />
    </ThemeProvider>
  </React.StrictMode>
);
