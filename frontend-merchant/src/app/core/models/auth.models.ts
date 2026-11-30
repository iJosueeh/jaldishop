import { TaxIdType, TaxRegime } from './store.models';

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterMerchantRequest {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone?: string;
  storeName: string;
  businessType?: string;
  storeContactPhone?: string;
  address?: string;
  addressReference?: string;
  latitude?: number | null;
  longitude?: number | null;
  pickupEnabled: boolean;
  deliveryEnabled: boolean;
  logoUrl?: string;
  bannerUrl?: string;
  categoryIds?: string[];
  legalBusinessName: string;
  taxIdType: TaxIdType;
  taxIdNumber: string;
  taxRegime: TaxRegime;
  canIssueInvoices: boolean;
  taxRate: number;
  sunatTermsAccepted: boolean;
}

export interface RegisterCustomerRequest {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone?: string;
}

export interface VerifyEmailRequest {
  token: string;
}

export interface ResendVerificationRequest {
  email: string;
}

export interface ResendVerificationResponse {
  message: string;
}

export interface AuthResult {
  token: string;
  userId: string;
  email: string;
  fullName: string;
  roles: string[];
  emailVerified?: boolean;
}

export interface UserResponse {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
  createdAt?: string;
  emailVerified?: boolean;
}

export interface ApiError {
  code: string;
  message: string;
  errors?: Record<string, string>;
}

export interface ForgotPasswordRequest {
  email: string;
}

export interface ForgotPasswordResponse {
  message: string;
}

export interface ResetPasswordRequest {
  token: string;
  newPassword: string;
}
