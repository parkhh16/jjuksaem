package com.jjuksaem.catalog;

import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** 연결 테이블(근육-부위, 근육-동작)은 엔티티 없이 조회만 한다. */
@Repository
public class CatalogQueryRepository {

    private final JdbcClient jdbc;

    public CatalogQueryRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public record MuscleZoneRow(String muscleId, String zoneId, double weight) {}

    public record MuscleMoveRow(String muscleId, String moveId, String role, int sortOrder) {}

    public List<MuscleZoneRow> muscleZones() {
        return jdbc.sql("SELECT muscle_id, zone_id, weight FROM muscle_zone ORDER BY muscle_id, sort_order")
                .query(MuscleZoneRow.class).list();
    }

    public List<MuscleMoveRow> muscleMoves() {
        return jdbc.sql("SELECT muscle_id, move_id, role, sort_order FROM muscle_move ORDER BY muscle_id, role, sort_order, move_id")
                .query(MuscleMoveRow.class).list();
    }
}
