module.exports = ({ config }) => ({
  ...config,
  plugins: [
    ...(config.plugins || []),
    ['react-native-maps', { androidGoogleMapsApiKey: process.env.ANDROID_MAPS_API_KEY }],
  ],
});
