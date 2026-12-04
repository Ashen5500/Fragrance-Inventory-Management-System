export interface PaymentMethodAnalysisRow {
  methodId: string;
  methodName: string;
  category: string;
  posSalesLkr: number;
  posTxCount: number;
  creditCollectionsLkr: number;
  creditTxCount: number;
  totalInflowLkr: number;
  inflowSharePercent: number;
  supplierPaidLkr: number;
  expensesPaidLkr: number;
  totalOutflowLkr: number;
  feesLkr: number;
  netLkr: number;
}

export interface PaymentMethodAnalysisSummary {
  totalPosSalesLkr: number;
  totalCreditCollectionsLkr: number;
  totalInflowLkr: number;
  totalSupplierPaidLkr: number;
  totalExpensesPaidLkr: number;
  totalOutflowLkr: number;
  totalFeesLkr: number;
  netCashflowLkr: number;
}

export interface PaymentMethodAnalysisResult {
  summary: PaymentMethodAnalysisSummary;
  rows: PaymentMethodAnalysisRow[];
}

export function aggregatePaymentMethodAnalysis(input: {
  methods: Array<{ id: string; name: string; category?: string | null }>;
  salePayments: Array<{
    payment_method_id: string | null;
    amount: number;
    fee_amount?: number | null;
    payment_methods?: { name?: string | null; category?: string | null } | null;
  }>;
  customerPayments: Array<{
    payment_method_id: string | null;
    amount: number;
    payment_methods?: { name?: string | null; category?: string | null } | null;
  }>;
  supplierPayments: Array<{
    payment_method_id: string | null;
    amount: number;
    payment_methods?: { name?: string | null; category?: string | null } | null;
  }>;
  expenses: Array<{
    payment_method_id: string | null;
    amount: number;
    payment_methods?: { name?: string | null; category?: string | null } | null;
  }>;
}): PaymentMethodAnalysisResult {
  const map = new Map<string, PaymentMethodAnalysisRow>();

  const ensureRow = (
    id: string | null | undefined,
    fallbackName = "Unspecified",
    fallbackCat = "other"
  ) => {
    const key = id || "unspecified";
    let row = map.get(key);
    if (!row) {
      row = {
        methodId: key,
        methodName: fallbackName,
        category: fallbackCat,
        posSalesLkr: 0,
        posTxCount: 0,
        creditCollectionsLkr: 0,
        creditTxCount: 0,
        totalInflowLkr: 0,
        inflowSharePercent: 0,
        supplierPaidLkr: 0,
        expensesPaidLkr: 0,
        totalOutflowLkr: 0,
        feesLkr: 0,
        netLkr: 0,
      };
      map.set(key, row);
    }
    return row;
  };

  for (const m of input.methods) {
    ensureRow(m.id, m.name, m.category ?? "other");
  }

  for (const sp of input.salePayments) {
    const row = ensureRow(
      sp.payment_method_id,
      sp.payment_methods?.name ?? "Other",
      sp.payment_methods?.category ?? "other"
    );
    row.posSalesLkr += Number(sp.amount ?? 0);
    row.posTxCount += 1;
    row.feesLkr += Number(sp.fee_amount ?? 0);
  }

  for (const cp of input.customerPayments) {
    const row = ensureRow(
      cp.payment_method_id,
      cp.payment_methods?.name ?? "Unspecified",
      cp.payment_methods?.category ?? "other"
    );
    row.creditCollectionsLkr += Number(cp.amount ?? 0);
    row.creditTxCount += 1;
  }

  for (const sup of input.supplierPayments) {
    const row = ensureRow(
      sup.payment_method_id,
      sup.payment_methods?.name ?? "Unspecified",
      sup.payment_methods?.category ?? "other"
    );
    row.supplierPaidLkr += Number(sup.amount ?? 0);
  }

  for (const exp of input.expenses) {
    const row = ensureRow(
      exp.payment_method_id,
      exp.payment_methods?.name ?? "Unspecified",
      exp.payment_methods?.category ?? "other"
    );
    row.expensesPaidLkr += Number(exp.amount ?? 0);
  }

  const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

  let totalPosSalesLkr = 0;
  let totalCreditCollectionsLkr = 0;
  let totalInflowLkr = 0;
  let totalSupplierPaidLkr = 0;
  let totalExpensesPaidLkr = 0;
  let totalOutflowLkr = 0;
  let totalFeesLkr = 0;

  const rows = Array.from(map.values()).map((r) => {
    const inflow = round2(r.posSalesLkr + r.creditCollectionsLkr);
    const outflow = round2(r.supplierPaidLkr + r.expensesPaidLkr);
    const net = round2(inflow - outflow - r.feesLkr);

    totalPosSalesLkr += r.posSalesLkr;
    totalCreditCollectionsLkr += r.creditCollectionsLkr;
    totalInflowLkr += inflow;
    totalSupplierPaidLkr += r.supplierPaidLkr;
    totalExpensesPaidLkr += r.expensesPaidLkr;
    totalOutflowLkr += outflow;
    totalFeesLkr += r.feesLkr;

    return {
      ...r,
      posSalesLkr: round2(r.posSalesLkr),
      creditCollectionsLkr: round2(r.creditCollectionsLkr),
      totalInflowLkr: inflow,
      supplierPaidLkr: round2(r.supplierPaidLkr),
      expensesPaidLkr: round2(r.expensesPaidLkr),
      totalOutflowLkr: outflow,
      feesLkr: round2(r.feesLkr),
      netLkr: net,
    };
  });

  for (const row of rows) {
    row.inflowSharePercent =
      totalInflowLkr > 0 ? round2((row.totalInflowLkr / totalInflowLkr) * 100) : 0;
  }

  // Sort active methods first by total activity descending
  rows.sort(
    (a, b) =>
      b.totalInflowLkr + b.totalOutflowLkr - (a.totalInflowLkr + a.totalOutflowLkr)
  );

  return {
    summary: {
      totalPosSalesLkr: round2(totalPosSalesLkr),
      totalCreditCollectionsLkr: round2(totalCreditCollectionsLkr),
      totalInflowLkr: round2(totalInflowLkr),
      totalSupplierPaidLkr: round2(totalSupplierPaidLkr),
      totalExpensesPaidLkr: round2(totalExpensesPaidLkr),
      totalOutflowLkr: round2(totalOutflowLkr),
      totalFeesLkr: round2(totalFeesLkr),
      netCashflowLkr: round2(totalInflowLkr - totalOutflowLkr - totalFeesLkr),
    },
    rows,
  };
}
