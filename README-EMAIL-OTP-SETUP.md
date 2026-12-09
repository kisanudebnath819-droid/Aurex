DD AI — Gmail OTP Login Setup
==============================

The email flow now sends a 8-digit code, verifies it on the server, and signs the user into Firebase with a Firebase custom token. Existing Google and Guest entry points remain.

Required server configuration (never commit these values):
1. Create a Google App Password for the Gmail account used to send DD AI email. Do not use the normal Gmail password.
2. Set SMTP_HOST=smtp.gmail.com, SMTP_PORT=465, SMTP_USER, SMTP_PASS, and SMTP_FROM in the server .env file.
3. In Firebase Console, create a Firebase Admin service-account key for project aurexai-2026. Encode the complete JSON file as Base64 and set FIREBASE_SERVICE_ACCOUNT_BASE64 in the server environment. Do not place the JSON key file in this project ZIP or public folder.
4. Set OTP_PEPPER to a long random secret.
5. Run npm install, then start the server. The server must run on Node.js 20 or newer.

Security notes:
- OTPs expire after 15 minutes, are hashed server-side, and have a five-attempt limit. Send requests are rate-limited.
- This implementation keeps OTPs in server memory. Restarting the server invalidates pending codes. For multi-instance production deployments, move OTP state and rate limits to a shared store such as Redis.
- Configure HTTPS for deployment. Never expose SMTP credentials or the Firebase Admin service account to browser code.
- Firebase Authentication must be enabled in the Firebase project. The Admin service account must belong to the same Firebase project as the web app.

This archive does not contain .env, SMTP credentials, Firebase Admin private key, or node_modules. Live email delivery and Firebase sign-in require your own server-side credentials and cannot be verified from this ZIP alone.


Troubleshooting when OTP does not arrive
----------------------------------------
- If the app says email delivery is not configured, the server's .env is missing SMTP_HOST, SMTP_PORT, SMTP_USER, or SMTP_PASS.
- For Gmail, use smtp.gmail.com, port 465 (SSL) or 587 (STARTTLS), your full Gmail address as SMTP_USER, and a Google App Password as SMTP_PASS. A normal Gmail password will not work.
- Set SMTP_FROM to the same Gmail address (or an authorized sender). Restart the Node server after changing .env.
- Check Spam/Promotions and the server terminal for the exact SMTP error. Do not paste SMTP passwords or Firebase service-account keys into chat.
- OTP sending cannot be made live by changing front-end code alone; the server owner must configure valid SMTP and Firebase Admin credentials.
