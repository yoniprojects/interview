// Runs in GitHub Actions. Sends a push to anyone who hasn't practiced today.
const admin = require('firebase-admin');

const TZ = 'Asia/Jerusalem';
// Reminder windows by Israel-time hour (from <= hour < to). GitHub's scheduler
// can start jobs late, so each reminder may go out any time inside its window.
const SLOTS = [
  { id: 'morning', from: 7,  to: 12, everyone: true,  body: () => "Don't forget your daily practice 💪" },
  { id: 'evening', from: 18, to: 22, everyone: false, body: (n) => n > 0 ? `You haven't practiced yet today. Keep your ${n}-day streak alive 🔥` : "Don't forget your daily practice. You haven't done it yet." },
  { id: 'final',   from: 23, to: 24, everyone: false, body: (n) => n > 0 ? `Final chance! Practice now to save your ${n}-day streak 🔥` : 'Final chance to practice today!' }
];
const FORCE = process.env.FORCE === 'true';

admin.initializeApp({
  credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT))
});
const db = admin.firestore();

const dayKey = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d); // YYYY-MM-DD
const hourNow = () =>
  parseInt(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hourCycle: 'h23' }).format(new Date()), 10);
const addDays = (key, n) => {
  const d = new Date(key + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

(async () => {
  const h = hourNow();
  const slot = FORCE ? { ...SLOTS[0], id: 'force' } : SLOTS.find((x) => h >= x.from && h < x.to);
  if (!slot) {
    console.log(`Israel hour is ${h}, no reminder window. Skipping.`);
    return;
  }

  const today = dayKey(new Date());
  const days = {}; // user -> Set of practiced day keys
  (await db.collection('visaprep_tests').get()).forEach((doc) => {
    const t = doc.data();
    if (!t.user || !t.date) return;
    (days[t.user] = days[t.user] || new Set()).add(dayKey(new Date(t.date)));
  });

  const streakFor = (u) => {
    const s = days[u] || new Set();
    let c = today;
    if (!s.has(c)) c = addDays(c, -1);
    let n = 0;
    while (s.has(c)) { n++; c = addDays(c, -1); }
    return n;
  };

  const tokens = await db.collection('visaprep_push').get();
  for (const doc of tokens.docs) {
    const { user } = doc.data();
    if (!slot.everyone && (days[user] || new Set()).has(today)) {
      console.log(`${user} already practiced today, skipping.`);
      continue;
    }
    const sentRef = db.collection('visaprep_sent').doc(`${today}_${slot.id}_${doc.id}`);
    if (!FORCE && (await sentRef.get()).exists) {
      console.log(`${user}: ${slot.id} reminder already sent today, skipping.`);
      continue;
    }
    const n = streakFor(user);
    const body = slot.body(n);
    try {
      await admin.messaging().send({
        token: doc.id,
        data: { title: 'Visa Interview Prep', body },
        webpush: { headers: { Urgency: 'high', TTL: '43200' } }
      });
      console.log(`Sent ${slot.id} reminder to ${user}.`);
      if (!FORCE) await sentRef.set({ at: Date.now() });
    } catch (e) {
      console.error(`Failed for ${user}: ${e.code}`);
      if (e.code === 'messaging/registration-token-not-registered' || e.code === 'messaging/invalid-registration-token') {
        await doc.ref.delete();
      }
    }
  }
})().catch((e) => { console.error(e); process.exit(1); });
