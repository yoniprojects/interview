importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: "AIzaSyBksmxT9fDiBcgZiMmWCvIX_wlZmmWxp3g",
  authDomain: "interview-3159b.firebaseapp.com",
  projectId: "interview-3159b",
  storageBucket: "interview-3159b.firebasestorage.app",
  messagingSenderId: "21118639682",
  appId: "1:21118639682:web:68ad7679a8113cc99bd7db"
});

const messaging = firebase.messaging();

// Messages are data-only; we show the notification ourselves (iOS requires every push to show one).
messaging.onBackgroundMessage((payload) => {
  const d = payload.data || {};
  return self.registration.showNotification(d.title || 'Visa Interview Prep', {
    body: d.body || 'Time to practice!',
    icon: 'icon-192.png'
  });
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) if ('focus' in c) return c.focus();
      return clients.openWindow('./');
    })
  );
});
