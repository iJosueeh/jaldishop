export interface UserProfile {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    phone: string | null;
    status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
    roles: string[];
    createdAt: string;
    emailVerified?: boolean;
    pendingEmail?: string | null;
}

export interface UpdateUserProfileRequest {
    firstName: string;
    lastName: string;
    phone?: string | null;
}

export interface RequestEmailChangeRequest {
    currentPassword: string;
    newEmail: string;
}

export interface EmailChangeStatusResponse {
    pendingEmail: string;
}