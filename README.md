# Agent Town

Your Orca agents as a little town in the right sidebar. Every worktree with something going on is a
house, its roof in its project's colour; every agent in it stands at the door:

- **typing** on a laptop while it works (the house lights up),
- **raising its hand** with a red `!` when it is blocked or waiting for you,
- **cheering** for a minute and a half when it is done, then **napping**.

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
