import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'

import "./styles/general.css";

import Scrollbar from './components/view/Scrollbar.jsx';

// Entry point of the client. The Scrollbar replaces the native one of the whole page.
createRoot(document.getElementById('root')).render(
  <StrictMode>
      <Scrollbar style={{ height: '100vh' }}>
          <App />
      </Scrollbar>
  </StrictMode>,
)
