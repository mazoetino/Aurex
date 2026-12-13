# Concord.tech aggregate connector

Run this optional online tool separately from AUREX Private. It uses the official remote MCP URL https://api.concord.tech/mcp. It does not read the private vault, forward prompts, or send Concord results to any model.

On a trusted PC with Node 22 or later, open a terminal in tools/concord. Run `npm ci --ignore-scripts`, then `npm test` and `npm start`. Open the localhost login link in the same machine's browser. Check the organization and consent screen. Approve read access only. Leave writes and sharing individual data subject details disabled. No passwords, keys or callback URLs belong in chat or logs.

OAuth credentials stay in process memory. The client calls only allowlisted aggregate summary tools marked read-only with no required inputs and retains only nonnegative integer count fields. Tool names and response schemas vary by organization. If none match, the client reports no compatible summaries. Never grant additional permissions just to make summaries work. Revoke the connection from Concord after testing if no longer needed.

This adapter is contract-tested using fixtures. Live OAuth registration, available scopes and accessible summaries require verification against your chosen organization. See https://www.concord.tech/docs/connecting-mcp-clients for the service's own access guidance.
