import { aggregateClusters } from '@/engines/aggregation/aggregateClusters'
import { physicalGhz } from '@/engines/aggregation/ghz'
import { aggregateGlobals } from '@/engines/aggregation/globals'
import type { MergedEstate } from '@/engines/snapshotMerge'
import { cores, ghz, mib } from '@/engines/units'
import type { AccountingMode, DrMode, DrScenario, DrSimResult } from '@/types/estate'
import type { VHostRow } from '@/types/vhost'
import { survivorPhysicalVerdict } from './allocate'

type HostValue = (h: VHostRow) => number

interface RunOpts {
  mode: AccountingMode
  stretchedClusters: ReadonlySet<string>
  allocRatios: { cpuRatio: number; ramRatio: number }
}

const isEmpty = (s: DrScenario): boolean => s.failedHosts.size === 0 && s.failedSites.size === 0

/** Dominant mode for the UI echo: Site loss ▷ Server loss (D-07/D-08). */
const dominantMode = (s: DrScenario): DrMode => (s.failedSites.size > 0 ? 'site' : 'server')

/**
 * DR what-if: re-run the SHIPPED aggregation on the survivor row subset
 * (estateView.ts compose pattern — reuse, never re-derive). NEVER mutates
 * `merged` (fresh arrays). `null` when nothing is marked failed.
 *
 * Phase-6 re-derivation (D-07/D-08/D-09/D-10 — supersedes the
 * UAT-rejected cluster/vCenter loss model):
 *
 * - Server loss (`failedHosts`) removes those host rows; their consumed
 *   CPU/RAM and VMs move to the surviving hosts of the same cluster, then the
 *   KEPT aggregate()/aggregateGlobals spine re-runs. VMs with no surviving
 *   host are lost.
 * - Site loss (`failedSites`) holds `faultDomain` values (the site
 *   identity declared via stretched clusters — same `h.faultDomain`
 *   field `aggregateClusters.reservationFor` uses); the engine removes
 *   every host whose `faultDomain ∈ failedSites` and the VMs on those
 *   hosts. Non-stretched workload physically at the lost site is
 *   removed too (factually LOST — the result's before−after physical
 *   delta exposes exactly what the UI's "lost — no DR target" line
 *   needs). The no-fault-domain symmetric-50% behaviour stays inside
 *   `aggregateClusters` (NOT re-derived here).
 *
 * Impact is PHYSICAL CPU (GHz + cores) + PHYSICAL RAM removed —
 * before − after on the GlobalSummary physical fields, branded
 * (ghz()/cores()/mib()); never vCPU (D-09). The high/med/low scenario
 * grade is RETIRED (D-10 — the tool does not judge the user's
 * scenario); the factual `caveats` array is kept verbatim.
 *
 * The stretched per-site reservation (04-02) and the allocation ratios
 * (04-03) flow through because survivors are aggregated with the SAME
 * `stretchedClusters` + `allocRatios` the live estate uses. Custom
 * Failover (D-11) is just this same function called with the PLANNED
 * `allocRatios` — no new primitive here.
 */
