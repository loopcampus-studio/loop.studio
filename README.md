# LoopCampus Digital Studio

A new, professional website project for LoopCampus Digital Studio — a student-run digital marketing and branding agency founded by **RAHUL KUNCHIPUDI**.

This is a fresh project built from scratch. It is not a modification of any existing site.

## Public contact details

- Phone: **9148156509**
- Email: **loopcampusdigitalstudio@gmail.com**
- Admin username: **loopcampus.online**
- Admin password: set via the `ADMIN_PASSWORD` environment variable (server-side only)

## Tech stack (Option A — recommended for simplicity)

- Node.js + Express backend
- **SQLite** (via `sql.js`, pure JavaScript/WASM — no native compilation, no external database service required)
- Multer for image uploads to the persistent `uploads/` folder
- Nodemailer/SMTP for transactional email
- express-session for server-side authentication
- Vanilla HTML/CSS/JS frontend

## Features

1. **Public website** — Home/hero, Services grid, Selected Work portfolio, About (founder profile), Contact form, Footer with contact details and social links.
2. **Owner-only admin area** (`/admin`) — secure sign-in/sign-out, session expiration (~8 hours), login rate limiting (5 attempts per 15 minutes per IP), no public registration, no team accounts. All admin API and upload endpoints are protected.
3. **Content management** — manage services, portfolio projects, people profiles, images, and site settings without editing code. Changes persist to SQLite and appear on the public site after reload.
4. **Premium admin UI** — deep aubergine/ink (#24152b), warm ivory (#fdfbf5), vivid lime (#c4ff00) accents; editorial typography; confirmation dialogs; empty states; keyboard-accessible.
5. **Transactional email** — SMTP contact-form notifications to the studio inbox, optional visitor acknowledgement, email templates, test email.
6. **Security** — bcrypt password hashing, HttpOnly/SameSite=Lax/signed session cookies, CSRF protection, file-upload validation (MIME + 5 MB max), no secrets in frontend or public responses.

## Folder structure

```
loopcampus-studio/
├── server.js                 # Node.js + Express backend entry point
├── package.json              # Dependencies and scripts
├── .env.example              # Environment variable template (copy to .env)
├── .env                      # Local environment (created by you — never commit)
├── .gitignore                # Ignores node_modules, .env, uploads, data
├── README.md                 # This file
├── data/
│   └── loopcampus.sqlite     # SQLite database (created on first run)
├── uploads/                  # Uploaded images (persistent)
└── src/
    ├── db.js                 # SQLite database layer (sql.js)
    ├── public/               # Public website frontend
    │   ├── index.html
    │   ├── css/style.css
    │   └── js/main.js
    ├── admin/                # Owner-only admin area
    │   ├── index.html        # Admin shell
    │   ├── login.html        # Owner sign-in page
    │   ├── css/admin.css
    │   └── js/admin.js
    └── routes/
        ├── api.js            # Public API (settings, services, portfolio, people, contact)
        ├── admin.js          # Protected admin CRUD API
        ├── auth.js           # Owner login / logout / session
        ├── upload.js         # Protected image upload
        └── email.js          # Protected transactional email (SMTP)
```

## Local setup

1. Open Terminal in the project folder:
   ```bash
   cd /Users/rahulk/loopcampus-studio
   ```

2. Copy the environment template:
   ```bash
   cp .env.example .env
   ```

3. Edit `.env` and set at minimum:
   ```
   ADMIN_PASSWORD=your-strong-password-here
   SESSION_SECRET=a-long-random-string-here
   ```

4. Install dependencies:
   ```bash
   npm install
   ```

5. Start the server:
   ```bash
   npm start
   ```

6. Open the site:
   - Public site: `http://localhost:3000`
   - Admin area: `http://localhost:3000/admin`
   - Login: `http://localhost:3000/auth/login`
   - Sign in with username `loopcampus.online` and the password you set in `ADMIN_PASSWORD`.

## Deployment

This is a Node.js application and **cannot** be hosted on GitHub Pages alone. Target a Node.js-capable host such as Render or Railway.

1. Push the code to a GitHub repository.
2. Create a Web Service on Render/Railway, connect the repository, and set:
   - Build command: `npm install`
   - Start command: `npm start`
3. Add these environment variables in your host dashboard:
   - `ADMIN_PASSWORD` — your secure admin password
   - `SESSION_SECRET` — a long random string
   - `NODE_ENV` — `production`
4. Optional email variables: `EMAIL_PROVIDER`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`, `STUDIO_INBOX`.

### Important: file persistence on Render/Railway

Some hosts (e.g. Render's free tier) have an **ephemeral filesystem** — files in `uploads/` and `data/` are deleted on redeploy/restart. Database content would be lost too if stored on the ephemeral disk.

To make content and images persist permanently:
- Use a host with persistent disk/storage (e.g. Render Disk, Railway Volume), or
- Replace local file storage with cloud storage (e.g. Supabase Storage, AWS S3, Cloudinary).

For a new solo-founder site, re-uploading images after redeploy is usually acceptable.

## How to use the admin area

1. Go to `http://localhost:3000/auth/login` (or your deployed domain + `/auth/login`).
2. Sign in with username `loopcampus.online` and your `ADMIN_PASSWORD`.
3. Use the left navigation to manage:
   - **Overview** — real site status (configured, email, last saved).
   - **Website content** — site title, tagline, hero, about, contact info, footer, social links.
   - **Services** — add, edit, hide/show, delete, reorder services.
   - **Portfolio** — add project cards with images, categories, client names (mark samples clearly).
   - **People** — public-facing profiles only (name, role, bio, photo, social links). Does NOT create accounts or admin access.
   - **Images** — upload, preview, copy URLs, delete images (max 5 MB, JPEG/PNG/WebP/GIF).
   - **Email** — configure templates, enable/disable automations, send test email.
   - **Settings** — maintenance mode.
4. Click **Save** to make changes live. Changes appear on the public site after reload.
5. Sign out when done.

### Important notes

- **Sample content is clearly marked.** Starter services, portfolio entries, and the founder profile are labeled "SAMPLE" until you replace them with real work.
- **Saving makes edits live.** There is no separate draft/publish workflow — saving writes to the database and appears on the public site on next reload.
- **Unsaved changes:** If you navigate away with unsaved edits, you'll see a confirmation warning.
- **Deleting:** Destructive actions require confirmation.

## Image uploads

- Supported types: JPEG, PNG, WebP, GIF
- Maximum file size: 5 MB
- Images are stored persistently in the `uploads/` folder
- After uploading, copy the image URL and paste it into portfolio or people image fields
- Each image has alt text for accessibility

## Email automation

When a visitor submits the contact form:

1. A notification is sent to `loopcampusdigitalstudio@gmail.com` (your studio inbox) — if enabled and configured
2. Optionally, an acknowledgement is sent to the visitor — if enabled and configurable in admin settings

To enable email:
1. Set SMTP variables in `.env` (see `.env.example`)
2. Restart the server
3. Go to Admin → Email → Send test email to verify delivery
4. Enable/disable notifications and acknowledgements as desired

If SMTP credentials are missing, the admin shows "Email not configured" with setup instructions.

**No marketing lists:** Contact form submitters are never added to a marketing list. Bulk marketing email is not implemented.

## Testing checklist

Before deploying, verify:

- [ ] Public site loads on mobile, tablet, and desktop
- [ ] Contact form accepts valid submissions and rejects invalid ones
- [ ] Contact form is rate-limited (max 6 per hour per IP)
- [ ] Admin sign-in works with `loopcampus.online` / your `ADMIN_PASSWORD`
- [ ] Invalid login is rejected (rate-limited after 5 attempts per 15 minutes)
- [ ] Admin APIs reject requests without a valid session and valid CSRF token
- [ ] You can add, edit, hide/show, and delete services, portfolio items, and people
- [ ] Image upload works (valid types/sizes accepted; invalid ones rejected)
- [ ] Changes appear on the public site after saving and reloading
- [ ] Sign-out works and session is invalidated
- [ ] Email status shows "not configured" until SMTP variables are set
- [ ] Test email sends successfully after SMTP setup

## Security

- Admin authentication is server-side (express-session with signed cookies)
- Password is hashed with bcrypt and read only from the `ADMIN_PASSWORD` environment variable
- No passwords or secrets in frontend code, Git, logs, or public responses
- Login rate-limited to 5 attempts per 15 minutes per IP
- Contact form rate-limited to 6 submissions per hour per IP
- All admin API and upload endpoints require a valid session and CSRF token
- File uploads validated by MIME type and size (max 5 MB)
- `.env` is in `.gitignore` — never commit it
- `.env.example` contains placeholder variable names only

## Constraints & notes

- Do not copy or modify an existing project — this was built from scratch.
- No real client endorsements, awards, addresses, or business claims are invented.
- Sample content is labeled "Sample" until replaced by the owner.
- Do not deploy, change DNS, or create paid services without explicit owner permission.
- If the admin area cannot be securely protected with your chosen hosting, ensure `NODE_ENV=production` (secure cookies) and a persistent disk are configured first.
# loop-studio
