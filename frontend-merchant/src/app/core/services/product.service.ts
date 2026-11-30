import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import {
  CreateCategoryRequest,
  CreateProductRequest,
  CreateProductVariantRequest,
  CreateProductWithVariantPayload,
  Product,
  ProductCategory,
  ProductImage,
  ProductVariant,
  ProductViewMode,
  UpdateProductRequest,
  UpdateProductVariantRequest,
} from '../models/product.models';
import {
  catchError,
  finalize,
  forkJoin,
  from,
  identity,
  map,
  mergeMap,
  MonoTypeOperatorFunction,
  Observable,
  of,
  shareReplay,
  switchMap,
  tap,
  throwError,
} from 'rxjs';
import { InvalidationBusService } from './invalidation-bus.service';
import { InventoryService } from './inventory.service';
import type { InventoryResponse } from '../models/inventory.models';

export function normalizeProductImages(
  raw: readonly (string | ProductImage)[] | undefined,
  productId: string,
  fallbackImageUrl?: string,
): ProductImage[] {
  if (raw && raw.length > 0) {
    const normalized = raw
      .map((item, idx): ProductImage | null => {
        const url = typeof item === 'string' ? item.trim() : item.imageUrl?.trim();
        if (!url) return null;
        if (typeof item === 'string') {
          return {
            id: `img-${productId}-${idx}`,
            productId,
            imageUrl: url,
            position: idx,
            isPrimary: idx === 0,
          };
        }
        return {
          ...item,
          imageUrl: url,
          position: item.position ?? idx,
          isPrimary: item.isPrimary ?? idx === 0,
        };
      })
      .filter((img): img is ProductImage => img !== null);
    if (normalized.length > 0) {
      return normalized;
    }
  }

  const trimmedFallback = fallbackImageUrl?.trim();
  if (trimmedFallback) {
    return [
      {
        id: productId ? `img-${productId}` : undefined,
        productId,
        imageUrl: trimmedFallback,
        position: 0,
        isPrimary: true,
      },
    ];
  }
  return [];
}

/**
 * Serializa ProductImage[] a string[] ordenado (portada primero),
 * excluyendo URLs temporales blob:/data: no subidas.
 */
export function serializeProductImagesForApi(
  images?: readonly ProductImage[],
): string[] | undefined {
  if (images === undefined) {
    return undefined;
  }
  const ordered = [...images].sort((a, b) => Number(Boolean(b.isPrimary)) - Number(Boolean(a.isPrimary)));
  const unique = new Set<string>();
  for (const img of ordered) {
    const url = img.imageUrl?.trim();
    if (!url || url.startsWith('blob:') || url.startsWith('data:')) {
      continue;
    }
    unique.add(url);
  }
  return Array.from(unique);
}

@Injectable({
  providedIn: 'root',
})
export class ProductService {
  private readonly http = inject(HttpClient);
  private readonly invalidationBus = inject(InvalidationBusService, { optional: true });
  private readonly inventoryService = inject(InventoryService, { optional: true });
  private readonly destroyRef = inject(DestroyRef, { optional: true });
  private readonly baseUrl = `${environment.apiUrl}/merchants/stores`;

  private static readonly MAX_VARIANTS_CACHE = 200;

  private readonly isLoaded = signal<boolean>(false);
  private readonly isCategoriesLoaded = signal<boolean>(false);
  private readonly variantsCache = new Map<string, ProductVariant[]>();

  private loadedStoreId: string | null = null;
  private requestSequence = 0;
  private categoriesSequence = 0;
  private inFlightProducts$: Observable<Product[]> | null = null;
  private inFlightProductsStoreId: string | null = null;
  private inFlightCategories$: Observable<ProductCategory[]> | null = null;
  private inFlightCategoriesStoreId: string | null = null;

  readonly products = signal<Product[]>([]);
  readonly categories = signal<ProductCategory[]>([]);
  readonly isLoading = signal<boolean>(false);
  readonly isRefreshing = signal<boolean>(false);
  readonly initialLoading = computed(
    () => this.isLoading() && !this.isLoaded() && this.products().length === 0,
  );
  readonly mutatingProductIds = signal<Set<string>>(new Set());
  readonly deletingProductIds = signal<Set<string>>(new Set());

  constructor() {
    this.invalidationBus?.sessionCleared$
      ?.pipe(this.withDestroy())
      .subscribe(() => this.clearCache());

    this.invalidationBus?.inventoryChanged$
      ?.pipe(this.withDestroy())
      .subscribe((event) => {
        if (this.loadedStoreId && event.storeId !== this.loadedStoreId) {
          return;
        }
        const items: InventoryResponse[] = event.items?.length
          ? event.items
          : event.item
            ? [event.item]
            : [];
        if (items.length === 0) return;
        this.applyInventoryItems(items);
      });
  }

