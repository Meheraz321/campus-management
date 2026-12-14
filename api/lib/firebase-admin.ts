import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

function loadFirebaseConfig(): { projectId?: string } {
  try {
    const raw = readFileSync(resolve(process.cwd(), 'firebase-applet-config.json'), 'utf-8');
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

const firebaseConfig = loadFirebaseConfig();
const projectId =
  process.env.FIREBASE_PROJECT_ID ||
  process.env.GOOGLE_CLOUD_PROJECT ||
  firebaseConfig.projectId;

if (!getApps().length) {
  initializeApp(projectId ? { projectId } : {});
}

export const adminAuth = getAuth();