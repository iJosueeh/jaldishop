import { Component, computed, inject, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../../core/services/auth-service';
import { ProfileService } from '../../../../core/services/profile.service';
import { ContextSwitcher } from '../../../../shared/components/context-switcher/context-switcher';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  matMenuOutline,
  matShieldOutline,
  matStorefrontOutline,
  matLogoutOutline,
  matSearchOutline,
  matBoltOutline,
} from '@ng-icons/material-symbols/outline';

@Component({
  imports: [NgIcon, ContextSwitcher],
  providers: [
    provideIcons({
      matMenuOutline,
      matShieldOutline,
      matStorefrontOutline,
      matLogoutOutline,
      matSearchOutline,
      matBoltOutline,
    }),
  ],
  selector: 'app-admin-header',
  styleUrl: './admin-header.css',
  templateUrl: './admin-header.html',
})
export class AdminHeader {
  readonly authService = inject(AuthService);
  private readonly profileService = inject(ProfileService);

  readonly toggleSidebar = output<void>();
  readonly openCommandPalette = output<void>();

  readonly adminName = computed(() => {
    const hasProfile =
      this.profileService.currentProfile !== undefined
        ? !!this.profileService.currentProfile()
        : !!this.profileService.fullName();
    return hasProfile
      ? this.profileService.fullName()
      : this.authService.currentUser()?.fullName || 'Administrador';
  });

  readonly adminInitials = computed(() => {
    if (this.profileService.currentProfile?.() && this.profileService.userInitials) {
      return this.profileService.userInitials();
    }
    const name = this.adminName();
    const parts = name.trim().split(' ');
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return name.substring(0, 2).toUpperCase();
  });

  logout(): void {
    this.authService.logout();
  }
}