  private applyInventoryItems(items: InventoryResponse[]): void {
    const byProduct = new Map<string, InventoryResponse[]>();
    for (const item of items) {
      if (!item.productId) continue;
      const group = byProduct.get(item.productId) ?? [];
      group.push(item);
      byProduct.set(item.productId, group);
    }

    if (byProduct.size === 0) return;

    this.products.update((list) =>
      list.map((p) => {
        const group = byProduct.get(p.id);
        if (!group) return p;
        const tracked = group.filter((v) => v.tracksInventory);
        if (tracked.length === 0) {
          return { ...p, hasStockIssue: false, isLowStock: false };
        }
        const totalStock = tracked.reduce((acc, v) => acc + (v.availableQuantity ?? 0), 0);
        const hasIssue = tracked.some(
          (v) =>
            (v.availableQuantity ?? 0) <= 0 || v.inventoryStatus === 'NOT_CONFIGURED',
        );
        const isLowStock = tracked.some(
          (v) => v.isLowStock && (v.availableQuantity ?? 0) > 0,
        );
        return {
          ...p,
          stockCount: totalStock,
          hasStockIssue: hasIssue,
          isLowStock,
        };
      }),
    );
  }

  private withDestroy<T>(): MonoTypeOperatorFunction<T> {
    return this.destroyRef ? takeUntilDestroyed(this.destroyRef) : identity;
  }

  private setCachedVariants(productId: string, variants: ProductVariant[]): void {
    if (!this.variantsCache.has(productId) && this.variantsCache.size >= ProductService.MAX_VARIANTS_CACHE) {
      const oldest = this.variantsCache.keys().next().value;
      if (oldest) {
        this.variantsCache.delete(oldest);
      }
    }
    this.variantsCache.set(productId, variants);
  }

  private addIdToSet(sig: typeof this.mutatingProductIds, id: string): void {
    sig.update((set) => {
      const next = new Set(set);
      next.add(id);
      return next;
    });
  }

  private removeIdFromSet(sig: typeof this.mutatingProductIds, id: string): void {
    sig.update((set) => {
      if (!set.has(id)) return set;
      const next = new Set(set);
      next.delete(id);
      return next;
    });
  }

  private reconcilePagination(): void {
    const maxPage = Math.max(1, Math.ceil(this.filteredProducts().length / this.pageSize()));
    if (this.currentPage() > maxPage) {
      this.currentPage.set(maxPage);
    }
  }

  // Filtros y Vista
  readonly selectedCategoryId = signal<string | null>(null);
  readonly searchQuery = signal<string>('');
  readonly statusFilter = signal<string>('all');
  readonly viewMode = signal<ProductViewMode>('grid');
  readonly currentPage = signal<number>(1);
  readonly pageSize = signal<number>(6);

  // Computados de Filtrado
  readonly filteredProducts = computed(() => {
    const list = this.products();
    const catId = this.selectedCategoryId();
    const query = this.searchQuery().trim().toLowerCase();
    const status = this.statusFilter();

    return list.filter((p) => {
      // Filtro por categoría
      if (catId !== null && p.categoryId !== catId) {
        return false;
      }

      // Filtro por estado
      if (status !== 'all') {
        if (status === 'ATTENTION') {
          if (p.status !== 'INACTIVE' && !p.hasStockIssue) {
            return false;
          }
        } else if (p.status !== status) {
          return false;
        }
      }

      // Filtro por texto de búsqueda
      if (query.length > 0) {
        const nameMatch = p.name.toLowerCase().includes(query);
        const descMatch = p.description ? p.description.toLowerCase().includes(query) : false;
        return nameMatch || descMatch;
      }

      return true;
    });
  });

  // Métricas y Computados Auxiliares
  readonly totalActiveCount = computed(() => {
    return this.products().filter((p) => p.status === 'ACTIVE').length;
  });

  readonly categoriesWithCounts = computed(() => {
    const cats = this.categories();
    const prods = this.products();

    return cats.map((cat) => ({
      ...cat,
      productCount: prods.filter((p) => p.categoryId === cat.id).length,
    }));
  });

  readonly totalCount = computed(() => this.products().length);

  readonly pagedProducts = computed(() => {
    const filtered = this.filteredProducts();
    const page = this.currentPage();
    const size = this.pageSize();
    const start = (page - 1) * size;
    return filtered.slice(start, start + size);
  });

  readonly attentionRequiredProducts = computed(() => {
    return this.products().filter((p) => p.status === 'INACTIVE' || p.hasStockIssue);
  });

