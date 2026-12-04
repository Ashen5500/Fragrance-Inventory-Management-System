import { describe, it, expect } from "vitest";
import {
  allocatePurchaseCosts,
  applyPurchaseToInventory,
  executeDecantProduction,
  executePosSale,
  getTotalBottleLiquidMl,
  getTotalPerfumeLiquidMl,
  type InventoryPoolState,
  type PackagingBomRule,
  type PackagingItemState,
} from "@/lib/domain/inventory-engine";
import { aggregatePaymentMethodAnalysis } from "@/lib/domain/payment-analysis";

describe("Extended Retail, Landed Cost & Historical Invariance Rules", () => {
  const bom: PackagingBomRule[] = [
    { decantSizeMl: 10, packagingProductId: "pkg-10", qtyPerDecant: 1 },
    { decantSizeMl: 15, packagingProductId: "pkg-15", qtyPerDecant: 1 },
    { decantSizeMl: 10, packagingProductId: "pkg-lbl", qtyPerDecant: 1 },
    { decantSizeMl: 15, packagingProductId: "pkg-lbl", qtyPerDecant: 1 },
  ];

  const packaging: Record<string, PackagingItemState> = {
    "pkg-10": { id: "pkg-10", name: "10ml Vial", qtyOnHand: 50, avgUnitCost: 140 },
    "pkg-15": { id: "pkg-15", name: "15ml Vial", qtyOnHand: 50, avgUnitCost: 175 },
    "pkg-lbl": { id: "pkg-lbl", name: "Gold Label", qtyOnHand: 100, avgUnitCost: 25 },
  };

  it("Multi-size decant production: 5x10ml + 2x15ml from 100ml bottle => 80ml used, 20ml remaining open", () => {
    const pool: InventoryPoolState = {
      productId: "p1",
      productName: "Hawas Ice 100ml",
      bottleSizeMl: 100,
      sealedBottles: 1,
      openBottles: 0,
      openBottleMl: 0,
      avgCostPerMl: 95,
      unitQty: 0,
      avgUnitCost: 0,
      batches: [{ id: "b1", remainingMl: 100, costPerMl: 95, receivedAt: "2026-11-01" }],
      preparedDecants: [],
    };

    const res = executeDecantProduction(
      pool,
      packaging,
      bom,
      [
        { decantSizeMl: 10, qty: 5, sellingPrice: 1850 },
        { decantSizeMl: 15, qty: 2, sellingPrice: 2650 },
      ],
      { costingMethod: "weighted_average", allowNegativeStock: false }
    );

    expect(res.totalMlUsed).toBe(80);
    expect(getTotalBottleLiquidMl(res.nextInventory)).toBe(20);
    expect(res.nextInventory.openBottles).toBe(1);
    expect(res.nextInventory.sealedBottles).toBe(0);
    expect(getTotalPerfumeLiquidMl(res.nextInventory)).toBe(100);
    // Packaging: 5x140 + 2x175 + 7x25 = 700 + 350 + 175 = 1225
    expect(res.totalPackagingCost).toBe(1225);
  });

  it("Landed cost allocation distributes shipping & customs proportionally by volume", () => {
    const lines = allocatePurchaseCosts(
      [
        {
          productId: "p1",
          entryMode: "full_bottle",
          bottleSizeMl: 100,
          quantity: 1,
          mlQuantity: 0,
          lineBaseCost: 10_000,
        },
        {
          productId: "p2",
          entryMode: "liquid_ml",
          bottleSizeMl: 100,
          quantity: 0,
          mlQuantity: 300,
          lineBaseCost: 30_000,
        },
      ],
      {
        discountAmount: 0,
        shippingCost: 2_000,
        customsCost: 2_000,
        importDutyCost: 0,
        transportCost: 0,
        otherCharges: 0,
        allocationMethod: "by_volume",
      }
    );

    // Total 400ml => p1 gets 100/400 * 4000 = 1000; p2 gets 300/400 * 4000 = 3000
    expect(lines[0]!.allocatedExtraCost).toBe(1_000);
    expect(lines[0]!.totalLandedCost).toBe(11_000);
    expect(lines[0]!.costPerMl).toBe(110);
    expect(lines[1]!.allocatedExtraCost).toBe(3_000);
    expect(lines[1]!.totalLandedCost).toBe(33_000);
    expect(lines[1]!.costPerMl).toBe(110);
  });

  it("Historical sale COGS & profit remain invariant after future higher-cost purchase", () => {
    const initial: InventoryPoolState = {
      productId: "p1",
      productName: "Hawas Ice 100ml",
      bottleSizeMl: 100,
      sealedBottles: 2,
      openBottles: 0,
      openBottleMl: 0,
      avgCostPerMl: 100,
      unitQty: 0,
      avgUnitCost: 0,
      batches: [{ id: "b1", remainingMl: 200, costPerMl: 100, receivedAt: "2026-11-01" }],
      preparedDecants: [],
    };

    const sale1 = executePosSale(
      { p1: initial },
      packaging,
      bom,
      [{ productId: "p1", itemKind: "full_bottle", quantity: 1, unitPrice: 14_500 }],
      [{ methodCode: "cash", amount: 14_500 }],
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

    expect(sale1.totalCost).toBe(10_000);
    expect(sale1.grossProfit).toBe(4_500);

    const [laterPurchase] = allocatePurchaseCosts(
      [
        {
          productId: "p1",
          entryMode: "full_bottle",
          bottleSizeMl: 100,
          quantity: 1,
          mlQuantity: 0,
          lineBaseCost: 14_000,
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

    const afterLaterPurchase = applyPurchaseToInventory(sale1.nextInventoryMap.p1!, laterPurchase!, "b2");
    expect(afterLaterPurchase.avgCostPerMl).toBe(120);
    // Original recorded sale object remains 10,000 COGS & 4,500 profit
    expect(sale1.totalCost).toBe(10_000);
    expect(sale1.grossProfit).toBe(4_500);
  });

  it("On-demand decant sale deducts liquid ML and closest matching packaging BOM", () => {
    const pool: InventoryPoolState = {
      productId: "p1",
      productName: "Hawas Ice 100ml",
      bottleSizeMl: 100,
      sealedBottles: 0,
      openBottles: 1,
      openBottleMl: 60,
      avgCostPerMl: 100,
      unitQty: 0,
      avgUnitCost: 0,
      batches: [{ id: "b1", remainingMl: 60, costPerMl: 100, receivedAt: "2026-11-01" }],
      preparedDecants: [],
    };

    const sale = executePosSale(
      { p1: pool },
      packaging,
      bom,
      [
        {
          productId: "p1",
          itemKind: "on_demand_decant",
          decantSizeMl: 12,
          quantity: 1,
          unitPrice: 2400,
        },
      ],
      [{ methodCode: "visa", amount: 2400 }],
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

    expect(sale.lines[0]!.mlDeducted).toBe(12);
    expect(sale.totalLiquidCost).toBe(1200);
    // Closest >= 12ml BOM is 15ml (175 + 25 = 200)
    expect(sale.totalPackagingCost).toBe(200);
    expect(sale.nextInventoryMap.p1!.openBottleMl).toBe(48);
    expect(sale.nextPackagingMap["pkg-15"]!.qtyOnHand).toBe(49);
  });

  it("Payment method LKR analysis aggregates inflows, outflows, fees, shares, and net LKR accurately", () => {
    const res = aggregatePaymentMethodAnalysis({
      methods: [
        { id: "m-cash", name: "Cash", category: "cash" },
        { id: "m-visa", name: "Visa Card", category: "card" },
        { id: "m-qr", name: "LankaQR", category: "qr" },
      ],
      salePayments: [
        { payment_method_id: "m-cash", amount: 15_000, fee_amount: 0 },
        { payment_method_id: "m-visa", amount: 10_000, fee_amount: 250 },
      ],
      customerPayments: [{ payment_method_id: "m-qr", amount: 5_000 }],
      supplierPayments: [{ payment_method_id: "m-cash", amount: 8_000 }],
      expenses: [{ payment_method_id: "m-cash", amount: 2_000 }],
    });

    expect(res.summary.totalPosSalesLkr).toBe(25_000);
    expect(res.summary.totalCreditCollectionsLkr).toBe(5_000);
    expect(res.summary.totalInflowLkr).toBe(30_000);
    expect(res.summary.totalOutflowLkr).toBe(10_000);
    expect(res.summary.totalFeesLkr).toBe(250);
    expect(res.summary.netCashflowLkr).toBe(19_750);

    const cashRow = res.rows.find((r) => r.methodId === "m-cash")!;
    expect(cashRow.inflowSharePercent).toBe(50);
    expect(cashRow.netLkr).toBe(5_000);

    const visaRow = res.rows.find((r) => r.methodId === "m-visa")!;
    expect(visaRow.netLkr).toBe(9_750);
  });
});
