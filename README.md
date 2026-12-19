# RentSafe

RentSafe is a rental property inspection and safety app. It helps renters document a property's condition, keep photo evidence, and create inspection reports.

## Features

- Create and manage rental property records
- Record inspections and attach photo evidence
- Review and compare inspections
- Generate PDF inspection reports
- Sign in and manage a personal profile
- Store app data and authentication with Firebase

## Requirements

- [Node.js](https://nodejs.org/) (or [Bun](https://bun.sh/))
- Firebase project configured for the app
- Gemini API key for AI-powered features

## Getting started

1. Install dependencies:

   ```sh
   npm install
   ```

   Or, with Bun:

   ```sh
   bun install
   ```

2. Create a `.env` file from `.env.example` and set `GEMINI_API_KEY`. Set `APP_URL` to the app's public URL when deploying; locally it can be omitted unless a feature needs it.

3. Configure Firebase using the project configuration file `firebase-applet-config.json`. Set up Firebase Authentication, Firestore, and Storage as required by your deployment. The repository includes Firestore rules, storage rules, and Firestore indexes; review and deploy them with your Firebase project.

4. Start the development server:

   ```sh
   npm run dev
   ```

   The app will print its local URL when the server starts.

## Available scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the app's development server |
| `npm run build` | Build the frontend for production |
| `npm run preview` | Preview the production frontend build |
| `npm run start` | Start the server in production mode |
| `npm run lint` | Run the TypeScript check |

## Security

Keep secrets such as `GEMINI_API_KEY` out of source control. Review `firestore.rules`, `storage.rules`, and `security_spec.md` before deploying, and apply the rules to your Firebase project.

## License

No license file is currently included. All rights are reserved unless a license is added.

