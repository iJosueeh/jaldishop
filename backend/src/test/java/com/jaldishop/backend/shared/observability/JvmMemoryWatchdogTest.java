package com.jaldishop.backend.shared.observability;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class JvmMemoryWatchdogTest {

    private static final long MB = 1024L * 1024L;

    @Test
    void detectsHeapAndMetaspacePressureWithoutDivisionByZero() {
        var watchdog = new JvmMemoryWatchdog(() -> new JvmMemoryWatchdog.MemorySnapshot(180 * MB, 240 * MB, 60 * MB, -1L, 18), 0.75, 0.80);

        var healthy = new JvmMemoryWatchdog.MemorySnapshot(100 * MB, 240 * MB, 60 * MB, 144 * MB, 18);
        var highHeap = new JvmMemoryWatchdog.MemorySnapshot(185 * MB, 240 * MB, 60 * MB, 144 * MB, 18);
        var highMetaspace = new JvmMemoryWatchdog.MemorySnapshot(100 * MB, 240 * MB, 120 * MB, 144 * MB, 18);
        var unboundedMetaspace = new JvmMemoryWatchdog.MemorySnapshot(100 * MB, 240 * MB, 120 * MB, -1L, 18);

        assertThat(watchdog.isUnderPressure(healthy)).isFalse();
        assertThat(watchdog.isUnderPressure(highHeap)).isTrue();
        assertThat(watchdog.isUnderPressure(highMetaspace)).isTrue();
        assertThat(watchdog.isUnderPressure(unboundedMetaspace)).isFalse();

        watchdog.checkMemoryPressure();
    }
}
