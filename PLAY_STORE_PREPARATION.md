# AUREX AI — deployment and Play Store preparation

This project is a Node.js web app with a PWA manifest. It is **not yet an Android App Bundle**.

## Local run
- Node.js 20 or newer
- `npm install`
- Copy `.env.example` to `.env` and fill in the required server-side credentials
- `npm start`
- Open `http://127.0.0.1:3000`

## Required production configuration
Set these as private environment variables on your hosting provider:
- `OPENROUTER_API_KEY` (if using the configured Llama model)
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` (email OTP)
- `FIREBASE_SERVICE_ACCOUNT_BASE64` (Firebase Admin email OTP)
- `OWNER_PASSWORD` (unique, strong owner-panel password)
- `OTP_PEPPER` (unique random secret)
- Configure Firebase Authentication providers and authorized domains.

Never put `.env`, SMTP passwords, provider API keys, Firebase service-account JSON, or signing keys in the public folder or a public Git repository.

## Before Play Store packaging
1. Deploy this app to a stable HTTPS domain. A Cloudflare Quick Tunnel URL is temporary and should not be the production origin.
2. Test login, Google sign-in, guest sign-in, email OTP delivery/verification, chat, image uploads, and owner tools on the deployed domain.
3. Generate the Android Trusted Web Activity (TWA) package for the stable domain.
4. Publish `/.well-known/assetlinks.json` for the Android package ID and signing certificate fingerprint.
5. Build and sign an Android App Bundle (`.aab`) with a securely stored upload key.
6. Complete Play Console store listing, privacy policy, Data Safety, content rating, target audience, testing and review steps.

A TWA/AAB cannot be correctly finalized from this archive alone: the final HTTPS domain, Android package ID, signing certificate fingerprint, and release signing key are required.

## Important implementation notes
- Owner-panel password is now read from `OWNER_PASSWORD`; there is no default password in the source.
- If `OTP_PEPPER` is not configured, a random per-process value is generated. Configure a stable secret in production so pending OTP verification behaves consistently across restarts.
- OTPs, owner sessions and some notification state are currently held in server memory. A multi-instance production deployment should use a shared persistent store and add production-grade monitoring/rate limiting.
- Review the app's privacy disclosures and actual data flows before submitting Data Safety declarations.
