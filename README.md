# Family Health Tracker Template

A configurable Firebase + React template for tracking vitals for any focal person: a parent, spouse, sibling, patient, or other family member.

Preserved features include:

- Vitals dashboard
- Blood pressure entry
- Trends and history views
- SmartBP CSV import/export
- Admin portal for access IDs
- Guest demo mode
- Soft deletes and restore
- Editing readings
- Search

## Privacy-first template design

The public repository should not contain private credentials, patient details, personal photos, access IDs, or Firebase deployment targets. Local setup writes private values into ignored files:

- `.env.local`
- `.firebaserc`

Do not commit those files.

## Prerequisites

- Node.js
- Firebase project
- Firebase CLI if deploying: `npm install -g firebase-tools`

In your Firebase project, enable:

- Authentication → Anonymous sign-in
- Firestore Database
- Hosting, if you want to deploy to Firebase Hosting

## Setup

```bash
npm install
npm run setup
npm run dev
```

The setup script asks for:

1. Firebase web app credentials
2. Firebase project/deployment ID
3. App name
4. Admin display name
5. Admin access ID/code
6. Focal person name/nickname/relationship
7. Basic focal-person defaults

It writes `.env.local` and `.firebaserc` locally. Both are ignored by Git.

## Environment variables

You can also copy `.env.example` to `.env.local` manually.

Required Firebase values:

```env
VITE_FIREBASE_API_KEY="..."
VITE_FIREBASE_AUTH_DOMAIN="..."
VITE_FIREBASE_PROJECT_ID="..."
VITE_FIREBASE_STORAGE_BUCKET="..."
VITE_FIREBASE_MESSAGING_SENDER_ID="..."
VITE_FIREBASE_APP_ID="..."
```

App values:

```env
VITE_APP_NAME="Family Health Tracker"
VITE_FOCAL_PERSON_ID="focal-person"
VITE_FOCAL_PERSON_DISPLAY_NAME="Focal Person"
VITE_FOCAL_PERSON_NICKNAME="Loved One"
VITE_BOOTSTRAP_ADMIN_NAME="Admin"
VITE_BOOTSTRAP_ADMIN_ACCESS_ID="your-private-admin-code"
```

## Firestore rules note

The included Firestore rules allow the default focal-person document ID:

```txt
focal-person
```

If you change `VITE_FOCAL_PERSON_ID`, also update `isFocalPatient()` in `firestore.rules` before deploying rules.

Deploy rules and hosting:

```bash
firebase login
firebase deploy --only firestore:rules,hosting
```

## First admin login

After setup, run the app and enter your private `VITE_BOOTSTRAP_ADMIN_ACCESS_ID`. The app creates that admin access record in Firestore. From the Admin screen, add other access IDs and optionally remove/disable the bootstrap code.

## Privacy checklist before publishing your fork

Run:

```bash
rg -n "AIza|firebaseapp.com|firebasestorage.app|web.app|access ID|password|private|patient name" . --glob '!node_modules' --glob '!package-lock.json'
```

Confirm that no real Firebase project IDs, API keys, names, personal photos, or private access codes are committed.
