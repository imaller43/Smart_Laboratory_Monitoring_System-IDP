/**
 * Firebase Cloud Messaging Background Service Worker (FCM HTTP v1)
 * Smart Laboratory Monitoring System
 *
 * Intentionally has NO fetch/cache handler so Netlify HTML/JS updates are never
 * intercepted or stuck on stale cached pages.
 */
importScripts('https://www.gstatic.com/firebasejs/10.14.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.14.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: 'AIzaSyAFB9FVcOUWx2X5SXyIxQJ_eqKecbSQ7Vs',
  authDomain: 'iotdashboard-45e86.firebaseapp.com',
  projectId: 'iotdashboard-45e86',
  storageBucket: 'iotdashboard-45e86.firebasestorage.app',
  messagingSenderId: '72552641629',
  appId: '1:72552641629:web:2f83baa0642db987c749b4'
});

const messaging = firebase.messaging();

// Note: Node-RED sends standard `notification` + `webpush.notification` payloads,
// which Firebase's built-in SW handler automatically displays once (preventing duplicates).
// Only show a manual notification here if a data-only payload ever arrives.
messaging.onBackgroundMessage((payload) => {
  if (payload && payload.notification) {
    return;
  }
  const data = (payload && payload.data) || {};
  const title = data.title || `Lab Safety Alert: ${data.state_label || 'Hazard Detected'}`;
  const body =
    data.body ||
    `${data.node || 'Lab Node'} — Temp: ${data.temp || '--'}°C | TVOC: ${data.tvoc || '--'} ppb`;

  self.registration.showNotification(title, {
    body,
    icon: '/favicon.png',
    badge: '/favicon.png',
    tag: `lab-safety-${data.node || 'node'}-${data.state || 'alert'}`,
    requireInteraction: Number(data.state) >= 2,
    data: { url: '/' }
  });
});

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});
