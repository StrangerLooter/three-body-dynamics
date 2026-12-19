# Security Incident Response Plan

## 1. Credential Leak (`GROQ_API_KEY`)
1. **Identify & Contain:** Check Vercel environment variables and Groq console usage logs.
2. **Revoke & Rotate:** Revoke the compromised key in Groq Console immediately and update `GROQ_API_KEY` in Vercel Production/Preview environments.
3. **Redeploy & Verify:** Trigger a clean Vercel deployment and verify `/api/health` + `/api/chat/stream`.

## 2. API Abuse / Unexpected Spend Spike
1. **Contain:** Enable Vercel Firewall / IP blocks or temporarily unset `GROQ_API_KEY` in Vercel to disable hosted AI while keeping the 3D physics simulator operational.
2. **Investigate:** Inspect Vercel function logs by `requestId` (never logging user secrets).
3. **Upgrade Controls:** If distributed abuse exceeds per-instance limits, attach Upstash Redis / Vercel KV to `server/assistant/rateLimiter.js`.

## 3. Malicious Dependency or XSS Report
1. **Contain & Patch:** Run `npm audit`, isolate affected component, verify `ChatFormatter.jsx` (`trust: false`) and CSP headers in `vercel.json`.
2. **Rollback:** Use Vercel instant deployment rollback to the last verified production build if needed.
