package com.jaldishop.backend.claimsbook.infrastructure.config;

import com.jaldishop.backend.claimsbook.domain.service.BusinessDaysCalculator;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.task.TaskExecutor;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

@Configuration
@EnableConfigurationProperties(ClaimsBookConfig.ClaimsBookProperties.class)
public class ClaimsBookConfig {

    @Bean
    public BusinessDaysCalculator businessDaysCalculator(ClaimsBookProperties properties) {
        Set<LocalDate> holidays = new HashSet<>();
        if (properties.getHolidays() != null) {
            for (String raw : properties.getHolidays()) {
                if (raw != null && !raw.isBlank()) {
                    holidays.add(LocalDate.parse(raw.trim()));
                }
            }
        }
        return new BusinessDaysCalculator(holidays);
    }

    @Bean
    @Qualifier("claimsBookMailExecutor")
    public TaskExecutor claimsBookMailExecutor() {
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(2);
        executor.setMaxPoolSize(4);
        executor.setQueueCapacity(100);
        executor.setThreadNamePrefix("claims-mail-");
        executor.initialize();
        return executor;
    }

    @ConfigurationProperties(prefix = "app.claims-book")
    public static class ClaimsBookProperties {
        private String internalNotificationEmail = "reclamos@jaldishop.com";
        private List<String> holidays = new ArrayList<>();

        public String getInternalNotificationEmail() {
            return internalNotificationEmail;
        }

        public void setInternalNotificationEmail(String internalNotificationEmail) {
            this.internalNotificationEmail = internalNotificationEmail;
        }

        public List<String> getHolidays() {
            return holidays;
        }

        public void setHolidays(List<String> holidays) {
            this.holidays = holidays;
        }
    }
}
