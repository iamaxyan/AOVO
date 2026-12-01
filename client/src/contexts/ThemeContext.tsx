import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

interface ThemeContextType {
  isBW: boolean;
  toggleBW: () => void;
}

const STORAGE_KEY = 'vibematch_bw_mode';

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [isBW, setIsBW] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('bw-mode', isBW);
    try {
      localStorage.setItem(STORAGE_KEY, String(isBW));
    } catch {
      // Ignore storage errors
    }
  }, [isBW]);

  const toggleBW = () => setIsBW((prev) => !prev);

  return (
    <ThemeContext.Provider value={{ isBW, toggleBW }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}