  readonly attentionMessage = computed(() => {
    const list = this.attentionRequiredProducts();
    if (list.length === 0) return '';

    const paused = list.filter((p) => p.status === 'INACTIVE');
    const stockIssues = list.filter((p) => p.hasStockIssue);

    const parts: string[] = [];
    if (paused.length > 0) {
      if (paused.length === 1) {
        parts.push(`1 producto pausado ("${paused[0].name}")`);
      } else {
        parts.push(`${paused.length} productos pausados`);
      }
    }
    if (stockIssues.length > 0) {
      if (stockIssues.length === 1) {
        parts.push(`1 producto con problemas de existencias ("${stockIssues[0].name}")`);
      } else {
        parts.push(`${stockIssues.length} productos con problemas de existencias`);
      }
    }

    return parts.join(' y ') + '.';
  });

  readonly hasActiveFilters = computed(() => {
    return (
      this.selectedCategoryId() !== null ||
      this.searchQuery().trim().length > 0 ||
      this.statusFilter() !== 'all'
    );
  });

  readonly isEmptyCatalog = computed(() => {
    return !this.isLoading() && this.isLoaded() && this.products().length === 0;
  });

  readonly isFilterEmpty = computed(() => {
    return (
      !this.isLoading() &&
      this.isLoaded() &&
      this.products().length > 0 &&
      this.filteredProducts().length === 0
    );
  });

  /**
   * Carga los productos de la tienda aplicando estrategia Cache First.
   * Si ya fueron cargados previamente y forceRefresh es false, retorna inmediatamente el estado en memoria.
   */
  loadProducts(storeId: string, forceRefresh = false): Observable<Product[]> {
    if (this.loadedStoreId && this.loadedStoreId !== storeId) {
      this.clearCache();
    }

    if (this.isLoaded() && !forceRefresh) {
      return of(this.products());
    }

    if (!forceRefresh && this.inFlightProducts$ && this.inFlightProductsStoreId === storeId) {
      return this.inFlightProducts$;
    }

    const seq = ++this.requestSequence;
    if (this.isLoaded() && this.products().length > 0) {
      this.isRefreshing.set(true);
    } else {
      this.isLoading.set(true);
    }

    const req$ = this.http.get<Product[]>(`${this.baseUrl}/${storeId}/products`).pipe(
      map((products) => {
        return (products || []).map((p) => {
          const cachedVars =
            p.variants && p.variants.length > 0 ? p.variants : this.variantsCache.get(p.id);
          const effectiveVariants = p.variants && p.variants.length > 0 ? p.variants : cachedVars;
          let minPrice = p.minPrice;
          let maxPrice = p.maxPrice;
          if (minPrice == null && effectiveVariants && effectiveVariants.length > 0) {
            const activeVariants = effectiveVariants.filter((v) => v.status === 'ACTIVE');
            const target = activeVariants.length > 0 ? activeVariants : effectiveVariants;
            const prices = target.map((v) => v.priceAmount).filter((amt) => amt != null);
            if (prices.length > 0) {
              minPrice = Math.min(...prices);
              maxPrice = Math.max(...prices);
            }
          }
          const images = normalizeProductImages(
            p.images as readonly (string | ProductImage)[] | undefined,
            p.id,
            p.imageUrl,
          );
          const effectiveImageUrl = p.imageUrl?.trim() || images[0]?.imageUrl;
          return {
            ...p,
            categoryName: this.resolveCategoryName(p.categoryId, p.categoryName),
            imageUrl: effectiveImageUrl,
            variants: effectiveVariants,
            minPrice,
            maxPrice,
            images,
          };
        });
      }),
      tap((data) => {
        if (seq !== this.requestSequence) return;
        this.loadedStoreId = storeId;
        for (const p of data) {
          if (p.variants && p.variants.length > 0) {
            this.setCachedVariants(p.id, p.variants);
          }
        }

        this.products.set(data);
        if (this.inventoryService?.isLoaded()) {
          this.applyInventoryItems(this.inventoryService.inventory());
        }
        this.isLoaded.set(true);
        this.isLoading.set(false);
        this.isRefreshing.set(false);
        this.reconcilePagination();

        const missingPricing = data.filter(
          (p) => p.minPrice == null && (!p.variants || p.variants.length === 0),
        );
        if (missingPricing.length > 0) {
          from(missingPricing)
            .pipe(
              mergeMap(
                (p) =>
                  this.getProductVariants(storeId, p.id).pipe(
                    tap((variants) => {
                      if (seq === this.requestSequence && variants && variants.length > 0) {
                        this.syncProductVariants(p.id, variants);
                      }
                    }),
                    catchError(() => of([])),
                  ),
                4,
              ),
              this.withDestroy(),
            )
            .subscribe();
        }
      }),
      catchError((error) => {
        if (seq === this.requestSequence) {
          this.isLoading.set(false);
          this.isRefreshing.set(false);
        }
        return throwError(() => error);
      }),
      finalize(() => {
        if (this.inFlightProducts$ === req$) {
          this.inFlightProducts$ = null;
          this.inFlightProductsStoreId = null;
        }
      }),
      shareReplay({ bufferSize: 1, refCount: true }),
    );

    if (!forceRefresh) {
      this.inFlightProducts$ = req$;
      this.inFlightProductsStoreId = storeId;
    }

    return req$;
  }

