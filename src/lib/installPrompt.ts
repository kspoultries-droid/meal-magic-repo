/** Holds Chrome's install offer so the install page can show a one-tap home-screen install without an APK download. */
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let deferred: InstallEvent | null = null;
const listeners = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as InstallEvent;
    listeners.forEach((l) => l());
  });
  window.addEventListener("appinstalled", () => { deferred = null; listeners.forEach((l) => l()); });
}
export const canPromptInstall = () => !!deferred;
export const onInstallAvailability = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export const promptInstall = async (): Promise<boolean> => {
  if (!deferred) return false;
  const ev = deferred;
  deferred = null;
  await ev.prompt();
  const choice = await ev.userChoice.catch(() => ({ outcome: "dismissed" }));
  listeners.forEach((l) => l());
  return choice.outcome === "accepted";
};
