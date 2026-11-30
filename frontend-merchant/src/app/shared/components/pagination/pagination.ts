import { Component, computed, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  matChevronLeftOutline,
  matChevronRightOutline,
} from '@ng-icons/material-symbols/outline';

@Component({
  selector: 'app-pagination',
  standalone: true,
  imports: [CommonModule, NgIcon],
  viewProviders: [
    provideIcons({
      matChevronLeftOutline,
      matChevronRightOutline,
    }),
  ],
  templateUrl: './pagination.html',
  styleUrl: './pagination.css',
})
export class Pagination {
  currentPage = input<number>(1);
  totalItems = input<number>(0);
  pageSize = input<number>(10);
  pageSizeOptions = input<number[]>([]);
  itemLabel = input<string>('elementos');

  pageChange = output<number>();
  pageSizeChange = output<number>();

  totalPages = computed(() => {
    const size = this.pageSize();
    if (size <= 0) return 1;
    return Math.max(1, Math.ceil(this.totalItems() / size));
  });

  pages = computed(() => {
    const total = this.totalPages();
    const pageList: number[] = [];
    for (let i = 1; i <= total; i++) {
      pageList.push(i);
    }
    return pageList;
  });

  visiblePages = computed<Array<number | 'ellipsis'>>(() => {
    const total = this.totalPages();
    const current = Math.min(Math.max(1, this.currentPage()), total);
    if (total <= 7) {
      return this.pages();
    }

    const result: Array<number | 'ellipsis'> = [1];
    const windowStart = Math.max(2, current - 1);
    const windowEnd = Math.min(total - 1, current + 1);

    if (windowStart > 3) {
      result.push('ellipsis');
    } else if (windowStart === 3) {
      result.push(2);
    }

    for (let p = windowStart; p <= windowEnd; p++) {
      result.push(p);
    }

    if (windowEnd < total - 2) {
      result.push('ellipsis');
    } else if (windowEnd === total - 2) {
      result.push(total - 1);
    }

    result.push(total);
    return result;
  });

  startItem = computed(() => {
    if (this.totalItems() === 0) return 0;
    return (this.currentPage() - 1) * this.pageSize() + 1;
  });

  endItem = computed(() => {
    return Math.min(this.currentPage() * this.pageSize(), this.totalItems());
  });

  hasPrevious = computed(() => this.currentPage() > 1);
  hasNext = computed(() => this.currentPage() < this.totalPages());

  onPageSelect(page: number): void {
    if (page >= 1 && page <= this.totalPages() && page !== this.currentPage()) {
      this.pageChange.emit(page);
    }
  }

  onPrevious(): void {
    if (this.hasPrevious()) {
      this.pageChange.emit(this.currentPage() - 1);
    }
  }

  onNext(): void {
    if (this.hasNext()) {
      this.pageChange.emit(this.currentPage() + 1);
    }
  }

  onPageSizeSelect(event: Event): void {
    const nextSize = Number((event.target as HTMLSelectElement).value);
    if (Number.isFinite(nextSize) && nextSize > 0 && nextSize !== this.pageSize()) {
      this.pageSizeChange.emit(nextSize);
    }
  }
}
