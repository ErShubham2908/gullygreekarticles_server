# GullyGreek Articles — Server (`gullygreekarticles_server`)

Backend REST API and real-time **Socket.io** server for **GullyGreek Articles**, built with **Node.js**, **Express**, **MongoDB (Mongoose)**, **JWT**, **Google Auth Library**, **Multer**, and **Socket.io**.

- **Repository**: https://github.com/ErShubham2908/gullygreekarticles_server
- **Branches**: `main` (default deploy branch) & `Home`
- **Frontend Repo**: https://github.com/ErShubham2908/gullygreekarticles_client

---

## Key Capabilities
- **Server-Side 20% Paywall Enforcement**: Unauthenticated requests to **Paid** articles return **only the first 20% of words** (paragraph boundaries preserved) and strip `middleImage`, `conclusionImage`, and `extraImages` over the network — impossible to bypass via browser DevTools.
- **JWT Auth + Direct Google / Gmail Sign-In**: Supports standard email/password signup/login (`bcryptjs`) **and** verified Google ID token sign-in (`google-auth-library` via `POST /api/auth/google`), issuing HTTP-only cookies + Bearer JWTs.
- **Role-Based Access Control (RBAC)**: `user`, `superuser` (verified author), and `admin` (full control to add/remove any user or article with cascading cleanup). Public signup never allows `role: 'admin'`.
- **Multi-Image Upload Validation**: Multer enforces a **compulsory `headerImage`** on create, plus optional `middleImage`, `conclusionImage`, and up to 12 `extraImages` (JPEG/PNG/WebP/GIF, max 5 MB each).
- **Real-Time Socket.io**: Article rooms (`article:<slug>`) for live reader counts, instant claps & comments; user rooms (`user:<userId>`) for bell + toast notifications; global `article:published` broadcast.
- **Cloud-Ready Security**: `trust proxy` enabled for Render/reverse proxies, Helmet headers (`crossOriginResourcePolicy: 'cross-origin'`), multi-origin CORS (`CLIENT_URL`), and API rate limiting (400 req / 15 min).

---

## Folder Structure

```text
server/
├── package.json
├── .env.example
├── uploads/                           # Local image store (gitignored, auto-created)
└── src/
    ├── server.js                      # Entry point: DB connect, HTTP server, 0.0.0.0:PORT, Socket.io
    ├── app.js                         # Express app, trust proxy, Helmet, CORS, rateLimit, routes, errors
    ├── config/
    │   └── db.js                      # Mongoose connection helper
    ├── models/
    │   ├── User.js                    # Auth, googleId, authProvider, role, bio, followers/following, bookmarks
    │   ├── Article.js                 # Title, slug, body, tags, isPaid, 4 image fields, stats
    │   ├── Comment.js                 # Article responses & optional parentComment
    │   └── Notification.js            # User notifications (new_article, clap, comment, follow, admin)
    ├── middleware/
    │   ├── auth.js                    # protect, optionalAuth, authorize(...roles), extractToken
    │   ├── upload.js                  # Multer disk storage, MIME/size checks, slot field configs
    │   └── errorHandler.js            # 404 & centralized Mongoose/Multer error handler
    ├── utils/
    │   ├── jwt.js                     # signToken, verifyToken, cookie helpers
    │   ├── paywall.js                 # 20% truncation & viewer/summary serializers
    │   └── slug.js                    # Unique slug, ~220 wpm readTime & tag parser
    ├── controllers/
    │   ├── authController.js          # register, login, googleLogin, logout, getMe
    │   ├── articleController.js       # CRUD, filters/search, claps, bookmarks, notifications
    │   ├── commentController.js       # get, add (+ socket & notify), delete
    │   ├── userController.js          # profile, update bio/avatar, follow, notifications
    │   └── adminController.js         # stats, add/update/remove any user or article
    ├── routes/
    │   ├── authRoutes.js              # /api/auth/*
    │   ├── articleRoutes.js           # /api/articles/*
    │   ├── commentRoutes.js           # /api/comments/*
    │   ├── userRoutes.js              # /api/users/*
    │   └── adminRoutes.js             # /api/admin/* (protect + authorize('admin'))
    ├── sockets/
    │   └── index.js                   # Room join/leave, live reader counter, user rooms
    └── scripts/
        ├── seed.js                    # Seeds Admin, Superuser, User & 4 sample Free/Paid articles
        └── testPaywall.js             # Automated unit assertions for 20% paywall logic
```

