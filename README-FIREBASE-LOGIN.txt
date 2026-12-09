DD AI — Firebase Login Setup (V18)
==================================

Email OTP login uses Firebase Admin SDK on the server to create/find the user and issue a Firebase custom token after the email code is verified. Configure FIREBASE_SERVICE_ACCOUNT_BASE64 on the server as described in README-EMAIL-OTP-SETUP.md. Never put the service-account JSON in public files or this ZIP.

Google sign-in remains a Firebase Web Auth provider. Enable Google in Firebase Console → Authentication → Sign-in method and add the deployed hostname under Authorized domains. Google sign-in may be blocked in some Android embedded WebViews; use the hosted site in Chrome if needed.

Guest sign-in remains Firebase Anonymous Authentication. Enable Anonymous in Firebase Console → Authentication → Sign-in method.

The Firebase Web API key in public/firebase-auth.js is a client identifier, not an admin credential. Restrict it to the required APIs and website referrers. Keep Firebase Security Rules enabled and appropriately restrictive.

AUREX AI email OTP messages use the supplied AUREX logo as an inline image. Configure SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and optional SMTP_FROM in the server .env file. The email Continue flow sends a six-digit code and verifies it through the existing Firebase Admin custom-token flow.
