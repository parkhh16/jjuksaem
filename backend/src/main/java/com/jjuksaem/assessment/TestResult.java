package com.jjuksaem.assessment;

import com.jjuksaem.engine.TestObservation;
import com.jjuksaem.engine.TestResponse;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;
import java.util.Map;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "test_result")
public class TestResult {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private Long assessmentId;

    private short seq;

    private String moveId;

    @Enumerated(EnumType.STRING)
    private TestResponse response;

    @JdbcTypeCode(SqlTypes.JSON)
    private Map<String, Double> zoneRatios;

    private OffsetDateTime createdAt;

    protected TestResult() {}

    public TestResult(Long assessmentId, int seq, String moveId, TestResponse response, Map<String, Double> zoneRatios) {
        this.assessmentId = assessmentId;
        this.seq = (short) seq;
        this.moveId = moveId;
        this.response = response;
        this.zoneRatios = zoneRatios;
        this.createdAt = OffsetDateTime.now();
    }

    public TestObservation toObservation() {
        return new TestObservation(moveId, response, zoneRatios);
    }

    public int getSeq() { return seq; }
    public String getMoveId() { return moveId; }
    public TestResponse getResponse() { return response; }
    public Map<String, Double> getZoneRatios() { return zoneRatios; }
}
