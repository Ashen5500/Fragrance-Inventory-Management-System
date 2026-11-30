import { describe, it, expect } from "vitest";
import {
  allocatePurchaseCosts,
  applyPurchaseToInventory,
  calculateInventoryValuation,
  canReturnToSellableStock,
  executeDecantProduction,
  executePosSale,
  getTotalBottleLiquidMl,
  getTotalPerfumeLiquidMl,
  getTotalPreparedDecantMl,
  type InventoryPoolState,
  type PackagingBomRule,
  type PackagingItemState,
} from "@/lib/domain/inventory-engine";
import { hasPermission } from "@/lib/domain/rbac";

function createEmptyPool(overrides?: Partial<InventoryPoolState>): InventoryPoolState {
  return {
    productId: "prod-hawas-ice",
    productName: "Hawas Ice 100ml",
    bottleSizeMl: 100,
    sealedBottles: 0,
    openBottles: 0,
    openBottleMl: 0,
    avgCostPerMl: 0,
    unitQty: 0,
    avgUnitCost: 0,
    batches: [],
    preparedDecants: [],
    ...overrides,
  };
}

function createDefaultPackaging(): {
  packaging: Record<string, PackagingItemState>;
  bom: PackagingBomRule[];
} {
  return {
    packaging: {
      "pkg-10ml": { id: "pkg-10ml", name: "10ml Atomizer", qtyOnHand: 100, avgUnitCost: 160 },
      "pkg-lbl": { id: "pkg-lbl", name: "Gold Label", qtyOnHand: 200, avgUnitCost: 25 },
      "pkg-seal": { id: "pkg-seal", name: "Seal", qtyOnHand: 200, avgUnitCost: 15 },
    },
    bom: [
      { decantSizeMl: 10, packagingProductId: "pkg-10ml", qtyPerDecant: 1 },
      { decantSizeMl: 10, packagingProductId: "pkg-lbl", qtyPerDecant: 1 },
      { decantSizeMl: 10, packagingProductId: "pkg-seal", qtyPerDecant: 1 },
    ],
  };
}

