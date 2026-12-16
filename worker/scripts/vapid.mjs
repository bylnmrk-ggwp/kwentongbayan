// Prints a new VAPID key pair for phone notifications (lib/notify.mjs), as the two lines to add to worker/.env:
//   cd worker
//   node scripts/vapid.mjs
// Only the PC needs them. The worker publishes the public key for the website when it starts, and the website
// subscribes the phone with it; the private key must never leave this PC (worker/.env is never committed).
// New keys mean the phone must turn notifications on again (the website does it by itself the next time it opens).
import { generateVAPIDKeys } from 'web-push';

const { publicKey, privateKey } = generateVAPIDKeys();
console.log(`VAPID_PUBLIC_KEY=${publicKey}`);
console.log(`VAPID_PRIVATE_KEY=${privateKey}`);
