# Lost & Found Detective

AI-assisted campus lost-and-found web app, built for the PromptWars × NIAT Aurora Hackathon.

## Run locally

1. Install Node.js 22 or newer.
2. Run `npm install` and `npm run dev` for the React app. Vite uses fictional, clearly labeled demo data when the API is not available.
3. In a second terminal run `npm run server` for the Express API.
4. Copy `.env.example` to `.env` and configure `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `GEMINI_API_KEY`.
5. Apply `supabase/schema.sql` to a Supabase project. New signups receive the `student` role from a database trigger. Assign `staff` and `admin` roles only through trusted administrative SQL or tooling.

Demo mode uses no real student data. Use the “Switch demo role” control to preview Student, Campus staff, and Administrator navigation. Demo submissions are held in browser local storage. With Supabase configured, report submission requires a signed-in session and the client sends its access token to the API.

## Production

Build with `npm run build`. For a Docker image, pass the public `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as build arguments so the browser client can initialize. Deploy the Dockerfile to Cloud Run. Provide `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, and optionally `GEMINI_MODEL` and `MATCH_THRESHOLD` through Secret Manager or secure runtime environment variables. The service binds to Cloud Run's `PORT`. The anon key is designed to be public; keep the service role and Gemini keys server-side only.

The matching service compares only lost reports to found reports, rejects self matches, ranks three results, and exposes signal scores. It combines Gemini-extracted image attributes, token overlap for descriptions, category, color, brand, location, and time proximity; Gemini explains only the top three ranked pairs. The configurable default threshold is 35. New matches create private in-app alerts for both report owners. Ownership claims remain pending until campus staff approve or decline them.

## Security and limitations

- Public report reads exclude hidden reports; private ownership clues are in a separate, RLS-protected table.
- Role checks happen on the API and in database policies. The service role key bypasses RLS, so API routes must authenticate and authorize every operation.
- Set the `profiles.role` value only through trusted administrative provisioning. Do not promote roles from client-controlled form fields.
- Campus staff can review answers alongside private ownership clues and approve or decline a claim. Handoffs are coordinated by staff outside this app; a campus identity provider, push/email notification delivery, and admin user/settings screens need campus-specific configuration.

## Tests

Run `npm test` for the Vitest and React Testing Library frontend smoke test plus match-scoring tests. The TypeScript checks are part of `npm run build`.