describe("Fragrance Asia Volume Inventory & Decant Engine", () => {
  it("Scenario 1: Purchase 1 x 100ml bottle @ Rs. 10,000 => 100ml, Rs. 10,000 value, Rs. 100/ml", () => {
    const initial = createEmptyPool();
    const [allocated] = allocatePurchaseCosts(
      [
        {
          productId: initial.productId,
          entryMode: "full_bottle",
          bottleSizeMl: 100,
          quantity: 1,
          mlQuantity: 0,
          lineBaseCost: 10_000,
        },
      ],
      {
        discountAmount: 0,
        shippingCost: 0,
        customsCost: 0,
        importDutyCost: 0,
        transportCost: 0,
        otherCharges: 0,
        allocationMethod: "by_value",
      }
    );

    const afterPurchase = applyPurchaseToInventory(initial, allocated!);
    expect(afterPurchase.sealedBottles).toBe(1);
    expect(getTotalPerfumeLiquidMl(afterPurchase)).toBe(100);
    expect(afterPurchase.avgCostPerMl).toBe(100);

    const valuation = calculateInventoryValuation([afterPurchase], []);
    expect(valuation.totalPerfumeLiquidValue).toBe(10_000);
  });

  it("Scenario 2: Decant Production 5 x 10ml => 50ml open remaining, 5 x 10ml decants, total 100ml, Rs. 10,000 liquid value (no double counting)", () => {
    const purchased = createEmptyPool({
      sealedBottles: 1,
      avgCostPerMl: 100,
      batches: [{ id: "b1", remainingMl: 100, costPerMl: 100, receivedAt: "2026-11-01T00:00:00Z" }],
    });
    const { packaging, bom } = createDefaultPackaging();

    const decantRes = executeDecantProduction(
      purchased,
      packaging,
      bom,
      [{ decantSizeMl: 10, qty: 5, sellingPrice: 1800 }],
      { costingMethod: "weighted_average", allowNegativeStock: false }
    );

    expect(decantRes.nextInventory.sealedBottles).toBe(0);
    expect(decantRes.nextInventory.openBottles).toBe(1);
    expect(decantRes.nextInventory.openBottleMl).toBe(50);
    expect(getTotalBottleLiquidMl(decantRes.nextInventory)).toBe(50);
    expect(getTotalPreparedDecantMl(decantRes.nextInventory)).toBe(50);
    expect(getTotalPerfumeLiquidMl(decantRes.nextInventory)).toBe(100);
    expect(decantRes.totalLiquidCost).toBe(5_000);
    expect(decantRes.totalPackagingCost).toBe(1_000); // 5 * (160 + 25 + 15) = 1,000

    // Packaging inventory deducted accurately
    expect(decantRes.nextPackaging["pkg-10ml"]!.qtyOnHand).toBe(95);
    expect(decantRes.nextPackaging["pkg-lbl"]!.qtyOnHand).toBe(195);

    const valuation = calculateInventoryValuation(
      [decantRes.nextInventory],
      Object.values(decantRes.nextPackaging)
    );
    expect(valuation.totalPerfumeLiquidValue).toBe(10_000);
    expect(valuation.preparedDecantPackagingValue).toBe(1_000);
  });

  it("Scenario 3: Sell 2 x 10ml prepared decants => 3 x 10ml remaining, 20ml sold, Rs. 2,000 liquid COGS, 80ml remaining", () => {
    const purchased = createEmptyPool({
      sealedBottles: 1,
      avgCostPerMl: 100,
      batches: [{ id: "b1", remainingMl: 100, costPerMl: 100, receivedAt: "2026-11-01T00:00:00Z" }],
    });
    const { packaging, bom } = createDefaultPackaging();
    const decanted = executeDecantProduction(
      purchased,
      packaging,
      bom,
      [{ decantSizeMl: 10, qty: 5, sellingPrice: 1800 }],
      { costingMethod: "weighted_average", allowNegativeStock: false }
    );

    const saleRes = executePosSale(
      { [purchased.productId]: decanted.nextInventory },
      decanted.nextPackaging,
      bom,
      [
        {
          productId: purchased.productId,
          itemKind: "pre_prepared_decant",
          quantity: 2,
          decantSizeMl: 10,
          unitPrice: 1800,
        },
      ],
      [{ methodCode: "cash", amount: 3600 }],
      {
        costingMethod: "weighted_average",
        allowNegativeStock: false,
        allowAssembleBottleFromLiquid: false,
        customMlEnabled: true,
        minDecantSizeMl: 2,
        taxEnabled: false,
        taxRate: 0,
      }
    );

    const updatedInv = saleRes.nextInventoryMap[purchased.productId]!;
    expect(updatedInv.preparedDecants[0]!.availableQty).toBe(3);
    expect(saleRes.lines[0]!.mlDeducted).toBe(20);
    expect(saleRes.totalLiquidCost).toBe(2_000);
    expect(saleRes.totalPackagingCost).toBe(400); // 2 * 200
    expect(saleRes.totalCost).toBe(2_400);
    expect(saleRes.grossProfit).toBe(1_200); // 3,600 - 2,400
    expect(getTotalPerfumeLiquidMl(updatedInv)).toBe(80);
  });

  it("Scenario 4: Custom ML Sale (15ml) => 15ml deducted, Rs. 1,500 liquid cost", () => {
    const pool = createEmptyPool({
      sealedBottles: 0,
      openBottles: 1,
      openBottleMl: 100,
      avgCostPerMl: 100,
      batches: [{ id: "b1", remainingMl: 100, costPerMl: 100, receivedAt: "2026-11-01T00:00:00Z" }],
    });

    const saleRes = executePosSale(
      { [pool.productId]: pool },
      {},
      [],
      [
        {
          productId: pool.productId,
          itemKind: "custom_ml",
          quantity: 1,
          decantSizeMl: 15,
          unitPrice: 2800,
        },
      ],
      [{ methodCode: "lankaqr", amount: 2800 }],
      {
        costingMethod: "weighted_average",
        allowNegativeStock: false,
        allowAssembleBottleFromLiquid: false,
        customMlEnabled: true,
        minDecantSizeMl: 2,
        taxEnabled: false,
        taxRate: 0,
      }
    );

    expect(saleRes.lines[0]!.mlDeducted).toBe(15);
    expect(saleRes.totalLiquidCost).toBe(1_500);
    expect(getTotalPerfumeLiquidMl(saleRes.nextInventoryMap[pool.productId]!)).toBe(85);
  });

  it("Scenario 5: Inventory Valuation after 100ml @ Rs.10,000 -> 50ml decants -> sell 20ml => 80ml & Rs. 8,000 liquid value + packaging tracked separately", () => {
    const initial = createEmptyPool({
      sealedBottles: 1,
      avgCostPerMl: 100,
      batches: [{ id: "b1", remainingMl: 100, costPerMl: 100, receivedAt: "2026-11-01T00:00:00Z" }],
    });
    const { packaging, bom } = createDefaultPackaging();
    const decanted = executeDecantProduction(
      initial,
      packaging,
      bom,
      [{ decantSizeMl: 10, qty: 5, sellingPrice: 1800 }],
      { costingMethod: "weighted_average", allowNegativeStock: false }
    );

    const sold = executePosSale(
      { [initial.productId]: decanted.nextInventory },
      decanted.nextPackaging,
      bom,
      [
        {
          productId: initial.productId,
          itemKind: "pre_prepared_decant",
          quantity: 2,
          decantSizeMl: 10,
          unitPrice: 1800,
        },
      ],
      [{ methodCode: "cash", amount: 3600 }],
      {
        costingMethod: "weighted_average",
        allowNegativeStock: false,
        allowAssembleBottleFromLiquid: false,
        customMlEnabled: true,
        minDecantSizeMl: 2,
        taxEnabled: false,
        taxRate: 0,
      }
    );

    const invAfter = sold.nextInventoryMap[initial.productId]!;
    const valuation = calculateInventoryValuation(
      [invAfter],
      Object.values(sold.nextPackagingMap)
    );
    expect(valuation.totalLiquidMl).toBe(80);
    expect(valuation.totalPerfumeLiquidValue).toBe(8_000);
    expect(valuation.preparedDecantPackagingValue).toBe(600); // 3 * 200 remaining prepared decant packaging
  });

  it("Scenario 6: Multiple Purchase Costs (100ml @ Rs.10,000 then 100ml @ Rs.12,000) => Weighted avg Rs. 110/ml, 200ml, Rs. 22,000 value", () => {
    const empty = createEmptyPool();
    const [p1] = allocatePurchaseCosts(
      [
        {
          productId: empty.productId,
          entryMode: "full_bottle",
          bottleSizeMl: 100,
          quantity: 1,
          mlQuantity: 0,
          lineBaseCost: 10_000,
        },
      ],
      {
        discountAmount: 0,
        shippingCost: 0,
        customsCost: 0,
        importDutyCost: 0,
        transportCost: 0,
        otherCharges: 0,
        allocationMethod: "by_value",
      }
    );
    const afterFirst = applyPurchaseToInventory(empty, p1!, "batch-1");

    const [p2] = allocatePurchaseCosts(
      [
        {
          productId: empty.productId,
          entryMode: "full_bottle",
          bottleSizeMl: 100,
          quantity: 1,
          mlQuantity: 0,
          lineBaseCost: 12_000,
        },
      ],
      {
        discountAmount: 0,
        shippingCost: 0,
        customsCost: 0,
        importDutyCost: 0,
        transportCost: 0,
        otherCharges: 0,
        allocationMethod: "by_value",
      }
    );
    const afterSecond = applyPurchaseToInventory(afterFirst, p2!, "batch-2");

    expect(afterSecond.avgCostPerMl).toBe(110);
    expect(getTotalPerfumeLiquidMl(afterSecond)).toBe(200);
    expect(calculateInventoryValuation([afterSecond], []).totalPerfumeLiquidValue).toBe(22_000);
  });

  it("Split payments validation, negative stock guard, condition-based return & RBAC permissions", () => {
    const pool = createEmptyPool({ sealedBottles: 1, avgCostPerMl: 100 });

    // Mismatched split payments must throw
    expect(() =>
      executePosSale(
        { [pool.productId]: pool },
        {},
        [],
        [
          {
            productId: pool.productId,
            itemKind: "full_bottle",
            quantity: 1,
            unitPrice: 15_000,
          },
        ],
        [
          { methodCode: "cash", amount: 5_000 },
          { methodCode: "visa", amount: 5_000 },
        ],
        {
          costingMethod: "weighted_average",
          allowNegativeStock: false,
          allowAssembleBottleFromLiquid: false,
          customMlEnabled: true,
          minDecantSizeMl: 2,
          taxEnabled: false,
          taxRate: 0,
        }
      )
    ).toThrow(/Split payment total/);

    // Negative stock prevented
    expect(() =>
      executePosSale(
        { [pool.productId]: pool },
        {},
        [],
        [
          {
            productId: pool.productId,
            itemKind: "full_bottle",
            quantity: 2,
            unitPrice: 15_000,
          },
        ],
        [{ methodCode: "cash", amount: 30_000 }],
        {
          costingMethod: "weighted_average",
          allowNegativeStock: false,
          allowAssembleBottleFromLiquid: false,
          customMlEnabled: true,
          minDecantSizeMl: 2,
          taxEnabled: false,
          taxRate: 0,
        }
      )
    ).toThrow(/Insufficient sealed bottles/);

    // Damaged return cannot be restocked even if approved flag attempted
    expect(canReturnToSellableStock("damaged_non_sellable", true)).toBe(false);
    expect(canReturnToSellableStock("opened_liquid_usable", false)).toBe(false);
    expect(canReturnToSellableStock("sealed_resellable", true)).toBe(true);

    // RBAC checks
    expect(hasPermission("cashier", "pos.sell")).toBe(true);
    expect(hasPermission("cashier", "purchase.edit_cost")).toBe(false);
    expect(hasPermission("cashier", "reports.profit")).toBe(false);
    expect(hasPermission("accountant", "reports.profit")).toBe(true);
  });
});