  /**
   * Carga las categorías de la tienda aplicando estrategia Cache First.
   */
  loadCategories(storeId: string, forceRefresh = false): Observable<ProductCategory[]> {
    if (this.loadedStoreId && this.loadedStoreId !== storeId) {
      this.clearCache();
    }

    if (this.isCategoriesLoaded() && !forceRefresh) {
      return of(this.categories());
    }

    if (!forceRefresh && this.inFlightCategories$ && this.inFlightCategoriesStoreId === storeId) {
      return this.inFlightCategories$;
    }

    const seq = ++this.categoriesSequence;
    const req$ = this.http.get<ProductCategory[]>(`${this.baseUrl}/${storeId}/categories`).pipe(
      tap((data) => {
        if (seq !== this.categoriesSequence) return;
        this.loadedStoreId = storeId;
        const categories = data || [];
        this.categories.set(categories);
        this.isCategoriesLoaded.set(true);
        this.syncProductCategoryNames(categories);
      }),
      catchError((error) => {
        return throwError(() => error);
      }),
      finalize(() => {
        if (this.inFlightCategories$ === req$) {
          this.inFlightCategories$ = null;
          this.inFlightCategoriesStoreId = null;
        }
      }),
      shareReplay({ bufferSize: 1, refCount: true }),
    );

    if (!forceRefresh) {
      this.inFlightCategories$ = req$;
      this.inFlightCategoriesStoreId = storeId;
    }

    return req$;
  }

  /**
   * Crea una nueva categoría para la tienda y actualiza la señal reactiva categories.
   */
  createCategory(storeId: string, request: CreateCategoryRequest): Observable<ProductCategory> {
    return this.http
      .post<ProductCategory>(`${this.baseUrl}/${storeId}/categories`, request)
      .pipe(
        tap((newCategory) => {
          this.categories.update((cats) => [...cats, newCategory]);
        }),
      );
  }

  /**
   * Crea un producto base en la tienda.
   */
  createProduct(storeId: string, request: CreateProductRequest): Observable<Product> {
    const serializedImages = serializeProductImagesForApi(request.images);
    const body = {
      ...request,
      ...(serializedImages !== undefined ? { images: serializedImages } : {}),
    };
    return this.http.post<Product>(`${this.baseUrl}/${storeId}/products`, body).pipe(
      map((created) => ({
        ...created,
        images: normalizeProductImages(
          created.images as readonly (string | ProductImage)[] | undefined,
          created.id,
          created.imageUrl,
        ),
      })),
    );
  }

  /**
   * Obtiene la lista de variantes (formatos y precios) de un producto aplicando Cache-First.
   * Si las variantes ya residen en memoria y forceRefresh es false, retorna inmediatamente el estado reactivo sin disparar petición de red.
   */
  getProductVariants(
    storeId: string,
    productId: string,
    forceRefresh = false,
  ): Observable<ProductVariant[]> {
    if (!forceRefresh) {
      const cached = this.getCachedVariants(productId);
      if (cached !== null) {
        return of(cached);
      }
    }

    return this.http
      .get<ProductVariant[]>(`${this.baseUrl}/${storeId}/products/${productId}/variants`)
      .pipe(
        tap((data) => {
          const variantsList = data || [];
          this.variantsCache.set(productId, variantsList);
          this.syncProductVariants(productId, variantsList);
        }),
      );
  }

  /**
   * Consulta variantes cacheadas en memoria para un producto.
   */
  getCachedVariants(productId: string): ProductVariant[] | null {
    if (this.variantsCache.has(productId)) {
      return this.variantsCache.get(productId)!;
    }
    const found = this.products().find((p) => p.id === productId);
    if (found?.variants && found.variants.length > 0) {
      this.variantsCache.set(productId, found.variants);
      return found.variants;
    }
    return null;
  }

  /**
   * Crea una variante para un producto existente y actualiza la caché reactiva.
   */
  createProductVariant(
    storeId: string,
    productId: string,
    request: CreateProductVariantRequest,
  ): Observable<ProductVariant> {
    return this.http
      .post<ProductVariant>(`${this.baseUrl}/${storeId}/products/${productId}/variants`, request)
      .pipe(
        tap((created) => {
          const cached = this.variantsCache.get(productId) || [];
          if (!cached.some((v) => v.id === created.id)) {
            const next = [...cached, created];
            this.variantsCache.set(productId, next);
            this.syncProductVariants(productId, next);
          }
        }),
      );
  }

