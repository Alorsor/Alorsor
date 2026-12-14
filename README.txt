CHRISTMAS LINK WEBSITE — ADMIN DASHBOARD EDITION

This package adds a private admin dashboard to the existing wooden-doors Christmas greeting website.
The public greeting creator and admin dashboard use the SAME Express app and the SAME greetings.json records.
Recipient photos are stored in public/uploads. Deleting a complete greeting record in the dashboard also deletes its associated photo.

LOCAL SETUP (Windows / VS Code)
1. Extract this ZIP into a new folder and open that folder in VS Code. package.json should be at the top level.
2. In VS Code Terminal run: npm install
3. Copy .env.example to a new file named .env.
4. Open .env and replace both example values:
   ADMIN_PASSWORD=choose-your-own-private-password
   ADMIN_SESSION_SECRET=paste-a-long-random-secret-here
   Use a different long random value for ADMIN_SESSION_SECRET. Do not share these values or upload .env to GitHub.
5. Run: npm start
6. Open the public website at http://localhost:3000
7. Open the private dashboard at http://localhost:3000/admin

DASHBOARD FEATURES
- One password login.
- Summary counts for greetings, pictures, unique senders and unique recipients.
- Search sender and recipient names.
- View recipient photos and open each greeting link.
- Delete complete greeting records only. The associated uploaded picture is deleted with the record.

IMPORTANT STORAGE / DEPLOYMENT NOTE
This project currently uses local JSON-file storage (data/greetings.json) and local uploaded files (public/uploads). The dashboard reads from those exact same locations. This is suitable for local development and for a single server with persistent disk.
For deployment on a host with an ephemeral filesystem, records and pictures may disappear on redeploy/restart. Before relying on the public site, configure persistent storage or migrate BOTH greeting records and photos to a managed database/object storage. Do not assume this package is already connected to Supabase; it is not.
For Render, set ADMIN_PASSWORD and ADMIN_SESSION_SECRET in the service's Environment settings, and attach a persistent disk mounted at a path used for both DATA_DIR and uploads, or migrate storage to managed services. The upload directory also needs a persistent mount. Keep the admin dashboard on HTTPS in production.

The admin HTML can be visited without logging in, but no greeting records or admin operations are returned unless the server validates the HttpOnly signed session cookie.
