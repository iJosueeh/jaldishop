import { apiClient } from '@/core/api/apiClient';
import {
  EmailChangeStatusResponse,
  RequestEmailChangePayload,
  UpdateProfilePayload,
  UserProfile,
} from '../types/customer.types';

export const customerProfileService = {
  /**
   * Fetches customer profile from BFF endpoint
   */
  getProfile: () =>
    apiClient<UserProfile>('/api/customer/profile', {
      baseUrl: '',
      cache: 'no-store',
    }),

  /**
   * Updates customer profile fields (firstName, lastName, phone)
   */
  updateProfile: (data: UpdateProfilePayload) =>
    apiClient<UserProfile>('/api/customer/profile', {
      baseUrl: '',
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  requestEmailChange: (data: RequestEmailChangePayload) =>
    apiClient<EmailChangeStatusResponse>('/api/customer/email-change', {
      baseUrl: '',
      method: 'POST',
      body: JSON.stringify(data),
    }),

  resendEmailChange: () =>
    apiClient<EmailChangeStatusResponse>('/api/customer/email-change/resend', {
      baseUrl: '',
      method: 'POST',
    }),

  cancelEmailChange: () =>
    apiClient<void>('/api/customer/email-change', {
      baseUrl: '',
      method: 'DELETE',
    }),
};