export const runScenario = (
  merged: MergedEstate,
  scenario: DrScenario,
  opts: RunOpts,
): DrSimResult | null => {
  if (isEmpty(scenario)) return null

  // Site loss: the failed fault-domains remove their physical hosts.
  // The removed host NAMES are derived from the site-filtered vhost
  // diff so the matching VMs (which carry no faultDomain) drop too.
  const siteLostHosts = new Set<string>()
  if (scenario.failedSites.size > 0) {
    for (const h of merged.vhost) {
      if (scenario.failedSites.has(h.faultDomain)) siteLostHosts.add(h.hostName)
    }
  }
  const hostFailed = (hostName: string): boolean =>
    scenario.failedHosts.has(hostName) || siteLostHosts.has(hostName)

  const survivors = merged.vhost.filter((h) => !hostFailed(h.hostName))
  const survivingClusters = new Set(survivors.map((h) => h.cluster).filter((c) => c !== ''))
  // A failed host's workload restarts on the survivors of its cluster. Lost
  // instead: a cluster with no survivor, and a site loss on a cluster that is
  // not declared stretched ("lost — no DR target").
  const restarts = (h: (typeof merged.vhost)[number]): boolean =>
    survivingClusters.has(h.cluster) &&
    (!siteLostHosts.has(h.hostName) || opts.stretchedClusters.has(h.cluster))
  const restarting = merged.vhost.filter((h) => hostFailed(h.hostName) && restarts(h))
  const restartingHosts = new Set(restarting.map((h) => h.hostName))

  const total = (hosts: typeof merged.vhost, cluster: string, pick: HostValue): number =>
    hosts.reduce((acc, h) => (h.cluster === cluster ? acc + pick(h) : acc), 0)
  // Each survivor takes the same share of its own capacity.
  const added = (cluster: string, capacity: HostValue, ratio: HostValue): number => {
    const remaining = total(survivors, cluster, capacity)
    if (remaining <= 0) return 0
    return total(restarting, cluster, (h) => capacity(h) * ratio(h)) / remaining
  }
  const ghzOfHost: HostValue = (h) => physicalGhz(h.speedMhz, h.cores) as number
  const survivorVhost = survivors.map((h) => ({
    ...h,
    cpuRatio: h.cpuRatio + added(h.cluster, ghzOfHost, (x) => x.cpuRatio),
    ramRatio:
      h.ramRatio +
      added(
        h.cluster,
        (x) => x.memoryMib as number,
        (x) => x.ramRatio,
      ),
  }))
  const survivorVinfo = merged.vinfo.filter(
    (v) => !hostFailed(v.host) || restartingHosts.has(v.host),
  )

  // A stretched cluster that lost a site is using its DR reservation: do not
  // subtract it a second time from the surviving site.
  const usedReservation = new Set(
    merged.vhost.filter((h) => siteLostHosts.has(h.hostName)).map((h) => h.cluster),
  )

  const aggregate = (
    vinfo: typeof merged.vinfo,
    vhost: typeof merged.vhost,
    stretchedClusters: ReadonlySet<string> = opts.stretchedClusters,
  ) =>
    aggregateClusters({
      vinfo,
      vhost,
      mode: opts.mode,
      stretchedClusters,
      allocRatios: opts.allocRatios,
    })

  const beforeClusters = aggregate(merged.vinfo, merged.vhost)
  const afterClusters = aggregate(
    survivorVinfo,
    survivorVhost,
    new Set([...opts.stretchedClusters].filter((c) => !usedReservation.has(c))),
  )
  const before = aggregateGlobals(beforeClusters)
  const after = aggregateGlobals(afterClusters)

  // Impact = before − after PHYSICAL capacity (D-09). Physical CPU
  // (GHz + cores) and physical RAM removed — never vCPU. Both sides
  // computed under the SAME accounting mode, so the mode's
  // powered-off/template handling is already consistent.
  const physicalCpuRemovedGhz = Math.max(
    0,
    (before.physicalGhz as number) - (after.physicalGhz as number),
  )
  const physicalCpuRemovedCores = Math.max(
    0,
    (before.physicalCores as number) - (after.physicalCores as number),
  )
  const physicalRamRemovedMib = Math.max(
    0,
    (before.physicalRamMib as number) - (after.physicalRamMib as number),
  )

  // D-09: survivor verdict computed against PHYSICAL headroom.
  const perSurvivor = afterClusters.map((c) => ({
    cluster: c.cluster,
    verdict: survivorPhysicalVerdict(c),
  }))

  // Caveats: i18n KEY suffixes only (RESEARCH A5 / PROJECT.md line 39).
  const caveats: string[] = []
  const reservationHigh = afterClusters.some(
    (c) =>
      (c.physicalRamMib as number) > 0 &&
      (c.drReservedRamMib as number) > 0.8 * (c.physicalRamMib as number),
  )
  if (reservationHigh) caveats.push('caveats.reservationHigh')

  // WR-04: the before−after capacity delta counts the failed site's hosts of
  // declared-stretched clusters as removed too; say so.
  if (scenario.failedSites.size > 0) {
    const stretchedSiteHostRemoved = merged.vhost.some(
      (h) => siteLostHosts.has(h.hostName) && opts.stretchedClusters.has(h.cluster),
    )
    if (stretchedSiteHostRemoved) caveats.push('caveats.siteRawSubtraction')
  }

  return {
    mode: dominantMode(scenario),
    before,
    after,
    physicalCpuRemovedGhz: ghz(physicalCpuRemovedGhz),
    physicalCpuRemovedCores: cores(physicalCpuRemovedCores),
    physicalRamRemovedMib: mib(physicalRamRemovedMib),
    perSurvivor,
    caveats,
  }
}
