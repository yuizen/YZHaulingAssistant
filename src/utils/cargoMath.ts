import { ContainerBox, HaulingContract } from '../types';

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

  for (const p of contract.payloads) {
    if (p.pickups && p.pickups.length > 0) {
      for (const pickup of p.pickups) {
        totalPickupSCU += pickup.scu;
        if (pickup.completed) {
          completedPickupSCU += pickup.scu;
        } else {
          allPickupsDone = false;
        }
      }
    } else {
      totalPickupSCU += p.qtySCU;
      completedPickupSCU += p.qtySCU;
    }

    if (p.destinations && p.destinations.length > 0) {
      for (const dest of p.destinations) {
        totalDeliverySCU += dest.scu;
        if (dest.completed) {
          completedDeliverySCU += dest.scu;
        } else {
          allDestinationsDone = false;
        }
      }
    } else {
      totalDeliverySCU += p.qtySCU;
    }
  }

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
        return { ...d, completed: !d.completed };
      }
      return d;
    });

    if (stopId === 'legacy-destination' && (!payload.destinations || payload.destinations.length === 0) && payload.destination) {
      targetFound = true;
      updatedDestinations = [
        {
          id: `dest-${contract.id}-0`,
          location: payload.destination,
          commodity: payload.commodity,
          scu: payload.qtySCU,
          completed: contract.status !== 'completed',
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
          return { ...d, completed: nextState };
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
