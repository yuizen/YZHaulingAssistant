import { CargoBayDefinition, ContainerBox, HaulingContract } from '../types';

export const SCU_SIZES = [32, 24, 16, 8, 4, 2, 1] as const;

/**
 * Calculates optimal Star Citizen container breakdown given total SCU and maximum container box size.
 */
export function calculateContainerBreakdown(totalSCU: number, maxBox: number = 32): ContainerBox[] {
  if (totalSCU <= 0) return [];

  // Filter allowed sizes that don't exceed maxBox
  const allowedSizes = SCU_SIZES.filter((s) => s <= maxBox);
  if (allowedSizes.length === 0) {
    allowedSizes.push(1);
  }

  let remaining = Math.round(totalSCU);
  const boxes: ContainerBox[] = [];
  let index = 0;

  for (const size of allowedSizes) {
    while (remaining >= size) {
      boxes.push({
        id: `box-${index}-${size}-${Math.random().toString(36).substring(2, 6)}`,
        size,
        collected: false,
      });
      remaining -= size;
      index++;
    }
  }

  // If there's an odd remainder smaller than 1, add 1 SCU
  if (remaining > 0) {
    boxes.push({
      id: `box-${index}-1-${Math.random().toString(36).substring(2, 6)}`,
      size: 1,
      collected: false,
    });
  }

  return boxes;
}

/**
 * Formats a number with comma grouping (e.g., 745250 -> "745,250")
 */
export function formatAuec(amount: number): string {
  return Math.round(amount).toLocaleString('en-US');
}

/**
 * Formats SCU count
 */
export function formatSCU(scu: number): string {
  return Math.round(scu).toLocaleString('en-US');
}

/**
 * Formats seconds into HH:MM:SS stopwatch readout
 */