---

## Complete Function & Module Reference

| File | Function / Export | Responsibility |
| :--- | :--- | :--- |
| `config/db.js` | `connectDB(uri)` | Connects Mongoose to `MONGODB_URI` with `strictQuery: true`. |
| `server.js` | `startServer()` | Connects MongoDB, creates HTTP server, attaches Socket.io, binds `0.0.0.0:PORT`. |
| `app.js` | `app` | Configures `trust proxy`, Helmet, multi-origin CORS, Morgan, JSON/cookie parsers, `/api` rate limiter, `/uploads` static serving, routes, and error handlers. |
| `models/User.js` | `comparePassword(plain)` | Checks plaintext password against `bcrypt` hash (returns `false` for Google-only accounts without password). |
| `models/User.js` | `hashPassword(plain)` | Generates salt (cost 10) and hashes password. |
| `models/User.js` | `toSafeObject()` | Strips `passwordHash` and `__v` before sending to client. |
| `controllers/authController.js` | `register` | Public signup (`user`/`superuser` only; blocks `admin` escalation). |
| `controllers/authController.js` | `login` | Email/password login issuing HTTP-only cookie + JSON JWT. |
| `controllers/authController.js` | `googleLogin` | Verifies Google ID token via `OAuth2Client.verifyIdToken`, finds/links or creates Google user, issues JWT. |
| `controllers/authController.js` | `logout` / `getMe` | Clears session cookie; returns authenticated user profile. |
| `controllers/articleController.js` | `parseBoolean(val)` | Normalizes form-data boolean flags (`'true'`, `'1'`, `'on'`). |
| `controllers/articleController.js` | `listArticles` | Lists published summaries with search, tag, `access=free\|paid`, sorting (`latest`/`trending`/`views`), pagination, and top tags. |
| `controllers/articleController.js` | `listMyArticles` | Returns all published & draft articles authored by logged-in user. |
| `controllers/articleController.js` | `getArticleBySlug` | Increments `views`, applies `serializeArticleForViewer(article, req.user)` (20% paywall gate), attaches bookmark/follow flags. |
| `controllers/articleController.js` | `getArticleById` | Owner/Admin fetch for editing. |
| `controllers/articleController.js` | `createArticle` | Enforces compulsory `headerImage`, saves optional images, broadcasts `article:published`, notifies followers via DB + Socket.io. |
| `controllers/articleController.js` | `updateArticle` | Owner/Admin update of text, tags, `isPaid`, status, and image replacements/removals. |
| `controllers/articleController.js` | `deleteArticle` | Owner/Admin delete with cascade removal of comments and user bookmarks. |
| `controllers/articleController.js` | `clapArticle` | Increments `clapsCount`, emits `article:clap` to article room. |
| `controllers/articleController.js` | `toggleBookmark` | Adds/removes article ID from `user.bookmarks`. |
| `controllers/commentController.js` | `getComments` / `addComment` / `deleteComment` | Lists comments, creates comment (+ emits `comment:new` & notifies author), owner/admin deletion. |
| `controllers/userController.js` | `getUserProfile` / `updateMyProfile` / `toggleFollow` | Public profile (+ own bookmarks), bio/name/avatar update, follow toggle with notification. |
| `controllers/userController.js` | `getMyNotifications` / `markNotificationsRead` | Latest 25 notifications + `unreadCount`; marks all unread read. |
| `controllers/adminController.js` | `getStats` | Parallel counts + MongoDB `$group` aggregation for views & claps. |
| `controllers/adminController.js` | `listUsers` / `createUser` / `updateUser` / `deleteUser` | Full user CRUD; prevents self-deletion and cascades articles, comments & follow lists. |
| `controllers/adminController.js` | `listAllArticles` / `createArticleAsAdmin` / `deleteArticleAsAdmin` | Full article CRUD (including drafts & assigning any author) with cascade cleanup. |
| `utils/paywall.js` | `truncateToTwentyPercent(text)` | Slices text to `Math.ceil(words * 0.2)` preserving paragraph breaks. |
| `utils/paywall.js` | `serializeArticleForViewer(doc, viewer)` | Full content if Free or logged in; 20% + stripped secondary images if Paid & Guest. |
| `utils/paywall.js` | `serializeArticleSummary(doc)` | Feed card summary with 28-word excerpt (no full `body`). |
| `utils/slug.js` | `generateSlug` / `estimateReadTime` / `parseTags` | Unique SEO slug, ~220 wpm read time, normalized tag array (max 8). |
| `utils/jwt.js` | `getJwtSecret` / `signToken` / `verifyToken` / `getCookieOptions` / `attachAuthCookie` / `clearAuthCookie` | JWT signing & verification + production cross-site cookie flags (`sameSite: 'none', secure: true`). |
| `middleware/auth.js` | `extractToken` / `protect` / `optionalAuth` / `authorize(...roles)` | Reads Bearer/cookie token, enforces 401/403, or attaches nullable `req.user`. |
| `middleware/upload.js` | `fileFilter` / `articleImageUpload` / `avatarUpload` / `fileToPublicPath` | Multer storage, 5 MB limit, MIME allowlist, converts uploaded file to `/uploads/<filename>`. |
| `middleware/errorHandler.js` | `notFoundHandler` / `errorHandler` | Centralized 404, Multer, and Mongoose error handler. |
| `sockets/index.js` | `initSocketServer` / `emitReaderCount` | Manages `user:<id>` & `article:<slug>` rooms and live reader count broadcasts. |
| `scripts/seed.js` | `upsertUser` / `seed` | Idempotently creates Admin, Superuser, User & 4 sample Free/Paid articles. |
| `scripts/testPaywall.js` | (assertion script) | Unit test asserting exact 20% truncation & secondary image stripping. |