  /**
   * Actualiza una variante existente aplicando actualización optimista en 0ms.
   */
  updateProductVariant(
    storeId: string,
    productId: string,
    variantId: string,
    request: UpdateProductVariantRequest,
  ): Observable<ProductVariant> {
    const previousProduct = this.products().find((p) => p.id === productId);
    const previousVariants = this.variantsCache.get(productId);

    // Actualización optimista inmediata en memoria
    if (previousVariants) {
      const optimisticVariants = previousVariants.map((v) =>
        v.id === variantId
          ? {
              ...v,
              presentationName: request.presentationName ?? v.presentationName,
              priceAmount: request.priceAmount !== undefined ? request.priceAmount : v.priceAmount,
              priceCurrency: request.priceCurrency ?? v.priceCurrency,
              sku: request.sku !== undefined ? request.sku : v.sku,
              tracksInventory:
                request.tracksInventory !== undefined
                  ? request.tracksInventory
                  : v.tracksInventory,
              status: request.status ?? v.status,
            }
          : v,
      );
      this.setCachedVariants(productId, optimisticVariants);
      this.syncProductVariants(productId, optimisticVariants);
    }

    return this.http
      .put<ProductVariant>(
        `${this.baseUrl}/${storeId}/products/${productId}/variants/${variantId}`,
        request,
      )
      .pipe(
        tap((updated) => {
          const currentList = this.variantsCache.get(productId) || [];
          const nextList = currentList.map((v) => (v.id === variantId ? updated : v));
          if (!nextList.some((v) => v.id === variantId)) {
            nextList.push(updated);
          }
          this.setCachedVariants(productId, nextList);
          this.syncProductVariants(productId, nextList);
          this.invalidationBus?.dispatchProductCatalogMutated?.({
            storeId,
            productId,
            variantId,
            action: 'UPDATED',
          });
          this.invalidationBus?.dispatchCacheInvalidated?.({
            storeId,
            module: 'INVENTORY',
            origin: 'MERCHANT',
          });
        }),
        catchError((error) => {
          if (previousVariants) {
            this.setCachedVariants(productId, previousVariants);
          }
          if (previousProduct) {
            this.products.update((list) =>
              list.map((p) => (p.id === productId ? previousProduct : p)),
            );
          }
          return throwError(() => error);
        }),
      );
  }

  /**
   * Recalcula y actualiza los rangos de precio (minPrice, maxPrice) y variantes de un producto en el estado reactivo.
   */
  syncProductVariants(productId: string, variants: ProductVariant[]): void {
    this.setCachedVariants(productId, variants);
    const activeVariants = variants.filter((v) => v.status === 'ACTIVE');
    const prices = (activeVariants.length > 0 ? activeVariants : variants).map((v) => v.priceAmount);
    const minPrice = prices.length > 0 ? Math.min(...prices) : undefined;
    const maxPrice = prices.length > 0 ? Math.max(...prices) : undefined;

    this.products.update((current) =>
      current.map((p) => (p.id === productId ? { ...p, variants, minPrice, maxPrice } : p)),
    );
  }