export function formatDurationHMS(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Computes aggregate statistics across active contracts
 */
export function getManifestMetrics(contracts: HaulingContract[]) {
  const activeContracts = contracts.filter((c) => c.status !== 'completed');

  const activePayout = activeContracts.reduce((sum, c) => sum + c.payout, 0);

  let toCollect = 0;
  let inHold = 0;
  let totalSCU = 0;
  let collectedSCU = 0;
  let deliveredSCU = 0;

  for (const contract of activeContracts) {
    for (const p of contract.payloads) {
      const payloadSCU = p.qtySCU || 0;
      totalSCU += payloadSCU;

      // Pickups
      if (p.pickups && p.pickups.length > 0) {
        for (const pick of p.pickups) {
          if (pick.completed) {
            collectedSCU += pick.scu;
          } else {
            toCollect += pick.scu;
          }
        }
      } else {
        const pCollected = contract.containers.filter((b) => b.collected).reduce((s, b) => s + b.size, 0);
        collectedSCU += pCollected;
        toCollect += Math.max(0, payloadSCU - pCollected);
      }

      // Destinations
      if (p.destinations && p.destinations.length > 0) {
        for (const dest of p.destinations) {
          if (dest.completed) {
            deliveredSCU += dest.scu;
          } else if (dest.deliveredScu && dest.deliveredScu > 0) {
            deliveredSCU += Math.min(dest.scu, dest.deliveredScu);
          }
        }
      }
    }
  }

  // inHold is cargo collected but not yet delivered
  inHold = Math.max(0, collectedSCU - deliveredSCU);

  // Total operations SCU: 1x to collect + 1x to deliver = 2x totalSCU
  const totalOps = totalSCU * 2;
  const completedOps = collectedSCU + deliveredSCU;

  let progressPercent = 0;
  if (totalOps > 0) {
    const rawPercent = Math.floor((completedOps / totalOps) * 100);
    // In progress, it will not go 100% unless contract is done or all is delivered
    const allDelivered = activeContracts.length === 0 || (deliveredSCU >= totalSCU && totalSCU > 0);
    if (allDelivered) {
      progressPercent = 100;
    } else {
      progressPercent = Math.min(99, rawPercent);
    }
  } else if (contracts.length > 0 && activeContracts.length === 0) {
    progressPercent = 100;
  }

  const completedLegs = contracts.filter((c) => c.status === 'completed').length;
  const totalLegs = Math.max(contracts.length, 1);

  return {
    activePayout,
    toCollect,
    inHold,
    toBeDelivered: inHold,
    totalSCU,
    deliveredSCU,
    progressPercent,
    completedLegs,
    totalLegs,
  };
}

/**
 * Star Citizen 3.24 Freight Elevator Automated Loading Time Calculation:
 * Approx 0.5 aUEC per SCU fee, baseline ~10 seconds plus ~0.6s per SCU.
 */
export function calculateElevatorTime(scu: number): { seconds: number; fee: number; formattedTime: string } {
  if (scu <= 0) return { seconds: 0, fee: 0, formattedTime: '00:00' };
  const seconds = Math.min(600, Math.round(15 + scu * 0.5));
  const fee = Math.round(scu * 0.5);
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  const formattedTime = `${mins}:${secs.toString().padStart(2, '0')}`;
  return { seconds, fee, formattedTime };
}

/**
 * Updates container boxes and contract status based on pickups and deliveries.
 * If delivery locations are marked completed, we remove/uncheck scu crates equal to delivered SCU.
 */
export function updateContractFromStops(contract: HaulingContract): HaulingContract {
  let completedPickupSCU = 0;
  let totalPickupSCU = 0;
  let completedDeliverySCU = 0;
  let totalDeliverySCU = 0;
  let allPickupsDone = true;
  let allDestinationsDone = true;

  const syncedPayloads = contract.payloads.map((p) => {
    let payloadPickupCollected = 0;
    if (p.pickups && p.pickups.length > 0) {
      for (const pickup of p.pickups) {
        totalPickupSCU += pickup.scu;
        if (pickup.completed) {
          completedPickupSCU += pickup.scu;
          payloadPickupCollected += pickup.scu;
        } else {
          allPickupsDone = false;
        }
      }
    } else {
      totalPickupSCU += p.qtySCU;
      const boxCollected = contract.containers
        .filter((b) => b.collected)
        .reduce((s, b) => s + b.size, 0);
      const effectiveCollected = p.qtySCU > 0 ? Math.min(p.qtySCU, boxCollected || p.qtySCU) : 0;
      completedPickupSCU += effectiveCollected;
      payloadPickupCollected += effectiveCollected;
    }

    let updatedDestinations = p.destinations;
    if (p.destinations && p.destinations.length > 0) {
      updatedDestinations = p.destinations.map((dest) => {
        totalDeliverySCU += dest.scu;
        if (dest.completed) {
          completedDeliverySCU += dest.scu;
          return dest.deliveredScu === dest.scu ? dest : { ...dest, deliveredScu: dest.scu };
        }
        allDestinationsDone = false;
        const clampedPartial = Math.max(
          0,
          Math.min(dest.scu, dest.deliveredScu || 0, payloadPickupCollected)
        );
        completedDeliverySCU += clampedPartial;
        return clampedPartial !== (dest.deliveredScu || 0)
          ? { ...dest, deliveredScu: clampedPartial }
          : dest;
      });
    } else {
      totalDeliverySCU += p.qtySCU;
    }

    return updatedDestinations !== p.destinations
      ? { ...p, destinations: updatedDestinations }
      : p;
  });

  // Net SCU currently on ship (collected minus delivered)
  const netInHold = Math.max(0, completedPickupSCU - completedDeliverySCU);

  // Update container boxes: highlight/check up to netInHold SCU
  let accumulatedSCU = 0;
  const updatedBoxes = contract.containers.map((box) => {
    if (accumulatedSCU + box.size <= netInHold) {
      accumulatedSCU += box.size;
      return { ...box, collected: true };
    } else if (accumulatedSCU < netInHold) {
      // Partial coverage
      accumulatedSCU += box.size;
      return { ...box, collected: true };
    } else {
      return { ...box, collected: false };
    }
  });

  const isContractCompleted = allPickupsDone && allDestinationsDone && totalDeliverySCU > 0;
  const hasProgress = completedPickupSCU > 0 || completedDeliverySCU > 0;
  const nextStatus: HaulingContract['status'] =
    contract.status === 'completed' && isContractCompleted
      ? 'completed'
      : hasProgress
      ? 'in_transit'
      : 'ready';

  return {
    ...contract,
    payloads: syncedPayloads,
    containers: updatedBoxes,
    status: nextStatus,
    startedAt: contract.startedAt || (hasProgress ? new Date().toISOString() : undefined),
  };
}

/**
 * Returns true if every pickup and delivery stop of a contract has been completed
 * and the contract is ready to be finalized (Contract Complete).
 */
export function isContractReadyToComplete(contract: HaulingContract): boolean {
  if (contract.payloads.length === 0) return false;

  let hasAnyStop = false;
  for (const p of contract.payloads) {
    if (p.pickups && p.pickups.length > 0) {
      hasAnyStop = true;
      if (p.pickups.some((pick) => !pick.completed)) return false;
    } else if (!contract.containers.every((b) => b.collected)) {
      return false;
    }

    if (p.destinations && p.destinations.length > 0) {
      hasAnyStop = true;
      if (p.destinations.some((dest) => !dest.completed)) return false;
    } else {
      return false;
    }
  }

  return hasAnyStop;
}

/**
 * Toggles a location stop (pickup or destination) and synchronizes container boxes.
 */
export function toggleLocationStop(contract: HaulingContract, stopId: string): HaulingContract {
  let targetFound = false;

  const updatedPayloads = contract.payloads.map((payload) => {
    let updatedPickups = (payload.pickups || []).map((p) => {
      if (p.id === stopId) {
        targetFound = true;
        return { ...p, completed: !p.completed };
      }
      return p;
    });

    if (stopId === 'legacy-pickup' && (!payload.pickups || payload.pickups.length === 0) && payload.origin) {
      targetFound = true;
      const anyCollected = contract.containers.some((b) => b.collected);
      updatedPickups = [
        {
          id: `pickup-${contract.id}-0`,
          location: payload.origin,
          commodity: payload.commodity,
          scu: payload.qtySCU,
          completed: !anyCollected,
        },
      ];
    }

    let updatedDestinations = (payload.destinations || []).map((d) => {
      if (d.id === stopId) {
        targetFound = true;
        const nextCompleted = !d.completed;
        return {
          ...d,
          completed: nextCompleted,
          deliveredScu: nextCompleted ? d.scu : 0,
        };
      }
      return d;
    });

    if (stopId === 'legacy-destination' && (!payload.destinations || payload.destinations.length === 0) && payload.destination) {
      targetFound = true;
      const nextCompleted = contract.status !== 'completed';
      updatedDestinations = [
        {
          id: `dest-${contract.id}-0`,
          location: payload.destination,
          commodity: payload.commodity,
          scu: payload.qtySCU,
          completed: nextCompleted,
          deliveredScu: nextCompleted ? payload.qtySCU : 0,
        },
      ];
    }

    return {
      ...payload,
      pickups: updatedPickups,
      destinations: updatedDestinations,
    };
  });

  if (!targetFound) return contract;

  return updateContractFromStops({
    ...contract,
    payloads: updatedPayloads,
  });
}

/**
 * Cross-contract location synchronization:
 * When a location stop is clicked, find matching stops (pickup or destination) across ALL contracts
 * and sync them together.
 */
export function toggleLocationAcrossContracts(
  contracts: HaulingContract[],
  locationName: string,
  forceType?: 'pickup' | 'destination',
  desiredCompleted?: boolean
): HaulingContract[] {
  const normTarget = locationName.trim().toLowerCase();

  return contracts.map((c) => {
    let modified = false;
    const updatedPayloads = c.payloads.map((payload) => {
      // Handle pickups array
      let updatedPickups = (payload.pickups || []).map((p) => {
        if ((!forceType || forceType === 'pickup') && p.location.trim().toLowerCase() === normTarget) {
          modified = true;
          const nextState = desiredCompleted !== undefined ? desiredCompleted : !p.completed;
          return { ...p, completed: nextState };
        }
        return p;
      });

      // Handle fallback single origin if pickups array is empty
      if (
        (!payload.pickups || payload.pickups.length === 0) &&
        (!forceType || forceType === 'pickup') &&
        payload.origin &&
        payload.origin.trim().toLowerCase() === normTarget
      ) {
        modified = true;
        const currentDone = c.containers.some((b) => b.collected);
        const nextState = desiredCompleted !== undefined ? desiredCompleted : !currentDone;
        updatedPickups = [
          {
            id: `pickup-${c.id}-0`,
            location: payload.origin,
            commodity: payload.commodity,
            scu: payload.qtySCU,
            completed: nextState,
          },
        ];
      }

      // Handle destinations array
      let updatedDestinations = (payload.destinations || []).map((d) => {
        if ((!forceType || forceType === 'destination') && d.location.trim().toLowerCase() === normTarget) {
          modified = true;
          const nextState = desiredCompleted !== undefined ? desiredCompleted : !d.completed;
          return {
            ...d,
            completed: nextState,
            deliveredScu: nextState ? d.scu : 0,
          };
        }
        return d;
      });

      // Handle fallback single destination if destinations array is empty
      if (
        (!payload.destinations || payload.destinations.length === 0) &&
        (!forceType || forceType === 'destination') &&
        payload.destination &&
        payload.destination.trim().toLowerCase() === normTarget
      ) {
        modified = true;
        const currentDone = c.status === 'completed';
        const nextState = desiredCompleted !== undefined ? desiredCompleted : !currentDone;
        updatedDestinations = [
          {
            id: `dest-${c.id}-0`,
            location: payload.destination,
            commodity: payload.commodity,
            scu: payload.qtySCU,
            completed: nextState,
            deliveredScu: nextState ? payload.qtySCU : 0,
          },
        ];
      }

      return {
        ...payload,
        pickups: updatedPickups,
        destinations: updatedDestinations,
      };
    });

    if (!modified) return c;

    return updateContractFromStops({
      ...c,
      payloads: updatedPayloads,
    });
  });
}

export interface ContractDeliverySummary {
  totalSCU: number;
  collectedSCU: number;
  deliveredSCU: number;
  pendingDeliverySCU: number;
  toCollectSCU: number;
  inHoldSCU: number;
  deliveryState: 'none' | 'partial' | 'full';
  hasMultiplePickupsOneDelivery: boolean;
  deliveredSizeCounts: Record<number, number>;
  pendingSizeCounts: Record<number, number>;
}

/**
 * Computes delivery & pickup progress for a contract, including partial delivery breakdowns.
 */
export function getContractDeliverySummary(contract: HaulingContract): ContractDeliverySummary {
  const totalSCU = contract.payloads.reduce((sum, p) => sum + (p.qtySCU || 0), 0);
  const singlePayload = contract.payloads.length === 1;
  const maxBox = contract.maxBox || 32;

  let collectedSCU = 0;
  let deliveredSCU = 0;
  let totalPickups = 0;
  const destLocations = new Set<string>();
  let totalDestStops = 0;

  for (const p of contract.payloads) {
    if (p.pickups && p.pickups.length > 0) {
      totalPickups += p.pickups.length;
      for (const pk of p.pickups) {
        if (pk.completed) collectedSCU += pk.scu;
      }
    } else {
      if (p.origin) totalPickups += 1;
      collectedSCU += contract.containers.filter((b) => b.collected).reduce((s, b) => s + b.size, 0);
    }

    if (p.destinations && p.destinations.length > 0) {
      for (const d of p.destinations) {
        totalDestStops += 1;
        destLocations.add(d.location.trim().toLowerCase());
        if (contract.status === 'completed' || d.completed) {
          deliveredSCU += d.scu;
        } else if (d.deliveredScu && d.deliveredScu > 0) {
          deliveredSCU += Math.min(d.scu, d.deliveredScu);
        }
      }
    } else if (p.destination) {
      totalDestStops += 1;
      destLocations.add(p.destination.trim().toLowerCase());
      if (contract.status === 'completed') {
        deliveredSCU += p.qtySCU;
      }
    }
  }

  collectedSCU = Math.min(totalSCU, collectedSCU);
  deliveredSCU = Math.min(totalSCU, deliveredSCU);

  const pendingDeliverySCU = Math.max(0, totalSCU - deliveredSCU);
  const toCollectSCU = Math.max(0, totalSCU - collectedSCU);
  const inHoldSCU = Math.max(0, collectedSCU - deliveredSCU);

  const deliveryState: 'none' | 'partial' | 'full' =
    totalSCU > 0 && deliveredSCU >= totalSCU
      ? 'full'
      : deliveredSCU > 0
      ? 'partial'
      : 'none';

  const hasMultiplePickupsOneDelivery = totalPickups > 1 && (totalDestStops === 1 || destLocations.size === 1);

  const deliveredSizeCounts =
    deliveredSCU > 0
      ? getContainerSizeCounts(
          deliveredSCU,
          maxBox,
          deliveryState === 'full' && singlePayload ? contract.containers : undefined
        )
      : {};

  const pendingSizeCounts =
    pendingDeliverySCU > 0
      ? getContainerSizeCounts(
          pendingDeliverySCU,
          maxBox,
          deliveredSCU === 0 && singlePayload ? contract.containers : undefined
        )
      : {};

  return {
    totalSCU,
    collectedSCU,
    deliveredSCU,
    pendingDeliverySCU,
    toCollectSCU,
    inHoldSCU,
    deliveryState,
    hasMultiplePickupsOneDelivery,
    deliveredSizeCounts,
    pendingSizeCounts,
  };
}

/**
 * Partially delivers collected-but-undelivered SCU across all contracts targeting `locationName`.
 * Only contracts with at least one pickup marked collected and undelivered cargo in hold are updated:
 * - If all pickups are collected, marks the destination fully delivered (`completed: true`).
 * - If pickups remain pending, records `deliveredScu = collectedSCU` (`completed: false`).
 */
export function applyPartialDeliveryAtLocation(
  contracts: HaulingContract[],
  locationName: string
): HaulingContract[] {
  const normTarget = locationName.trim().toLowerCase();

  return contracts.map((c) => {
    if (c.status === 'completed') return c;
    let modified = false;

    const updatedPayloads = c.payloads.map((payload) => {
      const pickups = payload.pickups || [];
      const collectedForPayload =
        pickups.length > 0
          ? pickups.filter((pk) => pk.completed).reduce((s, pk) => s + pk.scu, 0)
          : c.containers.filter((b) => b.collected).reduce((s, b) => s + b.size, 0);

      if (collectedForPayload <= 0) return payload;

      const allPickupsDone =
        pickups.length > 0
          ? pickups.every((pk) => pk.completed)
          : collectedForPayload >= payload.qtySCU;

      const existingDests = payload.destinations || [];
      if (existingDests.length > 0) {
        const alreadyDeliveredAcrossPayload = existingDests.reduce(
          (s, d) => s + (d.completed ? d.scu : Math.min(d.scu, d.deliveredScu || 0)),
          0
        );
        let remainingInHold = Math.max(0, collectedForPayload - alreadyDeliveredAcrossPayload);
        if (remainingInHold <= 0) return payload;

        const updatedDestinations = existingDests.map((d) => {
          if (d.location.trim().toLowerCase() !== normTarget || d.completed || remainingInHold <= 0) {
            return d;
          }
          const prevDelivered = Math.min(d.scu, d.deliveredScu || 0);
          const room = Math.max(0, d.scu - prevDelivered);
          const add = Math.min(room, remainingInHold);
          if (add <= 0) return d;

          modified = true;
          remainingInHold -= add;
          const nextDelivered = prevDelivered + add;
          const nextCompleted = nextDelivered >= d.scu && allPickupsDone;

          return {
            ...d,
            deliveredScu: nextDelivered,
            completed: nextCompleted,
          };
        });

        return modified ? { ...payload, destinations: updatedDestinations } : payload;
      }

      if (payload.destination && payload.destination.trim().toLowerCase() === normTarget) {
        modified = true;
        const nextDelivered = Math.min(payload.qtySCU, collectedForPayload);
        const nextCompleted = nextDelivered >= payload.qtySCU && allPickupsDone;
        return {
          ...payload,
          destinations: [
            {
              id: `dest-${c.id}-0`,
              location: payload.destination,
              commodity: payload.commodity,
              scu: payload.qtySCU,
              deliveredScu: nextDelivered,
              completed: nextCompleted,
            },
          ],
        };
      }

      return payload;
    });

    if (!modified) return c;

    return updateContractFromStops({
      ...c,
      payloads: updatedPayloads,
    });
  });
}

export interface PayloadRemainingCargoResult {
  remainingSCU: number;
  deliveredSCU: number;
  inHoldSCU: number;
  toCollectSCU: number;
  crates: { id: string; size: number; collected: boolean }[];
}

/**
 * Returns remaining undelivered SCU and physical container crates for a contract payload.
 * When partial/full deliveries have occurred, excludes delivered cargo so only remaining
 * hold + pending-pickup cargo is counted in crate breakdowns and grid-fit telemetry.
 */
export function getPayloadRemainingCargoCrates(
  contract: HaulingContract,
  payloadIndex: number,
  fallbackMaxBox: number = 32
): PayloadRemainingCargoResult {
  const payload = contract.payloads[payloadIndex];
  if (!payload) {
    return { remainingSCU: 0, deliveredSCU: 0, inHoldSCU: 0, toCollectSCU: 0, crates: [] };
  }

  const maxBox = contract.maxBox || fallbackMaxBox || 32;
  const singlePayload = contract.payloads.length === 1;
  const qtySCU = payload.qtySCU || 0;
  const pickups = payload.pickups || [];
  const destinations = payload.destinations || [];

  const rawCollectedSCU =
    pickups.length > 0
      ? pickups.filter((pk) => pk.completed).reduce((s, pk) => s + pk.scu, 0)
      : contract.containers.filter((b) => b.collected).reduce((s, b) => s + b.size, 0);
  const collectedSCU = Math.min(qtySCU, rawCollectedSCU);

  let rawDeliveredSCU = 0;
  if (contract.status === 'completed') {
    rawDeliveredSCU = qtySCU;
  } else if (destinations.length > 0) {
    for (const dest of destinations) {
      if (dest.completed) {
        rawDeliveredSCU += dest.scu;
      } else if (dest.deliveredScu && dest.deliveredScu > 0) {
        rawDeliveredSCU += Math.min(dest.scu, dest.deliveredScu);
      }
    }
  }
  const deliveredSCU = Math.min(qtySCU, rawDeliveredSCU);
  const remainingSCU = Math.max(0, qtySCU - deliveredSCU);
  const inHoldSCU = Math.max(0, Math.min(remainingSCU, collectedSCU - deliveredSCU));
  const toCollectSCU = Math.max(0, remainingSCU - inHoldSCU);

  if (remainingSCU <= 0) {
    return {
      remainingSCU: 0,
      deliveredSCU,
      inHoldSCU: 0,
      toCollectSCU: 0,
      crates: [],
    };
  }

  if (
    deliveredSCU === 0 &&
    singlePayload &&
    contract.containers &&
    contract.containers.length > 0 &&
    (pickups.length <= 1 || inHoldSCU === 0 || toCollectSCU === 0)
  ) {
    return {
      remainingSCU,
      deliveredSCU: 0,
      inHoldSCU,
      toCollectSCU,
      crates: contract.containers.map((box, idx) => ({
        id: box.id || `box-${idx}-${box.size}`,
        size: box.size,
        collected: !!box.collected,
      })),
    };
  }

  if (deliveredSCU === 0 && (inHoldSCU === 0 || toCollectSCU === 0)) {
    const boxes = calculateContainerBreakdown(qtySCU, maxBox);
    const allCollected = inHoldSCU > 0 && toCollectSCU === 0;
    return {
      remainingSCU,
      deliveredSCU: 0,
      inHoldSCU,
      toCollectSCU,
      crates: boxes.map((box, idx) => ({
        id: `p${payloadIndex}-${idx}-${box.size}`,
        size: box.size,
        collected: allCollected,
      })),
    };
  }

  // Split across collected in-hold cargo vs remaining uncollected pickups
  const crates: { id: string; size: number; collected: boolean }[] = [];

  if (inHoldSCU > 0) {
    const holdBoxes = calculateContainerBreakdown(inHoldSCU, maxBox);
    holdBoxes.forEach((box, idx) => {
      crates.push({
        id: `p${payloadIndex}-hold-${idx}-${box.size}`,
        size: box.size,
        collected: true,
      });
    });
  }

  if (toCollectSCU > 0) {
    const uncollectedPickups = pickups.filter((pk) => !pk.completed);
    if (uncollectedPickups.length > 0) {
      let coveredSCU = 0;
      uncollectedPickups.forEach((pk, pkIdx) => {
        const targetPkSCU = Math.min(pk.scu, Math.max(0, toCollectSCU - coveredSCU));
        if (targetPkSCU > 0) {
          coveredSCU += targetPkSCU;
          const pkBoxes = calculateContainerBreakdown(targetPkSCU, maxBox);
          pkBoxes.forEach((box, idx) => {
            crates.push({
              id: `p${payloadIndex}-rem-${pk.id || pkIdx}-${idx}-${box.size}`,
              size: box.size,
              collected: false,
            });
          });
        }
      });
      const deficit = Math.max(0, toCollectSCU - coveredSCU);
      if (deficit > 0) {
        const extraBoxes = calculateContainerBreakdown(deficit, maxBox);
        extraBoxes.forEach((box, idx) => {
          crates.push({
            id: `p${payloadIndex}-rem-extra-${idx}-${box.size}`,
            size: box.size,
            collected: false,
          });
        });
      }
    } else {
      const remBoxes = calculateContainerBreakdown(toCollectSCU, maxBox);
      remBoxes.forEach((box, idx) => {
        crates.push({
          id: `p${payloadIndex}-rem-${idx}-${box.size}`,
          size: box.size,
          collected: false,
        });
      });
    }
  }

  return {
    remainingSCU,
    deliveredSCU,
    inHoldSCU,
    toCollectSCU,
    crates,
  };
}

// ============================================================================
// CONTAINER SIZE COUNTING (PER CONTRACT & PER STATION WAYPOINT)
// ============================================================================

/**
 * Counts how many crates of each SCU size exist inside a ContainerBox array.
 */
export function getContainerCountsFromBoxes(boxes: Pick<ContainerBox, 'size'>[]): Record<number, number> {
  const counts: Record<number, number> = {};
  for (const b of boxes) {
    counts[b.size] = (counts[b.size] || 0) + 1;
  }
  return counts;
}

/**
 * Computes SCU container size counts for a specific stop or payload.
 * Uses pre-generated boxes if their sum matches stopSCU, otherwise computes breakdown from stopSCU & maxBox.
 */
export function getContainerSizeCounts(
  stopSCU: number,
  maxBox: number = 32,
  existingBoxes?: Pick<ContainerBox, 'size'>[]
): Record<number, number> {
  if (stopSCU <= 0) return {};
  if (existingBoxes && existingBoxes.length > 0) {
    const existingTotal = existingBoxes.reduce((s, b) => s + b.size, 0);
    if (Math.round(existingTotal) === Math.round(stopSCU)) {
      return getContainerCountsFromBoxes(existingBoxes);
    }
  }
  return getContainerCountsFromBoxes(calculateContainerBreakdown(stopSCU, maxBox || 32));
}

/**
 * Merges multiple SCU container size count maps into one combined map.
 */
export function mergeContainerSizeCounts(
  countsList: Record<number, number>[]
): Record<number, number> {
  const merged: Record<number, number> = {};
  for (const map of countsList) {
    for (const [sizeKey, count] of Object.entries(map)) {
      if (count > 0) {
        const size = Number(sizeKey);
        merged[size] = (merged[size] || 0) + count;
      }
    }
  }
  return merged;
}

/**
 * Returns sorted descending [{ size, count }] entries for display across UI badges.
 */
export function getSortedSizeCountEntries(
  counts: Record<number, number>
): { size: number; count: number }[] {
  return Object.entries(counts)
    .map(([s, c]) => ({ size: Number(s), count: c }))
    .filter((item) => item.count > 0)
    .sort((a, b) => b.size - a.size);
}

/**
 * Formats container counts cleanly (e.g., "10 pcs × 32 SCU · 2 pcs × 8 SCU").
 */
export function formatContainerCountsSummary(counts: Record<number, number>, short: boolean = false): string {
  const entries = getSortedSizeCountEntries(counts);
  if (entries.length === 0) return '0 crates';
  return entries
    .map(({ size, count }) => (short ? `${count}× ${size} SCU` : `${count} pcs size ${size} SCU`))
    .join(' · ');
}

// ============================================================================
// STAR CITIZEN 3D CARGO GRID CONSTRAINT & PACKING ENGINE
// ============================================================================

// Standard SC crate dimensions in 1.25m SCU grid units [Length, Width, Height] (rotatable in horizontal L/W plane)
const SCU_BOX_ORIENTATIONS: Record<number, [number, number, number][]> = {
  32: [
    [8, 2, 2],
    [2, 8, 2],
  ],
  24: [
    [6, 2, 2],
    [2, 6, 2],
  ],
  16: [
    [4, 2, 2],
    [2, 4, 2],
  ],
  8: [[2, 2, 2]],
  4: [
    [2, 2, 1],
    [4, 1, 1],
    [1, 4, 1],
  ],
  2: [
    [2, 1, 1],
    [1, 2, 1],
  ],
  1: [[1, 1, 1]],
};

function getBoxOrientations(size: number): [number, number, number][] {
  if (SCU_BOX_ORIENTATIONS[size]) return SCU_BOX_ORIENTATIONS[size];
  // Fallback for non-standard integer crate size
  return [[Math.max(1, Math.min(8, Math.round(size))), 1, 1]];
}

/**
 * Returns true if a single box of `size` physically fits inside an empty bay's dimensions and maxBoxFit rule.
 */
export function doesBoxFitBayDimensions(bay: CargoBayDefinition, size: number): boolean {
  if (bay.maxBoxFit !== undefined && size > bay.maxBoxFit) {
    return false;
  }
  if (size > bay.capacitySCU) {
    return false;
  }
  const orientations = getBoxOrientations(size);
  return orientations.some(
    ([l, w, h]) => l <= bay.rows && w <= bay.cols && h <= bay.height
  );
}

/**
 * Returns the maximum standard SCU crate size accepted on this bay.
 */
export function getBayMaxBoxFit(bay: CargoBayDefinition): number {
  for (const size of SCU_SIZES) {
    if (doesBoxFitBayDimensions(bay, size)) return size;
  }
  return 1;
}

/**
 * Attempts 3D voxel AABB packing of all `boxSizes` (sorted largest-first) inside a bay.
 * Fast enough for sub-millisecond drag/drop validation across all Star Citizen vessels.
 */
export function canPackBoxesIn3DBay(bay: CargoBayDefinition, boxSizes: number[]): boolean {
  const totalSCU = boxSizes.reduce((s, v) => s + v, 0);
  if (totalSCU > bay.capacitySCU) return false;
  if (boxSizes.length === 0) return true;

  // Enforce explicit maxSizeCounts overrides first
  if (bay.maxSizeCounts) {
    const countsBySize: Record<number, number> = {};
    for (const s of boxSizes) {
      countsBySize[s] = (countsBySize[s] || 0) + 1;
      const limit = bay.maxSizeCounts[s];
      if (limit !== undefined && countsBySize[s] > limit) {
        return false;
      }
    }
  }

  // Verify each individual box satisfies dimensions & maxBoxFit
  for (const s of boxSizes) {
    if (!doesBoxFitBayDimensions(bay, s)) return false;
  }

  const R = Math.max(1, bay.rows);
  const C = Math.max(1, bay.cols);
  const H = Math.max(1, bay.height);

  const grid = new Uint8Array(R * C * H);
  const sorted = [...boxSizes].sort((a, b) => b - a);
  const lastLinearBySize: Record<number, number> = {};

  for (const size of sorted) {
    const orientations = getBoxOrientations(size).filter(
      ([l, w, h]) => l <= R && w <= C && h <= H
    );
    if (orientations.length === 0) return false;

    let placed = false;
    const startLinear = lastLinearBySize[size] || 0;
    const totalCells = R * C * H;

    // Bottom-layer-first, then row, then col for dense, authentic cargo stacking
    for (let idx = startLinear; idx < totalCells && !placed; idx++) {
      if (grid[idx] !== 0) continue;
      const y = Math.floor(idx / (R * C));
      const rem = idx % (R * C);
      const r = Math.floor(rem / C);
      const c = rem % C;

      for (const [bl, bw, bh] of orientations) {
        if (r + bl > R || c + bw > C || y + bh > H) continue;

        let free = true;
        for (let dy = 0; dy < bh && free; dy++) {
          const yOffset = (y + dy) * R * C;
          for (let dr = 0; dr < bl && free; dr++) {
            const rcBase = yOffset + (r + dr) * C + c;
            for (let dc = 0; dc < bw; dc++) {
              if (grid[rcBase + dc] !== 0) {
                free = false;
                break;
              }
            }
          }
        }

        if (free) {
          for (let dy = 0; dy < bh; dy++) {
            const yOffset = (y + dy) * R * C;
            for (let dr = 0; dr < bl; dr++) {
              const rcBase = yOffset + (r + dr) * C + c;
              for (let dc = 0; dc < bw; dc++) {
                grid[rcBase + dc] = 1;
              }
            }
          }
          lastLinearBySize[size] = idx;
          placed = true;
          break;
        }
      }
    }

    if (!placed) return false;
  }

  return true;
}

/**
 * Computes maximum pieces of `size` that can physically fit inside `bay` when empty.
 */
export function getBayMaxCountForSize(bay: CargoBayDefinition, size: number): number {
  if (!doesBoxFitBayDimensions(bay, size)) return 0;

  // Check geometric axis packing
  const orientations = getBoxOrientations(size);
  let bestAxisCount = 0;
  for (const [bl, bw, bh] of orientations) {
    if (bl <= bay.rows && bw <= bay.cols && bh <= bay.height) {
      const count =
        Math.floor(bay.rows / bl) *
        Math.floor(bay.cols / bw) *
        Math.floor(bay.height / bh);
      if (count > bestAxisCount) bestAxisCount = count;
    }
  }

  const byCapacity = Math.floor(bay.capacitySCU / size);
  let maxCount = Math.min(bestAxisCount, byCapacity);

  if (bay.maxSizeCounts && bay.maxSizeCounts[size] !== undefined) {
    maxCount = Math.min(maxCount, bay.maxSizeCounts[size]!);
  }

  return maxCount;
}

/**
 * Computes ship-wide max count of a specific crate size across usable auto-hauling bays.
 */
export function getShipMaxCountForSize(
  bays: CargoBayDefinition[],
  size: number,
  includeSecureVault: boolean = false,
  includeManualOnly: boolean = false
): number {
  return bays
    .filter((b) => (includeSecureVault || !b.isSecureVault) && (includeManualOnly || !b.isManualOnly))
    .reduce((sum, b) => sum + getBayMaxCountForSize(b, size), 0);
}

/**
 * Validates whether a crate of `newCrateSize` can be placed in `bay` given `currentBaySizes`.
 */
export function canPlaceCrateInBay(
  bay: CargoBayDefinition,
  currentBaySizes: number[],
  newCrateSize: number,
  options?: { allowSecureVault?: boolean; allowManualOnly?: boolean }
): { allowed: boolean; reason?: string } {
  if (bay.isSecureVault && !options?.allowSecureVault) {
    return {
      allowed: false,
      reason: 'Secure Vault locked out for hauling contracts',
    };
  }

  if (bay.isManualOnly && !options?.allowManualOnly) {
    return {
      allowed: false,
      reason: bay.exclusionNote || 'Manual-only grid excluded from automatic hauling',
    };
  }

  const bayMaxFit = getBayMaxBoxFit(bay);
  if (newCrateSize > bayMaxFit) {
    return {
      allowed: false,
      reason: `Max crate size for this bay is ${bayMaxFit} SCU`,
    };
  }

  const currentSCU = currentBaySizes.reduce((s, v) => s + v, 0);
  if (currentSCU + newCrateSize > bay.capacitySCU) {
    const freeSCU = Math.max(0, bay.capacitySCU - currentSCU);
    return {
      allowed: false,
      reason: `Insufficient bay space (${freeSCU} SCU free / needs ${newCrateSize} SCU)`,
    };
  }

  const explicitCap = bay.maxSizeCounts?.[newCrateSize];
  if (explicitCap !== undefined) {
    const sameSizeCount = currentBaySizes.filter((s) => s === newCrateSize).length;
    if (sameSizeCount >= explicitCap) {
      return {
        allowed: false,
        reason: `Max ${newCrateSize}-SCU grid slots reached (${sameSizeCount}/${explicitCap})`,
      };
    }
  }

  if (!canPackBoxesIn3DBay(bay, [...currentBaySizes, newCrateSize])) {
    return {
      allowed: false,
      reason: `No valid ${newCrateSize}-SCU grid footprint remaining`,
    };
  }

  return { allowed: true };
}

export interface UnassignedCrateReason {
  crateId: string;
  reason: string;
}

/**
 * Distributes crates into ship bays honoring:
 * 1. Excluded Secure Vault bays (unless `allowSecureVault: true`) & manual-only grids during auto-pack
 * 2. User manual drag-and-drop placements (`customPlacements[crate.id] = bayId`) including manual-only grids
 * 3. Real 3D grid footprint & max crate limits per grid (largest-first packing for unpinned crates)
 */
export function autoDistributeCratesToBays<T extends { id: string; size: number; bayId?: string; bayName?: string }>(
  bays: CargoBayDefinition[],
  crates: T[],
  customPlacements: Record<string, string> = {},
  options?: { allowSecureVault?: boolean; allowManualOnly?: boolean }
): {
  packedBays: Record<string, T[]>;
  unassigned: T[];
  unassignedReasons: Record<string, string>;
} {
  const packedBays: Record<string, T[]> = {};
  const baySizes: Record<string, number[]> = {};
  const bayUsedSCU: Record<string, number> = {};
  const baySizeCounts: Record<string, Record<number, number>> = {};
  const bayGrids: Record<string, Uint8Array | null> = {};
  const bayLastLinear: Record<string, Record<number, number>> = {};
  const bayMinSize: Record<string, number> = {};
  const bayLookup: Record<string, CargoBayDefinition> = {};

  for (const bay of bays) {
    packedBays[bay.id] = [];
    baySizes[bay.id] = [];
    bayUsedSCU[bay.id] = 0;
    baySizeCounts[bay.id] = {};
    bayGrids[bay.id] = null;
    bayLastLinear[bay.id] = {};
    bayMinSize[bay.id] = Infinity;
    bayLookup[bay.id] = bay;
  }

  const unassigned: T[] = [];
  const unassignedReasons: Record<string, string> = {};
  const remainingForAuto: T[] = [];

  // Phase 1: Honor valid manual drag-and-drop placements (including manual-only grids like Dual Cargo Elevators)
  for (const crate of crates) {
    const targetBayId = customPlacements[crate.id];
    if (targetBayId === 'unassigned') {
      crate.bayId = 'unassigned';
      crate.bayName = 'Staging / Unassigned';
      unassigned.push(crate);
      unassignedReasons[crate.id] = 'Manually staged off-grid';
      continue;
    }

    if (targetBayId && bayLookup[targetBayId]) {
      const targetBay = bayLookup[targetBayId];
      const check = canPlaceCrateInBay(targetBay, baySizes[targetBayId], crate.size, {
        allowSecureVault: options?.allowSecureVault,
        allowManualOnly: true,
      });
      if (check.allowed) {
        crate.bayId = targetBay.id;
        crate.bayName = targetBay.name;
        packedBays[targetBay.id].push(crate);
        baySizes[targetBay.id].push(crate.size);
        bayUsedSCU[targetBay.id] += crate.size;
        baySizeCounts[targetBay.id][crate.size] = (baySizeCounts[targetBay.id][crate.size] || 0) + 1;
        if (crate.size < bayMinSize[targetBay.id]) {
          bayMinSize[targetBay.id] = crate.size;
        }
        continue;
      }
    }

    remainingForAuto.push(crate);
  }

  // Helper to materialize a bay's 3D voxel grid for Phase 1 crates if needed
  const ensureBayGrid = (bay: CargoBayDefinition): Uint8Array => {
    const existing = bayGrids[bay.id];
    if (existing) return existing;

    const R = Math.max(1, bay.rows);
    const C = Math.max(1, bay.cols);
    const H = Math.max(1, bay.height);
    const grid = new Uint8Array(R * C * H);
    const totalCells = R * C * H;
    const sortedExisting = [...baySizes[bay.id]].sort((a, b) => b - a);
    const lastLin = bayLastLinear[bay.id];

    for (const s of sortedExisting) {
      const orientations = getBoxOrientations(s).filter(([l, w, h]) => l <= R && w <= C && h <= H);
      const start = lastLin[s] || 0;
      let placed = false;
      for (let idx = start; idx < totalCells && !placed; idx++) {
        if (grid[idx] !== 0) continue;
        const y = Math.floor(idx / (R * C));
        const rem = idx % (R * C);
        const r = Math.floor(rem / C);
        const c = rem % C;
        for (const [bl, bw, bh] of orientations) {
          if (r + bl > R || c + bw > C || y + bh > H) continue;
          let free = true;
          for (let dy = 0; dy < bh && free; dy++) {
            const yOffset = (y + dy) * R * C;
            for (let dr = 0; dr < bl && free; dr++) {
              const rcBase = yOffset + (r + dr) * C + c;
              for (let dc = 0; dc < bw; dc++) {
                if (grid[rcBase + dc] !== 0) {
                  free = false;
                  break;
                }
              }
            }
          }
          if (free) {
            for (let dy = 0; dy < bh; dy++) {
              const yOffset = (y + dy) * R * C;
              for (let dr = 0; dr < bl; dr++) {
                const rcBase = yOffset + (r + dr) * C + c;
                for (let dc = 0; dc < bw; dc++) {
                  grid[rcBase + dc] = 1;
                }
              }
            }
            lastLin[s] = idx;
            placed = true;
            break;
          }
        }
      }
    }

    bayGrids[bay.id] = grid;
    return grid;
  };

  // Phase 2: Auto-pack remaining crates largest-first into safe, non-vault, non-manual-only haulable grids (unless explicitly opted in)
  const sortedAuto = [...remainingForAuto].sort((a, b) => b.size - a.size);
  const haulableBays = bays.filter(
    (b) =>
      (options?.allowSecureVault || !b.isSecureVault) &&
      (options?.allowManualOnly || !b.isManualOnly)
  );

  for (const crate of sortedAuto) {
    let placed = false;
    let lastReason = 'No compatible cargo bay available';

    for (const bay of haulableBays) {
      const bayMaxFit = getBayMaxBoxFit(bay);
      if (crate.size > bayMaxFit) {
        lastReason = `Max crate size for this bay is ${bayMaxFit} SCU`;
        continue;
      }

      if (bayUsedSCU[bay.id] + crate.size > bay.capacitySCU) {
        const freeSCU = Math.max(0, bay.capacitySCU - bayUsedSCU[bay.id]);
        lastReason = `Insufficient bay space (${freeSCU} SCU free / needs ${crate.size} SCU)`;
        continue;
      }

      const explicitCap = bay.maxSizeCounts?.[crate.size];
      const currentSameSize = baySizeCounts[bay.id][crate.size] || 0;
      if (explicitCap !== undefined && currentSameSize >= explicitCap) {
        lastReason = `Max ${crate.size}-SCU grid slots reached (${currentSameSize}/${explicitCap})`;
        continue;
      }

      // Fast incremental path when existing crates in bay are all >= crate.size
      if (crate.size <= bayMinSize[bay.id]) {
        const R = Math.max(1, bay.rows);
        const C = Math.max(1, bay.cols);
        const H = Math.max(1, bay.height);
        const orientations = getBoxOrientations(crate.size).filter(([l, w, h]) => l <= R && w <= C && h <= H);
        if (orientations.length === 0) {
          lastReason = `No valid ${crate.size}-SCU grid footprint remaining`;
          continue;
        }

        const grid = ensureBayGrid(bay);
        const totalCells = R * C * H;
        const startLinear = bayLastLinear[bay.id][crate.size] || 0;
        let fitFound = false;

        for (let idx = startLinear; idx < totalCells && !fitFound; idx++) {
          if (grid[idx] !== 0) continue;
          const y = Math.floor(idx / (R * C));
          const rem = idx % (R * C);
          const r = Math.floor(rem / C);
          const c = rem % C;

          for (const [bl, bw, bh] of orientations) {
            if (r + bl > R || c + bw > C || y + bh > H) continue;
            let free = true;
            for (let dy = 0; dy < bh && free; dy++) {
              const yOffset = (y + dy) * R * C;
              for (let dr = 0; dr < bl && free; dr++) {
                const rcBase = yOffset + (r + dr) * C + c;
                for (let dc = 0; dc < bw; dc++) {
                  if (grid[rcBase + dc] !== 0) {
                    free = false;
                    break;
                  }
                }
              }
            }
            if (free) {
              for (let dy = 0; dy < bh; dy++) {
                const yOffset = (y + dy) * R * C;
                for (let dr = 0; dr < bl; dr++) {
                  const rcBase = yOffset + (r + dr) * C + c;
                  for (let dc = 0; dc < bw; dc++) {
                    grid[rcBase + dc] = 1;
                  }
                }
              }
              bayLastLinear[bay.id][crate.size] = idx;
              fitFound = true;
              break;
            }
          }
        }

        if (!fitFound) {
          lastReason = `No valid ${crate.size}-SCU grid footprint remaining`;
          continue;
        }
      } else {
        // Fallback when Phase 1 manually pinned a smaller crate before an auto-packed larger crate
        const check = canPlaceCrateInBay(bay, baySizes[bay.id], crate.size, options);
        if (!check.allowed) {
          lastReason = check.reason || `No valid ${crate.size}-SCU grid footprint remaining`;
          continue;
        }
        // Invalidate cached grid so it rebuilds cleanly on next incremental placement
        bayGrids[bay.id] = null;
        bayLastLinear[bay.id] = {};
      }

      crate.bayId = bay.id;
      crate.bayName = bay.name;
      packedBays[bay.id].push(crate);
      baySizes[bay.id].push(crate.size);
      bayUsedSCU[bay.id] += crate.size;
      baySizeCounts[bay.id][crate.size] = currentSameSize + 1;
      if (crate.size < bayMinSize[bay.id]) {
        bayMinSize[bay.id] = crate.size;
      }
      placed = true;
      break;
    }

    if (!placed) {
      crate.bayId = 'unassigned';
      crate.bayName = 'Does Not Fit On Grid';
      unassigned.push(crate);
      unassignedReasons[crate.id] = lastReason;
    }
  }

  return { packedBays, unassigned, unassignedReasons };
}

/**
 * Auto-populates every haulable bay on a vessel with the largest SCU container sizes
 * each grid physically accommodates (32 -> 24 -> 16 -> 8 -> 4 -> 2 -> 1 SCU),
 * matching sc-cargo.space AutoFill behavior while honoring maxBoxFit & maxSizeCounts.
 */
export function autoFillShipBaysMaxFit(
  bays: CargoBayDefinition[],
  options?: { allowSecureVault?: boolean; allowManualOnly?: boolean }
): {
  countsBySize: Record<number, number>;
  perBayCounts: Record<string, Record<number, number>>;
  totalSCU: number;
  totalCrates: number;
} {
  const countsBySize: Record<number, number> = { 32: 0, 24: 0, 16: 0, 8: 0, 4: 0, 2: 0, 1: 0 };
  const perBayCounts: Record<string, Record<number, number>> = {};
  let totalSCU = 0;
  let totalCrates = 0;

  const usableBays = bays.filter(
    (b) =>
      (options?.allowSecureVault || !b.isSecureVault) &&
      (options?.allowManualOnly || !b.isManualOnly)
  );

  for (const bay of usableBays) {
    const bayCounts: Record<number, number> = { 32: 0, 24: 0, 16: 0, 8: 0, 4: 0, 2: 0, 1: 0 };
    perBayCounts[bay.id] = bayCounts;

    const R = Math.max(1, bay.rows);
    const C = Math.max(1, bay.cols);
    const H = Math.max(1, bay.height);
    const totalCells = R * C * H;
    const grid = new Uint8Array(totalCells);
    let bayUsedSCU = 0;

    for (const size of SCU_SIZES) {
      if (!doesBoxFitBayDimensions(bay, size)) continue;
      const orientations = getBoxOrientations(size).filter(
        ([l, w, h]) => l <= R && w <= C && h <= H
      );
      if (orientations.length === 0) continue;

      const maxSlotsForSize = bay.maxSizeCounts?.[size];
      let startLinear = 0;

      while (bayUsedSCU + size <= bay.capacitySCU) {
        if (maxSlotsForSize !== undefined && bayCounts[size] >= maxSlotsForSize) {
          break;
        }

        let placed = false;
        for (let idx = startLinear; idx < totalCells && !placed; idx++) {
          if (grid[idx] !== 0) continue;
          const y = Math.floor(idx / (R * C));
          const rem = idx % (R * C);
          const r = Math.floor(rem / C);
          const c = rem % C;

          for (const [bl, bw, bh] of orientations) {
            if (r + bl > R || c + bw > C || y + bh > H) continue;

            let free = true;
            for (let dy = 0; dy < bh && free; dy++) {
              const yOffset = (y + dy) * R * C;
              for (let dr = 0; dr < bl && free; dr++) {
                const rcBase = yOffset + (r + dr) * C + c;
                for (let dc = 0; dc < bw; dc++) {
                  if (grid[rcBase + dc] !== 0) {
                    free = false;
                    break;
                  }
                }
              }
            }

            if (free) {
              for (let dy = 0; dy < bh; dy++) {
                const yOffset = (y + dy) * R * C;
                for (let dr = 0; dr < bl; dr++) {
                  const rcBase = yOffset + (r + dr) * C + c;
                  for (let dc = 0; dc < bw; dc++) {
                    grid[rcBase + dc] = 1;
                  }
                }
              }
              bayCounts[size] += 1;
              countsBySize[size] = (countsBySize[size] || 0) + 1;
              bayUsedSCU += size;
              totalSCU += size;
              totalCrates += 1;
              startLinear = idx;
              placed = true;
              break;
            }
          }
        }

        if (!placed) break;
      }
    }
  }

  return { countsBySize, perBayCounts, totalSCU, totalCrates };
}
