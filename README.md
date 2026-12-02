# Saas-Restaurant-Management-System

This repository contains three independent React and Tailwind CSS applications and a Node.js API server:

- `super` - super administrator app
- `admin` - restaurant administration app
- `customer` - customer app
- `server` - Express API with MongoDB

Run an application from its folder with `npm run dev`.

To run the API, copy `server/.env.example` to `server/.env`, set `MONGODB_URI`
to your MongoDB connection string, then run `npm install` and `npm run dev`
from the `server` folder. The health endpoint is
`http://localhost:3000/api/v1/health`.

Set `SUPER_ADMIN_SIGNUP_PIN` to a private 6-digit value and `JWT_SECRET` to a
random secret of at least 32 characters in `server/.env`. Super-admin signup is
`POST /api/v1/super-admin/auth/signup` with `email`, `password`, 4-digit `pin`,
and 6-digit `signupPin` (optional `name`). Login is
`POST /api/v1/super-admin/auth/login` with `email`, `password`, and the 4-digit
`pin`. Auth responses set an HTTP-only cookie.

Platform settings are available to an authenticated super admin at
`/api/v1/super-admin/settings`: `POST` creates the singleton settings document,
`GET` reads it, and `PATCH` applies a partial update. Send setting sections from
the `SuperSetting` model as the JSON body.
The settings routes verify the cookie's JWT and confirm that its super-admin
account still exists.
