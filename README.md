# Agent Town

An [Orca](https://github.com/stablyai/orca) plugin that shows your agents as a little town in the right
sidebar.

![Agent Town in Orca's sidebar](docs/town.png)

Three islands show where your agents are. The factory lights up as agents start working. Agents waiting
for you raise a hand by the fountain, where the bell rings. Finished agents celebrate outside a little
house in their project's colours, then settle down for a nap after 90 seconds.

## Explore the town

- Click a figure to follow it across the bridges. Its card shows the project, worktree, task and the
  time the current state began. Choose another agent in the menu or press **Escape** to zoom out.
- Click **Need you** to visit the next waiting agent. **Working** and **Done** cycle through their groups too.
  Click a **+N** badge to bring a hidden agent into view.
- The directory puts requests first. Search by agent, project, branch or task, with or without accents.
  Press **Enter** to follow the first match. Filtering the directory leaves the map counts alone.
- After an agent changes state, choose **Replay** on its card. Play or scrub through observed states,
  then choose **Back to live**. Replay shows the original timestamps and gives each step equal time.
- Pick people, robots, gumdrops, penguins or astronauts. Pause motion with the button beside the crew
  menu. Agent Town also respects your system's reduced motion setting.

## Privacy and limits

The plugin only reads workspace and agent status (`workspace:read`, `agent:read`). It never sends input
to a terminal or makes network requests. Resolve requests in the original Orca terminal.

Only the crew preference is saved. The panel keeps up to 60 observed status changes per identifiable
agent in memory, without task text. Closing the panel or losing the agent clears that history. Brief
changes between refreshes can be missed. Agents without a terminal or session ID can be inspected
until the next refresh.

## Requirements

- Orca 1.4.260 or later, with plugins turned on (Settings › Plugins). Tested on Orca 1.4.304 on macOS. Not
  tried on Linux or Windows.
- Agents running in Orca's terminals: Claude Code, Codex, Cursor, Gemini, OpenCode or any other agent Orca
  recognises. The town reads up to 60 workspaces with open terminals or active agents. A warning
  reports missing workspaces or a failed refresh. Choose **Retry** to read the status again.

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
orca plugin test .
orca plugin check .
orca plugin dev load .            # prints the access it asks for and the --approve fingerprint
orca plugin shot local.agent-town --panel town --width 380 --out town.png
```

## License

MIT. The figures were illustrated with an AI image generator for this plugin.
