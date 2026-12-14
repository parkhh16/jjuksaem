package com.jjuksaem.assessment;

import com.jjuksaem.engine.Side;
import jakarta.persistence.Column;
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
@Table(name = "assessment")
public class Assessment {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(length = 1)
    private Side side;

    private short painBefore;

    @JdbcTypeCode(SqlTypes.JSON)
    private Map<String, Double> zoneRatios;

    @Enumerated(EnumType.STRING)
    private AssessmentStatus status;

    private String flagReason;

    private String engineVersion;

    private String resultMuscleId;

    @JdbcTypeCode(SqlTypes.JSON)
    private ConclusionResponse result;

    private OffsetDateTime createdAt;

    private OffsetDateTime concludedAt;

    protected Assessment() {}

    public static Assessment start(Side side, int painBefore, Map<String, Double> zoneRatios, String engineVersion) {
        Assessment a = new Assessment();
        a.side = side;
        a.painBefore = (short) painBefore;
        a.zoneRatios = zoneRatios;
        a.status = AssessmentStatus.IN_PROGRESS;
        a.engineVersion = engineVersion;
        a.createdAt = OffsetDateTime.now();
        return a;
    }

    public static Assessment flagged(Side side, int painBefore, Map<String, Double> zoneRatios, String engineVersion, String reason) {
        Assessment a = start(side, painBefore, zoneRatios, engineVersion);
        a.status = AssessmentStatus.FLAGGED;
        a.flagReason = reason;
        return a;
    }

    public void conclude(ConclusionResponse result) {
        this.result = result;
        this.resultMuscleId = result.topMuscle().id();
        this.status = AssessmentStatus.CONCLUDED;
        this.concludedAt = OffsetDateTime.now();
    }

    public Long getId() { return id; }
    public Side getSide() { return side; }
    public int getPainBefore() { return painBefore; }
    public Map<String, Double> getZoneRatios() { return zoneRatios; }
    public AssessmentStatus getStatus() { return status; }
    public String getFlagReason() { return flagReason; }
    public String getEngineVersion() { return engineVersion; }
    public ConclusionResponse getResult() { return result; }
}
