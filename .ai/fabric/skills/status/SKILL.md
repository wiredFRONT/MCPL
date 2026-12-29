---
name: status
description: Show what MCPL Fabric has recorded for this project - whether the approval gate or full access is on, which rule files are in effect, what was asked about, and which files the AI last touched. Use when the person asks what rules are in effect, what files you touched, or whether full access is on.
---

Run this and show the person its output as it is, without summarising away any line:

```
node "${CLAUDE_PLUGIN_ROOT}/scripts/fabric.mjs" status
```

If the first line says FULL ACCESS IS ON, say so first, in plain words.

Never run `fabric.mjs full-access`. Only the person turns full access on or off, in their own terminal. If they ask you to, tell them the command:

```
node "${CLAUDE_PLUGIN_ROOT}/scripts/fabric.mjs" full-access on --minutes 60
```

To open the views in a browser, tell them to run `node "${CLAUDE_PLUGIN_ROOT}/scripts/fabric.mjs" view`.
