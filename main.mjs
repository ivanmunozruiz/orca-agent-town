import { lived, toTown } from './panel/model.mjs'

// Orca fires a burst of events when agents start or stop; the panel hears once per burst.
const QUIET_MS = 400
// A town bigger than this would not fit a sidebar anyway.
const MAX_HOUSES = 60

export default function activate(orca) {
  let timer = null
  const changed = () => {
    clearTimeout(timer)
    timer = setTimeout(() => orca.panels.post('town.changed', {}), QUIET_MS)
  }
  for (const event of ['agent.status.changed', 'workspace.created', 'workspace.removed']) orca.events.on(event, changed)

  orca.panels.handle('town.state', async () => {
    const { workspaces } = await orca.host.call('workspace.list', { includeStatus: true })
    const active = lived(workspaces), houses = active.slice(0, MAX_HOUSES)
    const agentsById = Object.create(null)
    let missing = active.length - houses.length
    await Promise.all(houses.map(async (w) => {
      try {
        agentsById[w.id] = (await orca.host.call('agents.list', { workspaceId: w.id })).agents
      } catch (error) {
        orca.log(`agents.list ${w.id}: ${error.code ?? error.message}`)
        missing++
      }
    }))
    return { ...toTown(houses, agentsById), missing }
  })
}
