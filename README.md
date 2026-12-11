# Agent Town

Your Orca agents as a little town in the right sidebar. One road winds down through it, past three places:

- **Working**: the factory. Its windows light up and its chimneys smoke, more with more agents inside; they
  type on their laptops in its yard.
- **Need you**: the square. Agents that are blocked or waiting for you stand by the fountain with a hand
  up and a red `!`, and the bell in the tower swings.
- **Done**: the neighbourhoods. Each project is a street of little houses in its own colour, one per agent,
  with its name on a sign. They cheer for a minute and a half at their door, then nap.

When an agent changes state it walks there along the road. Over each head, its project (or its worktree, when
the project has more than one in town); over each place, how many are there. The town fits the sidebar's
width and grows down as more projects finish.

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
