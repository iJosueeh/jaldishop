package com.jaldishop.backend.claimsbook.infrastructure.persistence.adapter;

import com.jaldishop.backend.claimsbook.application.port.OrderReferenceLookup;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Component
public class JdbcOrderReferenceLookupAdapter implements OrderReferenceLookup {

    private final JdbcTemplate jdbcTemplate;

    public JdbcOrderReferenceLookupAdapter(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Override
    public Optional<OrderRef> findByOrderNumber(String orderNumber) {
        if (orderNumber == null || orderNumber.isBlank()) {
            return Optional.empty();
        }
        List<OrderRef> rows = jdbcTemplate.query(
                """
                SELECT o.id AS order_id, o.store_id AS store_id, s.name AS store_name
                FROM orders o
                LEFT JOIN stores s ON s.id = o.store_id
                WHERE LOWER(o.order_number) = LOWER(?)
                LIMIT 1
                """,
                (rs, rowNum) -> new OrderRef(
                        UUID.fromString(rs.getString("order_id")),
                        rs.getString("store_id") != null ? UUID.fromString(rs.getString("store_id")) : null,
                        rs.getString("store_name")
                ),
                orderNumber.trim()
        );
        return rows.stream().findFirst();
    }
}
