# Guardian operations

Open Workspace tools → Guardian after owner login. The visible web app refreshes the report once per minute while idle. A banner flags repeated denials or throttling in the current window or among the latest 20 saved events from the last day. No notifications are delivered when the app is closed.

Live counts cover the current and previous 59 minute buckets on this process. Five refusals in a minute or the first throttled request in that minute trigger a server warning and a best-effort audit write. No request body, IP, credential or identity is copied into Guardian events. The owner report shows up to 20 matching events from 30 days. This is a display window. The underlying audit table retains its existing retention policy. A failed write, abrupt process exit or unavailable database can leave gaps. No permanent access block is triggered by failed logins.

## Incident response

1. Check for expired credentials, unexpected companion sessions and retry loops. A rejection alone does not prove compromise.
2. If needed, confirm the combined pause and disconnect action. Verify both outcomes separately. It revokes current companion sessions on this instance and pauses the shared worker. Running work can finish. It does not prevent new logins, credential use, task submissions or device pairing.
3. For suspected owner token exposure, use a trusted device and the hosting console. Preserve logs, replace the affected credential in secret storage and restart all instances. Verify the previous credential fails. Review pending work before resuming.
4. Check trusted backup integrity in an isolated restore environment before recovery. Never restore over live data without approval.

This covers AUREX API access only. External business telemetry, OS monitoring and automatic credential rotation are outside this release.

## Companion session policy

Three authenticated requests outside a companion's scope within 60 seconds flag that session once. Unknown credentials never count toward another session. A misconfigured client can cause an alert. By default existing permissions continue until expiry or manual revocation. Only after owner approval, setting AUREX_GUARDIAN_REVOKE=true and restarting the service enables automatic revocation of that single token. Remove this setting and restart to return to alert-only. Restarting invalidates all in-memory companion sessions. A revoked device needs a new token. The report shows the last session alert since startup and saved history when available.

## Business review

Guardian accepts three manual hourly totals for one business at a time. This owner-only check provides review suggestions, does not retain the submitted counts in Guardian and never contacts the business. Counts are unverified. Do not enter customer records or credentials. No external business is enrolled.