  /**
   * Orquesta la creación atómica de un producto y su variante estándar.
   */
  createProductWithDefaultVariant(
    storeId: string,
    payload: CreateProductWithVariantPayload,
  ): Observable<Product> {
    if (!this.isLoaded() || this.products().length === 0) {
      this.isLoading.set(true);
    }

    const resolveCategory$: Observable<string> =
      payload.newCategoryName && !payload.categoryId
        ? this.createCategory(storeId, { name: payload.newCategoryName.trim() }).pipe(
            map((cat) => cat.id),
          )
        : payload.categoryId
          ? of(payload.categoryId)
          : throwError(() => new Error('Debes seleccionar o crear una categoría para el producto.'));

    return resolveCategory$.pipe(
      switchMap((categoryId) => {
        const createProductPayload: CreateProductRequest = {
          categoryId,
          name: payload.name.trim(),
          slug: payload.slug?.trim() || undefined,
          description: payload.description?.trim() || undefined,
          imageUrl: payload.imageUrl || undefined,
          images: payload.images,
        };
        return this.createProduct(storeId, createProductPayload);
      }),
      switchMap((createdProduct) => {
        const variantRequests: CreateProductVariantRequest[] =
          payload.variants && payload.variants.length > 0
            ? payload.variants.map((v) => ({
                presentationName: v.presentationName.trim(),
                sku: v.sku?.trim() || undefined,
                priceAmount: Number(v.priceAmount),
                costPriceAmount: v.costPriceAmount !== undefined && v.costPriceAmount !== null ? Number(v.costPriceAmount) : undefined,
                priceCurrency: v.priceCurrency?.trim() || 'PEN',
                tracksInventory: !!v.tracksInventory,
                attributes: v.attributes || [],
              }))
            : [
                {
                  presentationName: payload.presentationName?.trim() || 'Unidad Estándar',
                  sku: payload.sku?.trim() || undefined,
                  priceAmount: Number(payload.priceAmount || 0),
                  costPriceAmount: payload.costPriceAmount !== undefined && payload.costPriceAmount !== null ? Number(payload.costPriceAmount) : undefined,
                  priceCurrency: payload.priceCurrency?.trim() || 'PEN',
                  tracksInventory: !!payload.tracksInventory,
                  attributes: payload.attributes || [],
                },
              ];

        const variantObservables = variantRequests.map((req) =>
          this.createProductVariant(storeId, createdProduct.id, req),
        );

        return forkJoin(variantObservables).pipe(
          map((createdVariants) => {
            const categoryObj = this.categories().find((c) => c.id === createdProduct.categoryId);
            const prices = createdVariants.map((v) => v.priceAmount);
            const minPrice = prices.length > 0 ? Math.min(...prices) : undefined;
            const maxPrice = prices.length > 0 ? Math.max(...prices) : undefined;

            const fullProduct: Product = {
              ...createdProduct,
              categoryName: categoryObj?.name || payload.newCategoryName || 'General',
              minPrice,
              maxPrice,
              variants: createdVariants,
              status: (createdProduct.status as any) || 'ACTIVE',
            };

            this.setCachedVariants(fullProduct.id, createdVariants);
            this.products.update((current) => [fullProduct, ...current]);
            this.loadedStoreId = storeId;
            this.isLoaded.set(true);
            this.isLoading.set(false);
            this.invalidationBus?.dispatchProductCatalogMutated?.({
              storeId,
              productId: fullProduct.id,
              action: 'CREATED',
            });
            this.invalidationBus?.dispatchCacheInvalidated?.({
              storeId,
              module: 'PRODUCTS',
              origin: 'MERCHANT',
            });
            this.invalidationBus?.dispatchCacheInvalidated?.({
              storeId,
              module: 'INVENTORY',
              origin: 'MERCHANT',
            });
            return fullProduct;
          }),
        );
      }),
      catchError((error) => {
        this.isLoading.set(false);
        return throwError(() => error);
      }),
    );
  }

  /**
   * Actualiza un producto aplicando Optimistic Update en 0ms y rollback atómico por ID.
   */
  updateProduct(
    storeId: string,
    productId: string,
    request: UpdateProductRequest,
  ): Observable<Product> {
    const existing = this.products().find((p) => p.id === productId);
    this.addIdToSet(this.mutatingProductIds, productId);

    // Optimistic Update en 0ms sobre la señal products
    if (existing) {
      const primaryImage =
        request.imageUrl ||
        (request.images && request.images.length > 0
          ? request.images[0].imageUrl
          : existing.imageUrl);
      const effectiveImages =
        request.images && request.images.length > 0
          ? request.images
          : primaryImage
            ? [
                {
                  id: `img-${productId}`,
                  productId,
                  imageUrl: primaryImage,
                  position: 0,
                  isPrimary: true,
                },
              ]
            : existing.images;

      const optimisticProduct: Product = {
        ...existing,
        name: request.name ?? existing.name,
        slug: request.slug ?? existing.slug,
        description: request.description !== undefined ? request.description : existing.description,
        categoryId: request.categoryId ?? existing.categoryId,
        categoryName:
          this.categories().find((c) => c.id === request.categoryId)?.name ?? existing.categoryName,
        status: request.status ?? existing.status,
        imageUrl: primaryImage,
        images: effectiveImages,
      };

      this.products.update((list) => list.map((p) => (p.id === productId ? optimisticProduct : p)));
    }

    const serializedImages = serializeProductImagesForApi(request.images);
    const httpBody = {
      ...request,
      ...(serializedImages !== undefined ? { images: serializedImages } : {}),
    };

    return this.http.put<Product>(`${this.baseUrl}/${storeId}/products/${productId}`, httpBody).pipe(
      tap((updated) => {
        const normalizedResponseImages = normalizeProductImages(
          updated.images as readonly (string | ProductImage)[] | undefined,
          updated.id || productId,
          updated.imageUrl || request.imageUrl,
        );
        const primaryImage = request.imageUrl || updated.imageUrl || normalizedResponseImages[0]?.imageUrl;
        const effectiveImages =
          normalizedResponseImages.length > 0
            ? normalizedResponseImages
            : request.images && request.images.length > 0
              ? request.images
              : [];
        this.products.update((currentList) =>
          currentList.map((p) =>
            p.id === productId
              ? {
                  ...p,
                  ...updated,
                  variants: updated.variants && updated.variants.length > 0 ? updated.variants : p.variants,
                  minPrice: updated.minPrice ?? p.minPrice,
                  maxPrice: updated.maxPrice ?? p.maxPrice,
                  hasStockIssue: updated.hasStockIssue ?? p.hasStockIssue,
                  stockCount: updated.stockCount ?? p.stockCount,
                  categoryName:
                    this.categories().find((c) => c.id === updated.categoryId)?.name ??
                    p.categoryName,
                  images: effectiveImages,
                }
              : p,
          ),
        );
        this.reconcilePagination();
        this.invalidationBus?.dispatchProductCatalogMutated?.({
          storeId,
          productId,
          action: 'UPDATED',
        });
        this.invalidationBus?.dispatchCacheInvalidated?.({
          storeId,
          module: 'INVENTORY',
          origin: 'MERCHANT',
        });
      }),
      catchError((error) => {
        if (existing) {
          this.products.update((list) => list.map((p) => (p.id === productId ? existing : p)));
        }
        return throwError(() => error);
      }),
      finalize(() => this.removeIdFromSet(this.mutatingProductIds, productId)),
    );
  }

