import type { CostingMethod, ReturnCondition, SaleItemKind } from "@/types/database";

export interface InventoryPoolState {
  productId: string;
  productName: string;
  bottleSizeMl: number;
  sealedBottles: number;
  openBottles: number;
  openBottleMl: number;
  avgCostPerMl: number;
  unitQty: number;
  avgUnitCost: number;
  batches: Array<{
    id: string;
    remainingMl: number;
    costPerMl: number;
    receivedAt: string;
  }>;
  preparedDecants: Array<{
    decantSizeMl: number;
    availableQty: number;
    avgLiquidCostPerMl: number;
    avgPackagingCostPerUnit: number;
    sellingPrice: number;
  }>;
}

export interface PackagingItemState {
  id: string;
  name: string;
  qtyOnHand: number;
  avgUnitCost: number;
}

export interface PackagingBomRule {
  decantSizeMl: number;
  packagingProductId: string;
  qtyPerDecant: number;
}

export interface PurchaseLineInput {
  productId: string;
  entryMode: "full_bottle" | "liquid_ml" | "unit";
  bottleSizeMl: number;
  quantity: number; // bottles or units
  mlQuantity: number; // used when entryMode === 'liquid_ml'
  lineBaseCost: number; // total base cost before extra landed cost allocation
}

export interface PurchaseHeaderInput {
  discountAmount: number;
  shippingCost: number;
  customsCost: number;
  importDutyCost: number;
  transportCost: number;
  otherCharges: number;
  allocationMethod: "by_value" | "by_volume";
}

