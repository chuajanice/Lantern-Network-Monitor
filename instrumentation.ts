export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs' || process.env.NEXT_PHASE === 'phase-production-build') return;
  if (process.env.LANTERN_MODE !== 'live' || !process.env.LANTERN_WATCH_DEVICES?.trim()) return;
  const { startDeviceWatch } = await import('./lib/device-watch');
  startDeviceWatch();
}
