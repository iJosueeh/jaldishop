package com.jaldishop.backend.shared.observability;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.lang.management.BufferPoolMXBean;
import java.lang.management.ManagementFactory;
import java.lang.management.MemoryMXBean;
import java.lang.management.MemoryPoolMXBean;
import java.lang.management.MemoryUsage;
import java.lang.management.ThreadMXBean;
import java.util.List;
import java.util.function.Supplier;

/**
 * Guardia ligera de presión de memoria para entornos sin SSH (ej. Render Free).
 * Emite una alerta estructurada cuando Heap o Metaspace superan el umbral configurado.
 */
@Component
public class JvmMemoryWatchdog {

    private static final Logger log = LoggerFactory.getLogger(JvmMemoryWatchdog.class);
    private static final long MB = 1024L * 1024L;

    private final Supplier<MemorySnapshot> snapshotSupplier;
    private final double heapThreshold;
    private final double metaspaceThreshold;

    @Autowired
    public JvmMemoryWatchdog(
            @Value("${app.observability.memory-watchdog-heap-threshold:0.75}") double heapThreshold,
            @Value("${app.observability.memory-watchdog-metaspace-threshold:0.80}") double metaspaceThreshold
    ) {
        this(JvmMemoryWatchdog::captureJvmSnapshot, heapThreshold, metaspaceThreshold);
    }

    JvmMemoryWatchdog(
            Supplier<MemorySnapshot> snapshotSupplier,
            double heapThreshold,
            double metaspaceThreshold
    ) {
        this.snapshotSupplier = snapshotSupplier;
        this.heapThreshold = heapThreshold;
        this.metaspaceThreshold = metaspaceThreshold;
    }

    @Scheduled(fixedDelayString = "${app.observability.memory-watchdog-interval-ms:300000}")
    public void checkMemoryPressure() {
        MemorySnapshot snapshot = snapshotSupplier.get();
        if (isUnderPressure(snapshot)) {
            log.warn(
                    "memory_pressure heapUsedMb={} heapMaxMb={} heapRatio={} metaspaceUsedMb={} metaspaceMaxMb={} metaspaceRatio={} nonHeapUsedMb={} directUsedMb={} liveThreads={}",
                    snapshot.heapUsedBytes() / MB,
                    snapshot.heapMaxBytes() / MB,
                    formatRatio(snapshot.heapRatio()),
                    snapshot.metaspaceUsedBytes() / MB,
                    snapshot.metaspaceMaxBytes() / MB,
                    formatRatio(snapshot.metaspaceRatio()),
                    snapshot.nonHeapUsedBytes() / MB,
                    snapshot.directUsedBytes() / MB,
                    snapshot.liveThreads()
            );
        }
    }

    boolean isUnderPressure(MemorySnapshot snapshot) {
        return snapshot.heapRatio() >= heapThreshold || snapshot.metaspaceRatio() >= metaspaceThreshold;
    }

    static MemorySnapshot captureJvmSnapshot() {
        MemoryMXBean memoryMXBean = ManagementFactory.getMemoryMXBean();
        MemoryUsage heap = memoryMXBean.getHeapMemoryUsage();
        long metaspaceUsed = 0L;
        long metaspaceMax = -1L;

        List<MemoryPoolMXBean> pools = ManagementFactory.getMemoryPoolMXBeans();
        for (MemoryPoolMXBean pool : pools) {
            if ("Metaspace".equals(pool.getName())) {
                MemoryUsage usage = pool.getUsage();
                if (usage != null) {
                    metaspaceUsed = usage.getUsed();
                    metaspaceMax = usage.getMax();
                }
                break;
            }
        }

        MemoryUsage nonHeap = memoryMXBean.getNonHeapMemoryUsage();
        long nonHeapUsed = nonHeap != null ? nonHeap.getUsed() : 0L;
        long directUsed = 0L;
        for (BufferPoolMXBean pool : ManagementFactory.getPlatformMXBeans(BufferPoolMXBean.class)) {
            if ("direct".equals(pool.getName())) {
                directUsed = pool.getMemoryUsed();
                break;
            }
        }

        ThreadMXBean threadMXBean = ManagementFactory.getThreadMXBean();
        return new MemorySnapshot(
                heap.getUsed(),
                heap.getMax(),
                metaspaceUsed,
                metaspaceMax,
                threadMXBean.getThreadCount(),
                nonHeapUsed,
                directUsed
        );
    }

    private static String formatRatio(double ratio) {
        return String.format(java.util.Locale.ROOT, "%.2f", ratio);
    }

    public record MemorySnapshot(
            long heapUsedBytes,
            long heapMaxBytes,
            long metaspaceUsedBytes,
            long metaspaceMaxBytes,
            int liveThreads,
            long nonHeapUsedBytes,
            long directUsedBytes
    ) {
        public MemorySnapshot(
                long heapUsedBytes,
                long heapMaxBytes,
                long metaspaceUsedBytes,
                long metaspaceMaxBytes,
                int liveThreads
        ) {
            this(heapUsedBytes, heapMaxBytes, metaspaceUsedBytes, metaspaceMaxBytes, liveThreads, 0L, 0L);
        }

        public double heapRatio() {
            return heapMaxBytes > 0 ? (double) heapUsedBytes / heapMaxBytes : 0.0;
        }

        public double metaspaceRatio() {
            return metaspaceMaxBytes > 0 ? (double) metaspaceUsedBytes / metaspaceMaxBytes : 0.0;
        }
    }
}