  toggleProductStatus(storeId: string, product: Product): Observable<Product> {
    const newStatus = product.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    return this.updateProductStatus(storeId, product.id, newStatus);
  }

  updateProductStatus(
    storeId: string,
    productId: string,
    status: 'ACTIVE' | 'INACTIVE',
  ): Observable<Product> {
    const existing = this.products().find((p) => p.id === productId);
    this.addIdToSet(this.mutatingProductIds, productId);
    this.products.update((list) =>
      list.map((p) => (p.id === productId ? { ...p, status } : p)),
    );
    return this.http
      .patch<Product>(`${this.baseUrl}/${storeId}/products/${productId}/status`, { status })
      .pipe(
        tap((updated) => {
          this.products.update((list) =>
            list.map((p) => (p.id === productId ? { ...p, status: updated.status } : p)),
          );
          this.reconcilePagination();
          this.invalidationBus?.dispatchProductCatalogMutated?.({
            storeId,
            productId,
            action: 'STATUS_CHANGED',
          });
          this.invalidationBus?.dispatchCacheInvalidated?.({
            storeId,
            module: 'INVENTORY',
            origin: 'MERCHANT',
          });
        }),
        catchError((error) => {
          if (existing) {
            this.products.update((list) => list.map((p) => (p.id === productId ? existing : p)));
          }
          this.reconcilePagination();
          return throwError(() => error);
        }),
        finalize(() => this.removeIdFromSet(this.mutatingProductIds, productId)),
      );
  }

  deleteProduct(storeId: string, productId: string): Observable<{ id: string; action: string; message: string }> {
    this.addIdToSet(this.deletingProductIds, productId);
    return this.http
      .delete<{ id: string; action: string; message: string }>(
        `${this.baseUrl}/${storeId}/products/${productId}`,
      )
      .pipe(
        tap(() => {
          this.products.update((list) => list.filter((p) => p.id !== productId));
          this.variantsCache.delete(productId);
          this.reconcilePagination();
          this.invalidationBus?.dispatchProductCatalogMutated?.({
            storeId,
            productId,
            action: 'DELETED',
          });
          this.invalidationBus?.dispatchCacheInvalidated?.({
            storeId,
            module: 'PRODUCTS',
            origin: 'MERCHANT',
          });
          this.invalidationBus?.dispatchCacheInvalidated?.({
            storeId,
            module: 'INVENTORY',
            origin: 'MERCHANT',
          });
        }),
        finalize(() => this.removeIdFromSet(this.deletingProductIds, productId)),
      );
  }

  deleteProductVariant(
    storeId: string,
    productId: string,
    variantId: string,
  ): Observable<{ id: string; action: string; message: string }> {
    return this.http
      .delete<{ id: string; action: string; message: string }>(
        `${this.baseUrl}/${storeId}/products/${productId}/variants/${variantId}`,
      )
      .pipe(
        tap(() => {
          const cached =
            this.variantsCache.get(productId) ??
            this.products().find((p) => p.id === productId)?.variants ??
            [];
          const nextList = cached.filter((v) => v.id !== variantId);
          this.syncProductVariants(productId, nextList);
          this.invalidationBus?.dispatchProductCatalogMutated?.({
            storeId,
            productId,
            variantId,
            action: 'DELETED',
          });
          this.invalidationBus?.dispatchCacheInvalidated?.({
            storeId,
            module: 'INVENTORY',
            origin: 'MERCHANT',
          });
        }),
      );
  }

