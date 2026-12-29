# Hosts: what each one documents

UPSTREAM throughout. Each line is what the host's own documentation says, read on 2026-12-28 as search-result extracts of the pages named (status: research, not cross-checked). Nothing here is MCPL's.

Routes are still chosen from the capabilities a host declares on a request, never from its name (`AGENTS.md`). This file records what to expect, not what to branch on.

## Inline views (MCP Apps)

| Host | What its documentation says | Source |
|---|---|---|
| MCP Apps itself | Stable specification dated 2026-01-26. UI is a pre-declared `ui://` resource with MIME type `text/html;profile=mcp-app`, linked to a tool through `_meta.ui`; negotiated under the extension key `io.modelcontextprotocol/ui` | github.com/modelcontextprotocol/ext-apps |
| Claude | Interactive connectors work on the web, in the desktop app and on iOS and Android. On mobile an inline card renders full width in a native WebView. The side panel and full-screen views are web and desktop only | claude.com/docs/connectors/interactive; claude.com/docs/connectors/building/mcp-apps/design-guidelines; support.claude.com article 13454812 |
| ChatGPT | The Apps SDK is built on MCP. No official statement on mobile rendering was found | openai.com/index/introducing-apps-in-chatgpt |

UNVERIFIED, not official: several 2026 posts on OpenAI's developer forum report MCP App views failing to render or to take touch input in ChatGPT's mobile apps or mobile layout. They are developers' reports, not OpenAI's documentation.

## Hooks

| Host | What its documentation says | Source |
|---|---|---|
| Claude Code | Lifecycle hooks including `PreToolUse` (can block a tool call) and `PostToolUse`, with a matcher on tool names such as `Write\|Edit`. Plugins can carry hooks | code.claude.com/docs/en/hooks; code.claude.com/docs/en/plugins-reference |
| Codex | Lifecycle hooks with events including `PreToolUse`, `PermissionRequest`, `PostToolUse`, `UserPromptSubmit` and `Stop`, in `hooks.json` or `config.toml`. Command and MCP tool handlers run; prompt and agent handlers are parsed but skipped. Plugin hooks are not supported in cloud-orchestrated ChatGPT Work | developers.openai.com/codex/hooks; developers.openai.com/codex/config-reference; developers.openai.com/codex/plugins |
| Grok Build | A hook is a shell command or HTTP endpoint called on a lifecycle event; plugins bundle skills, agents, hooks and MCP servers | docs.x.ai/llms.txt; x.ai/build |

Not found: any documented hook in the consumer chat apps (Claude, ChatGPT, Grok). In this pass hooks appear only in the coding agents.

## Remote MCP servers

| Host | What its documentation says | Source |
|---|---|---|
| Claude | Custom connectors take a remote MCP server URL; web connectors are available on web, desktop and mobile | support.claude.com article 11176164 |
| Grok | Custom MCP servers can be added as connectors by URL; the API accepts remote MCP tools | docs.x.ai/grok/connector-management; docs.x.ai/docs/guides/tools/remote-mcp-tools |
