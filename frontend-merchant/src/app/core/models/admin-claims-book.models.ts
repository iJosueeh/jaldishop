export type ClaimStatus = 'PENDIENTE' | 'EN_REVISION' | 'RESPONDIDO' | 'CERRADO';
export type ClaimType = 'RECLAMO' | 'QUEJA';
export type ConsumerDocumentType = 'DNI' | 'CE' | 'PASAPORTE' | 'RUC';
export type ContractedGoodType = 'PRODUCTO' | 'SERVICIO';

export interface AdminClaimSummary {
  id: string;
  claimCode: string;
  fullName: string;
  documentType: ConsumerDocumentType;
  documentNumber: string;
  email: string;
  goodType: ContractedGoodType;
  claimedAmount: number;
  orderNumber: string | null;
  storeName: string | null;
  claimType: ClaimType;
  status: ClaimStatus;
  submittedAt: string;
  maxResponseDate: string;
  remainingBusinessDays: number;
  respondedAt: string | null;
}

export interface AdminClaimDetail {
  id: string;
  claimCode: string;
  fullName: string;
  documentType: ConsumerDocumentType;
  documentNumber: string;
  email: string;
  phone: string;
  address: string;
  department: string;
  province: string;
  district: string;
  minor: boolean;
  parentName: string | null;
  goodType: ContractedGoodType;
  claimedAmount: number;
  orderNumber: string | null;
  storeName: string | null;
  orderId: string | null;
  storeId: string | null;
  goodDescription: string;
  claimType: ClaimType;
  claimDetail: string;
  consumerRequest: string;
  status: ClaimStatus;
  submittedAt: string;
  maxResponseDate: string;
  remainingBusinessDays: number;
  officialResponse: string | null;
  respondedBy: string | null;
  respondedByName: string | null;
  respondedAt: string | null;
  updatedAt: string;
}

export interface AdminClaimsSummaryMetrics {
  pendingCount: number;
  inReviewCount: number;
  dueSoonCount: number;
  overdueCount: number;
  respondedCount: number;
}

export interface ClaimsBookPageResponse {
  items: AdminClaimSummary[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface ClaimsBookQuery {
  status?: ClaimStatus | '';
  claimType?: ClaimType | '';
  fromDate?: string;
  toDate?: string;
  query?: string;
  page?: number;
  size?: number;
}

export interface RespondClaimPayload {
  officialResponse: string;
  status?: 'RESPONDIDO' | 'CERRADO';
}

export interface AdminClaimPii {
  fullName: string;
  documentNumber: string;
  email: string;
  phone: string;
  address: string;
  parentName: string | null;
}
