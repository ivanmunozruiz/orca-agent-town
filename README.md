# Agent Town

Your Orca agents as a little town in the right sidebar, in three places:

- **Working**: the factory. Its windows light up and its chimneys smoke; its agents type on their laptops.
- **Need you**: the square. Agents that are blocked or waiting for you stand by the fountain with a hand
  up and a red `!`.
- **Done**: home, a house per project. They cheer for a minute and a half, then nap.

Each place has a lot per project, in the project's colour everywhere, with its worktree underneath. When an
agent changes state it walks from one place to the next. The places sit side by side when the sidebar is
wide and stack when it is narrow; each sign says how many are there.

Each figure wears its agent's colour and a pin with its letters (CL Claude Code, CX Codex, CU Cursor,
GE Gemini, OC OpenCode; any other agent is grey with its own two letters), and the legend at the
bottom says who is who. Hover a figure for its task. Pick the crew at the top: people, robots,
gumdrops, penguins or astronauts.

It only reads: workspaces and their agents' status (`workspace:read`, `agent:read`). It never types
in a terminal, opens no network connection and stores nothing but the crew you picked.

## Develop

```sh
node --test model.test.mjs
orca plugin validate .
orca plugin dev load .            # prints the access it asks for and the --approve fingerprint
orca plugin shot local.agent-town --panel town --width 380 --out town.png
```

## License

MIT. The figures were illustrated with an AI image generator for this plugin.
