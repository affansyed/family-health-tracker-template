# Family Health Tracker Template

A privacy-first React + Firebase template for creating a single-person health/vitals tracker for any focal person: a parent, spouse, sibling, patient, client, or loved one.

The template includes:

- Vitals dashboard
- Blood pressure entry
- Vitals history and search
- Trends/charts
- SmartBP CSV import/export
- Admin portal for managing access IDs
- Soft delete/restore for readings
- Reading editing
- Firebase Hosting + Firestore rules

## How this template works

This repo intentionally does **not** include any real Firebase project config, private access IDs, patient names, personal photos, or deployment settings.

When someone clones the repo, they run:

```bash
npm run setup
```

The setup script asks for their own Firebase credentials, admin access code, focal-person name, and app basics. It writes those values into local-only files:

- `.env.local`
- `.firebaserc`

Those files are ignored by Git and should not be committed.

## Screenshots

### Setup script

![Interactive setup script](docs/screenshots/setup-script.svg)

### Private access screen

![Private access screen](docs/screenshots/access-screen.svg)

### Dashboard

![Vitals dashboard](docs/screenshots/dashboard.svg)

### Admin portal

![Admin portal](docs/screenshots/admin.svg)

## 1. Create your own copy

### Option A: Use as a GitHub template

Click **Use this template** on GitHub, then create your own private or public repo.

### Option B: Clone directly

```bash
git clone https://github.com/affansyed/family-health-tracker-template.git
cd family-health-tracker-template
```

## 2. Create a Firebase project

Go to [Firebase Console](https://console.firebase.google.com/) and create a new project.

In that project:

1. Create a **Web App** and copy its config values.
2. Enable **Authentication**.
3. Enable **Anonymous sign-in** under Authentication providers.
4. Create a **Firestore Database**.
5. Optionally enable **Firebase Hosting** if you want to deploy the app.

You will need these Firebase web app values:

- API key
- Auth domain
- Project ID
- Storage bucket
- Messaging sender ID
- App ID

## 3. Install dependencies

```bash
npm install
```

## 4. Run setup

```bash
npm run setup
```

The script will ask for:

1. Firebase API key
2. Firebase auth domain
3. Firebase project ID
4. Firebase storage bucket
5. Firebase messaging sender ID
6. Firebase app ID
7. App name
8. Focal person display name
9. Focal person nickname
10. Relationship label, e.g. parent, spouse, sibling, patient
11. Focal person gender/date of birth/weight if desired
12. Admin display name
13. Admin access ID/code

The admin access ID/code is how you first get into the Admin portal. Choose something private.

## 5. Run locally

```bash
npm run dev
```

Open the local URL shown by Vite, usually:

```txt
http://localhost:3000
```

Enter your admin access ID/code from setup. The app will create the initial admin user in Firestore.

## 6. Add family/user access IDs

Once logged in as admin:

1. Open **Admin**.
2. Add access IDs for family members, caregivers, or other users.
3. Choose whether each user is `admin` or `user`.
4. Share those access IDs privately.

Users sign in anonymously through Firebase and then enter their access ID inside the app.

## 7. Deploy to Firebase

Install the Firebase CLI if needed:

```bash
npm install -g firebase-tools
```

Login:

```bash
firebase login
```

Deploy Firestore rules and hosting:

```bash
firebase deploy --only firestore:rules,hosting
```

## Important Firestore rules note

By default, the app uses this focal-person document ID:

```txt
focal-person
```

The default `firestore.rules` file allows that ID.

If during setup you changed `VITE_FOCAL_PERSON_ID`, update this function in `firestore.rules` before deploying:

```js
function isFocalPatient(patientId) {
  return patientId == 'focal-person';
}
```

Change `'focal-person'` to your custom ID.

## Manual environment setup

Instead of running `npm run setup`, you can copy `.env.example`:

```bash
cp .env.example .env.local
```

Then fill in your values:

```env
VITE_FIREBASE_API_KEY="your-firebase-api-key"
VITE_FIREBASE_AUTH_DOMAIN="your-project.firebaseapp.com"
VITE_FIREBASE_PROJECT_ID="your-project-id"
VITE_FIREBASE_STORAGE_BUCKET="your-project.firebasestorage.app"
VITE_FIREBASE_MESSAGING_SENDER_ID="your-sender-id"
VITE_FIREBASE_APP_ID="your-web-app-id"

VITE_APP_NAME="Family Health Tracker"
VITE_FOCAL_PERSON_ID="focal-person"
VITE_FOCAL_PERSON_DISPLAY_NAME="Focal Person"
VITE_FOCAL_PERSON_NICKNAME="Loved One"
VITE_FOCAL_PERSON_RELATIONSHIP="family member"
VITE_FOCAL_PERSON_GENDER="other"

VITE_BOOTSTRAP_ADMIN_NAME="Admin"
VITE_BOOTSTRAP_ADMIN_ACCESS_ID="choose-a-private-admin-code"
```

Also create `.firebaserc` locally:

```json
{
  "projects": {
    "default": "your-firebase-project-id"
  }
}
```

## SmartBP CSV import/export

Admins can import SmartBP-style CSV files from the Admin page. The importer expects at least:

- `Date`
- `Systolic(mmHg)`
- `Diastolic(mmHg)`

Optional columns include pulse, weight, notes, source, and related SmartBP fields.

The history page can export readings back to CSV.

## Scripts

```bash
npm run setup    # interactive local setup
npm run dev      # run locally
npm run build    # production build
npm run preview  # preview production build
npm run lint     # TypeScript check
npm run clean    # remove dist
```

## Privacy checklist before publishing your own fork

Before making your fork public, run:

```bash
rg -n "AIza|firebaseapp.com|firebasestorage.app|web.app|access ID|password|private|patient name" . --glob '!node_modules' --glob '!package-lock.json' --glob '!dist'
```

Also check:

```bash
git status --ignored --short
```

Make sure these files are **not** tracked:

- `.env.local`
- `.firebaserc`
- Firebase service account JSON files
- personal photos
- any real patient/family data exports

## Git ignore protections

This repo ignores common local secret files, including:

```gitignore
.env*
!.env.example
.firebaserc
.firebase/
firebase-debug.log
firebase-applet-config.json
serviceAccount*.json
*service-account*.json
*.pem
*.key
```

## Medical disclaimer

This app is for personal organization and tracking only. It is not medical advice, diagnosis, or treatment. Consult a qualified healthcare professional for medical decisions.
