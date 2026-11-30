/**
 * Contratos de datos analíticos y financieros para el panel de comerciantes.
 * Equivalente estricto a los DTOs en {@code com.jaldishop.backend.analytics.web.dto.*}.
 */

export interface PeriodResponse {
  from: string; // ISO YYYY-MM-DD
  to: string; // ISO YYYY-MM-DD
  timeZone: string;
}

export interface CommercialSummary {
  historicalConfirmedOrdersCount: number;
  historicalConfirmedGmv: number;
  activeOrdersCount: number;
  activeCommercialVolume: number;
  completedOrdersCount: number;
  productsGrossSales: number;
  totalDiscounts: number;
  totalDeliveryFees: number;
  cancelledOrdersCount: number;
  cancelledOrdersVolume: number;
  averageTicket: number;
}

export interface FinancialSummary {
  grossInflowAmount: number;
  approvedPaymentsCount: number;
  settledRefundsAmount: number;
  settledRefundsCount: number;
  netFinancialInflow: number;
  orderLinkedPaymentsAmount: number;
  orderLinkedPaymentsCount: number;
  orphanPaymentsAmount: number;
  orphanPaymentsCount: number;
  disclosure: string;
}

export interface ProductSalesRank {
  variantId: string;
  productId: string;
  productName: string;
  variantName: string;
  unitsSold: number;
  totalRevenue: number;
}

export interface CapacityDemandSummary {
  committedReservationsCount: number;
  releasedReservationsCount: number;
  notes: string | null;
}

export interface DailyAnalyticsPoint {
  date: string; // ISO YYYY-MM-DD
  grossSales: number;
  commissions: number;
  netRevenue: number;
  ordersCount: number;
}

export interface CommissionSummary {
  totalCommissions: number;
  netMerchantRevenue: number;
  effectiveCommissionRate: number;
}

export interface DistributionBucket {
  key: string;
  label: string;
  count: number;
  amount: number;
}

export interface MerchantAnalyticsDistributions {
  byDeliveryMode: DistributionBucket[];
  byPaymentMethod: DistributionBucket[];
  byOrderStatus: DistributionBucket[];
}

export interface PreviousPeriodSummary {
  grossSales: number;
  netRevenue: number;
  averageTicket: number;
  ordersCount: number;
  completedOrdersCount: number;
  cancelledOrdersCount: number;
  totalCommissions: number;
}

export interface ProfitabilitySummary {
  totalCogs: number;
  coveredSalesAmount: number;
  totalProductsSalesAmount: number;
  allocatedCommissionAmount: number;
  estimatedProfit: number | null;
  marginPct: number | null;
  costCoveragePct: number;
  hasCostData: boolean;
}

export interface MerchantAnalyticsSummaryResponse {
  storeId: string;
  period: PeriodResponse;
  commercial: CommercialSummary;
  financial: FinancialSummary;
  topProducts: ProductSalesRank[];
  capacityDemand: CapacityDemandSummary;
  dailySeries?: DailyAnalyticsPoint[];
  commissions?: CommissionSummary;
  distributions?: MerchantAnalyticsDistributions;
  previousPeriod?: PreviousPeriodSummary;
  profitability?: ProfitabilitySummary;
}

export type AnalyticsDateRangePreset = '7D' | '30D' | '90D' | 'CUSTOM';
