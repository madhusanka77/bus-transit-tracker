// The old Netlify REST endpoint cannot serve authenticated Socket.IO sessions.
if (process.env.NETLIFY || process.env.EAS_BUILD_PROFILE !== 'development') {
  const errors = [];
  try {
    const value = process.env.EXPO_PUBLIC_SERVER_URL;
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.origin !== value ||
        url.hostname === 'route177-bus-tracker.netlify.app') throw new Error();
  } catch {
    errors.push('Set EXPO_PUBLIC_SERVER_URL to the HTTPS origin of the Busline Socket.IO server, without a trailing slash.');
  }
  if (process.env.EAS_BUILD_PLATFORM === 'android' && !process.env.ANDROID_MAPS_API_KEY)
    errors.push('Configure ANDROID_MAPS_API_KEY for the signed Android app.');
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exit(1);
  }
}
