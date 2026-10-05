import { useEffect, useState } from 'react';

function readIsDarkMode() {
  if (typeof document === 'undefined') {
    return false;
  }

  return document.documentElement.classList.contains(
    'dark',
  );
}

export function useDarkMode() {
  const [isDarkMode, setIsDarkMode] =
    useState(readIsDarkMode);

  useEffect(() => {
    if (typeof document === 'undefined') {
      return undefined;
    }

    const root = document.documentElement;
    const updateThemeState = () => {
      setIsDarkMode(root.classList.contains('dark'));
    };

    const observer = new MutationObserver(updateThemeState);
    observer.observe(root, {
      attributes: true,
      attributeFilter: ['class'],
    });

    updateThemeState();

    return () => {
      observer.disconnect();
    };
  }, []);

  return isDarkMode;
}
