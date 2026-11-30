import { Component, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  matAddOutline,
  matFilterAltOffOutline,
  matReceiptLongOutline,
} from '@ng-icons/material-symbols/outline';
import { MerchantOrder } from '../../../../core/models/order.models';
import { OrdersCard } from '../orders-card/orders-card';
import { SkeletonCardGridComponent } from '../../../../shared/components/skeleton-loader';

@Component({
  selector: 'app-orders-grid',
  standalone: true,
  imports: [CommonModule, NgIcon, OrdersCard, SkeletonCardGridComponent],
  viewProviders: [
    provideIcons({
      matAddOutline,
      matFilterAltOffOutline,
      matReceiptLongOutline,
    }),
  ],
  templateUrl: './orders-grid.html',
  styleUrl: './orders-grid.css',
})
export class OrdersGrid {
  orders = input<MerchantOrder[]>([]);
  isLoading = input<boolean>(false);
  isEmptyOrders = input<boolean>(false);
  isFilterEmpty = input<boolean>(false);
  isSearchEmpty = input<boolean>(false);
  updatingOrderIds = input<Set<string>>(new Set<string>());
  pendingVerificationOrderIds = input<Set<string>>(new Set<string>());

  statusAdvance = output<MerchantOrder>();
  cancelOrder = output<MerchantOrder>();
  whatsAppClick = output<MerchantOrder>();
  openDetails = output<MerchantOrder>();
  verifyStatus = output<MerchantOrder>();
  printTicket = output<MerchantOrder>();
  resetFilter = output<void>();
  createNewOrder = output<void>();
}