---

## REST API Summary
- **Health**: `GET /api/health`
- **Auth**: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/google`, `POST /api/auth/logout`, `GET /api/auth/me`
- **Articles**: `GET /api/articles`, `GET /api/articles/me/mine`, `GET /api/articles/by-id/:id`, `GET /api/articles/:slug`, `POST /api/articles`, `PUT /api/articles/:id`, `DELETE /api/articles/:id`, `POST /api/articles/:id/clap`, `POST /api/articles/:id/bookmark`
- **Comments**: `GET /api/articles/:id/comments`, `POST /api/articles/:id/comments`, `DELETE /api/comments/:id`
- **Users**: `GET /api/users/:id`, `PUT /api/users/me`, `POST /api/users/:id/follow`, `GET /api/users/me/notifications`, `POST /api/users/me/notifications/read`
- **Admin** (`role: 'admin'`): `GET /api/admin/stats`, `GET/POST /api/admin/users`, `PATCH/DELETE /api/admin/users/:id`, `GET/POST /api/admin/articles`, `DELETE /api/admin/articles/:id`

## Socket.io Events
- Client → Server: `user:register`, `article:join`, `article:leave`
- Server → Client: `article:readers`, `article:clap`, `comment:new`, `article:published`, `notification:new`

---

## Environment Variables (`.env`)

```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27017/inkspire
JWT_SECRET=change-this-to-a-long-random-secret-key
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:3000

# Optional: Google Sign-In OAuth Client ID (must match client NEXT_PUBLIC_GOOGLE_CLIENT_ID)
GOOGLE_CLIENT_ID=

# Used by npm run seed
ADMIN_NAME=Platform Admin
ADMIN_EMAIL=admin@inkspire.local
ADMIN_PASSWORD=Admin@12345
```

---

## Run, Seed & Test

```powershell
npm install
npm run test:paywall   # verify server-side 20% paywall assertions
npm run seed           # seed Admin, Superuser, User & sample articles
npm run dev            # nodemon dev server on 0.0.0.0:5000
npm start              # production node server
```

### Demo Accounts (from `npm run seed`)
| Role | Email | Password |
| :--- | :--- | :--- |
| **Admin** | `admin@inkspire.local` | `Admin@12345` |
| **Superuser** | `superuser@inkspire.local` | `Password@123` |
| **User** | `maya@inkspire.local` | `Password@123` |

## Render Deployment Notes
- **Branch**: `main` | **Build**: `npm install` | **Start**: `npm start`
- Set `NODE_ENV=production`, `MONGODB_URI` (MongoDB Atlas), `JWT_SECRET`, `CLIENT_URL` (your Vercel URL), and optional `GOOGLE_CLIENT_ID`.
- *Note*: Free-tier Render disks are ephemeral — swap `src/middleware/upload.js` to Cloudinary/S3 for permanent uploaded images in production.
