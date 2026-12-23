import { createContext, useContext } from 'react';

interface DocsNavigation {
  /** Heading the reader is in (section or subsection id). */
  active: string;
  /** Section that heading belongs to. */
  activeSection: string;
  /** Scrolls to a heading and updates the URL hash. */
  goTo: (id: string) => void;
}

export const DocsContext = createContext<DocsNavigation>({
  active: '',
  activeSection: '',
  goTo: () => undefined,
});

export const useDocsNav = () => useContext(DocsContext);
