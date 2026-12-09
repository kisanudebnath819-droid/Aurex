DD AI LOGIN UPDATE — V18
========================

Login flow:
1. DD AI welcome screen: Continue as Guest, Continue with Google, Log in another way.
2. Email entry screen.
3. Server sends a 8-digit Gmail/email OTP.
4. User verifies the OTP.
5. Server creates/loads the Firebase user and returns a Firebase custom token; the browser signs in with that token.

Email OTP requires server-side Gmail SMTP settings and Firebase Admin credentials. Follow README-EMAIL-OTP-SETUP.md. No SMTP password or Firebase Admin private key is included in this ZIP.

Google and Guest entry points are retained. Existing chat, voice, logo, and other UI assets are unchanged.
