#!/usr/bin/env node
// =====================================================================
// Configura los proyectos nativos generados por Capacitor
// (ejecutar DESPUÉS de `npx cap add android` / `npx cap add ios`).
// Idempotente: se puede ejecutar varias veces.
//
//  Android (AndroidManifest.xml)
//   · Permisos: cámara (lector QR), ubicación (con permiso), notificaciones, vibración
//   · Enlaces: es.vybe.app://  y  https://<dominio>/s/<token> (App Links)
//  iOS (Info.plist)
//   · Textos de permiso (cámara, ubicación) en español
//   · Esquema es.vybe.app://
//   · (Los Universal Links requieren además el entitlement Associated Domains en Xcode)
//
// Uso: node scripts/configure-native.mjs [dominio]   (por defecto vybe.app)
// =====================================================================
import fs from 'node:fs';
import path from 'node:path';

const root = process.env.NATIVE_ROOT || path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const domain = process.argv[2] || process.env.QR_DOMAIN || 'vybe.app';
let touched = 0;

// ---------------------------------------------------------------- Android
const manifest = path.join(root, 'android/app/src/main/AndroidManifest.xml');
if (fs.existsSync(manifest)) {
  let x = fs.readFileSync(manifest, 'utf8');
  const perms = [
    'android.permission.CAMERA',
    'android.permission.ACCESS_COARSE_LOCATION',
    'android.permission.ACCESS_FINE_LOCATION',
    'android.permission.POST_NOTIFICATIONS',
    'android.permission.SCHEDULE_EXACT_ALARM',
    'android.permission.VIBRATE',
  ];
  for (const p of perms) {
    if (!x.includes(`"${p}"`)) x = x.replace('</manifest>', `    <uses-permission android:name="${p}" />\n</manifest>`);
  }
  if (!x.includes('android.hardware.camera')) {
    x = x.replace('</manifest>', '    <uses-feature android:name="android.hardware.camera" android:required="false" />\n    <uses-feature android:name="android.hardware.location.gps" android:required="false" />\n</manifest>');
  }
  if (!x.includes('android:scheme="es.vybe.app"')) {
    const filters = `
            <!-- VYBE!: recuperación de contraseña y enlaces internos -->
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="es.vybe.app" />
            </intent-filter>
            <!-- VYBE!: QR escaneado con la cámara del sistema → https://${domain}/s/<token> -->
            <intent-filter android:autoVerify="true">
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="https" android:host="${domain}" android:pathPrefix="/s/" />
            </intent-filter>
`;
    x = x.replace(/(<category android:name="android.intent.category.LAUNCHER" \/>\s*<\/intent-filter>)/, `$1\n${filters}`);
  }
  fs.writeFileSync(manifest, x); touched++;
  console.log('✔ Android: permisos y enlaces configurados');
} else console.log('· Android: no existe android/ (ejecuta npx cap add android)');

// ---------------------------------------------------------------- iOS
const plist = path.join(root, 'ios/App/App/Info.plist');
if (fs.existsSync(plist)) {
  let x = fs.readFileSync(plist, 'utf8');
  const entries = {
    NSCameraUsageDescription: 'VYBE! usa la cámara para escanear el código QR del evento y desbloquear tu sello.',
    NSLocationWhenInUseUsageDescription: 'VYBE! usa tu ubicación, solo cuando tú lo pides, para mostrar eventos cercanos y confirmar que estás en un evento.',
    NSPhotoLibraryUsageDescription: 'VYBE! accede a tus fotos para que elijas tu fotografía de perfil.',
  };
  const add = [];
  for (const [k, v] of Object.entries(entries)) if (!x.includes(`<key>${k}</key>`)) add.push(`\t<key>${k}</key>\n\t<string>${v}</string>`);
  if (!x.includes('<key>CFBundleURLTypes</key>')) {
    add.push(`\t<key>CFBundleURLTypes</key>\n\t<array>\n\t\t<dict>\n\t\t\t<key>CFBundleURLName</key>\n\t\t\t<string>es.vybe.app</string>\n\t\t\t<key>CFBundleURLSchemes</key>\n\t\t\t<array>\n\t\t\t\t<string>es.vybe.app</string>\n\t\t\t</array>\n\t\t</dict>\n\t</array>`);
  }
  if (add.length) x = x.replace(/<\/dict>\s*<\/plist>\s*$/, `${add.join('\n')}\n</dict>\n</plist>\n`);
  fs.writeFileSync(plist, x); touched++;
  console.log('✔ iOS: textos de permisos y esquema de URL configurados');
  console.log(`  → Para Universal Links añade en Xcode «Associated Domains»: applinks:${domain}`);
} else console.log('· iOS: no existe ios/ (ejecuta npx cap add ios en un Mac)');

if (!touched) process.exitCode = 1;
