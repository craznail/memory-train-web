type ExitGuardHandler = () => boolean;

let activeGuard: ExitGuardHandler | null = null;

/**
 * Register a page-level exit guard (e.g. while an active test or practice is running).
 * Returns an unsubscribe function.
 */
export function registerExitGuard(handler: ExitGuardHandler): () => void {
  activeGuard = handler;
  return () => {
    if (activeGuard === handler) activeGuard = null;
  };
}

/**
 * Ask the active exit guard (if any) whether navigation should be intercepted.
 * Returns true if the guard intercepted the exit and showed a confirmation UI.
 */
export function tryExitGuard(): boolean {
  return activeGuard ? activeGuard() : false;
}