export interface AllocatedPurchaseLine {
  productId: string;
  entryMode: "full_bottle" | "liquid_ml" | "unit";
  addedBottles: number;
  addedMl: number;
  addedUnits: number;
  baseCost: number;
  allocatedExtraCost: number;
  totalLandedCost: number;
  costPerMl: number;
  unitCost: number;
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function roundCostPerMl(value: number): number {
  return Math.round((value + Number.EPSILON) * 1_000_000) / 1_000_000;
}

export function getTotalBottleLiquidMl(state: Pick<InventoryPoolState, "sealedBottles" | "bottleSizeMl" | "openBottleMl">): number {
  return roundCurrency(state.sealedBottles * state.bottleSizeMl + state.openBottleMl);
}

export function getTotalPreparedDecantMl(state: Pick<InventoryPoolState, "preparedDecants">): number {
  return roundCurrency(
    state.preparedDecants.reduce((acc, d) => acc + d.availableQty * d.decantSizeMl, 0)
  );
}

export function getTotalPerfumeLiquidMl(state: InventoryPoolState): number {
  return roundCurrency(getTotalBottleLiquidMl(state) + getTotalPreparedDecantMl(state));
}

/**
 * Allocates shipping, customs, import duty, transport, other charges, and discounts
 * across purchase lines either proportionally by value or by ML volume.
 */
export function allocatePurchaseCosts(
  lines: PurchaseLineInput[],
  header: PurchaseHeaderInput
): AllocatedPurchaseLine[] {
  if (lines.length === 0) {
    throw new Error("Purchase must contain at least one line item.");
  }

  const subtotal = lines.reduce((sum, l) => sum + l.lineBaseCost, 0);
  const totalMl = lines.reduce((sum, l) => {
    if (l.entryMode === "full_bottle") return sum + l.quantity * l.bottleSizeMl;
    if (l.entryMode === "liquid_ml") return sum + l.mlQuantity;
    return sum;
  }, 0);

  const extraPool =
    header.shippingCost +
    header.customsCost +
    header.importDutyCost +
    header.transportCost +
    header.otherCharges -
    header.discountAmount;

  return lines.map((line) => {
    const addedMl =
      line.entryMode === "full_bottle"
        ? line.quantity * line.bottleSizeMl
        : line.entryMode === "liquid_ml"
          ? line.mlQuantity
          : 0;
    const addedBottles = line.entryMode === "full_bottle" ? line.quantity : 0;
    const addedUnits = line.entryMode === "unit" ? line.quantity : 0;

    let allocatedExtra = 0;
    if (header.allocationMethod === "by_volume" && totalMl > 0) {
      allocatedExtra = roundCurrency(extraPool * (addedMl / totalMl));
    } else if (subtotal > 0) {
      allocatedExtra = roundCurrency(extraPool * (line.lineBaseCost / subtotal));
    }

    const totalLandedCost = Math.max(0, roundCurrency(line.lineBaseCost + allocatedExtra));
    const costPerMl = addedMl > 0 ? roundCostPerMl(totalLandedCost / addedMl) : 0;
    const unitCost =
      line.quantity > 0 ? roundCostPerMl(totalLandedCost / line.quantity) : totalLandedCost;

    return {
      productId: line.productId,
      entryMode: line.entryMode,
      addedBottles,
      addedMl,
      addedUnits,
      baseCost: roundCurrency(line.lineBaseCost),
      allocatedExtraCost: allocatedExtra,
      totalLandedCost,
      costPerMl,
      unitCost,
    };
  });
}

/**
 * Applies a purchase receipt to an inventory pool and recalculates Weighted Average Cost per ML.
 * Note: Existing liquid pool includes both bottle liquid and prepared decants so total perfume value stays exact.
 */
export function applyPurchaseToInventory(
  state: InventoryPoolState,
  allocated: AllocatedPurchaseLine,
  batchId = `batch-${Date.now()}`
): InventoryPoolState {
  const next = structuredClone(state);

  if (allocated.entryMode === "unit") {
    const totalPrevValue = next.unitQty * next.avgUnitCost;
    const nextQty = next.unitQty + allocated.addedUnits;
    next.avgUnitCost = nextQty > 0 ? roundCostPerMl((totalPrevValue + allocated.totalLandedCost) / nextQty) : 0;
    next.unitQty = nextQty;
    return next;
  }

  const currentLiquidMl = getTotalPerfumeLiquidMl(next);
  const currentLiquidValue = currentLiquidMl * next.avgCostPerMl;
  const nextTotalMl = currentLiquidMl + allocated.addedMl;

  next.avgCostPerMl =
    nextTotalMl > 0
      ? roundCostPerMl((currentLiquidValue + allocated.totalLandedCost) / nextTotalMl)
      : allocated.costPerMl;

  if (allocated.entryMode === "full_bottle") {
    next.sealedBottles += allocated.addedBottles;
  } else if (allocated.entryMode === "liquid_ml") {
    next.openBottles = Math.max(next.openBottles, 1);
    next.openBottleMl = roundCurrency(next.openBottleMl + allocated.addedMl);
  }

  next.batches.push({
    id: batchId,
    remainingMl: allocated.addedMl,
    costPerMl: allocated.costPerMl,
    receivedAt: new Date().toISOString(),
  });

  return next;
}

/**
 * Consumes liquid ML from open/sealed bottles, opening sealed bottles automatically when needed.
 */
export function consumeBottleLiquidMl(
  state: InventoryPoolState,
  mlNeeded: number,
  costingMethod: CostingMethod,
  allowNegativeStock: boolean
): { nextState: InventoryPoolState; liquidCost: number; effectiveCostPerMl: number } {
  if (mlNeeded <= 0) {
    throw new Error("ML quantity to consume must be positive.");
  }

  const next = structuredClone(state);
  const availableMl = getTotalBottleLiquidMl(next);

  if (!allowNegativeStock && availableMl < mlNeeded) {
    throw new Error(
      `Insufficient liquid inventory for ${next.productName}: available ${availableMl}ml, requested ${mlNeeded}ml.`
    );
  }

  if (next.openBottleMl < mlNeeded && next.bottleSizeMl > 0) {
    let bottlesToOpen = Math.ceil((mlNeeded - next.openBottleMl) / next.bottleSizeMl);
    if (!allowNegativeStock) {
      bottlesToOpen = Math.min(bottlesToOpen, next.sealedBottles);
    }
    if (bottlesToOpen > 0) {
      next.sealedBottles -= bottlesToOpen;
      next.openBottles += bottlesToOpen;
      next.openBottleMl = roundCurrency(next.openBottleMl + bottlesToOpen * next.bottleSizeMl);
    }
  }

  let liquidCost = 0;
  let remainingToDeduct = mlNeeded;

  if (costingMethod === "fifo") {
    for (const batch of next.batches) {
      if (remainingToDeduct <= 0) break;
      if (batch.remainingMl <= 0) continue;
      const take = Math.min(batch.remainingMl, remainingToDeduct);
      batch.remainingMl = roundCurrency(batch.remainingMl - take);
      liquidCost += take * batch.costPerMl;
      remainingToDeduct = roundCurrency(remainingToDeduct - take);
    }
    if (remainingToDeduct > 0) {
      liquidCost += remainingToDeduct * next.avgCostPerMl;
    }
  } else {
    liquidCost = mlNeeded * next.avgCostPerMl;
    for (const batch of next.batches) {
      if (remainingToDeduct <= 0) break;
      if (batch.remainingMl <= 0) continue;
      const take = Math.min(batch.remainingMl, remainingToDeduct);
      batch.remainingMl = roundCurrency(batch.remainingMl - take);
      remainingToDeduct = roundCurrency(remainingToDeduct - take);
    }
  }

  next.openBottleMl = roundCurrency(next.openBottleMl - mlNeeded);
  if (next.openBottleMl <= 0) {
    next.openBottles = 0;
  } else if (next.bottleSizeMl > 0) {
    next.openBottles = Math.min(next.openBottles, Math.ceil(next.openBottleMl / next.bottleSizeMl));
  }

  const roundedCost = roundCurrency(liquidCost);
  return {
    nextState: next,
    liquidCost: roundedCost,
    effectiveCostPerMl: roundCostPerMl(roundedCost / mlNeeded),
  };
}

export interface DecantProductionRequestItem {
  decantSizeMl: number;
  qty: number;
  sellingPrice?: number;
}

export interface DecantProductionResult {
  nextInventory: InventoryPoolState;
  nextPackaging: Record<string, PackagingItemState>;
  totalMlUsed: number;
  totalLiquidCost: number;
  totalPackagingCost: number;
}

/**
 * Transfers liquid from bottle inventory into prepared decants without duplicating liquid value.
 * Packaging BOM items are deducted and tracked separately.
 */
export function executeDecantProduction(
  inventory: InventoryPoolState,
  packagingMap: Record<string, PackagingItemState>,
  bomRules: PackagingBomRule[],
  items: DecantProductionRequestItem[],
  options: {
    costingMethod: CostingMethod;
    allowNegativeStock: boolean;
    additionalPackagingCost?: number;
  }
): DecantProductionResult {
  if (items.length === 0) {
    throw new Error("At least one decant size batch is required.");
  }

  const totalMlUsed = items.reduce((sum, i) => {
    if (i.decantSizeMl <= 0 || i.qty <= 0) {
      throw new Error("Decant size and quantity must be positive.");
    }
    return sum + i.decantSizeMl * i.qty;
  }, 0);

  const consumed = consumeBottleLiquidMl(
    inventory,
    totalMlUsed,
    options.costingMethod,
    options.allowNegativeStock
  );
  const nextInventory = consumed.nextState;
  const nextPackaging: Record<string, PackagingItemState> = structuredClone(packagingMap);
  let totalPackagingCost = 0;

  for (const item of items) {
    const matchingRules = bomRules.filter((r) => r.decantSizeMl === item.decantSizeMl);
    let batchPkgCost = 0;

    for (const rule of matchingRules) {
      const pkg = nextPackaging[rule.packagingProductId];
      if (!pkg) continue;
      const needed = rule.qtyPerDecant * item.qty;
      if (!options.allowNegativeStock && pkg.qtyOnHand < needed) {
        throw new Error(
          `Insufficient packaging stock for ${pkg.name}: available ${pkg.qtyOnHand}, needed ${needed}.`
        );
      }
      pkg.qtyOnHand -= needed;
      batchPkgCost += needed * pkg.avgUnitCost;
    }

    if (options.additionalPackagingCost && options.additionalPackagingCost > 0 && totalMlUsed > 0) {
      batchPkgCost +=
        options.additionalPackagingCost * ((item.decantSizeMl * item.qty) / totalMlUsed);
    }

    batchPkgCost = roundCurrency(batchPkgCost);
    totalPackagingCost = roundCurrency(totalPackagingCost + batchPkgCost);
    const pkgPerUnit = roundCostPerMl(batchPkgCost / item.qty);

    const existing = nextInventory.preparedDecants.find(
      (d) => d.decantSizeMl === item.decantSizeMl
    );
    if (!existing) {
      nextInventory.preparedDecants.push({
        decantSizeMl: item.decantSizeMl,
        availableQty: item.qty,
        avgLiquidCostPerMl: consumed.effectiveCostPerMl,
        avgPackagingCostPerUnit: pkgPerUnit,
        sellingPrice: item.sellingPrice ?? roundCurrency((consumed.effectiveCostPerMl * item.decantSizeMl + pkgPerUnit) * 1.5),
      });
    } else {
      const nextQty = existing.availableQty + item.qty;
      existing.avgLiquidCostPerMl = roundCostPerMl(
        (existing.availableQty * existing.avgLiquidCostPerMl +
          item.qty * consumed.effectiveCostPerMl) /
          nextQty
      );
      existing.avgPackagingCostPerUnit = roundCostPerMl(
        (existing.availableQty * existing.avgPackagingCostPerUnit + batchPkgCost) / nextQty
      );
      existing.availableQty = nextQty;
      if (item.sellingPrice && item.sellingPrice > 0) {
        existing.sellingPrice = item.sellingPrice;
      }
    }
  }

  return {
    nextInventory,
    nextPackaging,
    totalMlUsed,
    totalLiquidCost: consumed.liquidCost,
    totalPackagingCost,
  };
}

export interface SaleLineInput {
  productId: string;
  itemKind: SaleItemKind;
  quantity: number;
  decantSizeMl?: number;
  unitPrice: number;
  discountAmount?: number;
}

export interface SaleLineCalculated {
  productId: string;
  itemKind: SaleItemKind;
  quantity: number;
  mlDeducted: number;
  lineTotal: number;
  liquidCost: number;
  packagingCost: number;
  totalCost: number;
  grossProfit: number;
}

export interface SaleExecutionResult {
  nextInventoryMap: Record<string, InventoryPoolState>;
  nextPackagingMap: Record<string, PackagingItemState>;
  lines: SaleLineCalculated[];
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  totalLiquidCost: number;
  totalPackagingCost: number;
  totalCost: number;
  grossProfit: number;
}

export function executePosSale(
  inventoryMap: Record<string, InventoryPoolState>,
  packagingMap: Record<string, PackagingItemState>,
  bomRules: PackagingBomRule[],
  items: SaleLineInput[],
  payments: Array<{ methodCode: string; amount: number }>,
  options: {
    costingMethod: CostingMethod;
    allowNegativeStock: boolean;
    allowAssembleBottleFromLiquid: boolean;
    customMlEnabled: boolean;
    minDecantSizeMl: number;
    taxEnabled: boolean;
    taxRate: number;
    saleDiscountAmount?: number;
  }
): SaleExecutionResult {
  if (items.length === 0) {
    throw new Error("Sale must include at least one item.");
  }

  const nextInventoryMap: Record<string, InventoryPoolState> = structuredClone(inventoryMap);
  const nextPackagingMap: Record<string, PackagingItemState> = structuredClone(packagingMap);
  const calculatedLines: SaleLineCalculated[] = [];

  for (const item of items) {
    const inv = nextInventoryMap[item.productId];
    if (!inv) {
      throw new Error(`Product inventory ${item.productId} not found.`);
    }

    const lineTotal = Math.max(
      0,
      roundCurrency(item.quantity * item.unitPrice - (item.discountAmount ?? 0))
    );
    let mlDeducted = 0;
    let liquidCost = 0;
    let packagingCost = 0;

    if (item.itemKind === "full_bottle") {
      mlDeducted = item.quantity * inv.bottleSizeMl;
      if (inv.sealedBottles >= item.quantity) {
        inv.sealedBottles -= item.quantity;
        liquidCost = roundCurrency(mlDeducted * inv.avgCostPerMl);
      } else if (options.allowAssembleBottleFromLiquid || options.allowNegativeStock) {
        const res = consumeBottleLiquidMl(
          inv,
          mlDeducted,
          options.costingMethod,
          options.allowNegativeStock
        );
        nextInventoryMap[item.productId] = res.nextState;
        liquidCost = res.liquidCost;
      } else {
        throw new Error(
          `Insufficient sealed bottles for ${inv.productName}: available ${inv.sealedBottles}, requested ${item.quantity}.`
        );
      }
    } else if (item.itemKind === "pre_prepared_decant") {
      const size = item.decantSizeMl ?? 0;
      const decant = inv.preparedDecants.find((d) => d.decantSizeMl === size);
      if (!decant || (!options.allowNegativeStock && decant.availableQty < item.quantity)) {
        throw new Error(
          `Insufficient prepared ${size}ml decants for ${inv.productName}.`
        );
      }
      decant.availableQty -= item.quantity;
      mlDeducted = item.quantity * size;
      liquidCost = roundCurrency(mlDeducted * decant.avgLiquidCostPerMl);
      packagingCost = roundCurrency(item.quantity * decant.avgPackagingCostPerUnit);
    } else if (item.itemKind === "on_demand_decant" || item.itemKind === "custom_ml") {
      const size = item.decantSizeMl ?? 0;
      if (item.itemKind === "custom_ml" && !options.customMlEnabled) {
        throw new Error("Custom ML sales are disabled.");
      }
      if (size < options.minDecantSizeMl) {
        throw new Error(`Minimum decant/custom ML volume is ${options.minDecantSizeMl}ml.`);
      }
      mlDeducted = item.quantity * size;
      const res = consumeBottleLiquidMl(
        inv,
        mlDeducted,
        options.costingMethod,
        options.allowNegativeStock
      );
      nextInventoryMap[item.productId] = res.nextState;
      liquidCost = res.liquidCost;

      // Pick exact or closest >= packaging BOM size
      const candidateSizes = Array.from(new Set(bomRules.map((r) => r.decantSizeMl)))
        .filter((s) => s >= size)
        .sort((a, b) => a - b);
      const bomSize = candidateSizes[0];
      if (bomSize !== undefined) {
        for (const rule of bomRules.filter((r) => r.decantSizeMl === bomSize)) {
          const pkg = nextPackagingMap[rule.packagingProductId];
          if (!pkg) continue;
          const needed = rule.qtyPerDecant * Math.ceil(item.quantity);
          if (!options.allowNegativeStock && pkg.qtyOnHand < needed) {
            throw new Error(`Insufficient packaging stock for ${pkg.name}.`);
          }
          pkg.qtyOnHand -= needed;
          packagingCost = roundCurrency(packagingCost + needed * pkg.avgUnitCost);
        }
      }
    } else {
      // unit_item
      if (!options.allowNegativeStock && inv.unitQty < item.quantity) {
        throw new Error(`Insufficient stock for ${inv.productName}.`);
      }
      inv.unitQty -= item.quantity;
      liquidCost = roundCurrency(item.quantity * inv.avgUnitCost);
    }

    const totalCost = roundCurrency(liquidCost + packagingCost);
    calculatedLines.push({
      productId: item.productId,
      itemKind: item.itemKind,
      quantity: item.quantity,
      mlDeducted,
      lineTotal,
      liquidCost,
      packagingCost,
      totalCost,
      grossProfit: roundCurrency(lineTotal - totalCost),
    });
  }

  const subtotal = roundCurrency(calculatedLines.reduce((s, l) => s + l.lineTotal, 0));
  const saleDiscount = options.saleDiscountAmount ?? 0;
  const taxable = Math.max(0, subtotal - saleDiscount);
  const taxAmount =
    options.taxEnabled && options.taxRate > 0
      ? roundCurrency(taxable * (options.taxRate / 100))
      : 0;
  const totalAmount = Math.max(0, roundCurrency(taxable + taxAmount));

  const paymentTotal = roundCurrency(payments.reduce((s, p) => s + p.amount, 0));
  if (Math.abs(paymentTotal - totalAmount) > 0.05) {
    throw new Error(
      `Split payment total (${paymentTotal}) must equal transaction total (${totalAmount}).`
    );
  }

  const totalLiquidCost = roundCurrency(calculatedLines.reduce((s, l) => s + l.liquidCost, 0));
  const totalPackagingCost = roundCurrency(
    calculatedLines.reduce((s, l) => s + l.packagingCost, 0)
  );
  const totalCost = roundCurrency(totalLiquidCost + totalPackagingCost);
  const grossProfit = roundCurrency(totalAmount - taxAmount - totalCost);

  return {
    nextInventoryMap,
    nextPackagingMap,
    lines: calculatedLines,
    subtotal,
    taxAmount,
    totalAmount,
    totalLiquidCost,
    totalPackagingCost,
    totalCost,
    grossProfit,
  };
}

/**
 * Calculates non-double-counted inventory valuation across all stock forms.
 */
export function calculateInventoryValuation(
  products: InventoryPoolState[],
  packaging: PackagingItemState[]
) {
  let sealedBottleValue = 0;
  let openBottleValue = 0;
  let preparedDecantLiquidValue = 0;
  let preparedDecantPackagingValue = 0;
  let unitValue = 0;
  let totalLiquidMl = 0;

  for (const p of products) {
    const sealedMl = p.sealedBottles * p.bottleSizeMl;
    const decantMl = getTotalPreparedDecantMl(p);
    totalLiquidMl += sealedMl + p.openBottleMl + decantMl;

    sealedBottleValue += sealedMl * p.avgCostPerMl;
    openBottleValue += p.openBottleMl * p.avgCostPerMl;
    for (const d of p.preparedDecants) {
      preparedDecantLiquidValue += d.availableQty * d.decantSizeMl * d.avgLiquidCostPerMl;
      preparedDecantPackagingValue += d.availableQty * d.avgPackagingCostPerUnit;
    }
    unitValue += p.unitQty * p.avgUnitCost;
  }

  const rawPackagingValue = packaging.reduce((s, pk) => s + pk.qtyOnHand * pk.avgUnitCost, 0);

  return {
    totalLiquidMl: roundCurrency(totalLiquidMl),
    sealedBottleValue: roundCurrency(sealedBottleValue),
    openBottleValue: roundCurrency(openBottleValue),
    preparedDecantLiquidValue: roundCurrency(preparedDecantLiquidValue),
    preparedDecantPackagingValue: roundCurrency(preparedDecantPackagingValue),
    totalPerfumeLiquidValue: roundCurrency(
      sealedBottleValue + openBottleValue + preparedDecantLiquidValue
    ),
    unitValue: roundCurrency(unitValue),
    rawPackagingValue: roundCurrency(rawPackagingValue),
    totalInventoryValue: roundCurrency(
      sealedBottleValue +
        openBottleValue +
        preparedDecantLiquidValue +
        preparedDecantPackagingValue +
        unitValue +
        rawPackagingValue
    ),
  };
}

/**
 * Determines whether a returned item may be restored to sellable inventory.
 * Never returns opened/damaged products to sellable stock without explicit condition selection.
 */
export function canReturnToSellableStock(
  condition: ReturnCondition,
  explicitRestockApproved: boolean
): boolean {
  if (condition === "damaged_non_sellable") return false;
  if (condition === "sealed_resellable") return explicitRestockApproved;
  // opened_liquid_usable can only go back to open liquid if explicitly approved
  return explicitRestockApproved;
}
