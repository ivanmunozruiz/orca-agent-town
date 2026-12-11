# Agent Town

An [Orca](https://github.com/stablyai/orca) plugin that shows your agents as a little town in the right
sidebar.

![Agent Town in Orca's sidebar](docs/town.png)

One road winds down through the town, past three places:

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

## Requirements

- Orca 1.4.260 or later, with plugins turned on (Settings › Plugins). Tested on Orca 1.4.304 on macOS. Not
  tried on Linux or Windows.
- Agents running in Orca's terminals: Claude Code, Codex, Cursor, Gemini, OpenCode or any other agent Orca
  recognises. The town shows the workspaces with terminals open or something going on (up to 60).

## Install

```sh
orca plugin install ivanmunozruiz/orca-agent-town
```

Orca does not install it yet. Because the plugin runs code, the command stops with `approval_required` and
lists what it would get: reading your workspaces and your agents' status. Read that list, then run the
command it prints, with `--approve <fingerprint>`. You can also install it from Settings › Plugins with this
repository's URL. Then open **Agent Town** in the right sidebar.

## Develop

```sh
node --test model.test.mjs
orca plugin validate .
orca plugin dev load .            # prints the access it asks for and the --approve fingerprint
orca plugin shot local.agent-town --panel town --width 380 --out town.png
```

## License

MIT. The figures were illustrated with an AI image generator for this plugin.
