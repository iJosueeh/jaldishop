import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  SkeletonBlockComponent,
  SkeletonCardGridComponent,
  SkeletonDrawerComponent,
  SkeletonTableComponent,
} from './index';

describe('SkeletonLoader primitives', () => {
  it('SkeletonBlockComponent debe renderizar con aria-hidden="true" y skeleton-shimmer', () => {
    const fixture: ComponentFixture<SkeletonBlockComponent> =
      TestBed.createComponent(SkeletonBlockComponent);
    fixture.componentRef.setInput('variant', 'pill');
    fixture.componentRef.setInput('widthClass', 'w-24');
    fixture.detectChanges();

    const el = fixture.nativeElement.querySelector('div') as HTMLElement;
    expect(el).toBeTruthy();
    expect(el.getAttribute('aria-hidden')).toBe('true');
    expect(el.classList.contains('skeleton-shimmer')).toBe(true);
    expect(el.classList.contains('rounded-full')).toBe(true);
    expect(el.classList.contains('w-24')).toBe(true);
  });

  it('SkeletonTableComponent debe exponer role="status", aria-busy="true" y sr-only', () => {
    const fixture: ComponentFixture<SkeletonTableComponent> =
      TestBed.createComponent(SkeletonTableComponent);
    fixture.componentRef.setInput('rows', 4);
    fixture.componentRef.setInput('label', 'Cargando tabla de prueba...');
    fixture.detectChanges();

    const container = fixture.nativeElement.querySelector('[role="status"]') as HTMLElement;
    expect(container).toBeTruthy();
    expect(container.getAttribute('aria-busy')).toBe('true');
    expect(container.querySelector('.sr-only')?.textContent?.trim()).toBe(
      'Cargando tabla de prueba...',
    );
    expect(container.querySelectorAll('[aria-hidden="true"]').length).toBeGreaterThanOrEqual(4);
  });

  it('SkeletonCardGridComponent debe renderizar la cantidad solicitada de tarjetas con aria-busy', () => {
    const fixture: ComponentFixture<SkeletonCardGridComponent> =
      TestBed.createComponent(SkeletonCardGridComponent);
    fixture.componentRef.setInput('count', 6);
    fixture.componentRef.setInput('variant', 'product');
    fixture.detectChanges();

    const container = fixture.nativeElement.querySelector('[role="status"]') as HTMLElement;
    expect(container.getAttribute('aria-busy')).toBe('true');
    const hiddenCards = fixture.nativeElement.querySelectorAll('[role="status"] > [aria-hidden="true"]');
    expect(hiddenCards.length).toBe(6);
  });

  it('SkeletonDrawerComponent debe renderizar secciones de detalle con aria-busy="true"', () => {
    const fixture: ComponentFixture<SkeletonDrawerComponent> =
      TestBed.createComponent(SkeletonDrawerComponent);
    fixture.componentRef.setInput('sections', 3);
    fixture.detectChanges();

    const container = fixture.nativeElement.querySelector('[role="status"]') as HTMLElement;
    expect(container.getAttribute('aria-busy')).toBe('true');
    const sections = fixture.nativeElement.querySelectorAll('[role="status"] > [aria-hidden="true"]');
    expect(sections.length).toBe(3);
  });
});
