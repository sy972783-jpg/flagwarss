import React from 'react';
import { createRoot } from 'react-dom/client';
import flagsmith from '@flagsmith/flagsmith';
import { FlagsmithProvider } from '@flagsmith/flagsmith/react';
import App from './App.jsx';
import { getUserId } from './user.js';

// Send buffered events before the tab closes (SDK batches every ~10s).
window.addEventListener('pagehide', () => flagsmith.flushEvents?.());

createRoot(document.getElementById('root')).render(
  <FlagsmithProvider
    flagsmith={flagsmith}
    options={{
      environmentID: import.meta.env.VITE_FLAGSMITH_ENV_KEY,
      identity: getUserId(),
      enableEvents: true,
    }}
  >
    <App />
  </FlagsmithProvider>
);
