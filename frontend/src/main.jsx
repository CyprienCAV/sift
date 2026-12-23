import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import { MotionConfig } from 'motion/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { LanguageProvider } from './context/LanguageContext.jsx';
import { PreferencesProvider, usePreferences } from './context/PreferencesContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import './index.css';

function MotionRoot({ children }) {
  const { reducedMotion } = usePreferences();
  return <MotionConfig reducedMotion={reducedMotion ? 'always' : 'user'}>{children}</MotionConfig>;
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <PreferencesProvider>
      <ThemeProvider>
        <LanguageProvider>
          <MotionRoot>
            <App />
          </MotionRoot>
        </LanguageProvider>
      </ThemeProvider>
    </PreferencesProvider>
  </StrictMode>,
);
