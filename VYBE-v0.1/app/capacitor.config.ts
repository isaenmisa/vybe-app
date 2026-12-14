import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'es.vybe.app',
  appName: 'VYBE!',
  webDir: 'dist',
  backgroundColor: '#FBF6F3',
  plugins: {
    LocalNotifications: { iconColor: '#191919' },
  },
};
export default config;