  updateVariantStatus(
    storeId: string,
    productId: string,
    variantId: string,
    status: 'ACTIVE' | 'INACTIVE',
  ): Observable<ProductVariant> {
    return this.http
      .patch<ProductVariant>(
        `${this.baseUrl}/${storeId}/products/${productId}/variants/${variantId}/status`,
        { status },
      )
      .pipe(
        tap((updated) => {
          const cached =
            this.variantsCache.get(productId) ??
            this.products().find((p) => p.id === productId)?.variants ??
            [];
          const nextList = cached.map((v) => (v.id === variantId ? updated : v));
          this.syncProductVariants(productId, nextList);
          this.invalidationBus?.dispatchProductCatalogMutated?.({
            storeId,
            productId,
            variantId,
            action: 'STATUS_CHANGED',
          });
          this.invalidationBus?.dispatchCacheInvalidated?.({
            storeId,
            module: 'INVENTORY',
            origin: 'MERCHANT',
          });
        }),
      );
  }

  updateCategory(
    storeId: string,
    categoryId: string,
    request: { name: string; description?: string; status: 'ACTIVE' | 'INACTIVE' },
  ): Observable<ProductCategory> {
    return this.http
      .put<ProductCategory>(`${this.baseUrl}/${storeId}/categories/${categoryId}`, request)
      .pipe(
        tap((updated) => {
          this.categories.update((list) =>
            list.map((c) => (c.id === categoryId ? updated : c)),
          );
          this.products.update((list) =>
            list.map((p) =>
              p.categoryId === categoryId ? { ...p, categoryName: updated.name } : p,
            ),
          );
          this.invalidationBus?.dispatchProductCatalogMutated?.({
            storeId,
            categoryId,
            action: 'CATEGORY_UPDATED',
          });
        }),
      );
  }

  deleteCategory(
    storeId: string,
    categoryId: string,
  ): Observable<{ id: string; action: string; message: string }> {
    return this.http
      .delete<{ id: string; action: string; message: string }>(
        `${this.baseUrl}/${storeId}/categories/${categoryId}`,
      )
      .pipe(
        tap(() => {
          this.categories.update((list) => list.filter((c) => c.id !== categoryId));
          if (this.selectedCategoryId() === categoryId) {
            this.selectedCategoryId.set(null);
            this.reconcilePagination();
          }
          this.invalidationBus?.dispatchProductCatalogMutated?.({
            storeId,
            categoryId,
            action: 'CATEGORY_UPDATED',
          });
        }),
      );
  }

  setCategoryFilter(categoryId: string | null): void {
    this.selectedCategoryId.set(categoryId);
    this.currentPage.set(1);
  }

  setSearchQuery(query: string): void {
    this.searchQuery.set(query);
    this.currentPage.set(1);
  }

  setStatusFilter(status: string): void {
    this.statusFilter.set(status);
    this.currentPage.set(1);
  }

  setViewMode(mode: ProductViewMode): void {
    this.viewMode.set(mode);
  }

  setPage(page: number): void {
    this.currentPage.set(page);
  }

  clearFilters(): void {
    this.selectedCategoryId.set(null);
    this.searchQuery.set('');
    this.statusFilter.set('all');
    this.currentPage.set(1);
  }

  clearCache(): void {
    this.requestSequence++;
    this.categoriesSequence++;
    this.loadedStoreId = null;
    this.inFlightProducts$ = null;
    this.inFlightProductsStoreId = null;
    this.inFlightCategories$ = null;
    this.inFlightCategoriesStoreId = null;
    this.products.set([]);
    this.categories.set([]);
    this.variantsCache.clear();
    this.isLoaded.set(false);
    this.isCategoriesLoaded.set(false);
    this.isLoading.set(false);
    this.isRefreshing.set(false);
    this.mutatingProductIds.set(new Set());
    this.deletingProductIds.set(new Set());
    this.clearFilters();
  }

  private resolveCategoryName(categoryId?: string, fallback?: string): string | undefined {
    if (!categoryId) return fallback;
    return this.categories().find((c) => c.id === categoryId)?.name ?? fallback;
  }

  private syncProductCategoryNames(categories: ProductCategory[]): void {
    if (categories.length === 0 || this.products().length === 0) return;
    const namesById = new Map(categories.map((c) => [c.id, c.name]));
    this.products.update((current) =>
      current.map((p) => {
        const resolved = p.categoryId ? namesById.get(p.categoryId) : undefined;
        return resolved && resolved !== p.categoryName ? { ...p, categoryName: resolved } : p;
      }),
    );
  }
}
