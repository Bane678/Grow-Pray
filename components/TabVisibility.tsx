import { createContext, useContext } from 'react';

// Tab pages stay mounted when you leave them, and FreezeWhenHidden stops them
// re-rendering, so a page never hears through its props that it went off screen.
// Context does reach it: only the components that call useTabVisible re-render,
// and the rest of the hidden page stays frozen.
export const TabVisibilityContext = createContext(true);

/** True while the tab page this component lives on is the one being shown. */
export const useTabVisible = () => useContext(TabVisibilityContext);
